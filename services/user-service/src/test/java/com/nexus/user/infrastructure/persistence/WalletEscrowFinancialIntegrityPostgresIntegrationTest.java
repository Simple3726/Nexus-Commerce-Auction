package com.nexus.user.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.TopUpInitiateResponse;
import com.nexus.user.application.dto.TopUpRequest;
import com.nexus.user.application.dto.VnPayIpnResponse;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayCryptoUtils;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayProperties;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/**
 * Real PostgreSQL 16 integration & concurrency test suite covering:
 * - Work Package A: All 7 wallet escrow operations, invariants, error paths, wallet-type isolation
 * - Work Package B: Ledger reconciliation, DB constraints (V21), multi-threaded PostgreSQL concurrency
 * - Work Package C: VNPay top-up callback authenticity, duplicate IPN/Return URL idempotency & concurrency
 */
@SpringBootTest(properties = {
        "nexus.vnpay.tmn-code=TESTTMN",
        "nexus.vnpay.hash-secret=TEST_SYNTHETIC_VNPAY_SECRET_KEY_1234567890",
        "nexus.vnpay.pay-url=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
        "nexus.vnpay.wallet-return-url=http://localhost:8081/api/v1/wallets/top-up/vnpay-return",
        "nexus.vnpay.frontend-return-url=http://localhost:5173/wallet/top-up/result"
})
@ActiveProfiles("test")
class WalletEscrowFinancialIntegrityPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private WalletService walletService;

    @Autowired
    private WalletJpaRepository walletRepository;

    @Autowired
    private WalletTransactionJpaRepository transactionRepository;

    @Autowired
    private WalletTopupPaymentJpaRepository topupPaymentRepository;

    @Autowired
    private VnPayProperties vnPayProperties;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private StringRedisTemplate redisTemplate;

    @MockBean
    private DomainEventPublisher domainEventPublisher;

    private UUID buyerA;
    private UUID sellerA;

    @BeforeEach
    void setUpSyntheticUsers() {
        buyerA = createSyntheticUser("buyer-a-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        sellerA = createSyntheticUser("seller-a-" + UUID.randomUUID() + "@nexus.test", "SELLER");
        seedWallet(buyerA, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
        seedWallet(sellerA, "SELLER", BigDecimal.ZERO, BigDecimal.ZERO);
        seedWallet(sellerA, "BUYER", new BigDecimal("500000.00"), BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Group A — All 7 Wallet Operations, Invariants, Over-Release/Settle Rejection & Ledger Reconciliation
    // -------------------------------------------------------------------------

    @Test
    void allSevenOperationsEnforceFormulasInvariantsAndLedgerReconciliation() {
        // WAL-001: HOLD_BUYER 300,000
        WalletEscrowResponse hold = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("300000.00"))
                .referenceId("AUC-HOLD-1")
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());
        assertThat(hold.balanceAfter()).isEqualByComparingTo("1000000.00");
        assertThat(hold.holdBalance()).isEqualByComparingTo("300000.00");
        assertThat(hold.availableBalance()).isEqualByComparingTo("700000.00");

        // WAL-003: HOLD_BUYER exceeding available (700,001) -> rejected, no mutation
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("700001.00"))
                .referenceId("AUC-HOLD-OVER")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // WAL-004: Partial RELEASE_HOLD 100,000 -> hold=200,000, available=800,000
        WalletEscrowResponse release = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("100000.00"))
                .referenceId("AUC-REL-1")
                .build());
        assertThat(release.balanceAfter()).isEqualByComparingTo("1000000.00");
        assertThat(release.holdBalance()).isEqualByComparingTo("200000.00");
        assertThat(release.availableBalance()).isEqualByComparingTo("800000.00");

        // WAL-006 (DEF-01): RELEASE_HOLD exceeding outstanding hold (250,000 > 200,000) -> MUST REJECT (no silent clamp!)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("250000.00"))
                .referenceId("AUC-REL-OVER")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // WAL-009 (DEF-01): SETTLE_HOLD exceeding outstanding hold (250,000 > 200,000) -> MUST REJECT (no silent clamp!)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("250000.00"))
                .referenceId("ORD-SETTLE-OVER")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // WAL-008: Valid SETTLE_HOLD 50,000 -> balance=950,000, hold=150,000, available=800,000
        WalletEscrowResponse settle = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("50000.00"))
                .referenceId("ORD-SETTLE-1")
                .build());
        assertThat(settle.balanceAfter()).isEqualByComparingTo("950000.00");
        assertThat(settle.holdBalance()).isEqualByComparingTo("150000.00");
        assertThat(settle.availableBalance()).isEqualByComparingTo("800000.00");

        // WAL-011: Valid SETTLE_AND_DEBIT_BUYER total 450,000 (150,000 from hold + 300,000 from available)
        WalletEscrowResponse combined = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("450000.00"))
                .settleHoldAmount(new BigDecimal("150000.00"))
                .referenceId("ORD-COMBO-1")
                .build());
        assertThat(combined.balanceAfter()).isEqualByComparingTo("500000.00");
        assertThat(combined.holdBalance()).isEqualByComparingTo("0.00");
        assertThat(combined.availableBalance()).isEqualByComparingTo("500000.00");

        // WAL-014: Valid DEBIT_BUYER 100,000 -> balance=400,000
        WalletEscrowResponse debit = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("100000.00"))
                .referenceId("ORD-DEBIT-1")
                .build());
        assertThat(debit.balanceAfter()).isEqualByComparingTo("400000.00");

        // WAL-016 & WAL-024: CREDIT_SELLER credits SELLER wallet only (never BUYER wallet)
        WalletEscrowResponse creditSeller = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(sellerA)
                .operation("CREDIT_SELLER")
                .amount(new BigDecimal("500000.00"))
                .referenceId("ORD-PAYOUT-1")
                .build());
        assertThat(creditSeller.walletType()).isEqualTo("SELLER");
        assertThat(creditSeller.balanceAfter()).isEqualByComparingTo("500000.00");

        // WAL-018: REFUND_BUYER 100,000 -> buyer balance=500,000
        WalletEscrowResponse refund = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("REFUND_BUYER")
                .amount(new BigDecimal("100000.00"))
                .referenceId("ORD-REFUND-1")
                .build());
        assertThat(refund.balanceAfter()).isEqualByComparingTo("500000.00");

        // WAL-027 (DEF-02): Reusing idempotency key with DIFFERENT amount must be rejected
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("99999.00"))
                .referenceId("ORD-DEBIT-1")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_VALIDATION_FAILED);

        // WAL-028: Reusing idempotency key with SAME amount returns idempotentReplay=true without double mutation
        WalletEscrowResponse replay = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("100000.00"))
                .referenceId("ORD-DEBIT-1")
                .build());
        assertThat(replay.idempotentReplay()).isTrue();

        // WAL-029 & WAL-030: Reconcile Buyer A wallet balance & hold balance against persisted ledger
        reconcileWalletLedger(buyerA, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
        reconcileWalletLedger(sellerA, "SELLER", BigDecimal.ZERO, BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Group B — Real PostgreSQL 16 Multi-Threaded Concurrency Tests
    // -------------------------------------------------------------------------

    @Test
    void concurrentCompetingHoldsSerializeAndNeverExceedAvailableBalance() throws Exception {
        // Buyer A has 1,000,000 available. Launch 5 concurrent holds of 400,000 each -> at most 2 can succeed!
        int threads = 5;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();

        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                try {
                    startGate.await();
                    walletService.processEscrowOperation(WalletEscrowRequest.builder()
                            .userId(buyerA)
                            .operation("HOLD_BUYER")
                            .amount(new BigDecimal("400000.00"))
                            .referenceId("CONC-HOLD-" + idx)
                            .build());
                    succeeded.incrementAndGet();
                } catch (BusinessException ex) {
                    rejected.incrementAndGet();
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        startGate.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        assertThat(succeeded.get()).isEqualTo(2);
        assertThat(rejected.get()).isEqualTo(3);

        WalletJpaEntity persisted = walletRepository.findByUserIdAndType(buyerA, "BUYER").orElseThrow();
        assertThat(persisted.getBalance()).isEqualByComparingTo("1000000.00");
        assertThat(persisted.getHoldBalance()).isEqualByComparingTo("800000.00");
        reconcileWalletLedger(buyerA, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
    }

    @Test
    void concurrentReleaseAndSettleOnSameHoldAllowExactlyOneToConsumeHold() throws Exception {
        // Place a 300,000 hold first
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("300000.00"))
                .referenceId("CONC-RS-HOLD")
                .build());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();

        Future<?> fRelease = pool.submit(() -> {
            try {
                startGate.await();
                walletService.processEscrowOperation(WalletEscrowRequest.builder()
                        .userId(buyerA)
                        .operation("RELEASE_HOLD")
                        .amount(new BigDecimal("300000.00"))
                        .referenceId("CONC-RS-REL")
                        .build());
                succeeded.incrementAndGet();
            } catch (BusinessException ex) {
                rejected.incrementAndGet();
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            }
        });

        Future<?> fSettle = pool.submit(() -> {
            try {
                startGate.await();
                walletService.processEscrowOperation(WalletEscrowRequest.builder()
                        .userId(buyerA)
                        .operation("SETTLE_HOLD")
                        .amount(new BigDecimal("300000.00"))
                        .referenceId("CONC-RS-SET")
                        .build());
                succeeded.incrementAndGet();
            } catch (BusinessException ex) {
                rejected.incrementAndGet();
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            }
        });

        startGate.countDown();
        fRelease.get();
        fSettle.get();
        pool.shutdown();

        assertThat(succeeded.get()).isEqualTo(1);
        assertThat(rejected.get()).isEqualTo(1);
        reconcileWalletLedger(buyerA, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Group C — VNPay Top-Up Callback Authenticity, Duplicate & Concurrent IPN + Return URL
    // -------------------------------------------------------------------------

    @Test
    void vnpayConcurrentIpnAndReturnUrlCreditExactlyOnceAndRejectTamperedCallbacks() throws Exception {
        TopUpInitiateResponse init = walletService.initiateTopUp(
                buyerA,
                new TopUpRequest(new BigDecimal("250000.00"), "BUYER", "NCB"),
                "127.0.0.1"
        );
        String txnRef = init.txnRef();

        // PAY-010: Invalid signature -> rejected
        Map<String, String> badSigParams = signedVnpayParams(txnRef, "25000000", "00", "TXN001");
        badSigParams.put("vnp_SecureHash", "0000deadbeef");
        VnPayIpnResponse badSigResp = walletService.processVnpayIpn(badSigParams);
        assertThat(badSigResp.getRspCode()).isEqualTo("97");

        // PAY-011: Tampered amount -> rejected
        Map<String, String> tamperedAmountParams = signedVnpayParams(txnRef, "99999900", "00", "TXN002");
        VnPayIpnResponse tamperedResp = walletService.processVnpayIpn(tamperedAmountParams);
        assertThat(tamperedResp.getRspCode()).isEqualTo("04");

        // PAY-014 (DEF-04): Cross-user ownership check on authenticated verifyVnpayReturn -> FORBIDDEN
        Map<String, String> validParams = signedVnpayParams(txnRef, "25000000", "00", "TXN003");
        assertThatThrownBy(() -> walletService.verifyVnpayReturn(sellerA, validParams))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_FORBIDDEN);

        // PAY-006 (DEF-03): Concurrent IPN + Return URL + duplicate IPN -> EXACTLY ONE credit of 250,000!
        ExecutorService pool = Executors.newFixedThreadPool(4);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            futures.add(pool.submit(() -> {
                try {
                    startGate.await();
                    walletService.processVnpayIpn(new HashMap<>(validParams));
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }));
            futures.add(pool.submit(() -> {
                try {
                    startGate.await();
                    WalletResponse w = walletService.verifyVnpayReturn(buyerA, new HashMap<>(validParams));
                    assertThat(w.balance()).isEqualByComparingTo("1250000.00");
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        startGate.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        // PAY-017: Late failed callback after COMPLETED must NOT revert payment or mutate balance
        Map<String, String> lateFailedParams = signedVnpayParams(txnRef, "25000000", "24", "TXN003");
        VnPayIpnResponse lateResp = walletService.processVnpayIpn(lateFailedParams);
        assertThat(lateResp.getRspCode()).isEqualTo("02");

        WalletJpaEntity finalWallet = walletRepository.findByUserIdAndType(buyerA, "BUYER").orElseThrow();
        assertThat(finalWallet.getBalance()).isEqualByComparingTo("1250000.00");

        WalletTopupPaymentJpaEntity finalPayment = topupPaymentRepository.findByTxnRef(txnRef).orElseThrow();
        assertThat(finalPayment.getStatus()).isEqualTo("COMPLETED");

        Integer topupTxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.wallet_transactions WHERE wallet_id = ? AND reference_id = ? AND reference_type = 'TOP_UP'",
                Integer.class, finalWallet.getId(), txnRef);
        assertThat(topupTxCount).isEqualTo(1);
        reconcileWalletLedger(buyerA, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
    }

    private Map<String, String> signedVnpayParams(String txnRef, String vnpAmount, String responseCode, String txnNo) {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_TmnCode", vnPayProperties.getTmnCode());
        params.put("vnp_Amount", vnpAmount);
        params.put("vnp_BankCode", "NCB");
        params.put("vnp_OrderInfo", "Topup " + txnRef);
        params.put("vnp_ResponseCode", responseCode);
        params.put("vnp_TransactionStatus", responseCode);
        params.put("vnp_TransactionNo", txnNo);
        params.put("vnp_TxnRef", txnRef);
        String hashData = VnPayCryptoUtils.buildHashData(params);
        params.put("vnp_SecureHash", VnPayCryptoUtils.hmacSha512(vnPayProperties.getHashSecret(), hashData));
        return params;
    }

    private void reconcileWalletLedger(UUID userId, String type, BigDecimal openingBalance, BigDecimal openingHold) {
        WalletJpaEntity wallet = walletRepository.findByUserIdAndType(userId, type).orElseThrow();
        assertThat(wallet.getBalance()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
        assertThat(wallet.getHoldBalance()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
        assertThat(wallet.getHoldBalance()).isLessThanOrEqualTo(wallet.getBalance());

        BigDecimal balanceDelta = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(balance_after - balance_before), 0) FROM user_svc.wallet_transactions WHERE wallet_id = ? AND status = 'COMPLETED'",
                BigDecimal.class, wallet.getId());
        BigDecimal holdDelta = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(COALESCE(hold_balance_after, 0) - COALESCE(hold_balance_before, 0)), 0) FROM user_svc.wallet_transactions WHERE wallet_id = ? AND status = 'COMPLETED'",
                BigDecimal.class, wallet.getId());

        assertThat(openingBalance.add(balanceDelta)).isEqualByComparingTo(wallet.getBalance());
        assertThat(openingHold.add(holdDelta)).isEqualByComparingTo(wallet.getHoldBalance());
    }

    private UUID createSyntheticUser(String email, String role) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO user_svc.users (id, email, password_hash, full_name, role, active, created_at, updated_at)
                VALUES (?, ?, '$2a$10$syntheticHashForTestingOnly12345678901234567890123456', 'Synthetic User', ?, TRUE, NOW(), NOW())
                """, id, email, role);
        return id;
    }

    private void seedWallet(UUID userId, String type, BigDecimal balance, BigDecimal holdBalance) {
        jdbcTemplate.update("""
                INSERT INTO user_svc.wallets (id, user_id, type, currency, balance, hold_balance, status, version, created_at, updated_at)
                VALUES (?, ?, ?, 'VND', ?, ?, 'ACTIVE', 0, NOW(), NOW())
                ON CONFLICT (user_id, type) DO UPDATE SET balance = EXCLUDED.balance, hold_balance = EXCLUDED.hold_balance
                """, UUID.randomUUID(), userId, type, balance, holdBalance);
    }
}

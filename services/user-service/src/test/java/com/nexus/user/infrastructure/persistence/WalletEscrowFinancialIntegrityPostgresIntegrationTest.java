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

        // WAL-004: Partial RELEASE_HOLD 100,000 on AUC-HOLD-1 -> hold=200,000, available=800,000
        WalletEscrowResponse release = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("100000.00"))
                .referenceId("AUC-HOLD-1")
                .build());
        assertThat(release.balanceAfter()).isEqualByComparingTo("1000000.00");
        assertThat(release.holdBalance()).isEqualByComparingTo("200000.00");
        assertThat(release.availableBalance()).isEqualByComparingTo("800000.00");

        // WAL-006 (DEF-01): RELEASE_HOLD exceeding outstanding hold (250,000 > 200,000) -> MUST REJECT (no silent clamp!)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("250000.00"))
                .referenceId("AUC-HOLD-1")
                .referenceType("AUCTION_DEPOSIT_RELEASE_OVER")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // WAL-009 (DEF-01): SETTLE_HOLD exceeding outstanding hold (250,000 > 200,000) -> MUST REJECT (no silent clamp!)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("250000.00"))
                .referenceId("AUC-HOLD-1")
                .referenceType("AUCTION_DEPOSIT_SETTLE_OVER")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // WAL-008: Valid SETTLE_HOLD 50,000 on AUC-HOLD-1 -> balance=950,000, hold=150,000, available=800,000
        WalletEscrowResponse settle = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyerA)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("50000.00"))
                .referenceId("AUC-HOLD-1")
                .referenceType("AUCTION_DEPOSIT_SETTLE")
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
                        .referenceId("CONC-RS-HOLD")
                        .referenceType("AUCTION_DEPOSIT_RELEASE")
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
                        .referenceId("CONC-RS-HOLD")
                        .referenceType("AUCTION_DEPOSIT_SETTLE")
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

    // -------------------------------------------------------------------------
    // Gate A — Per-Business-Reference Hold Ownership (10M balance, 3M Hold A, 4M Hold B)
    // -------------------------------------------------------------------------

    @Test
    void perReferenceHoldOwnershipPreventsConsumingAnotherObligationsHold() {
        UUID buyer = createSyntheticUser("buyer-gate-a-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        seedWallet(buyer, "BUYER", new BigDecimal("10000000.00"), BigDecimal.ZERO);

        // Hold A = 3,000,000 VND
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("3000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());

        // Hold B = 4,000,000 VND (aggregate hold = 7,000,000, available = 3,000,000)
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("4000000.00"))
                .referenceId("AUC-HOLD-B")
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());

        // Attempt RELEASE_HOLD 5,000,000 against Hold A (only 3M held on A) -> MUST REJECT
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("5000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // Attempt SETTLE_HOLD 5,000,000 against Hold A -> MUST REJECT
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("5000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_SETTLE")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // Attempt SETTLE_AND_DEBIT_BUYER with settleHoldAmount=5,000,000 against Hold A -> MUST REJECT
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("6000000.00"))
                .settleHoldAmount(new BigDecimal("5000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("ORDER_PAYMENT")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // Attempt RELEASE_HOLD 1,000,000 against unrelated Hold C -> MUST REJECT
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("1000000.00"))
                .referenceId("AUC-HOLD-C")
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // Verify zero mutation after all 4 rejected attempts
        WalletJpaEntity midWallet = walletRepository.findByUserIdAndType(buyer, "BUYER").orElseThrow();
        assertThat(midWallet.getBalance()).isEqualByComparingTo("10000000.00");
        assertThat(midWallet.getHoldBalance()).isEqualByComparingTo("7000000.00");

        // Valid partial release 1M + settle 2M on Hold A -> exhausts Hold A (3M), leaves Hold B (4M) intact
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("1000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build());
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("2000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_SETTLE")
                .build());

        // Duplicate settlement across DIFFERENT referenceType on exhausted Hold A -> MUST REJECT (cannot steal Hold B!)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("1000000.00"))
                .referenceId("AUC-HOLD-A")
                .referenceType("AUCTION_DEPOSIT_FORFEIT_SETTLE")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        WalletJpaEntity finalWallet = walletRepository.findByUserIdAndType(buyer, "BUYER").orElseThrow();
        assertThat(finalWallet.getBalance()).isEqualByComparingTo("8000000.00");
        assertThat(finalWallet.getHoldBalance()).isEqualByComparingTo("4000000.00");
        reconcileWalletLedger(buyer, "BUYER", new BigDecimal("10000000.00"), BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Gate C — Cumulative Refund Limit & Cross-Wallet Money Conservation
    // -------------------------------------------------------------------------

    @Test
    void cumulativeRefundCapAndCrossWalletConservationEnforced() {
        UUID buyer = createSyntheticUser("buyer-gate-c-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        UUID seller = createSyntheticUser("seller-gate-c-" + UUID.randomUUID() + "@nexus.test", "SELLER");
        seedWallet(buyer, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
        seedWallet(seller, "SELLER", BigDecimal.ZERO, BigDecimal.ZERO);

        // Buyer pays 800,000, Seller receives 800,000 -> cross-wallet sum conserved (1,000,000)
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("800000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("ORDER_PAYMENT")
                .build());
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(seller)
                .operation("CREDIT_SELLER")
                .amount(new BigDecimal("800000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("ESCROW_RELEASE")
                .build());
        // Duplicate seller credit -> idempotent replay (no double credit)
        WalletEscrowResponse dupSellerCredit = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(seller)
                .operation("CREDIT_SELLER")
                .amount(new BigDecimal("800000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("ESCROW_RELEASE")
                .build());
        assertThat(dupSellerCredit.idempotentReplay()).isTrue();

        BigDecimal buyerBalAfterPay = walletRepository.findByUserIdAndType(buyer, "BUYER").orElseThrow().getBalance();
        BigDecimal sellerBalAfterPay = walletRepository.findByUserIdAndType(seller, "SELLER").orElseThrow().getBalance();
        assertThat(buyerBalAfterPay.add(sellerBalAfterPay)).isEqualByComparingTo("1000000.00");

        // Over-refund attempt 900,000 (> 800k paid) using real caller referenceType "REFUND" -> MUST REJECT
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("REFUND_BUYER")
                .amount(new BigDecimal("900000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("REFUND")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INVALID_AMOUNT);

        // Exact authorized refund 800,000 using real caller referenceType "REFUND" succeeds
        WalletEscrowResponse fullRefund = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("REFUND_BUYER")
                .amount(new BigDecimal("800000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("REFUND")
                .build());
        assertThat(fullRefund.idempotentReplay()).isFalse();

        // Duplicate refund replay -> idempotentReplay=true, no double refund
        WalletEscrowResponse dupRefund = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("REFUND_BUYER")
                .amount(new BigDecimal("800000.00"))
                .referenceId("ORD-CONS-1")
                .referenceType("REFUND")
                .build());
        assertThat(dupRefund.idempotentReplay()).isTrue();

        reconcileWalletLedger(buyer, "BUYER", new BigDecimal("1000000.00"), BigDecimal.ZERO);
        reconcileWalletLedger(seller, "SELLER", BigDecimal.ZERO, BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Cross-Reference Settlement Verification (Auction Hold -> Commerce Order)
    // -------------------------------------------------------------------------

    @Test
    void crossReferenceAuctionOrderSettlementEnforcesExplicitHoldObligationLinkage() {
        UUID buyer = createSyntheticUser("buyer-xref-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        seedWallet(buyer, "BUYER", new BigDecimal("12000000.00"), BigDecimal.ZERO);

        UUID auctionA = UUID.randomUUID();
        UUID depositA = UUID.randomUUID();
        UUID auctionB = UUID.randomUUID();
        UUID depositB = UUID.randomUUID();
        UUID unrelatedAuctionC = UUID.randomUUID();

        // 1. Auction Service places two independent deposits using real format "<auctionId>:<depositId>"
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("3000000.00"))
                .referenceId(auctionA + ":" + depositA)
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("4000000.00"))
                .referenceId(auctionB + ":" + depositB)
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());
        // State: balance=12M, hold=7M (3M A + 4M B), available=5M

        // 2. Cross-reference settlement for Auction A exceeding Auction A's 3M deposit -> MUST REJECT (cannot steal Auction B)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("6000000.00"))
                .settleHoldAmount(new BigDecimal("5000000.00"))
                .referenceId("ORD-AUC-OVER-A")
                .holdReferenceId(auctionA.toString())
                .referenceType("ORDER_PAYMENT")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // 3. Cross-reference settlement targeting nonexistent Auction C -> MUST REJECT (cannot steal Auction A or B)
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("4000000.00"))
                .settleHoldAmount(new BigDecimal("2000000.00"))
                .referenceId("ORD-AUC-WRONG-C")
                .holdReferenceId(unrelatedAuctionC.toString())
                .referenceType("ORDER_PAYMENT")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // 4. Insufficient additional available balance (total 9M = 3M hold A + 6M extra, but available is only 5M) -> full rollback
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("9000000.00"))
                .settleHoldAmount(new BigDecimal("3000000.00"))
                .referenceId("ORD-AUC-INSUFF-AVAIL")
                .holdReferenceId(auctionA.toString())
                .referenceType("ORDER_PAYMENT")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // 5. Legitimate auction order settles Auction A's 3M deposit + 4M extra = 7M total
        WalletEscrowResponse settledOrder = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("7000000.00"))
                .settleHoldAmount(new BigDecimal("3000000.00"))
                .referenceId("ORD-AUC-A-001")
                .holdReferenceId(auctionA.toString())
                .referenceType("ORDER_PAYMENT")
                .build());
        assertThat(settledOrder.balanceAfter()).isEqualByComparingTo("5000000.00");
        assertThat(settledOrder.holdBalance()).isEqualByComparingTo("4000000.00"); // Auction B's 4M hold untouched!
        assertThat(settledOrder.availableBalance()).isEqualByComparingTo("1000000.00");

        // 6. Retry of same order payment -> safe idempotent replay
        WalletEscrowResponse retryOrder = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("7000000.00"))
                .settleHoldAmount(new BigDecimal("3000000.00"))
                .referenceId("ORD-AUC-A-001")
                .holdReferenceId(auctionA.toString())
                .referenceType("ORDER_PAYMENT")
                .build());
        assertThat(retryOrder.idempotentReplay()).isTrue();

        // 7. A SECOND different order attempting to consume Auction A's already-settled deposit -> MUST REJECT!
        assertThatThrownBy(() -> walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("3000000.00"))
                .settleHoldAmount(new BigDecimal("3000000.00"))
                .referenceId("ORD-AUC-A-002-DUP")
                .holdReferenceId(auctionA.toString())
                .referenceType("ORDER_PAYMENT")
                .build()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        // 8. Auction B's 4M hold remains completely intact and releasable
        WalletEscrowResponse releaseB = walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("4000000.00"))
                .referenceId(auctionB + ":" + depositB)
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build());
        assertThat(releaseB.holdBalance()).isEqualByComparingTo("0.00");
        assertThat(releaseB.availableBalance()).isEqualByComparingTo("5000000.00");

        reconcileWalletLedger(buyer, "BUYER", new BigDecimal("12000000.00"), BigDecimal.ZERO);
    }

    // -------------------------------------------------------------------------
    // Group E — Admin Analytics P2 Repository Compatibility on Real PostgreSQL 16
    // -------------------------------------------------------------------------

    @Test
    void analyticsPaidOrderAndAuctionOrderCountsRespectSemanticsAndCrossReferenceSettlement() {
        UUID buyer1 = createSyntheticUser("analytics-buyer-1-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        UUID buyer2 = createSyntheticUser("analytics-buyer-2-" + UUID.randomUUID() + "@nexus.test", "BUYER");
        UUID seller1 = createSyntheticUser("analytics-seller-1-" + UUID.randomUUID() + "@nexus.test", "SELLER");
        seedWallet(buyer1, "BUYER", new BigDecimal("10000000.00"), BigDecimal.ZERO);
        seedWallet(buyer2, "BUYER", new BigDecimal("5000000.00"), BigDecimal.ZERO);
        seedWallet(seller1, "SELLER", BigDecimal.ZERO, BigDecimal.ZERO);

        UUID auctionId = UUID.randomUUID();
        UUID depositId = UUID.randomUUID();

        // 1. Non-order HOLD_BUYER & partial RELEASE_HOLD must NOT count as paid orders
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer1)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("1000000.00"))
                .referenceId(auctionId + ":" + depositId)
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .build());
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer1)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("200000.00"))
                .referenceId(auctionId + ":" + depositId)
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build());
        assertThat(transactionRepository.countDistinctPaidOrdersByUserId(buyer1)).isZero();
        assertThat(transactionRepository.countDistinctPaidAuctionOrdersByUserId(buyer1)).isZero();

        // 2. Cross-reference SETTLE_AND_DEBIT_BUYER (ORD-AUC-*) with explicit holdReferenceId
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer1)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("2000000.00"))
                .settleHoldAmount(new BigDecimal("800000.00"))
                .referenceId("ORD-AUC-STATS-001")
                .holdReferenceId(auctionId.toString())
                .referenceType("ORDER_PAYMENT")
                .build());

        // 3. Standard non-auction DEBIT_BUYER order
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer1)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("500000.00"))
                .referenceId("ORD-STD-STATS-002")
                .referenceType("ORDER_PAYMENT")
                .build());

        // 4. Seller credit and buyer refund must NOT inflate buyer paid-order counts
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(seller1)
                .operation("CREDIT_SELLER")
                .amount(new BigDecimal("2000000.00"))
                .referenceId("ORD-AUC-STATS-001")
                .referenceType("ORDER_PAYOUT")
                .build());
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer1)
                .operation("REFUND_BUYER")
                .amount(new BigDecimal("100000.00"))
                .referenceId("ORD-STD-STATS-002")
                .referenceType("REFUND")
                .build());

        // 5. Multiple ledger entries for same paid auction order + PENDING/FAILED rows must NOT inflate counts
        WalletJpaEntity buyer1Wallet = walletRepository.findByUserIdAndType(buyer1, "BUYER").orElseThrow();
        jdbcTemplate.update("""
                INSERT INTO user_svc.wallet_transactions
                    (id, wallet_id, amount, direction, balance_before, balance_after,
                     reference_id, reference_type, status, description, created_at)
                VALUES
                    (?, ?, 100000.00, 'DEBIT', 7600000.00, 7500000.00, 'ORD-AUC-STATS-001', 'AUCTION_SETTLEMENT', 'COMPLETED', 'duplicate ref row', NOW()),
                    (?, ?, 100000.00, 'DEBIT', 7500000.00, 7500000.00, 'ORD-AUC-PENDING-003', 'ORDER_PAYMENT', 'PENDING', 'pending row', NOW()),
                    (?, ?, 100000.00, 'DEBIT', 7500000.00, 7500000.00, 'ORD-STD-FAILED-004', 'ORDER_PAYMENT', 'FAILED', 'failed row', NOW())
                """, UUID.randomUUID(), buyer1Wallet.getId(), UUID.randomUUID(), buyer1Wallet.getId(), UUID.randomUUID(), buyer1Wallet.getId());

        // 6. Another user's paid auction order must remain isolated
        walletService.processEscrowOperation(WalletEscrowRequest.builder()
                .userId(buyer2)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("750000.00"))
                .referenceId("ORD-AUC-OTHER-999")
                .referenceType("ORDER_PAYMENT")
                .build());

        assertThat(transactionRepository.countDistinctPaidOrdersByUserId(buyer1)).isEqualTo(2L);
        assertThat(transactionRepository.countDistinctPaidAuctionOrdersByUserId(buyer1)).isEqualTo(1L);
        assertThat(transactionRepository.countDistinctPaidOrdersByUserId(buyer2)).isEqualTo(1L);
        assertThat(transactionRepository.countDistinctPaidAuctionOrdersByUserId(buyer2)).isEqualTo(1L);
        assertThat(transactionRepository.countDistinctPaidOrdersByUserId(seller1)).isZero();
        assertThat(transactionRepository.countDistinctPaidAuctionOrdersByUserId(seller1)).isZero();

        // 7. Verify WalletServiceImpl reconciled buyer1's persisted total_tx and auctions_won
        Integer totalTx = jdbcTemplate.queryForObject(
                "SELECT total_tx FROM user_svc.users WHERE id = ?", Integer.class, buyer1);
        Integer auctionsWon = jdbcTemplate.queryForObject(
                "SELECT auctions_won FROM user_svc.users WHERE id = ?", Integer.class, buyer1);
        assertThat(totalTx).isGreaterThanOrEqualTo(2);
        assertThat(auctionsWon).isGreaterThanOrEqualTo(1);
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

package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.event.WithdrawOtpRequested;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayCryptoUtils;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayProperties;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WalletServiceTest {

    @Mock
    private WalletJpaRepository walletRepository;

    @Mock
    private WalletTopupPaymentJpaRepository topupPaymentRepository;

    @Mock
    private WalletTransactionJpaRepository transactionRepository;

    @Mock
    private PayoutRequestJpaRepository payoutRequestRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private VnPayProperties vnPayProperties;

    @Mock
    private StringRedisTemplate redisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    @Mock
    private DomainEventPublisher eventPublisher;

    @InjectMocks
    private WalletServiceImpl walletService;

    private UUID userId;
    private UUID walletId;
    private WalletJpaEntity sampleWallet;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        walletId = UUID.randomUUID();

        sampleWallet = WalletJpaEntity.builder()
                .id(walletId)
                .userId(userId)
                .type("BUYER")
                .currency("VND")
                .balance(new BigDecimal("100000.00"))
                .holdBalance(BigDecimal.ZERO)
                .status("ACTIVE")
                .build();
    }

    @Test
    @DisplayName("Initiate top-up: creates pending payment record and generates valid VNPay payment URL")
    void initiateTopUp_success() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(vnPayProperties.getVersion()).thenReturn("2.1.0");
        when(vnPayProperties.getCommand()).thenReturn("pay");
        when(vnPayProperties.getTmnCode()).thenReturn("BJH2AY8O");
        when(vnPayProperties.getCurrCode()).thenReturn("VND");
        when(vnPayProperties.getWalletReturnUrl()).thenReturn("http://localhost:8081/api/v1/wallets/top-up/vnpay-return");
        when(vnPayProperties.getHashSecret()).thenReturn("SECRET_KEY");
        when(vnPayProperties.getPayUrl()).thenReturn("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");

        TopUpRequest request = new TopUpRequest(new BigDecimal("50000.00"), "BUYER", "NCB");

        TopUpInitiateResponse response = walletService.initiateTopUp(userId, request, "127.0.0.1");

        assertThat(response).isNotNull();
        assertThat(response.paymentUrl()).contains("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        assertThat(response.paymentUrl()).contains("vnp_SecureHash=");
        assertThat(response.txnRef()).startsWith("TOPUP_");
        assertThat(response.amount()).isEqualByComparingTo("50000.00");

        verify(topupPaymentRepository).save(any(WalletTopupPaymentJpaEntity.class));
    }

    @Test
    @DisplayName("Process VNPay IPN: valid signature and success code credits wallet balance and saves transaction")
    void processVnpayIpn_success() {
        String hashSecret = "SECRET_KEY";
        when(vnPayProperties.getHashSecret()).thenReturn(hashSecret);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.setIfAbsent(any(), any(), any(Duration.class))).thenReturn(true);

        String txnRef = "TOPUP_123456";
        WalletTopupPaymentJpaEntity payment = WalletTopupPaymentJpaEntity.builder()
                .id(UUID.randomUUID())
                .walletId(walletId)
                .userId(userId)
                .txnRef(txnRef)
                .amount(new BigDecimal("50000.00"))
                .provider("VNPAY")
                .status("PENDING")
                .build();
        when(topupPaymentRepository.findByTxnRef(txnRef)).thenReturn(Optional.of(payment));
        when(walletRepository.findById(walletId)).thenReturn(Optional.of(sampleWallet));

        Map<String, String> params = new HashMap<>();
        params.put("vnp_TxnRef", txnRef);
        params.put("vnp_Amount", "5000000"); // 50000.00 * 100
        params.put("vnp_ResponseCode", "00");
        params.put("vnp_TransactionNo", "14000123");
        params.put("vnp_BankCode", "NCB");

        String hashData = VnPayCryptoUtils.buildHashData(params);
        String secureHash = VnPayCryptoUtils.hmacSha512(hashSecret, hashData);
        params.put("vnp_SecureHash", secureHash);

        VnPayIpnResponse ipnResponse = walletService.processVnpayIpn(params);

        assertThat(ipnResponse.getRspCode()).isEqualTo("00");
        assertThat(sampleWallet.getBalance()).isEqualByComparingTo("150000.00"); // 100k + 50k
        assertThat(payment.getStatus()).isEqualTo("COMPLETED");

        verify(walletRepository).save(sampleWallet);
        verify(transactionRepository).save(any(WalletTransactionJpaEntity.class));
        verify(eventPublisher).publish(eq("WALLET"), eq(walletId.toString()), eq("user.wallet_topup_completed.v1"), any());
    }

    @Test
    @DisplayName("Request withdrawal: throws insufficient balance if requested amount exceeds available funds")
    void requestWithdrawal_insufficientBalance_throwsException() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));

        WithdrawRequest request = new WithdrawRequest(
                "BUYER",
                new BigDecimal("200000.00"), // balance is only 100,000
                "VCB",
                "123456789",
                "NGUYEN VAN A"
        );

        assertThatThrownBy(() -> walletService.requestWithdrawal(userId, request))
                .isInstanceOf(BusinessException.class)
                .matches(e -> ((BusinessException) e).getErrorCode() == UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE);

        verify(payoutRequestRepository, never()).save(any());
    }

    @Test
    @DisplayName("Request withdrawal: places hold on requested funds and creates pending payout request")
    void requestWithdrawal_success_placesHold() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));

        PayoutRequestJpaEntity savedPayout = PayoutRequestJpaEntity.builder()
                .id(UUID.randomUUID())
                .walletId(walletId)
                .userId(userId)
                .walletType("BUYER")
                .amount(new BigDecimal("60000.00"))
                .fee(BigDecimal.ZERO)
                .netAmount(new BigDecimal("60000.00"))
                .bankCode("VCB")
                .bankAccountNumber("123456789")
                .bankAccountHolder("NGUYEN VAN A")
                .status("PENDING")
                .build();
        when(payoutRequestRepository.save(any(PayoutRequestJpaEntity.class))).thenReturn(savedPayout);

        WithdrawRequest request = new WithdrawRequest(
                "BUYER",
                new BigDecimal("60000.00"),
                "VCB",
                "123456789",
                "NGUYEN VAN A"
        );

        PayoutResponse response = walletService.requestWithdrawal(userId, request);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo("PENDING");
        assertThat(sampleWallet.getHoldBalance()).isEqualByComparingTo("60000.00");

        verify(walletRepository).save(sampleWallet);
        verify(payoutRequestRepository).save(any(PayoutRequestJpaEntity.class));
    }

    @Test
    @DisplayName("Process escrow: DEBIT_BUYER deducts balance and publishes outbox event")
    void processEscrowOperation_debitBuyer_success() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "ORD-9001", "ORDER_PAYMENT")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class))).thenAnswer(inv -> {
            WalletTransactionJpaEntity tx = inv.getArgument(0);
            tx.setId(UUID.randomUUID());
            return tx;
        });

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("40000.00"))
                .referenceId("ORD-9001")
                .referenceType("ORDER_PAYMENT")
                .description("Pay order ORD-9001")
                .build();

        WalletEscrowResponse res = walletService.processEscrowOperation(req);

        assertThat(res.idempotentReplay()).isFalse();
        assertThat(res.balanceBefore()).isEqualByComparingTo("100000.00");
        assertThat(res.balanceAfter()).isEqualByComparingTo("60000.00");
        verify(walletRepository).save(sampleWallet);
        verify(eventPublisher).publish(eq("WALLET"), eq(walletId.toString()), eq("user.wallet_escrow_processed.v1"), any());
    }

    @Test
    @DisplayName("Process escrow: returns idempotent replay when referenceId already processed")
    void processEscrowOperation_idempotentReplay() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        WalletTransactionJpaEntity existing = WalletTransactionJpaEntity.builder()
                .id(UUID.randomUUID())
                .walletId(walletId)
                .referenceId("ORD-9001")
                .referenceType("ORDER_PAYMENT")
                .amount(new BigDecimal("40000.00"))
                .balanceBefore(new BigDecimal("100000.00"))
                .balanceAfter(new BigDecimal("60000.00"))
                .direction("DEBIT")
                .status("COMPLETED")
                .build();
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "ORD-9001", "ORDER_PAYMENT")).thenReturn(Optional.of(existing));

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("40000.00"))
                .referenceId("ORD-9001")
                .referenceType("ORDER_PAYMENT")
                .build();

        WalletEscrowResponse res = walletService.processEscrowOperation(req);

        assertThat(res.idempotentReplay()).isTrue();
        assertThat(res.transactionId()).isEqualTo(existing.getId());
        verify(walletRepository, never()).save(any());
        verify(transactionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Escrow SETTLE_AND_DEBIT_BUYER: deducts held deposit and exact remaining balance atomically")
    void processEscrowOperation_settleAndDebitBuyer_exactMatch_succeeds() {
        sampleWallet.setBalance(new BigDecimal("3500000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("300000.00"));

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "ORD-AUC-3500", "ORDER_PAYMENT")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class))).thenAnswer(inv -> {
            WalletTransactionJpaEntity tx = inv.getArgument(0);
            tx.setId(UUID.randomUUID());
            return tx;
        });

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("3500000.00"))
                .settleHoldAmount(new BigDecimal("300000.00"))
                .referenceId("ORD-AUC-3500")
                .referenceType("ORDER_PAYMENT")
                .build();

        WalletEscrowResponse res = walletService.processEscrowOperation(req);

        assertThat(res.balanceBefore()).isEqualByComparingTo("3500000.00");
        assertThat(res.balanceAfter()).isEqualByComparingTo("0.00");
        assertThat(res.holdBalance()).isEqualByComparingTo("0.00");
        assertThat(res.availableBalance()).isEqualByComparingTo("0.00");
        assertThat(res.idempotentReplay()).isFalse();
        verify(walletRepository).save(sampleWallet);
    }

    @Test
    @DisplayName("Escrow SETTLE_AND_DEBIT_BUYER: rejects when available balance cannot cover remaining amount")
    void processEscrowOperation_settleAndDebitBuyer_insufficientAvailable_throws() {
        sampleWallet.setBalance(new BigDecimal("3400000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("300000.00"));

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "ORD-AUC-SHORT", "ORDER_PAYMENT")).thenReturn(Optional.empty());

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("SETTLE_AND_DEBIT_BUYER")
                .amount(new BigDecimal("3500000.00"))
                .settleHoldAmount(new BigDecimal("300000.00"))
                .referenceId("ORD-AUC-SHORT")
                .referenceType("ORDER_PAYMENT")
                .build();

        assertThatThrownBy(() -> walletService.processEscrowOperation(req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE));
        verify(walletRepository, never()).save(any());
        verify(transactionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Request withdrawal OTP: stores Redis session without holding balance and publishes email OTP event")
    void requestWithdrawalOtp_success() {
        sampleWallet.setBalance(new BigDecimal("500000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("100000.00"));
        User user = User.builder()
                .id(userId)
                .email("buyer@example.com")
                .fullName("Nguyen Van A")
                .build();

        String cooldownKey = "withdraw:otp:cooldown:" + userId + ":BUYER";
        String pendingKey = "withdraw:otp:pending:" + userId + ":BUYER";
        String attemptsKey = "withdraw:otp:attempts:" + userId + ":BUYER";

        when(redisTemplate.hasKey(cooldownKey)).thenReturn(false);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        WithdrawRequest req = new WithdrawRequest("BUYER", new BigDecimal("250000.00"), "VCB", "0123456789", "NGUYEN VAN A");
        WithdrawOtpInitiateResponse res = walletService.requestWithdrawalOtp(userId, req);

        assertThat(res.walletType()).isEqualTo("BUYER");
        assertThat(res.maskedEmail()).isEqualTo("bu***@example.com");
        assertThat(res.amount()).isEqualByComparingTo("250000.00");
        assertThat(res.expiresInSeconds()).isEqualTo(300);
        assertThat(res.resendCooldownSeconds()).isEqualTo(60);

        verify(walletRepository, never()).save(any());
        verify(valueOperations).set(eq(pendingKey), any(String.class), eq(Duration.ofMinutes(5)));
        verify(redisTemplate).delete(attemptsKey);
        verify(valueOperations).set(eq(cooldownKey), eq("1"), eq(Duration.ofSeconds(60)));

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publish(eq("USER"), eq(userId.toString()), eq("user.withdraw-otp-requested.v1"), eventCaptor.capture());
        WithdrawOtpRequested event = (WithdrawOtpRequested) eventCaptor.getValue();
        assertThat(event.email()).isEqualTo("buyer@example.com");
        assertThat(event.amount()).isEqualTo("250,000 VND");
        assertThat(event.otpCode()).matches("\\d{6}");
    }

    @Test
    @DisplayName("Request withdrawal OTP: rejects when resend cooldown is active")
    void requestWithdrawalOtp_cooldownActive_throws() {
        String cooldownKey = "withdraw:otp:cooldown:" + userId + ":BUYER";
        when(redisTemplate.hasKey(cooldownKey)).thenReturn(true);

        WithdrawRequest req = new WithdrawRequest("BUYER", new BigDecimal("100000.00"), "VCB", "0123456789", "NGUYEN VAN A");
        assertThatThrownBy(() -> walletService.requestWithdrawalOtp(userId, req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WITHDRAW_OTP_COOLDOWN));

        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Request withdrawal OTP: rejects when available balance after hold is insufficient")
    void requestWithdrawalOtp_insufficientAvailableBalance_throws() {
        sampleWallet.setBalance(new BigDecimal("500000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("450000.00"));
        when(redisTemplate.hasKey("withdraw:otp:cooldown:" + userId + ":BUYER")).thenReturn(false);
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));

        WithdrawRequest req = new WithdrawRequest("BUYER", new BigDecimal("100000.00"), "VCB", "0123456789", "NGUYEN VAN A");
        assertThatThrownBy(() -> walletService.requestWithdrawalOtp(userId, req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WALLET_INSUFFICIENT_BALANCE));
    }

    @Test
    @DisplayName("Verify withdrawal OTP: deducts wallet balance immediately and creates COMPLETED payout & DEBIT tx")
    void verifyWithdrawalOtp_success() {
        sampleWallet.setBalance(new BigDecimal("500000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("50000.00"));
        String pendingKey = "withdraw:otp:pending:" + userId + ":SELLER";
        String pendingJson = """
                {"userId":"%s","walletType":"SELLER","amount":200000.00,"bankCode":"TCB","bankAccountNumber":"99887766","bankAccountHolder":"TRAN THI B","otpCode":"654321"}
                """.formatted(userId);

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(pendingKey)).thenReturn(pendingJson);
        when(userRepository.findById(userId)).thenReturn(Optional.of(User.builder().id(userId).email("seller@example.com").build()));
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.of(sampleWallet));
        when(payoutRequestRepository.save(any(PayoutRequestJpaEntity.class))).thenAnswer(inv -> {
            PayoutRequestJpaEntity entity = inv.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });

        PayoutResponse response = walletService.verifyWithdrawalOtp(userId, new VerifyWithdrawOtpRequest("SELLER", "654321"));

        assertThat(response.status()).isEqualTo("COMPLETED");
        assertThat(response.walletType()).isEqualTo("SELLER");
        assertThat(response.amount()).isEqualByComparingTo("200000.00");
        assertThat(response.providerPayoutRef()).startsWith("WDR-");
        assertThat(response.processedBy()).isEqualTo(userId);
        assertThat(response.note()).isEqualTo("Tự động rút tiền qua xác thực OTP Email");

        assertThat(sampleWallet.getBalance()).isEqualByComparingTo("300000.00");
        assertThat(sampleWallet.getHoldBalance()).isEqualByComparingTo("50000.00");

        ArgumentCaptor<WalletTransactionJpaEntity> txCaptor = ArgumentCaptor.forClass(WalletTransactionJpaEntity.class);
        verify(transactionRepository).save(txCaptor.capture());
        WalletTransactionJpaEntity savedTx = txCaptor.getValue();
        assertThat(savedTx.getReferenceType()).isEqualTo("WITHDRAWAL");
        assertThat(savedTx.getDirection()).isEqualTo("DEBIT");
        assertThat(savedTx.getStatus()).isEqualTo("COMPLETED");
        assertThat(savedTx.getBalanceBefore()).isEqualByComparingTo("500000.00");
        assertThat(savedTx.getBalanceAfter()).isEqualByComparingTo("300000.00");
        assertThat(savedTx.getHoldBalanceBefore()).isEqualByComparingTo("50000.00");
        assertThat(savedTx.getHoldBalanceAfter()).isEqualByComparingTo("50000.00");
        assertThat(savedTx.getAvailableBalanceAfter()).isEqualByComparingTo("250000.00");

        verify(redisTemplate).delete(pendingKey);
        verify(redisTemplate).delete("withdraw:otp:attempts:" + userId + ":SELLER");
        verify(redisTemplate).delete("withdraw:otp:cooldown:" + userId + ":SELLER");
    }

    @Test
    @DisplayName("Verify withdrawal OTP: rejects when pending session is missing or expired")
    void verifyWithdrawalOtp_expiredSession_throws() {
        String pendingKey = "withdraw:otp:pending:" + userId + ":BUYER";
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(pendingKey)).thenReturn(null);

        assertThatThrownBy(() -> walletService.verifyWithdrawalOtp(userId, new VerifyWithdrawOtpRequest("BUYER", "123456")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WITHDRAW_OTP_EXPIRED));
    }

    @Test
    @DisplayName("Verify withdrawal OTP: deletes session and throws max attempts on 5th wrong code")
    void verifyWithdrawalOtp_maxAttempts_throwsAndClearsKeys() {
        String pendingKey = "withdraw:otp:pending:" + userId + ":BUYER";
        String attemptsKey = "withdraw:otp:attempts:" + userId + ":BUYER";
        String cooldownKey = "withdraw:otp:cooldown:" + userId + ":BUYER";
        String pendingJson = """
                {"userId":"%s","walletType":"BUYER","amount":100000.00,"bankCode":"VCB","bankAccountNumber":"12345","bankAccountHolder":"TEST","otpCode":"654321"}
                """.formatted(userId);

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(pendingKey)).thenReturn(pendingJson);
        when(userRepository.findById(userId)).thenReturn(Optional.of(User.builder().id(userId).email("buyer@example.com").build()));
        when(valueOperations.increment(attemptsKey)).thenReturn(5L);

        assertThatThrownBy(() -> walletService.verifyWithdrawalOtp(userId, new VerifyWithdrawOtpRequest("BUYER", "000000")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WITHDRAW_OTP_MAX_ATTEMPTS));

        verify(redisTemplate).delete(pendingKey);
        verify(redisTemplate).delete(attemptsKey);
        verify(redisTemplate).delete(cooldownKey);
        verify(walletRepository, never()).save(any());
    }

    @Test
    @DisplayName("Resend withdrawal OTP: reuses pending amount/bank details and publishes new OTP event")
    void resendWithdrawalOtp_success() {
        sampleWallet.setBalance(new BigDecimal("500000.00"));
        String pendingKey = "withdraw:otp:pending:" + userId + ":BUYER";
        String cooldownKey = "withdraw:otp:cooldown:" + userId + ":BUYER";
        String pendingJson = """
                {"userId":"%s","walletType":"BUYER","amount":150000.00,"bankCode":"MB","bankAccountNumber":"88889999","bankAccountHolder":"LE VAN C","otpCode":"111111"}
                """.formatted(userId);

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(pendingKey)).thenReturn(pendingJson);
        when(redisTemplate.hasKey(cooldownKey)).thenReturn(false);
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(userRepository.findById(userId)).thenReturn(Optional.of(User.builder().id(userId).email("buyer@nexus.test").fullName("Le Van C").build()));

        WithdrawOtpInitiateResponse res = walletService.resendWithdrawalOtp(userId, "BUYER");

        assertThat(res.amount()).isEqualByComparingTo("150000.00");
        assertThat(res.bankCode()).isEqualTo("MB");
        assertThat(res.maskedEmail()).isEqualTo("bu***@nexus.test");
        verify(eventPublisher).publish(eq("USER"), eq(userId.toString()), eq("user.withdraw-otp-requested.v1"), any(WithdrawOtpRequested.class));
    }

    @Test
    @DisplayName("getWalletByType queries repository only once when BUYER wallet already exists")
    void getWalletByType_existingBuyerWallet_executesSingleQuery() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));

        WalletResponse response = walletService.getWalletByType(userId, "BUYER");

        assertThat(response.id()).isEqualTo(walletId);
        assertThat(response.balance()).isEqualByComparingTo("100000.00");
        verify(walletRepository, times(1)).findByUserIdAndType(userId, "BUYER");
        verify(walletRepository, never()).save(any());
    }

    @Test
    @DisplayName("Escrow HOLD_BUYER: preserves balanceAfter and records holdBalanceAfter & availableBalanceAfter snapshot")
    void processEscrowOperation_holdBuyer_recordsHoldAndAvailableBalanceSnapshot() {
        sampleWallet.setBalance(new BigDecimal("100000000.00"));
        sampleWallet.setHoldBalance(BigDecimal.ZERO);

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "AUC-1:DEP-1", "AUCTION_DEPOSIT_HOLD")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class))).thenAnswer(inv -> {
            WalletTransactionJpaEntity tx = inv.getArgument(0);
            tx.setId(UUID.randomUUID());
            return tx;
        });

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("HOLD_BUYER")
                .amount(new BigDecimal("2800000.00"))
                .referenceId("AUC-1:DEP-1")
                .referenceType("AUCTION_DEPOSIT_HOLD")
                .description("Đặt cọc tham gia đấu giá #AUC-1")
                .build();

        WalletEscrowResponse res = walletService.processEscrowOperation(req);

        assertThat(res.balanceAfter()).isEqualByComparingTo("100000000.00");
        assertThat(res.holdBalance()).isEqualByComparingTo("2800000.00");
        assertThat(res.availableBalance()).isEqualByComparingTo("97200000.00");

        ArgumentCaptor<WalletTransactionJpaEntity> txCaptor = ArgumentCaptor.forClass(WalletTransactionJpaEntity.class);
        verify(transactionRepository).save(txCaptor.capture());
        WalletTransactionJpaEntity savedTx = txCaptor.getValue();

        assertThat(savedTx.getBalanceBefore()).isEqualByComparingTo("100000000.00");
        assertThat(savedTx.getBalanceAfter()).isEqualByComparingTo("100000000.00");
        assertThat(savedTx.getHoldBalanceBefore()).isEqualByComparingTo("0.00");
        assertThat(savedTx.getHoldBalanceAfter()).isEqualByComparingTo("2800000.00");
        assertThat(savedTx.getAvailableBalanceAfter()).isEqualByComparingTo("97200000.00");

        WalletTransactionResponse dto = WalletTransactionResponse.fromEntity(savedTx);
        assertThat(dto.balanceAfter()).isEqualByComparingTo("100000000.00");
        assertThat(dto.holdBalanceBefore()).isEqualByComparingTo("0.00");
        assertThat(dto.holdBalanceAfter()).isEqualByComparingTo("2800000.00");
        assertThat(dto.availableBalanceAfter()).isEqualByComparingTo("97200000.00");
    }

    @Test
    @DisplayName("Escrow RELEASE_HOLD: restores availableBalanceAfter and clears holdBalanceAfter")
    void processEscrowOperation_releaseHold_restoresAvailableBalanceSnapshot() {
        sampleWallet.setBalance(new BigDecimal("100000000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("2800000.00"));

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "AUC-1:DEP-1", "AUCTION_DEPOSIT_RELEASE")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class))).thenAnswer(inv -> {
            WalletTransactionJpaEntity tx = inv.getArgument(0);
            tx.setId(UUID.randomUUID());
            return tx;
        });

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("RELEASE_HOLD")
                .amount(new BigDecimal("2800000.00"))
                .referenceId("AUC-1:DEP-1")
                .referenceType("AUCTION_DEPOSIT_RELEASE")
                .build();

        walletService.processEscrowOperation(req);

        ArgumentCaptor<WalletTransactionJpaEntity> txCaptor = ArgumentCaptor.forClass(WalletTransactionJpaEntity.class);
        verify(transactionRepository).save(txCaptor.capture());
        WalletTransactionJpaEntity savedTx = txCaptor.getValue();

        assertThat(savedTx.getBalanceAfter()).isEqualByComparingTo("100000000.00");
        assertThat(savedTx.getHoldBalanceBefore()).isEqualByComparingTo("2800000.00");
        assertThat(savedTx.getHoldBalanceAfter()).isEqualByComparingTo("0.00");
        assertThat(savedTx.getAvailableBalanceAfter()).isEqualByComparingTo("100000000.00");
    }

    @Test
    @DisplayName("Escrow SETTLE_HOLD: deducts balanceAfter and holdBalanceAfter consistently")
    void processEscrowOperation_settleHold_deductsBalanceAndHoldSnapshot() {
        sampleWallet.setBalance(new BigDecimal("100000000.00"));
        sampleWallet.setHoldBalance(new BigDecimal("2800000.00"));

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "AUC-1:DEP-1", "AUCTION_DEPOSIT_SETTLE")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class))).thenAnswer(inv -> {
            WalletTransactionJpaEntity tx = inv.getArgument(0);
            tx.setId(UUID.randomUUID());
            return tx;
        });

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("SETTLE_HOLD")
                .amount(new BigDecimal("2800000.00"))
                .referenceId("AUC-1:DEP-1")
                .referenceType("AUCTION_DEPOSIT_SETTLE")
                .build();

        walletService.processEscrowOperation(req);

        ArgumentCaptor<WalletTransactionJpaEntity> txCaptor = ArgumentCaptor.forClass(WalletTransactionJpaEntity.class);
        verify(transactionRepository).save(txCaptor.capture());
        WalletTransactionJpaEntity savedTx = txCaptor.getValue();

        assertThat(savedTx.getBalanceAfter()).isEqualByComparingTo("97200000.00");
        assertThat(savedTx.getHoldBalanceBefore()).isEqualByComparingTo("2800000.00");
        assertThat(savedTx.getHoldBalanceAfter()).isEqualByComparingTo("0.00");
        assertThat(savedTx.getAvailableBalanceAfter()).isEqualByComparingTo("97200000.00");
    }

    @Test
    @DisplayName("Get wallet transactions: falls back availableBalanceAfter to balanceAfter for legacy rows without hold snapshots")
    void getWalletTransactions_legacyRecordWithoutHoldColumns_fallsBackToBalanceAfter() {
        WalletTransactionJpaEntity legacyTx = WalletTransactionJpaEntity.builder()
                .id(UUID.randomUUID())
                .walletId(walletId)
                .referenceId("TOPUP-OLD")
                .referenceType("TOP_UP")
                .amount(new BigDecimal("500000.00"))
                .balanceBefore(new BigDecimal("1000000.00"))
                .balanceAfter(new BigDecimal("1500000.00"))
                .direction("CREDIT")
                .status("COMPLETED")
                .build();

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findByWalletIdOrderByCreatedAtDesc(eq(walletId), any()))
                .thenReturn(new PageImpl<>(List.of(legacyTx), PageRequest.of(0, 20), 1));

        Page<WalletTransactionResponse> page = walletService.getWalletTransactions(userId, "BUYER", PageRequest.of(0, 20));

        assertThat(page.getContent()).hasSize(1);
        WalletTransactionResponse txDto = page.getContent().get(0);
        assertThat(txDto.balanceAfter()).isEqualByComparingTo("1500000.00");
        assertThat(txDto.holdBalanceAfter()).isNull();
        assertThat(txDto.availableBalanceAfter()).isEqualByComparingTo("1500000.00");
    }

    @Test
    @DisplayName("Get SELLER wallet: lazy-initializes zero-balance SELLER wallet for approved SELLER missing wallet row")
    void getWalletByType_sellerWithoutWallet_lazyInitializesZeroBalanceWallet() {
        WalletJpaEntity createdSellerWallet = WalletJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type("SELLER")
                .currency("VND")
                .balance(BigDecimal.ZERO)
                .holdBalance(BigDecimal.ZERO)
                .status("ACTIVE")
                .build();

        when(walletRepository.findByUserIdAndType(userId, "SELLER"))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(createdSellerWallet));
        when(userRepository.findById(userId))
                .thenReturn(Optional.of(User.builder().id(userId).role("SELLER").build()));
        when(walletRepository.save(any(WalletJpaEntity.class))).thenReturn(createdSellerWallet);

        WalletResponse response = walletService.getWalletByType(userId, "SELLER");

        assertThat(response.type()).isEqualTo("SELLER");
        assertThat(response.balance()).isEqualByComparingTo("0.00");
        assertThat(response.holdBalance()).isEqualByComparingTo("0.00");
        assertThat(response.availableBalance()).isEqualByComparingTo("0.00");
        assertThat(response.status()).isEqualTo("ACTIVE");

        ArgumentCaptor<WalletJpaEntity> captor = ArgumentCaptor.forClass(WalletJpaEntity.class);
        verify(walletRepository).save(captor.capture());
        assertThat(captor.getValue().getType()).isEqualTo("SELLER");
        assertThat(captor.getValue().getUserId()).isEqualTo(userId);
    }

    @Test
    @DisplayName("Get SELLER wallet: rejects regular BUYER without creating SELLER wallet")
    void getWalletByType_buyerRequestingSellerWallet_throwsWalletNotFound() {
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());
        when(userRepository.findById(userId))
                .thenReturn(Optional.of(User.builder().id(userId).role("BUYER").build()));

        assertThatThrownBy(() -> walletService.getWalletByType(userId, "SELLER"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WALLET_NOT_FOUND));

        verify(walletRepository, never()).save(any());
    }

    @Test
    @DisplayName("getWalletByType auto-creates BUYER wallet when absent without redundant query")
    void getWalletByType_missingBuyerWallet_createsOnce() {
        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.empty());
        when(walletRepository.save(any(WalletJpaEntity.class))).thenAnswer(inv -> {
            WalletJpaEntity w = inv.getArgument(0);
            w.setId(walletId);
            return w;
        });

        WalletResponse response = walletService.getWalletByType(userId, "BUYER");

        assertThat(response.id()).isEqualTo(walletId);
        assertThat(response.type()).isEqualTo("BUYER");
        assertThat(response.balance()).isEqualByComparingTo("0");
        verify(walletRepository, times(1)).findByUserIdAndType(userId, "BUYER");
        verify(walletRepository, times(1)).save(any(WalletJpaEntity.class));
    }

    @Test
    @DisplayName("Get SELLER wallet transactions: returns empty page instead of 404 when SELLER wallet is not yet initialized")
    void getWalletTransactions_sellerWithoutWallet_returnsEmptyPage() {
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());
        when(userRepository.findById(userId))
                .thenReturn(Optional.of(User.builder().id(userId).role("SELLER").build()));

        Page<WalletTransactionResponse> page = walletService.getWalletTransactions(userId, "SELLER", PageRequest.of(0, 50));

        assertThat(page.getContent()).isEmpty();
        assertThat(page.getTotalElements()).isZero();
        verify(transactionRepository, never()).findByWalletIdOrderByCreatedAtDesc(any(), any());
    }

    @Test
    @DisplayName("Get SELLER wallet transactions: throws 404 when regular BUYER queries SELLER transactions")
    void getWalletTransactions_buyerRequestingSellerTransactions_throwsWalletNotFound() {
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());
        when(userRepository.findById(userId))
                .thenReturn(Optional.of(User.builder().id(userId).role("BUYER").build()));

        assertThatThrownBy(() -> walletService.getWalletTransactions(userId, "SELLER", PageRequest.of(0, 50)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_WALLET_NOT_FOUND));
    }

    @Test
    @DisplayName("Get my wallets: ensures both BUYER and SELLER wallets exist for SELLER user")
    void getMyWallets_sellerUser_autoInitializesMissingSellerWallet() {
        WalletJpaEntity sellerWallet = WalletJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type("SELLER")
                .currency("VND")
                .balance(BigDecimal.ZERO)
                .holdBalance(BigDecimal.ZERO)
                .status("ACTIVE")
                .build();

        when(walletRepository.findAllByUserId(userId)).thenReturn(List.of(sampleWallet));
        when(userRepository.findById(userId))
                .thenReturn(Optional.of(User.builder().id(userId).role("SELLER").build()));
        when(walletRepository.save(any(WalletJpaEntity.class))).thenReturn(sellerWallet);

        List<WalletResponse> wallets = walletService.getMyWallets(userId);

        assertThat(wallets).hasSize(2);
        assertThat(wallets).extracting(WalletResponse::type).containsExactlyInAnyOrder("BUYER", "SELLER");
        verify(walletRepository).save(argThat(w -> "SELLER".equals(w.getType()) && userId.equals(w.getUserId())));
    }

    @Test
    @DisplayName("processEscrowOperation updates user totalTx and auctionsWon for paid ORD-AUC order")
    void processEscrowOperation_paidAuctionOrder_updatesUserWinStats() {
        UserJpaRepository userJpaRepo = mock(UserJpaRepository.class);
        org.springframework.test.util.ReflectionTestUtils.setField(walletService, "userJpaRepository", userJpaRepo);

        sampleWallet.setBalance(new BigDecimal("5000000"));
        sampleWallet.setHoldBalance(BigDecimal.ZERO);

        UserJpaEntity buyer = UserJpaEntity.builder()
                .id(userId)
                .fullName("Test Buyer")
                .email("buyer@example.test")
                .role("BUYER")
                .status("ACTIVE")
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .build();

        when(walletRepository.findByUserIdAndType(userId, "BUYER")).thenReturn(Optional.of(sampleWallet));
        when(transactionRepository.findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
                walletId, "ORD-AUC-1001", "ORDER_PAYMENT")).thenReturn(Optional.empty());
        when(transactionRepository.save(any(WalletTransactionJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(userJpaRepo.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyer));
        when(transactionRepository.countDistinctPaidOrdersByUserId(userId)).thenReturn(1L);
        when(transactionRepository.countDistinctPaidAuctionOrdersByUserId(userId)).thenReturn(1L);

        WalletEscrowRequest req = WalletEscrowRequest.builder()
                .userId(userId)
                .operation("DEBIT_BUYER")
                .amount(new BigDecimal("1000000"))
                .referenceId("ORD-AUC-1001")
                .referenceType("ORDER_PAYMENT")
                .build();

        WalletEscrowResponse resp = walletService.processEscrowOperation(req);

        assertThat(resp.idempotentReplay()).isFalse();
        verify(userJpaRepo).save(argThat(u -> u.getTotalTx() == 1 && u.getAuctionsWon() == 1));
    }
}


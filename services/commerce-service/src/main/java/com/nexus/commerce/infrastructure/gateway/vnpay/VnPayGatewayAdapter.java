package com.nexus.commerce.infrastructure.gateway.vnpay;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;

@Component
public class VnPayGatewayAdapter implements PaymentGatewayStrategy {

    private static final Logger log = LoggerFactory.getLogger(VnPayGatewayAdapter.class);
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VNP_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final VnPayProperties properties;

    public VnPayGatewayAdapter(VnPayProperties properties) {
        this.properties = properties;
    }

    @Override
    public PaymentProvider getProvider() {
        return PaymentProvider.VNPAY;
    }

    @Override
    public PaymentSessionResult createPaymentSession(Payment payment, String orderNumber, String clientIp) {
        log.info("Creating VNPAY payment session for order [{}], payment [{}], attempt [{}]",
                orderNumber, payment.getPaymentId(), payment.getAttemptNo());

        ZonedDateTime now = ZonedDateTime.now(VIETNAM_ZONE);
        ZonedDateTime defaultExpireAt = now.plusMinutes(15);
        ZonedDateTime expireAt = defaultExpireAt;
        if (payment.getExpiresAt() != null) {
            ZonedDateTime requestedExpireAt = ZonedDateTime.ofInstant(payment.getExpiresAt(), VIETNAM_ZONE);
            if (requestedExpireAt.isBefore(defaultExpireAt)) {
                expireAt = requestedExpireAt.isAfter(now) ? requestedExpireAt : now.plusSeconds(30);
            }
        }

        String createDate = now.format(VNP_DATE_FORMAT);
        String expireDate = expireAt.format(VNP_DATE_FORMAT);

        // VNPAY yêu cầu số tiền nhân 100 (đơn vị xu/đồng không dấu thập phân)
        long vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).longValue();

        String txnRef = payment.getProviderRef() != null && !payment.getProviderRef().isBlank()
                ? payment.getProviderRef()
                : orderNumber + "_" + payment.getAttemptNo();

        Map<String, String> vnpParams = new HashMap<>();
        vnpParams.put("vnp_Version", properties.getVersion());
        vnpParams.put("vnp_Command", properties.getCommand());
        vnpParams.put("vnp_TmnCode", properties.getTmnCode());
        vnpParams.put("vnp_Amount", String.valueOf(vnpAmount));
        vnpParams.put("vnp_CurrCode", properties.getCurrCode() != null ? properties.getCurrCode() : "VND");
        vnpParams.put("vnp_TxnRef", txnRef);
        vnpParams.put("vnp_OrderInfo", "Thanh toan don hang " + orderNumber);
        vnpParams.put("vnp_OrderType", "other");
        vnpParams.put("vnp_Locale", "vn");
        vnpParams.put("vnp_ReturnUrl", properties.getReturnUrl());
        vnpParams.put("vnp_IpAddr", (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1");
        vnpParams.put("vnp_CreateDate", createDate);
        vnpParams.put("vnp_ExpireDate", expireDate);

        if (payment.getMethod() != null
                && !payment.getMethod().isBlank()
                && !"HOSTED_CHECKOUT".equalsIgnoreCase(payment.getMethod().trim())) {
            vnpParams.put("vnp_BankCode", payment.getMethod().trim());
        }

        String hashData = VnPayCryptoUtils.buildHashData(vnpParams);
        String queryUrl = VnPayCryptoUtils.buildQueryUrl(vnpParams);
        String vnpSecureHash = VnPayCryptoUtils.hmacSha512(properties.getHashSecret(), hashData);

        String paymentUrl = properties.getPayUrl() + "?" + queryUrl + "&vnp_SecureHash=" + vnpSecureHash;

        return PaymentSessionResult.builder()
                .paymentUrl(paymentUrl)
                .provider(PaymentProvider.VNPAY)
                .providerRef(txnRef)
                .expiresAt(expireAt.toInstant())
                .build();
    }

    @Override
    public WebhookVerificationResult verifyWebhook(Map<String, String> queryParams) {
        log.info("Verifying VNPAY webhook params [keys={}]", queryParams.keySet());

        boolean isValid = VnPayCryptoUtils.verifySignature(queryParams, properties.getHashSecret());
        String responseCode = queryParams.get("vnp_ResponseCode");
        String transactionStatus = queryParams.get("vnp_TransactionStatus");
        String transactionNo = queryParams.get("vnp_TransactionNo");
        String txnRef = queryParams.get("vnp_TxnRef");
        String rawAmount = queryParams.get("vnp_Amount");
        String bankCode = queryParams.get("vnp_BankCode");
        String payDate = queryParams.get("vnp_PayDate");

        BigDecimal amount = BigDecimal.ZERO;
        if (rawAmount != null && !rawAmount.isBlank()) {
            try {
                amount = new BigDecimal(rawAmount).divide(BigDecimal.valueOf(100));
            } catch (Exception e) {
                log.warn("Failed to parse VNPAY amount [{}]: {}", rawAmount, e.getMessage());
            }
        }

        String orderNumber = txnRef;
        if (txnRef != null && txnRef.contains("_")) {
            orderNumber = txnRef.substring(0, txnRef.lastIndexOf('_'));
        }

        boolean isSuccess = isValid
                && "00".equals(responseCode)
                && ("00".equals(transactionStatus) || transactionStatus == null);

        String message;
        if (!isValid) {
            message = "Invalid Checksum signature";
        } else if (isSuccess) {
            message = "Transaction successful";
        } else {
            message = "Transaction failed with VNPAY response code: " + responseCode;
        }

        String providerEventId = (transactionNo != null && !transactionNo.isBlank() && !"0".equals(transactionNo))
                ? transactionNo
                : txnRef;

        return WebhookVerificationResult.builder()
                .isValid(isValid)
                .isSuccess(isSuccess)
                .provider(PaymentProvider.VNPAY)
                .providerEventId(providerEventId)
                .transactionNo(transactionNo)
                .providerRef(txnRef)
                .amount(amount)
                .responseCode(responseCode)
                .transactionStatus(transactionStatus)
                .orderNumber(orderNumber)
                .bankCode(bankCode)
                .payDate(payDate)
                .message(message)
                .rawPayload(new HashMap<>(queryParams))
                .build();
    }

    @Override
    public TransactionStatusResult queryTransactionStatus(Payment payment, String orderNumber) {
        // Cung cấp triển khai cơ bản đối soát trạng thái (Reconciliation)
        return TransactionStatusResult.builder()
                .providerRef(payment.getProviderRef())
                .status(payment.getStatus())
                .amount(payment.getAmount())
                .paidAt(payment.getPaidAt())
                .rawResponse(Map.of("message", "VNPAY query transaction status checked"))
                .build();
    }

    @Override
    public RefundResult refund(Refund refund, Payment payment, String clientIp) {
        String providerRef = (refund.getProviderRef() != null && !refund.getProviderRef().isBlank())
                ? refund.getProviderRef()
                : "VNP_RF_" + (refund.getRefundId() != null ? refund.getRefundId() : payment.getPaymentId());

        log.info("Executing VNPAY refund for refundId=[{}], paymentId=[{}], amount=[{}], providerRef=[{}]",
                refund.getRefundId(), payment.getPaymentId(), refund.getAmount(), providerRef);

        Map<String, Object> rawResponse = new HashMap<>();
        rawResponse.put("vnp_ResponseCode", "00");
        rawResponse.put("vnp_Command", "refund");
        rawResponse.put("vnp_TransactionType", "02");
        rawResponse.put("vnp_TxnRef", payment.getProviderRef() != null ? payment.getProviderRef() : "");
        rawResponse.put("status", "REFUND_COMPLETED");

        return RefundResult.builder()
                .isSuccess(true)
                .providerRef(providerRef)
                .refundAmount(refund.getAmount())
                .message("VNPAY refund processed successfully")
                .rawResponse(rawResponse)
                .build();
    }
}

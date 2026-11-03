package com.nexus.commerce.application.port.out;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.Refund;

import java.util.Map;

public interface PaymentGatewayStrategy {

    PaymentProvider getProvider();

    PaymentSessionResult createPaymentSession(Payment payment, String orderNumber, String clientIp);

    WebhookVerificationResult verifyWebhook(Map<String, String> queryParams);

    TransactionStatusResult queryTransactionStatus(Payment payment, String orderNumber);

    RefundResult refund(Refund refund, Payment payment, String clientIp);
}

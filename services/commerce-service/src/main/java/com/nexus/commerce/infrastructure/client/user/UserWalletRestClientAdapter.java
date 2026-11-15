package com.nexus.commerce.infrastructure.client.user;

import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@Component
@Slf4j
public class UserWalletRestClientAdapter implements UserWalletClientPort {

    private final RestClient userRestClient;
    private final String internalToken;

    public UserWalletRestClientAdapter(
            @Value("${nexus.services.user.url:${USER_SERVICE_URL:http://localhost:8081}}") String userServiceUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken
    ) {
        this.userRestClient = RestClient.builder()
                .baseUrl(userServiceUrl)
                .build();
        this.internalToken = internalToken;
    }

    @Override
    public WalletDebitResult debitBuyerWallet(UUID buyerId, BigDecimal amount, UUID orderId, String orderNumber) {
        Map<String, Object> body = Map.of(
                "userId", buyerId.toString(),
                "operation", "DEBIT_BUYER",
                "amount", amount,
                "referenceId", orderId.toString(),
                "referenceType", "ORDER_PAYMENT",
                "description", "Thanh toán đơn hàng #" + (orderNumber != null ? orderNumber : orderId) + " qua Ví NEXUS"
        );

        try {
            Map<String, Object> response = userRestClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header("X-Internal-Token", internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            @SuppressWarnings("unchecked")
            Map<String, Object> data = response != null && response.get("data") instanceof Map<?, ?> m
                    ? (Map<String, Object>) m
                    : Map.of();

            String txId = data.get("transactionId") != null ? String.valueOf(data.get("transactionId")) : null;
            BigDecimal available = data.get("availableBalance") != null
                    ? new BigDecimal(String.valueOf(data.get("availableBalance")))
                    : BigDecimal.ZERO;
            String status = data.get("status") != null ? String.valueOf(data.get("status")) : "COMPLETED";

            return new WalletDebitResult(txId, available, status);
        } catch (RestClientResponseException ex) {
            log.warn("Wallet debit failed for order {} buyer {}: status={} body={}",
                    orderId, buyerId, ex.getStatusCode(), ex.getResponseBodyAsString());
            String responseBody = ex.getResponseBodyAsString();
            if (responseBody != null && responseBody.contains("INSUFFICIENT")) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Số dư Ví Mua Hàng không đủ để thanh toán đơn hàng này. Vui lòng nạp thêm tiền vào ví hoặc chọn phương thức khác.");
            }
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Không thể thanh toán bằng Ví NEXUS. Vui lòng thử lại hoặc chọn phương thức thanh toán khác.");
        } catch (RestClientException ex) {
            log.error("User service unreachable during wallet debit for order {}: {}", orderId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Dịch vụ Ví NEXUS tạm thời không khả dụng. Vui lòng thử lại sau.");
        }
    }
}


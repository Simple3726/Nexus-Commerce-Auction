package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.infrastructure.security.InternalTokenAuthenticationFilter;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Internal-authenticated REST client querying commerce-service for authoritative dispute ownership
 * and live active assigned admins. Never caches permissions/assignments and never logs X-Internal-Token.
 */
@Component
public class RestDisputeClientAdapter implements DisputeClientPort {

    private static final Logger log = LoggerFactory.getLogger(RestDisputeClientAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public RestDisputeClientAdapter(
            @Value("${nexus.services.commerce.url:http://localhost:8083}") String commerceServiceUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.chat.client.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.chat.client.read-timeout-ms:3000}") int readTimeoutMs,
            @Autowired(required = false) Environment environment
    ) {
        this.restClient = ChatRestClientFactory.buildRestClient(commerceServiceUrl, connectTimeoutMs, readTimeoutMs);
        this.internalToken = internalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, internalToken);
    }

    RestDisputeClientAdapter(RestClient restClient, String internalToken) {
        this.restClient = restClient;
        this.internalToken = internalToken;
    }

    @Override
    public DisputeSnapshot getDispute(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Mã hồ sơ khiếu nại không được để trống");
        }
        String trimmed = identifier.trim();
        if (trimmed.contains("/") || trimmed.contains("\\") || trimmed.length() > 80) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Mã hồ sơ khiếu nại không hợp lệ");
        }
        if (internalToken == null || internalToken.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE, "Thiếu cấu hình xác thực nội bộ");
        }

        try {
            JsonNode body = restClient.get()
                    .uri("/api/v1/internal/commerce/disputes/{identifier}", trimmed)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(JsonNode.class);

            JsonNode data = ChatRestClientFactory.unwrapDataNode(body, "commerce-service");
            boolean verified = data.has("hasVerifiedParticipantUuids")
                    && data.get("hasVerifiedParticipantUuids").asBoolean(false);
            if (!verified) {
                throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
            }

            UUID disputeId = parseUnresolvedSafeUuid(data, "disputeId", "dispute_id");
            String disputeCode = ChatRestClientFactory.readText(data, "disputeCode", "dispute_code");
            UUID orderId = parseUnresolvedSafeUuidOrNull(data, "orderId", "order_id");
            UUID buyerId = parseUnresolvedSafeUuid(data, "buyerId", "buyer_id");
            UUID sellerId = parseUnresolvedSafeUuid(data, "sellerId", "seller_id");
            String buyerName = ChatRestClientFactory.readText(data, "buyerName", "buyer_name");
            String sellerName = ChatRestClientFactory.readText(data, "sellerName", "seller_name");
            String itemTitle = ChatRestClientFactory.readText(data, "itemTitle", "item_title");
            String reasonTitle = ChatRestClientFactory.readText(data, "reasonTitle", "reason_title");
            String status = ChatRestClientFactory.readText(data, "status");
            List<AssignedAdminSnapshot> activeAssignedAdmins = parseAssignedAdmins(data);
            long assignmentVersion = parseAssignmentVersion(data);

            return new DisputeSnapshot(
                    disputeId,
                    disputeCode,
                    orderId,
                    buyerId,
                    buyerName,
                    sellerId,
                    sellerName,
                    itemTitle,
                    reasonTitle,
                    status != null ? status.toUpperCase() : "OPEN",
                    true,
                    activeAssignedAdmins,
                    assignmentVersion
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            int statusCode = ex.getStatusCode().value();
            if (statusCode == HttpStatus.NOT_FOUND.value()) {
                throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_NOT_FOUND);
            }
            if (statusCode == HttpStatus.UNPROCESSABLE_ENTITY.value()) {
                throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
            }
            if (statusCode == HttpStatus.BAD_REQUEST.value()) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Mã hồ sơ khiếu nại không hợp lệ");
            }
            if (statusCode == HttpStatus.UNAUTHORIZED.value() || statusCode == HttpStatus.FORBIDDEN.value()) {
                log.warn("Internal authentication rejected by commerce-service (HTTP {}) when fetching dispute {}",
                        statusCode, trimmed);
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Không thể xác thực dịch vụ đơn hàng nội bộ");
            }
            log.warn("commerce-service returned HTTP {} for internal dispute lookup {}", statusCode, trimmed);
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to query commerce-service internal dispute {}: {}", trimmed, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }

    private List<AssignedAdminSnapshot> parseAssignedAdmins(JsonNode data) {
        JsonNode arrNode = data.has("activeAssignedAdmins")
                ? data.get("activeAssignedAdmins")
                : data.get("active_assigned_admins");
        if (arrNode == null || arrNode.isNull() || !arrNode.isArray()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Thiếu hoặc sai định dạng activeAssignedAdmins từ commerce-service");
        }
        List<AssignedAdminSnapshot> admins = new ArrayList<>();
        for (JsonNode entry : arrNode) {
            if (entry == null || !entry.isObject()) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Phần tử activeAssignedAdmins không hợp lệ");
            }
            UUID adminId = parseRequiredAssignmentUuid(entry, "adminId", "admin_id");
            String assignmentRole = ChatRestClientFactory.readText(entry, "assignmentRole", "assignment_role");
            if (assignmentRole == null) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Thiếu assignmentRole trong activeAssignedAdmins");
            }
            Instant assignedAt = parseOptionalInstant(entry, "assignedAt", "assigned_at");
            UUID assignedBy = parseOptionalAssignmentUuid(entry, "assignedBy", "assigned_by");
            admins.add(new AssignedAdminSnapshot(adminId, assignmentRole, assignedAt, assignedBy));
        }
        return admins;
    }

    private long parseAssignmentVersion(JsonNode data) {
        JsonNode verNode = data.has("assignmentVersion")
                ? data.get("assignmentVersion")
                : data.get("assignment_version");
        if (verNode == null || verNode.isNull() || !verNode.isIntegralNumber()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Thiếu hoặc sai định dạng assignmentVersion từ commerce-service");
        }
        long ver = verNode.asLong();
        if (ver < 0) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "assignmentVersion âm không hợp lệ từ commerce-service");
        }
        return ver;
    }

    private UUID parseRequiredAssignmentUuid(JsonNode node, String... fields) {
        String raw = ChatRestClientFactory.readText(node, fields);
        if (raw == null) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Thiếu định danh UUID quản trị viên trong activeAssignedAdmins");
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Định danh UUID quản trị viên không hợp lệ trong activeAssignedAdmins");
        }
    }

    private UUID parseOptionalAssignmentUuid(JsonNode node, String... fields) {
        String raw = ChatRestClientFactory.readText(node, fields);
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Định danh UUID assignedBy không hợp lệ trong activeAssignedAdmins");
        }
    }

    private Instant parseOptionalInstant(JsonNode node, String... fields) {
        String raw = ChatRestClientFactory.readText(node, fields);
        if (raw == null) {
            return null;
        }
        try {
            return Instant.parse(raw);
        } catch (Exception ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Định dạng assignedAt không hợp lệ trong activeAssignedAdmins");
        }
    }

    private UUID parseUnresolvedSafeUuid(JsonNode node, String... fields) {
        String raw = ChatRestClientFactory.readText(node, fields);
        if (raw == null) {
            throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
        }
    }

    private UUID parseUnresolvedSafeUuidOrNull(JsonNode node, String... fields) {
        String raw = ChatRestClientFactory.readText(node, fields);
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
        }
    }
}

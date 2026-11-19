package com.nexus.notification.chat.infrastructure.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.VariantAttributeSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * REST adapter fetching server-verified Product & Variant snapshots from catalog-service.
 * Never trusts client-declared sellerId, price, or product status.
 */
@Component
public class RestCatalogSnapshotClientAdapter {

    private static final Logger log = LoggerFactory.getLogger(RestCatalogSnapshotClientAdapter.class);

    private final RestClient restClient;

    @Autowired
    public RestCatalogSnapshotClientAdapter(
            @Value("${nexus.services.catalog.url:http://localhost:8082}") String catalogServiceUrl,
            @Value("${nexus.chat.client.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.chat.client.read-timeout-ms:3000}") int readTimeoutMs
    ) {
        this.restClient = ChatRestClientFactory.buildRestClient(catalogServiceUrl, connectTimeoutMs, readTimeoutMs);
    }

    RestCatalogSnapshotClientAdapter(RestClient restClient) {
        this.restClient = restClient;
    }

    public ProductSnapshot fetchProductSnapshot(UUID productId, UUID variantId) {
        if (productId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
        }

        JsonNode productNode = fetchJson("/api/v1/products/{id}", productId);
        UUID returnedProductId = ChatRestClientFactory.parseRequiredUuid(productNode, "catalog-service", "id");
        UUID sellerId = ChatRestClientFactory.parseRequiredUuid(productNode, "catalog-service", "sellerId", "seller_id");
        String productName = ChatRestClientFactory.readText(productNode, "name");
        String productStatus = ChatRestClientFactory.readText(productNode, "status");

        if (!productId.equals(returnedProductId) || productName == null || !"ACTIVE".equalsIgnoreCase(productStatus)) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
        }

        String imageUrl = extractPrimaryImageUrl(productNode.get("images"));
        BigDecimal price = ChatRestClientFactory.readDecimal(productNode, "displayPrice", "display_price", "price");
        String currency = ChatRestClientFactory.readText(productNode, "currency");

        String variantName = null;
        String variantSku = null;
        String variantStatus = null;
        List<VariantAttributeSnapshot> attributes = List.of();

        if (variantId != null) {
            JsonNode matchedVariant = resolveActiveVariant(productId, variantId);
            BigDecimal variantPrice = ChatRestClientFactory.readDecimal(matchedVariant, "price");
            if (variantPrice != null) {
                price = variantPrice;
            }
            variantName = ChatRestClientFactory.readText(matchedVariant, "variantName", "variant_name");
            variantSku = ChatRestClientFactory.readText(matchedVariant, "sku");
            variantStatus = ChatRestClientFactory.readText(matchedVariant, "status");
            attributes = extractAttributes(matchedVariant.get("attributes"));
        }

        return new ProductSnapshot(
                returnedProductId,
                variantId,
                sellerId,
                productName,
                imageUrl,
                price,
                currency != null ? currency : "VND",
                productStatus.toUpperCase(),
                variantName,
                variantSku,
                variantStatus != null ? variantStatus.toUpperCase() : null,
                attributes
        );
    }

    private JsonNode resolveActiveVariant(UUID productId, UUID variantId) {
        JsonNode variantsNode = fetchJson("/api/v1/products/{productId}/variants", productId);
        if (!variantsNode.isArray()) {
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Danh sách biến thể sản phẩm từ catalog-service không hợp lệ");
        }

        for (JsonNode variant : variantsNode) {
            UUID id = ChatRestClientFactory.parseOptionalUuid(variant, "id");
            if (!variantId.equals(id)) {
                continue;
            }
            UUID parentProductId = ChatRestClientFactory.parseOptionalUuid(variant, "productId", "product_id");
            if (parentProductId != null && !productId.equals(parentProductId)) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            String status = ChatRestClientFactory.readText(variant, "status");
            if (!"ACTIVE".equalsIgnoreCase(status)) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            return variant;
        }

        throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
    }

    private JsonNode fetchJson(String path, UUID id) {
        try {
            JsonNode body = restClient.get()
                    .uri(path, id)
                    .retrieve()
                    .body(JsonNode.class);
            return ChatRestClientFactory.unwrapDataNode(body, "catalog-service");
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode() == HttpStatus.NOT_FOUND) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            log.warn("catalog-service returned HTTP {} for product {}", ex.getStatusCode().value(), id);
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Failed to fetch catalog snapshot for {}: {}", id, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }

    private String extractPrimaryImageUrl(JsonNode imagesNode) {
        if (imagesNode == null || !imagesNode.isArray() || imagesNode.isEmpty()) {
            return null;
        }
        String fallbackUrl = null;
        for (JsonNode image : imagesNode) {
            String url = ChatRestClientFactory.readText(image, "imageUrl", "image_url", "url");
            if (url == null) {
                continue;
            }
            if (fallbackUrl == null) {
                fallbackUrl = url;
            }
            JsonNode primaryNode = image.has("isPrimary") ? image.get("isPrimary") : image.get("is_primary");
            if (primaryNode != null && primaryNode.asBoolean(false)) {
                return url;
            }
        }
        return fallbackUrl;
    }

    private List<VariantAttributeSnapshot> extractAttributes(JsonNode attrsNode) {
        if (attrsNode == null || !attrsNode.isArray() || attrsNode.isEmpty()) {
            return List.of();
        }
        List<VariantAttributeSnapshot> result = new ArrayList<>();
        for (JsonNode attr : attrsNode) {
            UUID attributeId = ChatRestClientFactory.parseOptionalUuid(attr, "attributeId", "attribute_id");
            String value = ChatRestClientFactory.readText(attr, "value");
            if (attributeId != null && value != null) {
                result.add(new VariantAttributeSnapshot(attributeId, value));
            }
        }
        return result;
    }
}

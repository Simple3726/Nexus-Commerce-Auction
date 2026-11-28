package com.nexus.fulfillment.infrastructure.ghn;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;
import java.util.Map;

/**
 * Thin client over GHN public API (https://developer.ghn.vn/vi/docs).
 * Only 2-level address (province + ward, is_new_*_address=true) is used.
 */
@Component
@Slf4j
public class GhnClient {

    private final RestClient ghn;
    private final RestClient quoteGhn;
    private final GhnProperties props;
    private final ObjectMapper objectMapper;

    public GhnClient(RestClient ghnRestClient, GhnProperties props, ObjectMapper objectMapper) {
        this(ghnRestClient, ghnRestClient, props, objectMapper);
    }

    @Autowired
    public GhnClient(
            @Qualifier("ghnRestClient") RestClient ghnRestClient,
            @Qualifier("quoteGhnRestClient") RestClient quoteGhnRestClient,
            GhnProperties props,
            ObjectMapper objectMapper) {
        this.ghn = ghnRestClient;
        this.quoteGhn = quoteGhnRestClient != null ? quoteGhnRestClient : ghnRestClient;
        this.props = props;
        this.objectMapper = objectMapper;
    }

    /** GET /v3/master-data/province/all (fast-fail, single attempt) */
    public JsonNode getProvinces() {
        return getFast("/v3/master-data/province/all");
    }

    /** GET /v3/master-data/ward/all-by-province-id?province_id= (fast-fail, single attempt) */
    public JsonNode getWardsByProvince(long provinceId) {
        return getFast("/v3/master-data/ward/all-by-province-id?province_id=" + provinceId);
    }

    /** POST /v2/shipping-order/preview - fee + expected delivery time, no order created (fast-fail, single attempt). */
    public JsonNode preview(Map<String, Object> body) {
        return postFast("/v2/shipping-order/preview", body);
    }

    /** POST /v2/shipping-order/create */
    public JsonNode createOrder(Map<String, Object> body) {
        return post("/v2/shipping-order/create", body);
    }

    /** POST /v2/shipping-order/detail */
    public JsonNode getOrderDetail(String orderCode) {
        return post("/v2/shipping-order/detail", Map.of("order_code", orderCode));
    }

    /** POST /v2/shipping-order/cancel is exposed as /v2/switch-status/cancel by GHN. */
    public JsonNode cancelOrders(List<String> orderCodes) {
        return post("/v2/switch-status/cancel", Map.of("order_codes", orderCodes));
    }

    /** POST /v2/a5/gen-token then open {printBaseUrl}/a5/public-api/printA5?token= */
    public String generatePrintToken(List<String> orderCodes) {
        JsonNode res = post("/v2/a5/gen-token", Map.of("order_codes", orderCodes));
        return res.path("data").path("token").asText(null);
    }

    public String printUrl(String printToken, String size) {
        String origin = props.baseUrl().replaceAll("/shiip/public-api/?$", "");
        String path = switch (size == null ? "A5" : size.toUpperCase()) {
            case "80X80" -> "/a5/public-api/print80x80";
            case "52X70" -> "/a5/public-api/print52x70";
            default -> "/a5/public-api/printA5";
        };
        return origin + path + "?token=" + printToken;
    }

    private JsonNode getFast(String uri) {
        return execute(() -> quoteGhn.get().uri(uri).retrieve().body(String.class), uri, 1);
    }

    private JsonNode postFast(String uri, Object body) {
        return execute(() -> quoteGhn.post().uri(uri)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().body(String.class), uri, 1);
    }

    private JsonNode post(String uri, Object body) {
        return execute(() -> ghn.post().uri(uri)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().body(String.class), uri, Math.max(1, props.retryLimit() + 1));
    }

    private JsonNode execute(java.util.function.Supplier<String> call, String uri, int attempts) {
        for (int i = 1; i <= attempts; i++) {
            try {
                String raw = call.get();
                JsonNode json = objectMapper.readTree(raw);
                if (json.path("code").asInt(200) != 200) {
                    throw ghnError(uri, json.path("message").asText("GHN error"), json.path("code_message").asText(null));
                }
                return json;
            } catch (RestClientResponseException ex) {
                String msg = ex.getMessage();
                String codeMessage = null;
                try {
                    JsonNode err = objectMapper.readTree(ex.getResponseBodyAsString());
                    msg = err.path("message").asText(msg);
                    codeMessage = err.path("code_message").asText(null);
                } catch (Exception ignored) {
                    // body is not JSON
                }
                if (ex.getStatusCode().is5xxServerError() && i < attempts) {
                    log.warn("GHN {} returned {} (attempt {}/{}), retrying", uri, ex.getStatusCode(), i, attempts);
                    continue;
                }
                throw ghnError(uri, msg, codeMessage);
            } catch (ResourceAccessException ex) {
                if (i < attempts) {
                    log.warn("GHN {} unreachable (attempt {}/{}): {}", uri, i, attempts, ex.getMessage());
                    continue;
                }
                throw new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE, "GHN is unreachable: " + ex.getMessage());
            } catch (BusinessException ex) {
                throw ex;
            } catch (Exception ex) {
                throw new BusinessException(FulfillmentErrorCode.GHN_API_ERROR, "Invalid GHN response: " + ex.getMessage());
            }
        }
        throw new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE);
    }

    private BusinessException ghnError(String uri, String message, String codeMessage) {
        log.warn("GHN {} error: {} ({})", uri, message, codeMessage);
        return new BusinessException(FulfillmentErrorCode.GHN_API_ERROR,
                "GHN: " + message + (codeMessage != null ? " [" + codeMessage + "]" : ""));
    }
}


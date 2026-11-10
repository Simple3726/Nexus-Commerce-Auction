package com.nexus.fulfillment.infrastructure.ghn;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.Item;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.application.service.GhnPayloadFactory;
import com.nexus.fulfillment.application.service.ShippingQuoteService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Live smoke test against GHN Dev sandbox. Runs only when GHN_TOKEN and GHN_SHOP_ID are set:
 * GHN_TOKEN=... GHN_SHOP_ID=... mvn -pl fulfillment-service test -Dtest=GhnSandboxLiveTest
 * Creates then immediately cancels one sandbox waybill.
 */
@EnabledIfEnvironmentVariable(named = "GHN_TOKEN", matches = ".+")
class GhnSandboxLiveTest {

    private final GhnProperties props = new GhnProperties(
            "https://dev-online-gateway.ghn.vn/shiip/public-api", System.getenv("GHN_TOKEN"),
            Long.parseLong(System.getenv().getOrDefault("GHN_SHOP_ID", "0")), 0, 0, 1, null, null, null, null);
    private final GhnClient client = new GhnClient(new GhnClientConfig().ghnRestClient(props), props, new ObjectMapper());
    private final GhnPayloadFactory factory = new GhnPayloadFactory(props);

    private Address address() {
        return new Address("Tran Minh Anh", "0987654321", "12 Nguyen Hue", "Phường Sài Gòn", "Hồ Chí Minh", "Vietnam");
    }

    private List<Item> items() {
        return List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Tai nghe Bluetooth", "SKU-001", 1, BigDecimal.valueOf(200000)));
    }

    @Test
    void masterDataTwoLevel() {
        JsonNode provinces = client.getProvinces().path("data");
        assertTrue(provinces.size() >= 30);
        long hcm = 0;
        for (JsonNode p : provinces) if ("Hồ Chí Minh".equals(p.path("name").asText())) hcm = p.path("_id").asLong();
        assertTrue(hcm > 0);
        assertTrue(client.getWardsByProvince(hcm).path("data").size() > 50);
    }

    @Test
    void quoteWithTwoLevelAddress() {
        List<CarrierQuote> q = new ShippingQuoteService(client, factory)
                .quote(new QuoteRequest("WH_001", address(), items(), BigDecimal.valueOf(200000)));
        assertEquals(1, q.size());
        assertEquals("GHN", q.get(0).carrierCode());
        assertTrue(q.get(0).carrierCost().signum() > 0, "fee > 0");
        assertNotNull(q.get(0).estimatedDeliveryAt());
    }

    @Test
    void createDetailLabelCancel() {
        String clientCode = "NEXUS-IT-" + System.currentTimeMillis();
        Map<String, Object> body = factory.build(address(), items(), 2, true, clientCode, null, BigDecimal.valueOf(200000), "integration test");
        JsonNode created = client.createOrder(body).path("data");
        String code = created.path("order_code").asText();
        assertFalse(code.isBlank());
        try {
            assertEquals("ready_to_pick", client.getOrderDetail(code).path("data").path("status").asText());
            String token = client.generatePrintToken(List.of(code));
            assertNotNull(token);
            assertTrue(client.printUrl(token, "A5").contains(token));
        } finally {
            client.cancelOrders(List.of(code));
        }
        assertEquals("cancel", client.getOrderDetail(code).path("data").path("status").asText());
    }
}


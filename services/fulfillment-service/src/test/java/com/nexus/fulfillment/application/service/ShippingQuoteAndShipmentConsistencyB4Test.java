package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.CreateShipmentRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.Item;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.infrastructure.config.FulfillmentInternalAuth;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import com.nexus.fulfillment.infrastructure.ghn.GhnProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ShippingQuoteAndShipmentConsistencyB4Test {

    private final ObjectMapper json = new ObjectMapper();
    private GhnClient ghnClient;
    private GhnPayloadFactory payloadFactory;
    private GhnAddressValidator validator;
    private ShippingQuoteService quoteService;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        ghnClient = mock(GhnClient.class);
        payloadFactory = new GhnPayloadFactory(new GhnProperties(null, "t", 1L, 0, 0, 0, null, null, null, null));
        validator = new GhnAddressValidator(ghnClient);
        quoteService = new ShippingQuoteService(ghnClient, payloadFactory, validator, null, "SHADOW");
        jdbc = mock(JdbcTemplate.class);
    }

    private ObjectNode ghnUnits(long id, String name) {
        ObjectNode root = json.createObjectNode();
        root.putArray("data").addObject().put("_id", id).put("name", name).put("status", 1);
        return root;
    }

    @Test
    @DisplayName("B4.4: ShippingQuoteService rejects invalid province or mismatched ward instead of swallowing canonicalize exception")
    void quote_invalidProvinceOrMismatchedWard_throwsInvalidShippingAddress() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(202, "Hồ Chí Minh"));
        when(ghnClient.getWardsByProvince(202)).thenReturn(ghnUnits(20101, "Phường Sài Gòn"));

        QuoteRequest badWard = new QuoteRequest(
                "WH_001",
                new Address("Buyer", "0901234567", "12 Nguyen Hue", "Phường Hoàn Kiếm", "Hồ Chí Minh", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Item", "SKU", 1, BigDecimal.valueOf(100000))),
                BigDecimal.valueOf(100000)
        );

        assertThatThrownBy(() -> quoteService.quote(badWard))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
    }

    @Test
    @DisplayName("B4.4: GHN preview TO_ADDRESS_CONFLICT fails as INVALID_SHIPPING_ADDRESS rather than returning estimated quote")
    void quote_toAddressConflictOnBothRetries_failsClosedWithInvalidShippingAddress() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(202, "Hồ Chí Minh"));
        when(ghnClient.getWardsByProvince(202)).thenReturn(ghnUnits(20101, "Phường Sài Gòn"));
        when(ghnClient.preview(any())).thenThrow(new BusinessException(
                FulfillmentErrorCode.GHN_API_ERROR, "TO_ADDRESS_CONFLICT - ward not convertible"
        ));

        QuoteRequest req = new QuoteRequest(
                "WH_001",
                new Address("Buyer", "0901234567", "Invalid Street", "Phường Sài Gòn", "Hồ Chí Minh", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Item", "SKU", 1, BigDecimal.valueOf(100000))),
                BigDecimal.valueOf(100000)
        );

        assertThatThrownBy(() -> quoteService.quote(req))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
    }

    @Test
    @DisplayName("B4.4: GHN outage returns estimated quote ONLY under SHADOW; ENFORCE fails closed")
    void quote_ghnOutage_shadowReturnsFallbackAndEnforceFailsClosed() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(202, "Hồ Chí Minh"));
        when(ghnClient.getWardsByProvince(202)).thenReturn(ghnUnits(20101, "Phường Sài Gòn"));
        when(ghnClient.preview(any())).thenThrow(new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE, "GHN down"));

        QuoteRequest req = new QuoteRequest(
                "WH_001",
                new Address("Buyer", "0901234567", "12 Nguyen Hue", "Sài Gòn", "Hồ Chí Minh", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Item", "SKU", 1, BigDecimal.valueOf(100000))),
                BigDecimal.valueOf(100000)
        );

        List<CarrierQuote> shadowQuotes = quoteService.quote(req);
        assertThat(shadowQuotes).hasSize(1);
        assertThat(shadowQuotes.get(0).carrierCode()).isEqualTo("GHN");

        ShippingQuoteService enforceQuoteService = new ShippingQuoteService(ghnClient, payloadFactory, validator, null, "ENFORCE");
        assertThatThrownBy(() -> enforceQuoteService.quote(req))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.GHN_UNAVAILABLE);
    }

    @Test
    @DisplayName("B4.4: ShippingQuoteService and ShipmentService enforce identical canonical province/ward matching and GHN master names")
    @SuppressWarnings("unchecked")
    void quoteAndShipment_useCanonicalGhnMasterNamesConsistently() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(75, "Tỉnh Đồng Nai"));
        when(ghnClient.getWardsByProvince(75)).thenReturn(ghnUnits(26000, "Phường Trấn Biên"));

        ObjectNode previewResp = json.createObjectNode();
        previewResp.putObject("data").put("total_fee", 28000).put("expected_delivery_time", "2026-11-23T10:00:00Z");
        when(ghnClient.preview(any())).thenReturn(previewResp);

        quoteService.quote(new QuoteRequest(
                "WH_001",
                new Address("Buyer", "0901234567", "1 Đường A", "Trấn Biên", "Đồng Nai", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Item", "SKU", 1, BigDecimal.valueOf(100000))),
                BigDecimal.valueOf(100000)
        ));

        org.mockito.ArgumentCaptor<Map<String, Object>> previewCaptor = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(ghnClient).preview(previewCaptor.capture());
        assertThat(previewCaptor.getValue().get("to_province_name")).isEqualTo("Đồng Nai");
        assertThat(previewCaptor.getValue().get("to_ward_name")).isEqualTo("Phường Trấn Biên");

        when(jdbc.query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class)))
                .thenReturn(List.of());
        when(jdbc.queryForObject(anyString(), org.mockito.ArgumentMatchers.eq(UUID.class), any(Object[].class)))
                .thenReturn(UUID.randomUUID());
        ShipmentService shipmentService = new ShipmentService(
                jdbc, ghnClient, payloadFactory, validator,
                mock(CommerceOrderNotifier.class)
        );

        assertThatThrownBy(() -> shipmentService.create(new CreateShipmentRequest(
                UUID.randomUUID(), "ORD-BAD", "WH_001",
                new Address("Buyer", "0901234567", "1 Đường A", "Phường Sài Gòn", "Đồng Nai", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Item", "SKU", 1, BigDecimal.valueOf(100000))),
                "2", null, BigDecimal.valueOf(100000), null, null, null, null, null
        )))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);

        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        assertThatThrownBy(() -> FulfillmentInternalAuth.validateProdConfiguration(
                prodEnv, FulfillmentInternalAuth.DEFAULT_LOCAL_TOKEN))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("ShippingQuoteService caps orderValueTier at 5M insurance ceiling so high-value quotes reuse cache")
    void quote_highOrderValuesAboveInsuranceCap_shareCacheEntry() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(75, "Tỉnh Đồng Nai"));
        when(ghnClient.getWardsByProvince(75)).thenReturn(ghnUnits(26000, "Phường Bình Long"));

        ObjectNode previewResp = json.createObjectNode();
        previewResp.putObject("data").put("total_fee", 60500).put("expected_delivery_time", "2026-11-30T10:00:00Z");
        when(ghnClient.preview(any())).thenReturn(previewResp);

        Address dest = new Address("Nguyễn Thắng", "0967567061", "Chùa Lam Sơn", "Phường Bình Long", "Thành phố Đồng Nai", "Vietnam");
        List<Item> items = List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Seiko", "SKU", 1, BigDecimal.valueOf(16_800_000)));

        List<CarrierQuote> first = quoteService.quote(new QuoteRequest("WH_001", dest, items, BigDecimal.valueOf(16_800_000), 500, 20, 15, 10));
        List<CarrierQuote> second = quoteService.quote(new QuoteRequest("WH_001", dest, items, BigDecimal.valueOf(18_500_000), 500, 20, 15, 10));

        assertThat(first).hasSize(1);
        assertThat(second).hasSize(1);
        assertThat(first.get(0).carrierCost()).isEqualByComparingTo("60500");
        assertThat(second.get(0).carrierCost()).isEqualByComparingTo("60500");
        verify(ghnClient, org.mockito.Mockito.times(1)).preview(any());
    }

    @Test
    @DisplayName("ShippingQuoteService does not cache SHADOW fallback quote so subsequent call fetches real GHN fee")
    void quote_shadowFallbackIsNotCached_subsequentCallFetchesRealGhnFee() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnits(1000006, "Đồng Nai"));
        when(ghnClient.getWardsByProvince(1000006)).thenReturn(ghnUnits(26000, "Phường Bình Long"));

        ObjectNode previewResp = json.createObjectNode();
        previewResp.putObject("data").put("total_fee", 85500).put("expected_delivery_time", "2026-11-30T10:00:00Z");
        when(ghnClient.preview(any()))
                .thenThrow(new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE, "GHN timeout"))
                .thenReturn(previewResp);

        Address dest = new Address("Nguyễn Thắng", "0967567061", "Chùa Lam Sơn", "Phường Bình Long", "Thành phố Đồng Nai", "Vietnam");
        List<Item> items = List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Seiko", "SKU", 1, BigDecimal.valueOf(16_800_000)));
        QuoteRequest req = new QuoteRequest("WH_001", dest, items, BigDecimal.valueOf(16_800_000), 500, 20, 15, 10);

        List<CarrierQuote> first = quoteService.quote(req);
        assertThat(first).hasSize(1);
        assertThat(first.get(0).carrierCost()).isEqualByComparingTo("53000");

        List<CarrierQuote> second = quoteService.quote(req);
        assertThat(second).hasSize(1);
        assertThat(second.get(0).carrierCost()).isEqualByComparingTo("85500");

        verify(ghnClient, org.mockito.Mockito.times(2)).preview(any());
    }

    @Test
    @DisplayName("SHADOW fast-fail: when GHN master-data times out, ShippingQuoteService skips redundant preview() call and returns fallback quote immediately")
    void quote_whenGhnMasterDataUnavailableUnderShadow_skipsRedundantPreviewAndReturnsFallback() {
        when(ghnClient.getProvinces()).thenThrow(new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE, "GHN read timed out"));

        QuoteRequest req = new QuoteRequest(
                "WH_001",
                new Address("Rosie My", "0901234567", "12 Nguyen Hue", "Phường Sài Gòn", "Hồ Chí Minh", "Vietnam"),
                List.of(new Item(UUID.randomUUID(), UUID.randomUUID(), "Apple iPhone 16 Pro Max", "SKU-IP16", 1, BigDecimal.valueOf(34990000))),
                BigDecimal.valueOf(34990000)
        );

        List<CarrierQuote> quotes = quoteService.quote(req);
        assertThat(quotes).hasSize(1);
        assertThat(quotes.get(0).carrierCode()).isEqualTo("GHN");
        assertThat(quotes.get(0).carrierCost()).isEqualByComparingTo(BigDecimal.valueOf(47000));
        org.mockito.Mockito.verify(ghnClient, org.mockito.Mockito.never()).preview(any());

        ShippingQuoteService enforceQuoteService = new ShippingQuoteService(ghnClient, payloadFactory, validator, null, "ENFORCE");
        assertThatThrownBy(() -> enforceQuoteService.quote(req))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.GHN_UNAVAILABLE);
    }

    @Test
    @DisplayName("GhnClient fast-fail: preview() and getProvinces() do not multiply latency via retry loop even when retryLimit=1")
    void ghnClient_quoteEndpointsFailFastWithSingleAttempt() {
        java.util.concurrent.atomic.AtomicInteger fastCalls = new java.util.concurrent.atomic.AtomicInteger();
        java.util.concurrent.atomic.AtomicInteger stdCalls = new java.util.concurrent.atomic.AtomicInteger();

        org.springframework.http.client.ClientHttpRequestFactory fastFactory = (uri, method) -> {
            fastCalls.incrementAndGet();
            throw new java.net.SocketTimeoutException("Read timed out");
        };
        org.springframework.http.client.ClientHttpRequestFactory stdFactory = (uri, method) -> {
            stdCalls.incrementAndGet();
            throw new java.net.SocketTimeoutException("Read timed out");
        };

        org.springframework.web.client.RestClient fastClient = org.springframework.web.client.RestClient.builder()
                .baseUrl("https://dev-online-gateway.ghn.vn/shiip/public-api")
                .requestFactory(fastFactory)
                .build();
        org.springframework.web.client.RestClient stdClient = org.springframework.web.client.RestClient.builder()
                .baseUrl("https://dev-online-gateway.ghn.vn/shiip/public-api")
                .requestFactory(stdFactory)
                .build();

        GhnProperties propsWithRetry = new GhnProperties(null, "t", 1L, 3000, 8000, 1, null, null, null, null);
        GhnClient realClient = new GhnClient(stdClient, fastClient, propsWithRetry, json);

        assertThatThrownBy(realClient::getProvinces)
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.GHN_UNAVAILABLE);
        assertThat(fastCalls.get()).isEqualTo(1);

        assertThatThrownBy(() -> realClient.preview(Map.of("weight", 500)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.GHN_UNAVAILABLE);
        assertThat(fastCalls.get()).isEqualTo(2);
        assertThat(stdCalls.get()).isEqualTo(0);

        // Order creation still honors retryLimit=1 (2 attempts) on the standard client
        assertThatThrownBy(() -> realClient.createOrder(Map.of("weight", 500)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(FulfillmentErrorCode.GHN_UNAVAILABLE);
        assertThat(stdCalls.get()).isEqualTo(2);
    }
}

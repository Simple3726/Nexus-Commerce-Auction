package com.nexus.commerce.infrastructure.client.fulfillment;

import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class FulfillmentRestClientAdapterTest {

    private static final String QUOTES_URL = "http://fulfillment-service:8086/api/v1/internal/shipping/quotes";

    private MockRestServiceServer mockServer;
    private FulfillmentRestClientAdapter adapter;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://fulfillment-service:8086");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new FulfillmentRestClientAdapter(builder.build());
        ReflectionTestUtils.setField(adapter, "internalToken", "internal-test-token");
    }

    private ShippingAddressDto sampleDestination() {
        return new ShippingAddressDto(
                "Nguyễn Thắng",
                "0967567061",
                "Chùa Lam Sơn",
                "Phường Bình Long",
                null,
                "Thành phố Đồng Nai",
                "Vietnam"
        );
    }

    private List<CheckoutItem> sampleItems() {
        return List.of(CheckoutItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Đồng hồ Seiko",
                "SKU-SEIKO",
                "Standard",
                1,
                BigDecimal.valueOf(16_800_000)
        ));
    }

    @Test
    @DisplayName("getShippingQuotes retries once on transient ResourceAccessException and returns parsed quotes")
    void getShippingQuotes_transientTimeoutOnFirstAttempt_retriesAndSucceeds() {
        String quoteResponseJson = """
                [
                  {
                    "quoteId": "quote-ghn-1",
                    "carrierCode": "GHN",
                    "carrierName": "Giao Hàng Nhanh",
                    "serviceTypeCode": "2",
                    "serviceTypeName": "Giao hàng nhẹ",
                    "carrierCost": 60500,
                    "estimatedDeliveryDays": 2
                  }
                ]
                """;

        mockServer.expect(requestTo(QUOTES_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", "internal-test-token"))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out");
                });

        mockServer.expect(requestTo(QUOTES_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", "internal-test-token"))
                .andRespond(withSuccess(quoteResponseJson, MediaType.APPLICATION_JSON));

        List<CarrierShippingQuote> quotes = adapter.getShippingQuotes(
                "WH_001", sampleDestination(), sampleItems(), 500, 20, 15, 10
        );

        assertThat(quotes).hasSize(1);
        assertThat(quotes.get(0).quoteId()).isEqualTo("quote-ghn-1");
        assertThat(quotes.get(0).carrierCode()).isEqualTo("GHN");
        assertThat(quotes.get(0).carrierCost()).isEqualByComparingTo("60500");
        mockServer.verify();
    }

    @Test
    @DisplayName("getShippingQuotes throws FULFILLMENT_SERVICE_UNAVAILABLE when both attempts fail with ResourceAccessException")
    void getShippingQuotes_bothAttemptsTimeout_throwsUnavailable() {
        mockServer.expect(requestTo(QUOTES_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out");
                });
        mockServer.expect(requestTo(QUOTES_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out");
                });

        assertThatThrownBy(() -> adapter.getShippingQuotes(
                "WH_001", sampleDestination(), sampleItems(), 500, 20, 15, 10
        ))
                .isInstanceOf(BusinessException.class)
                .hasMessage("Dịch vụ vận chuyển hiện không khả dụng. Vui lòng thử lại sau.")
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE);

        mockServer.verify();
    }

    @Test
    @DisplayName("getShippingQuotes does not retry on HTTP 400 and immediately throws COM_INVALID_REQUEST")
    void getShippingQuotes_http400_doesNotRetry() {
        mockServer.expect(requestTo(QUOTES_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST).body("{\"message\":\"invalid address\"}"));

        assertThatThrownBy(() -> adapter.getShippingQuotes(
                "WH_001", sampleDestination(), sampleItems(), 500, 20, 15, 10
        ))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        mockServer.verify();
    }
}

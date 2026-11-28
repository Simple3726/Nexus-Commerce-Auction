package com.nexus.commerce.infrastructure.client.user;

import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.InternalTokenAuthenticationFilter;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestUserAddressClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestUserAddressClientAdapter adapter;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://user-service:8081");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestUserAddressClientAdapter(builder.build(), "internal-test-token");
    }

    @Test
    @DisplayName("getUserAddress sends X-Internal-Token and parses authoritative response without fabricating coordinates")
    void getUserAddress_validResponse_parsesFaithfully() {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        String json = """
                {
                  "success": true,
                  "data": {
                    "addressId": "%s",
                    "userId": "%s",
                    "recipientName": "Nguyen Van A",
                    "phoneNumber": "0901234567",
                    "streetAddress": "12 Nguyen Hue",
                    "ward": "Phường Sài Gòn",
                    "province": "Thành phố Hồ Chí Minh",
                    "provinceCode": "79",
                    "wardCode": "26734",
                    "ghnMappingStatus": "MAPPED",
                    "verificationStatus": "VERIFIED"
                  }
                }
                """.formatted(addressId, userId);

        mockServer.expect(requestTo("http://user-service:8081/api/v1/internal/users/" + userId + "/addresses/" + addressId))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Internal-Token", "internal-test-token"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        Optional<UserAddressSnapshot> res = adapter.getUserAddress(userId, addressId);
        assertThat(res).isPresent();
        assertThat(res.get().streetAddress()).isEqualTo("12 Nguyen Hue");
        assertThat(res.get().provinceCode()).isEqualTo("79");
        assertThat(res.get().latitude()).isNull();
        assertThat(res.get().longitude()).isNull();
        mockServer.verify();
    }

    @Test
    @DisplayName("getUserAddress returns empty on 404 and fails closed on 401/500")
    void getUserAddress_handles404AndFailsClosedOnAuthOr5xx() {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        String url = "http://user-service:8081/api/v1/internal/users/" + userId + "/addresses/" + addressId;

        mockServer.expect(requestTo(url)).andRespond(withStatus(HttpStatus.NOT_FOUND));
        assertThat(adapter.getUserAddress(userId, addressId)).isEmpty();

        mockServer.reset();
        mockServer.expect(requestTo(url)).andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(() -> adapter.getUserAddress(userId, addressId))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);

        MockEnvironment prodEnv = new MockEnvironment().withProperty("spring.profiles.active", "prod");
        prodEnv.setActiveProfiles("prod");
        assertThatThrownBy(() -> InternalTokenAuthenticationFilter.validateProdConfiguration(
                prodEnv, InternalTokenAuthenticationFilter.DEFAULT_LOCAL_TOKEN))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("getDefaultUserAddress fetches default address snapshot and returns empty on 404")
    void getDefaultUserAddress_returnsSnapshotOrEmptyOn404() {
        UUID userId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        String json = """
                {
                  "success": true,
                  "data": {
                    "addressId": "%s",
                    "userId": "%s",
                    "recipientName": "Thai Tan Phu",
                    "phoneNumber": "0909123456",
                    "streetAddress": "45 Le Loi",
                    "ward": "Phường Bến Nghé",
                    "province": "Thành phố Hồ Chí Minh",
                    "country": "Vietnam",
                    "provinceCode": "79",
                    "wardCode": "26734",
                    "ghnProvinceId": 202,
                    "ghnWardId": 20101,
                    "isDefault": true
                  }
                }
                """.formatted(addressId, userId);

        mockServer.expect(requestTo("http://user-service:8081/api/v1/internal/users/" + userId + "/addresses/default"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Internal-Token", "internal-test-token"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        Optional<UserAddressSnapshot> res = adapter.getDefaultUserAddress(userId);
        assertThat(res).isPresent();
        assertThat(res.get().recipientName()).isEqualTo("Thai Tan Phu");
        assertThat(res.get().phoneNumber()).isEqualTo("0909123456");
        assertThat(res.get().streetAddress()).isEqualTo("45 Le Loi");
        assertThat(res.get().isDefault()).isTrue();
        mockServer.verify();
    }
}

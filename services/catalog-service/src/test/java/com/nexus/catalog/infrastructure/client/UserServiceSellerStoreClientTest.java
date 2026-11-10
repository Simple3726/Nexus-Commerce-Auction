package com.nexus.catalog.infrastructure.client;

import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class UserServiceSellerStoreClientTest {

    private static final String USER_SERVICE_URL = "http://user-service";

    private MockRestServiceServer server;
    private UserServiceSellerStoreClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(USER_SERVICE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        client = new UserServiceSellerStoreClient(builder.build());
    }

    @Test
    void getSellerStore_success() {
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        String json = """
                {
                  "success": true,
                  "message": "Get seller store successfully",
                  "data": {
                    "seller": {
                      "id": "%s",
                      "name": "Khánh Văn",
                      "avatar": "https://example.com/avatar.jpg"
                    },
                    "store": {
                      "id": "%s",
                      "name": "Khánh Văn Store",
                      "averageRating": 4.8,
                      "totalReviews": 120
                    }
                  }
                }
                """.formatted(sellerId, storeId);

        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/users/" + sellerId + "/store"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        SellerStoreDirectoryService.SellerStoreProfile profile = client.getSellerStore(sellerId);

        assertThat(profile).isNotNull();
        assertThat(profile.seller().id()).isEqualTo(sellerId);
        assertThat(profile.seller().name()).isEqualTo("Khánh Văn");
        assertThat(profile.seller().avatar()).isEqualTo("https://example.com/avatar.jpg");
        assertThat(profile.store().id()).isEqualTo(storeId);
        assertThat(profile.store().name()).isEqualTo("Khánh Văn Store");
        assertThat(profile.store().averageRating()).isEqualTo(4.8);
        assertThat(profile.store().totalReviews()).isEqualTo(120L);

        server.verify();
    }

    @Test
    void getSellerStore_whenNullSellerId_throwsInvalidRequest() {
        assertThatThrownBy(() -> client.getSellerStore(null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void getSellerStore_whenStoreNotFound_throwsStoreNotFound() {
        UUID sellerId = UUID.randomUUID();
        String notFoundJson = """
                {
                  "success": false,
                  "error": {
                    "code": "USR_STORE_NOT_FOUND",
                    "message": "Store not found for seller"
                  }
                }
                """;

        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/users/" + sellerId + "/store"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).body(notFoundJson).contentType(MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.getSellerStore(sellerId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(CatalogErrorCode.STORE_NOT_FOUND));

        server.verify();
    }

    @Test
    void getSellerStore_whenSellerNotFound_throwsTargetSellerNotFound() {
        UUID sellerId = UUID.randomUUID();
        String notFoundJson = """
                {
                  "success": false,
                  "error": {
                    "code": "USR_NOT_FOUND",
                    "message": "User not found"
                  }
                }
                """;

        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/users/" + sellerId + "/store"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).body(notFoundJson).contentType(MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.getSellerStore(sellerId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(CatalogErrorCode.TARGET_SELLER_NOT_FOUND));

        server.verify();
    }

    @Test
    void getSellerStore_whenUserServiceUnavailable_throwsServiceUnavailable() {
        UUID sellerId = UUID.randomUUID();

        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/users/" + sellerId + "/store"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        assertThatThrownBy(() -> client.getSellerStore(sellerId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE));

        server.verify();
    }

    @Test
    void getSellerStore_whenNetworkTimeout_throwsServiceUnavailable() {
        UUID sellerId = UUID.randomUUID();

        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/users/" + sellerId + "/store"))
                .andRespond(withException(new IOException("Connection timed out")));

        assertThatThrownBy(() -> client.getSellerStore(sellerId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE));

        server.verify();
    }
}


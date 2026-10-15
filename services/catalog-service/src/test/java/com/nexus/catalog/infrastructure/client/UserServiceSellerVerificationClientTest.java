package com.nexus.catalog.infrastructure.client;

import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.IOException;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class UserServiceSellerVerificationClientTest {

    private static final String USER_SERVICE_URL = "http://user-service";
    private static final String ADMIN_TOKEN = "admin-access-token";

    private MockRestServiceServer server;
    private UserServiceSellerVerificationClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(USER_SERVICE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        client = new UserServiceSellerVerificationClient(builder.build());
    }

    @Test
    void acceptsOnlyAnActiveSellerFromUserService() {
        UUID sellerId = UUID.randomUUID();
        expectTarget(sellerId, withSuccess(userResponse(sellerId, "SELLER", "ACTIVE"), MediaType.APPLICATION_JSON));

        assertThatCode(() -> client.requireActiveSeller(sellerId, ADMIN_TOKEN)).doesNotThrowAnyException();
        server.verify();
    }

    @Test
    void rejectsBuyerAndInactiveTargetWithoutCreatingAProduct() {
        UUID buyerId = UUID.randomUUID();
        expectTarget(buyerId, withSuccess(userResponse(buyerId, "BUYER", "ACTIVE"), MediaType.APPLICATION_JSON));
        assertError(buyerId, CatalogErrorCode.TARGET_SELLER_INVALID);
        server.verify();
        server.reset();

        UUID inactiveSellerId = UUID.randomUUID();
        expectTarget(inactiveSellerId, withSuccess(userResponse(inactiveSellerId, "SELLER", "INACTIVE"), MediaType.APPLICATION_JSON));
        assertError(inactiveSellerId, CatalogErrorCode.TARGET_SELLER_INVALID);
        server.verify();
    }

    @Test
    void mapsMissingSellerToNotFound() {
        UUID sellerId = UUID.randomUUID();
        expectTarget(sellerId, withStatus(HttpStatus.NOT_FOUND));

        assertError(sellerId, CatalogErrorCode.TARGET_SELLER_NOT_FOUND);
        server.verify();
    }

    @Test
    void failsClosedForUserServiceUnauthorizedForbiddenAndServerErrors() {
        assertUnavailableFor(HttpStatus.UNAUTHORIZED);
        assertUnavailableFor(HttpStatus.FORBIDDEN);
        assertUnavailableFor(HttpStatus.INTERNAL_SERVER_ERROR);
    }

    @Test
    void failsClosedForUserServiceTimeout() {
        UUID sellerId = UUID.randomUUID();
        expectTarget(sellerId, withException(new IOException("read timed out")));

        assertError(sellerId, CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE);
        server.verify();
    }

    private void assertUnavailableFor(HttpStatus status) {
        UUID sellerId = UUID.randomUUID();
        expectTarget(sellerId, withStatus(status));
        assertError(sellerId, CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE);
        server.verify();
        server.reset();
    }

    private void expectTarget(UUID sellerId, org.springframework.test.web.client.ResponseCreator response) {
        server.expect(requestTo(USER_SERVICE_URL + "/api/v1/admin/users/" + sellerId))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer " + ADMIN_TOKEN))
                .andRespond(response);
    }

    private void assertError(UUID sellerId, CatalogErrorCode expectedError) {
        assertThatThrownBy(() -> client.requireActiveSeller(sellerId, ADMIN_TOKEN))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(expectedError));
    }

    private String userResponse(UUID id, String role, String status) {
        return """
                {"success":true,"data":{"id":"%s","role":"%s","status":"%s"}}
                """.formatted(id, role, status);
    }
}

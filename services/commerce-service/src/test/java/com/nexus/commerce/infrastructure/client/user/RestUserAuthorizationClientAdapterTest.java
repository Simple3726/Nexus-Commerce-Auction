package com.nexus.commerce.infrastructure.client.user;

import com.nexus.commerce.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestUserAuthorizationClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestUserAuthorizationClientAdapter adapter;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://user-service.internal");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestUserAuthorizationClientAdapter(builder.build(), "internal-test-secret");
    }

    @Test
    void getUserAuthorization_validActiveAdminWithDisputeAssign_parsesSnapshotAndSendsInternalTokenOnly() {
        UUID userId = UUID.randomUUID();
        String json = """
                {
                  "success": true,
                  "data": {
                    "userId": "%s",
                    "role": "ADMIN",
                    "status": "ACTIVE",
                    "active": true,
                    "deleted": false,
                    "eligibleAdmin": true,
                    "permissions": ["DISPUTE_ASSIGN"],
                    "evaluatedAt": "2026-11-18T00:00:00Z"
                  }
                }
                """.formatted(userId);

        mockServer.expect(requestTo("http://user-service.internal/api/v1/internal/users/" + userId + "/authorization"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Internal-Token", "internal-test-secret"))
                .andExpect(headerDoesNotExist("Authorization"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        Optional<UserAuthorizationSnapshot> result = adapter.getUserAuthorization(userId);
        mockServer.verify();

        assertThat(result).isPresent();
        UserAuthorizationSnapshot snap = result.get();
        assertThat(snap.userId()).isEqualTo(userId);
        assertThat(snap.isEligibleActiveAdmin()).isTrue();
        assertThat(snap.hasEffectiveDisputeAssign()).isTrue();
    }

    @Test
    void getUserAuthorization_notFound_returnsEmpty() {
        UUID userId = UUID.randomUUID();
        mockServer.expect(requestTo("http://user-service.internal/api/v1/internal/users/" + userId + "/authorization"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThat(adapter.getUserAuthorization(userId)).isEmpty();
        mockServer.verify();
    }

    @Test
    void getUserAuthorization_unauthorizedOrServerErrorOrTimeout_failsClosedWith503() {
        UUID userId = UUID.randomUUID();

        for (HttpStatus failureStatus : new HttpStatus[]{HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.INTERNAL_SERVER_ERROR}) {
            mockServer.reset();
            mockServer.expect(requestTo("http://user-service.internal/api/v1/internal/users/" + userId + "/authorization"))
                    .andRespond(withStatus(failureStatus));

            assertThatThrownBy(() -> adapter.getUserAuthorization(userId))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode")
                    .isEqualTo(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);
        }

        mockServer.reset();
        mockServer.expect(requestTo("http://user-service.internal/api/v1/internal/users/" + userId + "/authorization"))
                .andRespond(req -> {
                    throw new ResourceAccessException("Read timed out", new SocketTimeoutException("Read timed out"));
                });

        assertThatThrownBy(() -> adapter.getUserAuthorization(userId))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);
    }

    @Test
    void getUserAuthorization_malformedMismatchedUnknownStatusOrUnknownRole_failsClosedWith503() {
        UUID userId = UUID.randomUUID();
        UUID otherId = UUID.randomUUID();

        for (String badJson : new String[]{
                // userId mismatch
                "{\"success\":true,\"data\":{\"userId\":\"" + otherId + "\",\"role\":\"ADMIN\",\"status\":\"ACTIVE\",\"active\":true,\"deleted\":false,\"eligibleAdmin\":true,\"permissions\":[\"DISPUTE_ASSIGN\"]}}",
                // unknown role
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"SUPER_GOD\",\"status\":\"ACTIVE\",\"active\":true,\"deleted\":false,\"eligibleAdmin\":true,\"permissions\":[\"DISPUTE_ASSIGN\"]}}",
                // unknown status
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"ADMIN\",\"status\":\"MYSTERY_STATUS\",\"active\":true,\"deleted\":false,\"eligibleAdmin\":true,\"permissions\":[\"DISPUTE_ASSIGN\"]}}",
                // missing active boolean
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"ADMIN\",\"status\":\"ACTIVE\",\"deleted\":false,\"eligibleAdmin\":true,\"permissions\":[]}}",
                // malformed non-array permissions
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"ADMIN\",\"status\":\"ACTIVE\",\"active\":true,\"deleted\":false,\"eligibleAdmin\":true,\"permissions\":\"DISPUTE_ASSIGN\"}}"
        }) {
            mockServer.reset();
            mockServer.expect(requestTo("http://user-service.internal/api/v1/internal/users/" + userId + "/authorization"))
                    .andRespond(withSuccess(badJson, MediaType.APPLICATION_JSON));

            assertThatThrownBy(() -> adapter.getUserAuthorization(userId))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode")
                    .isEqualTo(CommerceErrorCode.USER_SERVICE_UNAVAILABLE);
        }
    }

    @Test
    void constructor_rejectsDefaultTokenInProdAndStaging() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        assertThatThrownBy(() -> new RestUserAuthorizationClientAdapter(
                RestClient.builder().build(),
                "nexus-internal-secret-token",
                prodEnv
        )).isInstanceOf(IllegalStateException.class);
    }
}

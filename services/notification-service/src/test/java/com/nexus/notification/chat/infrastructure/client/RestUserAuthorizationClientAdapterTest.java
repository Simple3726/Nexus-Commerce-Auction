package com.nexus.notification.chat.infrastructure.client;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.net.SocketTimeoutException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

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
        RestClient.Builder builder = RestClient.builder().baseUrl("http://user-service.local");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestUserAuthorizationClientAdapter(builder.build(), "internal-test-secret");
    }

    @Test
    void getUserAuthorization_activeAdminWithoutDisputeAssign_isStillEligibleStaff() {
        UUID adminId = UUID.randomUUID();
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
                    "permissions": [],
                    "evaluatedAt": "2026-11-18T00:00:00Z"
                  }
                }
                """.formatted(adminId);

        mockServer.expect(requestTo("http://user-service.local/api/v1/internal/users/" + adminId + "/authorization"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Internal-Token", "internal-test-secret"))
                .andExpect(headerDoesNotExist("Authorization"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        Optional<UserAuthorizationSnapshot> result = adapter.getUserAuthorization(adminId);
        mockServer.verify();

        assertThat(result).isPresent();
        assertThat(result.get().isEligibleActiveAdmin()).isTrue();
    }

    @Test
    void getUserAuthorization_suspendedDowngradedDeletedAndDownstreamFailures_failClosed() {
        UUID userId = UUID.randomUUID();

        for (String ineligibleJson : new String[]{
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"ADMIN\",\"status\":\"SUSPENDED\",\"active\":false,\"deleted\":false,\"eligibleAdmin\":false,\"permissions\":[]}}",
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"BUYER\",\"status\":\"ACTIVE\",\"active\":true,\"deleted\":false,\"eligibleAdmin\":false,\"permissions\":[]}}",
                "{\"success\":true,\"data\":{\"userId\":\"" + userId + "\",\"role\":\"ADMIN\",\"status\":\"DELETED\",\"active\":false,\"deleted\":true,\"eligibleAdmin\":false,\"permissions\":[]}}"
        }) {
            mockServer.reset();
            mockServer.expect(requestTo("http://user-service.local/api/v1/internal/users/" + userId + "/authorization"))
                    .andRespond(withSuccess(ineligibleJson, MediaType.APPLICATION_JSON));
            Optional<UserAuthorizationSnapshot> snap = adapter.getUserAuthorization(userId);
            assertThat(snap).isPresent();
            assertThat(snap.get().isEligibleActiveAdmin()).isFalse();
        }

        for (HttpStatus failure : new HttpStatus[]{HttpStatus.UNAUTHORIZED, HttpStatus.INTERNAL_SERVER_ERROR}) {
            mockServer.reset();
            mockServer.expect(requestTo("http://user-service.local/api/v1/internal/users/" + userId + "/authorization"))
                    .andRespond(withStatus(failure));
            assertThatThrownBy(() -> adapter.getUserAuthorization(userId))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode")
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }

        mockServer.reset();
        mockServer.expect(requestTo("http://user-service.local/api/v1/internal/users/" + userId + "/authorization"))
                .andRespond(req -> {
                    throw new ResourceAccessException("Read timed out", new SocketTimeoutException("Read timed out"));
                });
        assertThatThrownBy(() -> adapter.getUserAuthorization(userId))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }
}

package com.nexus.notification.chat.infrastructure.client;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.io.IOException;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestUserProfileClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestUserProfileClientAdapter adapter;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://user-service.local");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestUserProfileClientAdapter(builder.build());
    }

    @Test
    void getUserProfile_validSnakeCaseResponse_shouldMapSystemRoleAndMetadata() {
        UUID sellerId = UUID.randomUUID();
        String json = """
                {
                  "success": true,
                  "data": {
                    "id": "%s",
                    "full_name": "Nguyen Minh",
                    "store_name": "Nexus Audio Lab",
                    "role": "SELLER",
                    "avatar_url": "https://cdn.nexus.local/avatar.png",
                    "alias": "minh-audio"
                  }
                }
                """.formatted(sellerId);

        mockServer.expect(requestTo("http://user-service.local/api/v1/users/" + sellerId + "/public-profile"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        Optional<UserProfileSnapshot> result = adapter.getUserProfile(sellerId);
        assertThat(result).isPresent();
        UserProfileSnapshot profile = result.get();
        assertThat(profile.userId()).isEqualTo(sellerId);
        assertThat(profile.displayName()).isEqualTo("Nguyen Minh");
        assertThat(profile.storeName()).isEqualTo("Nexus Audio Lab");
        assertThat(profile.avatarUrl()).isEqualTo("https://cdn.nexus.local/avatar.png");
        assertThat(profile.systemRole()).isEqualTo("SELLER");
        assertThat(profile.isSellerSystemRole()).isTrue();
        assertThat(profile.isAdminSystemRole()).isFalse();
        mockServer.verify();
    }

    @Test
    void getUserProfile_notFound_shouldReturnEmpty() {
        UUID missingId = UUID.randomUUID();
        mockServer.expect(requestTo("http://user-service.local/api/v1/users/" + missingId + "/public-profile"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThat(adapter.getUserProfile(missingId)).isEmpty();
    }

    @Test
    void getUserProfile_mismatchedIdentityOrMissingRoleOr5xx_shouldFailClosed503() {
        UUID userId = UUID.randomUUID();
        UUID differentId = UUID.randomUUID();

        mockServer.expect(requestTo("http://user-service.local/api/v1/users/" + userId + "/public-profile"))
                .andRespond(withSuccess("""
                        {"success":true,"data":{"id":"%s","full_name":"Spoof","role":"SELLER"}}
                        """.formatted(differentId), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.getUserProfile(userId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        mockServer.reset();
        mockServer.expect(requestTo("http://user-service.local/api/v1/users/" + userId + "/public-profile"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> adapter.getUserProfile(userId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }

    @Test
    void getUserProfile_downstreamReadTimeout_shouldFailFast503() throws IOException {
        try (ServerSocket hangingServer = new ServerSocket(0)) {
            Thread acceptThread = new Thread(() -> {
                try (Socket client = hangingServer.accept()) {
                    Thread.sleep(1500);
                } catch (Exception ignored) {
                }
            });
            acceptThread.setDaemon(true);
            acceptThread.start();

            RestUserProfileClientAdapter timeoutAdapter = new RestUserProfileClientAdapter(
                    "http://127.0.0.1:" + hangingServer.getLocalPort(), 150, 150);

            assertThatThrownBy(() -> timeoutAdapter.getUserProfile(UUID.randomUUID()))
                    .isInstanceOf(BusinessException.class)
                    .extracting(ex -> ((BusinessException) ex).getErrorCode())
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }
}

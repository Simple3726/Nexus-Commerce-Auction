package com.nexus.notification.chat.infrastructure.client;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.io.IOException;
import java.net.ServerSocket;
import java.net.Socket;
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
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class RestDisputeClientAdapterTest {

    private MockRestServiceServer mockServer;
    private RestDisputeClientAdapter adapter;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://commerce-service.local");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        adapter = new RestDisputeClientAdapter(builder.build(), "internal-test-secret");
    }

    @Test
    void getDispute_validInternalResponse_shouldSendInternalTokenOnlyAndMapCanonicalSnapshot() {
        UUID disputeId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID assignedBy = UUID.randomUUID();

        String json = """
                {
                  "success": true,
                  "data": {
                    "disputeId": "%s",
                    "disputeCode": "DSP-1234ABCD",
                    "orderId": "%s",
                    "buyerId": "%s",
                    "buyerName": "Buyer One",
                    "sellerId": "%s",
                    "sellerName": "Seller Two",
                    "itemTitle": "Keychron Q1 Pro",
                    "reasonTitle": "Wrong switch type",
                    "status": "OPEN",
                    "hasVerifiedParticipantUuids": true,
                    "activeAssignedAdmins": [
                      {
                        "adminId": "%s",
                        "assignmentRole": "MODERATOR",
                        "assignedAt": "2026-11-18T00:00:00Z",
                        "assignedBy": "%s"
                      }
                    ],
                    "assignmentVersion": 3
                  }
                }
                """.formatted(disputeId, orderId, buyerId, sellerId, adminId, assignedBy);

        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-1234ABCD"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Internal-Token", "internal-test-secret"))
                .andExpect(headerDoesNotExist("Authorization"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        DisputeSnapshot snapshot = adapter.getDispute("DSP-1234ABCD");
        assertThat(snapshot.disputeId()).isEqualTo(disputeId);
        assertThat(snapshot.disputeCode()).isEqualTo("DSP-1234ABCD");
        assertThat(snapshot.buyerId()).isEqualTo(buyerId);
        assertThat(snapshot.sellerId()).isEqualTo(sellerId);
        assertThat(snapshot.hasVerifiedParticipantUuids()).isTrue();
        assertThat(snapshot.assignmentVersion()).isEqualTo(3L);
        assertThat(snapshot.activeAssignedAdmins()).hasSize(1);
        assertThat(snapshot.isAssignedAdmin(adminId)).isTrue();
        assertThat(snapshot.findAssignedAdmin(adminId).orElseThrow().assignmentRole()).isEqualTo("MODERATOR");
        mockServer.verify();
    }

    @Test
    void getDispute_malformedOrMissingAssignmentsPayload_shouldFailClosed503() {
        UUID disputeId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        for (String badPayload : new String[]{
                // missing activeAssignedAdmins array
                "{\"success\":true,\"data\":{\"disputeId\":\"" + disputeId + "\",\"disputeCode\":\"DSP-1\",\"buyerId\":\"" + buyerId + "\",\"sellerId\":\"" + sellerId + "\",\"hasVerifiedParticipantUuids\":true,\"assignmentVersion\":0}}",
                // non-array activeAssignedAdmins
                "{\"success\":true,\"data\":{\"disputeId\":\"" + disputeId + "\",\"disputeCode\":\"DSP-1\",\"buyerId\":\"" + buyerId + "\",\"sellerId\":\"" + sellerId + "\",\"hasVerifiedParticipantUuids\":true,\"activeAssignedAdmins\":{},\"assignmentVersion\":0}}",
                // invalid adminId UUID
                "{\"success\":true,\"data\":{\"disputeId\":\"" + disputeId + "\",\"disputeCode\":\"DSP-1\",\"buyerId\":\"" + buyerId + "\",\"sellerId\":\"" + sellerId + "\",\"hasVerifiedParticipantUuids\":true,\"activeAssignedAdmins\":[{\"adminId\":\"not-a-uuid\",\"assignmentRole\":\"ADMIN\"}],\"assignmentVersion\":1}}",
                // invalid assignmentRole
                "{\"success\":true,\"data\":{\"disputeId\":\"" + disputeId + "\",\"disputeCode\":\"DSP-1\",\"buyerId\":\"" + buyerId + "\",\"sellerId\":\"" + sellerId + "\",\"hasVerifiedParticipantUuids\":true,\"activeAssignedAdmins\":[{\"adminId\":\"" + UUID.randomUUID() + "\",\"assignmentRole\":\"SUPERUSER\"}],\"assignmentVersion\":1}}",
                // missing/negative assignmentVersion
                "{\"success\":true,\"data\":{\"disputeId\":\"" + disputeId + "\",\"disputeCode\":\"DSP-1\",\"buyerId\":\"" + buyerId + "\",\"sellerId\":\"" + sellerId + "\",\"hasVerifiedParticipantUuids\":true,\"activeAssignedAdmins\":[],\"assignmentVersion\":-1}}"
        }) {
            mockServer.reset();
            mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-1"))
                    .andRespond(withSuccess(badPayload, MediaType.APPLICATION_JSON));

            assertThatThrownBy(() -> adapter.getDispute("DSP-1"))
                    .isInstanceOf(BusinessException.class)
                    .extracting(ex -> ((BusinessException) ex).getErrorCode())
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }

    @Test
    void getDispute_status404_422_401_403_500_shouldMapFailClosedErrors() {
        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-NONE"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> adapter.getDispute("DSP-NONE"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DISPUTE_NOT_FOUND);

        mockServer.reset();
        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-8821"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY));
        assertThatThrownBy(() -> adapter.getDispute("DSP-8821"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);

        mockServer.reset();
        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-AUTH"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(() -> adapter.getDispute("DSP-AUTH"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        mockServer.reset();
        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-ERR"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
        assertThatThrownBy(() -> adapter.getDispute("DSP-ERR"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }

    @Test
    void getDispute_200WithUnverifiedFlagOrLegacyStringId_shouldFailClosed422() {
        UUID disputeId = UUID.randomUUID();
        mockServer.expect(requestTo("http://commerce-service.local/api/v1/internal/commerce/disputes/DSP-8821"))
                .andRespond(withSuccess("""
                        {
                          "success": true,
                          "data": {
                            "disputeId": "%s",
                            "disputeCode": "DSP-8821",
                            "buyerId": "USR-6f5a",
                            "sellerId": "USR-008e",
                            "hasVerifiedParticipantUuids": false
                          }
                        }
                        """.formatted(disputeId), MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> adapter.getDispute("DSP-8821"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
    }

    @Test
    void getDispute_pathTraversalOrTimeout_shouldRejectCleanly() throws IOException {
        assertThatThrownBy(() -> adapter.getDispute("../orders/secret"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);

        try (ServerSocket hangingServer = new ServerSocket(0)) {
            Thread acceptThread = new Thread(() -> {
                try (Socket client = hangingServer.accept()) {
                    Thread.sleep(1500);
                } catch (Exception ignored) {
                }
            });
            acceptThread.setDaemon(true);
            acceptThread.start();

            RestDisputeClientAdapter timeoutAdapter = new RestDisputeClientAdapter(
                    "http://127.0.0.1:" + hangingServer.getLocalPort(), "secret", 150, 150, null);

            assertThatThrownBy(() -> timeoutAdapter.getDispute("DSP-100"))
                    .isInstanceOf(BusinessException.class)
                    .extracting(ex -> ((BusinessException) ex).getErrorCode())
                    .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
        }
    }
}

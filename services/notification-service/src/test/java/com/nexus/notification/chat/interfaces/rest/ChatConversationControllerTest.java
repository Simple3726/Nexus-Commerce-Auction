package com.nexus.notification.chat.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse.ComplaintDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationParticipantResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase.OpenConversationResult;
import com.nexus.notification.chat.application.port.in.ChatReadUseCase;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatConversationStatus;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.infrastructure.security.SecurityConfig;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ChatConversationController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class ChatConversationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ChatConversationUseCase conversationUseCase;

    @MockBean
    private ChatReadUseCase readUseCase;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void chatEndpoints_withoutJwt_shouldReturn401() throws Exception {
        mockMvc.perform(post("/api/v1/chat/conversations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channelType\":\"COMMERCE\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/chat/conversations"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/chat/conversations/{id}/items", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/chat/conversations/{conversationId}/participants", UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(conversationUseCase, readUseCase);
    }

    @Test
    void openOrGetConversation_shouldReturn201OnCreateAnd200OnReuseAndUseJwtIdentity() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-17T10:00:00Z");

        ConversationDetailResponse detail = new ConversationDetailResponse(
                convId,
                ChatChannelType.COMMERCE,
                ChatConversationStatus.ACTIVE,
                List.of(
                        new ConversationParticipantResponse(buyerId, ChatParticipantRole.BUYER, "Buyer", null, now, null, 0),
                        new ConversationParticipantResponse(sellerId, ChatParticipantRole.SELLER, "Shop", null, now, null, 0)
                ),
                null,
                null,
                null,
                now
        );

        when(conversationUseCase.openOrGetConversation(eq(buyerId), eq(false), any()))
                .thenReturn(new OpenConversationResult(detail, true))
                .thenReturn(new OpenConversationResult(detail, false));

        String payload = """
                {
                  "channelType": "COMMERCE",
                  "targetSellerId": "%s",
                  "buyerId": "%s"
                }
                """.formatted(sellerId, UUID.randomUUID());

        mockMvc.perform(post("/api/v1/chat/conversations")
                        .with(jwt().jwt(b -> b.subject(buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.conversationId").value(convId.toString()))
                .andExpect(jsonPath("$.data.channelType").value("COMMERCE"))
                .andExpect(jsonPath("$.data.participants[0].userId").value(buyerId.toString()));

        mockMvc.perform(post("/api/v1/chat/conversations")
                        .with(jwt().jwt(b -> b.subject(buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.conversationId").value(convId.toString()));

        verify(conversationUseCase, org.mockito.Mockito.times(2))
                .openOrGetConversation(eq(buyerId), eq(false), any());
    }

    @Test
    void openOrGetConversation_invalidEnumAndComplaintErrors_shouldReturnExpectedHttpContract() throws Exception {
        UUID callerId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/chat/conversations")
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channelType\":\"UNKNOWN_CHANNEL\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        when(conversationUseCase.openOrGetConversation(eq(callerId), eq(false), any()))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED));

        mockMvc.perform(post("/api/v1/chat/conversations")
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channelType\":\"COMPLAINT\",\"disputeId\":\"DSP-8821\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CHAT_009"));
    }

    @Test
    void getMyConversations_and_getConversationItems_shouldBindQueryParamsAndEnforceErrors() throws Exception {
        UUID callerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-17T11:00:00Z");

        when(conversationUseCase.getMyConversations(callerId, "COMPLAINT", "ADMIN", "DSP-1", 1, 10))
                .thenReturn(new ConversationPageResponse(List.of(), 1, 10, 0, 0, false));

        mockMvc.perform(get("/api/v1/chat/conversations")
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .param("channelType", "COMPLAINT")
                        .param("role", "ADMIN")
                        .param("keyword", "DSP-1")
                        .param("page", "1")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.page").value(1))
                .andExpect(jsonPath("$.data.size").value(10));

        UUID itemId = UUID.randomUUID();
        when(conversationUseCase.getConversationItems(callerId, convId))
                .thenReturn(List.of(new ConversationSharedItemResponse(
                        ChatItemType.PRODUCT,
                        itemId,
                        null,
                        objectMapper.readTree("{\"title\":\"MacBook\"}"),
                        now,
                        now,
                        callerId,
                        callerId,
                        1
                )));

        mockMvc.perform(get("/api/v1/chat/conversations/{conversationId}/items", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].itemType").value("PRODUCT"))
                .andExpect(jsonPath("$.data[0].itemId").value(itemId.toString()))
                .andExpect(jsonPath("$.data[0].itemSnapshot.title").value("MacBook"));

        when(conversationUseCase.getConversationItems(callerId, convId))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));

        mockMvc.perform(get("/api/v1/chat/conversations/{conversationId}/items", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CHAT_003"));
    }

    @Test
    void markConversationAsRead_handlesOptionalAndExplicitBodyPlusSecurityErrorMapping() throws Exception {
        UUID callerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        Instant readAt = Instant.parse("2026-11-18T01:30:00Z");

        when(readUseCase.markConversationAsRead(callerId, convId, null))
                .thenReturn(new MarkConversationReadResponse(convId, callerId, readAt, msgId, 0));

        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.conversationId").value(convId.toString()))
                .andExpect(jsonPath("$.data.userId").value(callerId.toString()))
                .andExpect(jsonPath("$.data.lastReadMessageId").value(msgId.toString()))
                .andExpect(jsonPath("$.data.unreadCount").value(0));

        when(readUseCase.markConversationAsRead(eq(callerId), eq(convId), any()))
                .thenReturn(new MarkConversationReadResponse(convId, callerId, readAt, msgId, 2))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Bad messageId"));

        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lastReadMessageId\":\"" + msgId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unreadCount").value(2));

        // Revoked Admin -> 403 CHAT_005
        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CHAT_005"));

        // Commerce/User unavailable -> 503 CHAT_022
        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("CHAT_022"));

        // Foreign/invalid messageId -> 400 CHAT_001
        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lastReadMessageId\":\"" + msgId + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CHAT_001"));

        // Malformed UUID in JSON -> 400 COMMON_VALIDATION
        mockMvc.perform(patch("/api/v1/chat/conversations/{conversationId}/read", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lastReadMessageId\":\"not-a-uuid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    void addComplaintParticipant_enforcesAdminRoleAndReturns200OrMappedErrors() throws Exception {
        UUID callerId = UUID.randomUUID();
        UUID targetAdminId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-18T02:00:00Z");

        when(conversationUseCase.addComplaintParticipant(eq(callerId), eq(true), eq(convId), any()))
                .thenReturn(new ConversationParticipantResponse(
                        targetAdminId, ChatParticipantRole.MODERATOR, "Moderator Elena", null, now, null, 0))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));

        when(conversationUseCase.addComplaintParticipant(eq(callerId), eq(false), eq(convId), any()))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_ADMIN_REQUIRED));

        // Assigned ADMIN joins assigned MODERATOR -> 200 OK
        mockMvc.perform(post("/api/v1/chat/conversations/{conversationId}/participants", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + targetAdminId + "\",\"role\":\"MODERATOR\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.userId").value(targetAdminId.toString()))
                .andExpect(jsonPath("$.data.role").value("MODERATOR"))
                .andExpect(jsonPath("$.data.unreadCount").value(0));

        // Buyer attempt -> 403 CHAT_004
        mockMvc.perform(post("/api/v1/chat/conversations/{conversationId}/participants", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + targetAdminId + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CHAT_004"));

        // Unassigned/revoked ADMIN -> 403 CHAT_005
        mockMvc.perform(post("/api/v1/chat/conversations/{conversationId}/participants", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + targetAdminId + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CHAT_005"));

        // Downstream unavailable -> 503 CHAT_022
        mockMvc.perform(post("/api/v1/chat/conversations/{conversationId}/participants", convId)
                        .with(jwt().jwt(b -> b.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + targetAdminId + "\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("CHAT_022"));
    }
}

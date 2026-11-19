package com.nexus.notification.chat.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.response.ChatAttachmentResponse;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.DownloadedAttachment;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.SendMessageResult;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import com.nexus.notification.infrastructure.security.SecurityConfig;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ChatMessageController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, ChatUploadExceptionHandler.class})
class ChatMessageControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ChatMessageUseCase messageUseCase;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void unauthenticatedRequests_return401OnAllPhaseEEndpoints() throws Exception {
        UUID convId = UUID.randomUUID();
        UUID attId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/messages"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/chat/conversations/" + convId + "/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(multipart("/api/v1/chat/conversations/" + convId + "/attachments"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(messageUseCase);
    }

    @Test
    void messageHistoryAndSend_enforceStatusCodesAndErrorMapping() throws Exception {
        UUID callerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        Instant ts = Instant.parse("2026-11-18T01:00:00Z");

        ChatMessageResponse msgDto = new ChatMessageResponse(
                msgId, convId, callerId, ChatSenderRole.BUYER, ChatMessageType.TEXT,
                "Hello Shop", "cmsg-1", List.of(), null, ts);

        when(messageUseCase.getMessageHistory(callerId, convId, null, 30))
                .thenReturn(new MessageCursorPageResponse(List.of(msgDto), "cursor-next", true, 30));
        when(messageUseCase.getMessageHistory(callerId, convId, "bad-cursor", 30))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_INVALID_CURSOR));

        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].messageId").value(msgId.toString()))
                .andExpect(jsonPath("$.data.nextCursor").value("cursor-next"))
                .andExpect(jsonPath("$.data.hasMore").value(true));

        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/messages")
                        .param("before", "bad-cursor")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "BUYER"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CHAT_020"));

        // 201 Created on new message, 200 OK on idempotent replay, 409 on payload conflict, 503 on outage
        when(messageUseCase.sendMessage(eq(callerId), eq(convId), any()))
                .thenReturn(new SendMessageResult(msgDto, true))
                .thenReturn(new SendMessageResult(msgDto, false))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_IDEMPOTENCY_CONFLICT))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));

        String body = objectMapper.writeValueAsString(Map.of(
                "messageType", "TEXT",
                "content", "Hello Shop",
                "clientMessageId", "cmsg-1"
        ));

        mockMvc.perform(post("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.messageId").value(msgId.toString()));

        mockMvc.perform(post("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CHAT_023"));

        mockMvc.perform(post("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(callerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("CHAT_022"));
    }

    @Test
    void uploadAndPrivateDownload_setsSecurityHeadersAndRejectsRevokedAdmin403() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID attId = UUID.randomUUID();

        MockMultipartFile jpgFile = new MockMultipartFile(
                "files", "evidence.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x01});

        when(messageUseCase.uploadAttachments(eq(adminId), eq(convId), anyList()))
                .thenReturn(List.of(new UploadedAttachmentResponse(
                        "signed-token-abc", "chat/" + convId + "/2026/11/a.jpg", "evidence.jpg", "image/jpeg", 4)));

        mockMvc.perform(multipart("/api/v1/chat/conversations/" + convId + "/attachments")
                        .file(jpgFile)
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data[0].attachmentToken").value("signed-token-abc"));

        ChatMessageResponse imageMsg = new ChatMessageResponse(
                UUID.randomUUID(),
                convId,
                adminId,
                ChatSenderRole.ADMIN,
                ChatMessageType.IMAGE,
                "Evidence",
                "img-cmsg-1",
                List.of(new ChatAttachmentResponse(
                        attId,
                        "evidence.jpg",
                        "/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download",
                        "image/jpeg",
                        4L,
                        0
                )),
                null,
                Instant.now()
        );
        when(messageUseCase.getMessageHistory(adminId, convId, null, 30))
                .thenReturn(new MessageCursorPageResponse(List.of(imageMsg), null, false, 30));

        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/messages")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].attachments[0].attachmentId").value(attId.toString()))
                .andExpect(jsonPath("$.data.items[0].attachments[0].mediaId").doesNotExist());

        when(messageUseCase.downloadAttachment(adminId, convId, attId))
                .thenReturn(new DownloadedAttachment(new byte[]{1, 2, 3}, "image/jpeg", "evidence.jpg", 3))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));

        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store, must-revalidate"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(content().bytes(new byte[]{1, 2, 3}));

        // Immediately revoked -> 403 CHAT_005 even with same JWT
        mockMvc.perform(get("/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CHAT_005"));
    }
}

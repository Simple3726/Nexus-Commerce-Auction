package com.nexus.notification.chat.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.notification.chat.application.dto.request.AddComplaintParticipantRequest;
import com.nexus.notification.chat.application.dto.request.MarkConversationReadRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationParticipantResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase.OpenConversationResult;
import com.nexus.notification.chat.application.port.in.ChatReadUseCase;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller for Chat Conversations (API 1, API 2), Shared Items (API 5), and Read Receipts (API 6).
 */
@RestController
@RequestMapping("/api/v1/chat/conversations")
@Tag(name = "Chat Conversations", description = "Open/list chat conversations, shared items, and read receipts")
@SecurityRequirement(name = "bearerAuth")
public class ChatConversationController {

    private final ChatConversationUseCase conversationUseCase;
    private final ChatReadUseCase readUseCase;

    public ChatConversationController(
            ChatConversationUseCase conversationUseCase,
            ChatReadUseCase readUseCase
    ) {
        this.conversationUseCase = conversationUseCase;
        this.readUseCase = readUseCase;
    }

    @PostMapping
    @Operation(summary = "Open or get an existing conversation (COMMERCE, AUCTION, COMPLAINT)")
    public ResponseEntity<ApiResponse<ConversationDetailResponse>> openOrGetConversation(
            Authentication authentication,
            @Valid @RequestBody OpenConversationRequest request
    ) {
        UUID callerId = CurrentUser.id(authentication);
        boolean callerIsAdmin = CurrentUser.isAdmin(authentication);

        OpenConversationResult result = conversationUseCase.openOrGetConversation(callerId, callerIsAdmin, request);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(ApiResponse.ok(result.conversation(), traceId()));
    }

    @GetMapping
    @Operation(summary = "List active user conversations filtered by channel, participant role, and keyword")
    public ResponseEntity<ApiResponse<ConversationPageResponse>> getMyConversations(
            Authentication authentication,
            @RequestParam(defaultValue = "ALL") String channelType,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        UUID callerId = CurrentUser.id(authentication);
        ConversationPageResponse response = conversationUseCase.getMyConversations(
                callerId, channelType, role, keyword, page, size
        );
        return ResponseEntity.ok(ApiResponse.ok(response, traceId()));
    }

    @GetMapping("/{conversationId}/items")
    @Operation(summary = "List server-verified products and auctions shared inside a conversation")
    public ResponseEntity<ApiResponse<List<ConversationSharedItemResponse>>> getConversationItems(
            Authentication authentication,
            @PathVariable UUID conversationId
    ) {
        UUID callerId = CurrentUser.id(authentication);
        List<ConversationSharedItemResponse> items = conversationUseCase.getConversationItems(callerId, conversationId);
        return ResponseEntity.ok(ApiResponse.ok(items, traceId()));
    }

    @PatchMapping("/{conversationId}/read")
    @Operation(summary = "Advance caller read watermark and recompute unread_count atomically")
    public ResponseEntity<ApiResponse<MarkConversationReadResponse>> markConversationAsRead(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @Valid @RequestBody(required = false) MarkConversationReadRequest request
    ) {
        UUID callerId = CurrentUser.id(authentication);
        MarkConversationReadResponse response = readUseCase.markConversationAsRead(callerId, conversationId, request);
        return ResponseEntity.ok(ApiResponse.ok(response, traceId()));
    }

    @PostMapping("/{conversationId}/participants")
    @Operation(summary = "Add an assigned active ADMIN/MODERATOR participant into a COMPLAINT conversation (API 7)")
    public ResponseEntity<ApiResponse<ConversationParticipantResponse>> addComplaintParticipant(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @Valid @RequestBody AddComplaintParticipantRequest request
    ) {
        UUID callerId = CurrentUser.id(authentication);
        boolean callerIsAdmin = CurrentUser.isAdmin(authentication);
        ConversationParticipantResponse participant = conversationUseCase.addComplaintParticipant(
                callerId, callerIsAdmin, conversationId, request
        );
        return ResponseEntity.ok(ApiResponse.ok(participant, traceId()));
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}

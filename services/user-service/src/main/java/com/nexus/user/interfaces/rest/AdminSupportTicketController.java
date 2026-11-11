package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.request.TicketReplyRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.service.SupportTicketService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/tickets")
@RequiredArgsConstructor
public class AdminSupportTicketController {

    private final SupportTicketService supportTicketService;

    @GetMapping
    public ApiResponse<List<TicketResponse>> getTickets() {
        List<TicketResponse> tickets = supportTicketService.getAllTickets();
        return ApiResponse.ok(tickets, traceId());
    }

    @GetMapping("/{id}")
    public ApiResponse<TicketResponse> getTicket(@PathVariable String id) {
        TicketResponse ticket = supportTicketService.getTicketByNumber(id);
        return ApiResponse.ok(ticket, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<TicketResponse> createTicket(
            Authentication auth,
            @Valid @RequestBody CreateTicketRequest request
    ) {
        if (auth != null && (request.getUser() == null || request.getUser().getId() == null)) {
            try {
                UUID callerId = CurrentUser.id(auth);
                TicketResponse created = supportTicketService.createCustomerTicket(callerId, request);
                return ApiResponse.ok("Ticket created successfully", created, traceId());
            } catch (Exception ignored) {
            }
        }
        TicketResponse created = supportTicketService.createTicket(request);
        return ApiResponse.ok("Ticket created successfully", created, traceId());
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<TicketResponse> updateStatus(
            @PathVariable String id,
            @RequestBody Map<String, String> body
    ) {
        String status = body.getOrDefault("status", "RESOLVED");
        TicketResponse updated = supportTicketService.updateTicketStatus(id, status);
        return ApiResponse.ok(updated, traceId());
    }

    @PatchMapping("/{id}/assign")
    public ApiResponse<TicketResponse> assignTicket(
            Authentication auth,
            @PathVariable String id,
            @RequestBody Map<String, String> body
    ) {
        UUID assigneeId = null;
        if (body.get("assigneeId") != null && !body.get("assigneeId").isBlank()) {
            try {
                assigneeId = UUID.fromString(body.get("assigneeId").trim());
            } catch (IllegalArgumentException ignored) {}
        } else if (auth != null) {
            try {
                assigneeId = CurrentUser.id(auth);
            } catch (Exception ignored) {}
        }
        String assignedTo = body.getOrDefault("assignedTo", body.getOrDefault("assigneeName", "System Admin"));
        TicketResponse updated = supportTicketService.assignTicket(id, assigneeId, assignedTo);
        return ApiResponse.ok("Ticket assigned successfully", updated, traceId());
    }

    @PostMapping("/{id}/reply")
    public ApiResponse<TicketResponse> replyToTicket(
            Authentication auth,
            @PathVariable String id,
            @RequestBody TicketReplyRequest request
    ) {
        UUID senderId = null;
        if (auth != null) {
            try {
                senderId = CurrentUser.id(auth);
            } catch (Exception ignored) {}
        }
        TicketResponse updated = supportTicketService.addReply(id, senderId, "ADMIN", request);
        return ApiResponse.ok("Reply sent successfully", updated, traceId());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}

package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.request.TicketReplyRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.service.SupportTicketService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tickets")
@RequiredArgsConstructor
@Tag(name = "Support Tickets (Buyer/Seller)", description = "Customer Support Ticket Creation, History & Two-Way Messaging APIs")
public class UserSupportTicketController {

    private final SupportTicketService supportTicketService;

    @GetMapping
    @Operation(summary = "Get my support tickets", description = "Retrieve support tickets submitted by the authenticated Buyer or Seller")
    public ApiResponse<List<TicketResponse>> getMyTickets(
            Authentication auth,
            @RequestParam(required = false) String email
    ) {
        UUID userId = resolveUserId(auth);
        String resolvedEmail = email != null && !email.isBlank() ? email : resolveUserEmail(auth);
        List<TicketResponse> tickets = supportTicketService.getMyTickets(userId, resolvedEmail);
        return ApiResponse.ok(tickets, traceId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get support ticket detail", description = "Retrieve ticket details and conversation timeline by ticket number or ID")
    public ApiResponse<TicketResponse> getTicketDetail(@PathVariable String id) {
        TicketResponse ticket = supportTicketService.getTicketByNumber(id);
        return ApiResponse.ok(ticket, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create support ticket", description = "Submit a new support ticket from Buyer or Seller portal")
    public ApiResponse<TicketResponse> createTicket(
            Authentication auth,
            @Valid @RequestBody CreateTicketRequest request
    ) {
        UUID userId = resolveUserId(auth);
        TicketResponse created = supportTicketService.createCustomerTicket(userId, request);
        return ApiResponse.ok("Support ticket submitted successfully", created, traceId());
    }

    @PostMapping({"/{id}/messages", "/{id}/reply"})
    @Operation(summary = "Send message on support ticket", description = "Append a customer reply to an existing support ticket")
    public ApiResponse<TicketResponse> addMessage(
            Authentication auth,
            @PathVariable String id,
            @RequestBody TicketReplyRequest request
    ) {
        UUID userId = resolveUserId(auth);
        String role = resolveUserRole(auth);
        TicketResponse updated = supportTicketService.addReply(id, userId, role, request);
        return ApiResponse.ok("Message sent successfully", updated, traceId());
    }

    private UUID resolveUserId(Authentication auth) {
        if (auth == null) return null;
        try {
            return CurrentUser.id(auth);
        } catch (Exception e) {
            return null;
        }
    }

    private String resolveUserEmail(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return jwt.getClaimAsString("email");
        }
        return null;
    }

    private String resolveUserRole(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String role = jwt.getClaimAsString("role");
            if (role != null && !role.isBlank()) return role.toUpperCase();
        }
        return "BUYER";
    }

    private String traceId() {
        String id = MDC.get(TraceIdFilter.MDC_KEY);
        return id != null ? id : UUID.randomUUID().toString();
    }
}

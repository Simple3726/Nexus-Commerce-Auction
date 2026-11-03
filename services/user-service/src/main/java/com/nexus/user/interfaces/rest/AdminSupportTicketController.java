package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.service.SupportTicketService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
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
    public ApiResponse<TicketResponse> createTicket(@Valid @RequestBody CreateTicketRequest request) {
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

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}


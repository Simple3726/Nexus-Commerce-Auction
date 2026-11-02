package com.nexus.user.application.service;

import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.response.TicketResponse;

import java.util.List;

public interface SupportTicketService {
    List<TicketResponse> getAllTickets();
    TicketResponse getTicketByNumber(String ticketNumber);
    TicketResponse createTicket(CreateTicketRequest request);
    TicketResponse updateTicketStatus(String ticketNumber, String status);
}


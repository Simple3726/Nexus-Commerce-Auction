package com.nexus.user.application.service;

import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.request.AuctionIncidentRequest;
import com.nexus.user.application.dto.request.TicketReplyRequest;
import com.nexus.user.application.dto.response.TicketResponse;

import java.util.List;
import java.util.UUID;

public interface SupportTicketService {

    List<TicketResponse> getAllTickets();

    List<TicketResponse> getMyTickets(UUID userId, String userEmail);

    TicketResponse getTicketByNumber(String ticketNumber);

    TicketResponse createTicket(CreateTicketRequest request);

    TicketResponse createCustomerTicket(UUID userId, CreateTicketRequest request);

    List<TicketResponse> getAuctionIncidents(UUID auctionId);

    TicketResponse reportAuctionIncident(UUID adminId, UUID auctionId, AuctionIncidentRequest incident);

    TicketResponse updateTicketStatus(String ticketNumber, String status);

    TicketResponse assignTicket(String ticketNumber, UUID assigneeId, String assignedTo);

    TicketResponse addReply(String ticketNumber, UUID senderId, String defaultRole, TicketReplyRequest request);
}

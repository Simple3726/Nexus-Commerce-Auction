package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.service.SupportTicketService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminSupportTicketController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminSupportTicketControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private SupportTicketService supportTicketService;

    private TicketResponse sampleTicket;

    @BeforeEach
    void setUp() {
        sampleTicket = TicketResponse.builder()
                .id("TCK-1001")
                .ticketNumber("TCK-1001")
                .subject("Suspicious Bid Sniping")
                .category("ACCOUNT_SECURITY")
                .priority("HIGH")
                .status("OPEN")
                .assignedTo("Marcus Kane")
                .user(TicketResponse.UserInfo.builder().name("Văn Khánh").email("khanh.van@nexus.com").build())
                .description("Investigate multiple rapid bids.")
                .attachments(List.of())
                .build();
    }

    @Test
    void getTickets_returnsList() throws Exception {
        when(supportTicketService.getAllTickets()).thenReturn(List.of(sampleTicket));

        mockMvc.perform(get("/api/v1/admin/tickets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].ticketNumber").value("TCK-1001"))
                .andExpect(jsonPath("$.data[0].subject").value("Suspicious Bid Sniping"));
    }

    @Test
    void getTicket_returnsDetail() throws Exception {
        when(supportTicketService.getTicketByNumber("TCK-1001")).thenReturn(sampleTicket);

        mockMvc.perform(get("/api/v1/admin/tickets/{id}", "TCK-1001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketNumber").value("TCK-1001"));
    }

    @Test
    void createTicket_success() throws Exception {
        CreateTicketRequest request = CreateTicketRequest.builder()
                .subject("Billing Question")
                .priority("LOW")
                .category("BILLING_ESCROW")
                .build();

        when(supportTicketService.createTicket(any(CreateTicketRequest.class))).thenReturn(sampleTicket);

        mockMvc.perform(post("/api/v1/admin/tickets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketNumber").value("TCK-1001"));
    }
}


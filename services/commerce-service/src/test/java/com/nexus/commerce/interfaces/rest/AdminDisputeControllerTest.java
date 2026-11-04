package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.service.DisputeService;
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
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminDisputeController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminDisputeControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private DisputeService disputeService;

    private DisputeResponse sampleDispute;

    @BeforeEach
    void setUp() {
        sampleDispute = DisputeResponse.builder()
                .id("DSP-8821")
                .priority("high")
                .type("non_delivery")
                .status("OPEN")
                .buyer(DisputeResponse.ParticipantDto.builder().name("Khánh Văn").id("USR-6f5a").trustScore(94).build())
                .seller(DisputeResponse.ParticipantDto.builder().name("Nexus Audio Lab").id("USR-008e").trustScore(88).build())
                .item(DisputeResponse.DisputeItemDto.builder().title("Sony WH-1000XM5").escrowAmount("$349.00 USD").escrowState("locked").build())
                .build();
    }

    @Test
    void getDisputes_returnsList() throws Exception {
        when(disputeService.getAllDisputes()).thenReturn(List.of(sampleDispute));

        mockMvc.perform(get("/api/v1/admin/disputes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value("DSP-8821"))
                .andExpect(jsonPath("$.data[0].buyer.name").value("Khánh Văn"));
    }

    @Test
    void getDispute_returnsDetail() throws Exception {
        when(disputeService.getDisputeByCode("DSP-8821")).thenReturn(sampleDispute);

        mockMvc.perform(get("/api/v1/admin/disputes/{code}", "DSP-8821"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value("DSP-8821"));
    }

    @Test
    void arbitrateDispute_success() throws Exception {
        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("refund_buyer")
                .trustPenalty(25)
                .adminNotes("Counterfeit confirmed.")
                .status("RESOLVED")
                .build();

        DisputeResponse resolved = DisputeResponse.builder()
                .id("DSP-8821")
                .status("RESOLVED")
                .resolutionType("refund_buyer")
                .trustPenalty("25")
                .adminNotes("Counterfeit confirmed.")
                .build();

        when(disputeService.arbitrateDispute(any(ArbitrateDisputeRequest.class))).thenReturn(resolved);

        mockMvc.perform(post("/api/v1/admin/disputes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value("DSP-8821"))
                .andExpect(jsonPath("$.data.status").value("RESOLVED"));
    }
}


package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.realestate.CounterOfferResponse;
import com.nexus.commerce.application.dto.realestate.CreateDepositResponse;
import com.nexus.commerce.application.dto.realestate.CreatePropertyOfferResponse;
import com.nexus.commerce.application.dto.realestate.DepositPaymentOrderResponse;
import com.nexus.commerce.application.dto.realestate.PropertyDepositDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyDepositListItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyOfferDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyOfferListItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyTransactionDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyTransactionListItemResponse;
import com.nexus.commerce.application.dto.realestate.RespondOfferResponse;
import com.nexus.commerce.application.dto.realestate.SignDocumentResponse;
import com.nexus.commerce.application.dto.realestate.TransactionDocumentResponse;
import com.nexus.commerce.application.dto.realestate.VerifyDepositPaymentResponse;
import com.nexus.commerce.application.service.BuyerRealEstateService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class BuyerRealEstateControllerTest {

    private MockMvc mockMvc;

    @Mock
    private BuyerRealEstateService buyerRealEstateService;

    @InjectMocks
    private BuyerRealEstateController controller;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void offerEndpoints_ReturnExpectedResponses() throws Exception {
        when(buyerRealEstateService.getOffers(any(), eq("COUNTERED"), eq(1), eq(10)))
                .thenReturn(List.of(PropertyOfferListItemResponse.builder()
                        .offerId("off-301")
                        .status("COUNTERED")
                        .currentOfferedPrice(new BigDecimal("4350000000"))
                        .lastCounterPrice(new BigDecimal("4420000000"))
                        .build()));

        mockMvc.perform(get("/api/v1/buyer/real-estate/offers")
                        .param("status", "COUNTERED")
                        .param("page", "1")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].offerId").value("off-301"));

        when(buyerRealEstateService.getOfferDetail(eq("off-301"), any()))
                .thenReturn(PropertyOfferDetailResponse.builder()
                        .offerId("off-301")
                        .status("COUNTERED")
                        .currentPrice(new BigDecimal("4420000000"))
                        .build());

        mockMvc.perform(get("/api/v1/buyer/real-estate/offers/off-301"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offerId").value("off-301"));

        when(buyerRealEstateService.createOffer(any(), any()))
                .thenReturn(CreatePropertyOfferResponse.builder()
                        .offerId("off-301")
                        .propertyId("prop-101")
                        .offeredPrice(new BigDecimal("4350000000"))
                        .status("PENDING_SELLER")
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/offers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"propertyId\":\"prop-101\",\"offeredPrice\":4350000000}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message").value("Offer submitted successfully"))
                .andExpect(jsonPath("$.data.status").value("PENDING_SELLER"));

        when(buyerRealEstateService.submitCounterOffer(eq("off-301"), any(), any()))
                .thenReturn(CounterOfferResponse.builder()
                        .offerId("off-301")
                        .currentOfferedPrice(new BigDecimal("4400000000"))
                        .status("PENDING_SELLER")
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/offers/off-301/counter")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"counterPrice\":4400000000,\"message\":\"Chốt 4.4 tỷ\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Counter-offer sent"))
                .andExpect(jsonPath("$.data.currentOfferedPrice").value(4400000000L));

        when(buyerRealEstateService.respondToOffer(eq("off-301"), any(), any()))
                .thenReturn(RespondOfferResponse.builder()
                        .offerId("off-301")
                        .finalAgreedPrice(new BigDecimal("4420000000"))
                        .status("ACCEPTED")
                        .canProceedToDeposit(true)
                        .build());

        mockMvc.perform(patch("/api/v1/buyer/real-estate/offers/off-301/respond")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"ACCEPT\",\"note\":\"Đồng ý\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Offer accepted. Ready for deposit."))
                .andExpect(jsonPath("$.data.canProceedToDeposit").value(true));
    }

    @Test
    void depositEndpoints_ReturnExpectedResponses() throws Exception {
        when(buyerRealEstateService.getDeposits(any(), eq("ESCROW_HELD")))
                .thenReturn(List.of(PropertyDepositListItemResponse.builder()
                        .depositId("dep-401")
                        .status("ESCROW_HELD")
                        .depositAmount(new BigDecimal("100000000"))
                        .build()));

        mockMvc.perform(get("/api/v1/buyer/real-estate/deposits").param("status", "ESCROW_HELD"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].depositId").value("dep-401"));

        when(buyerRealEstateService.getDepositDetail(eq("dep-401"), any()))
                .thenReturn(PropertyDepositDetailResponse.builder()
                        .depositId("dep-401")
                        .status("ESCROW_HELD")
                        .transactionRef("TXN-849201")
                        .build());

        mockMvc.perform(get("/api/v1/buyer/real-estate/deposits/dep-401"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.transactionRef").value("TXN-849201"));

        when(buyerRealEstateService.createDeposit(any(), any()))
                .thenReturn(CreateDepositResponse.builder()
                        .depositId("dep-401")
                        .depositAmount(new BigDecimal("100000000"))
                        .status("AWAITING_PAYMENT")
                        .paymentMethod("QR_PAY")
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/deposits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"offerId\":\"off-301\",\"propertyId\":\"prop-101\",\"depositAmount\":100000000,\"paymentMethod\":\"QR_PAY\",\"agreedTerms\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message").value("Deposit initialized"));

        when(buyerRealEstateService.createDepositPaymentOrder(eq("dep-401"), any(), anyString()))
                .thenReturn(DepositPaymentOrderResponse.builder()
                        .depositId("dep-401")
                        .provider("VNPAY")
                        .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=NEXUS_DEP401_1")
                        .qrDataUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=NEXUS_DEP401_1")
                        .transferCode("NEXUS DEP401")
                        .amount(new BigDecimal("100000000"))
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/deposits/dep-401/generate-qr"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.transferCode").value("NEXUS DEP401"))
                .andExpect(jsonPath("$.data.paymentUrl").exists());

        when(buyerRealEstateService.verifyDepositPayment(eq("dep-401"), any(), any()))
                .thenReturn(VerifyDepositPaymentResponse.builder()
                        .depositId("dep-401")
                        .status("ESCROW_HELD")
                        .transactionRef("TXN-849201")
                        .transactionId("trx-901")
                        .paidAt(Instant.parse("2026-11-02T14:05:12Z"))
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/deposits/dep-401/verify-payment")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"transferCode\":\"NEXUS DEP401\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Deposit payment verified"))
                .andExpect(jsonPath("$.data.status").value("ESCROW_HELD"))
                .andExpect(jsonPath("$.data.transactionId").value("trx-901"));
    }

    @Test
    void transactionEndpoints_ReturnExpectedResponses() throws Exception {
        when(buyerRealEstateService.getTransactions(any(), eq("CONTRACT_SIGNING"), eq(1), eq(10)))
                .thenReturn(List.of(PropertyTransactionListItemResponse.builder()
                        .transactionId("trx-901")
                        .currentStage("CONTRACT_SIGNING")
                        .build()));

        mockMvc.perform(get("/api/v1/buyer/real-estate/transactions")
                        .param("stage", "CONTRACT_SIGNING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].transactionId").value("trx-901"));

        when(buyerRealEstateService.getTransactionDetail(eq("trx-901"), any()))
                .thenReturn(PropertyTransactionDetailResponse.builder()
                        .transactionId("trx-901")
                        .currentStage("CONTRACT_SIGNING")
                        .stages(List.of("OFFER_ACCEPTED", "DEPOSIT_PAID", "LEGAL_REVIEW", "CONTRACT_SIGNING", "COMPLETED"))
                        .build());

        mockMvc.perform(get("/api/v1/buyer/real-estate/transactions/trx-901"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.currentStage").value("CONTRACT_SIGNING"));

        when(buyerRealEstateService.getTransactionDocuments(eq("trx-901"), any()))
                .thenReturn(List.of(TransactionDocumentResponse.builder()
                        .docId("doc-701")
                        .title("Hợp đồng đặt cọc BĐS")
                        .build()));

        mockMvc.perform(get("/api/v1/buyer/real-estate/transactions/trx-901/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].docId").value("doc-701"));

        when(buyerRealEstateService.uploadTransactionDocument(eq("trx-901"), any(), any(), any(), any()))
                .thenReturn(TransactionDocumentResponse.builder()
                        .docId("doc-703")
                        .title("CCCD & Xác nhận độc thân")
                        .docType("IDENTITY_DOC")
                        .verificationStatus("PENDING_REVIEW")
                        .build());

        MockMultipartFile file = new MockMultipartFile("file", "cccd.pdf", "application/pdf", "data".getBytes());
        mockMvc.perform(multipart("/api/v1/buyer/real-estate/transactions/trx-901/documents")
                        .file(file)
                        .param("title", "CCCD & Xác nhận độc thân")
                        .param("docType", "IDENTITY_DOC"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message").value("Document uploaded successfully"))
                .andExpect(jsonPath("$.data.docId").value("doc-703"));

        when(buyerRealEstateService.signTransactionDocument(eq("trx-901"), eq("doc-702"), any(), any()))
                .thenReturn(SignDocumentResponse.builder()
                        .docId("doc-702")
                        .isSignedByBuyer(true)
                        .certificateId("ESIGN-VN-2026-9981")
                        .build());

        mockMvc.perform(post("/api/v1/buyer/real-estate/transactions/trx-901/documents/doc-702/sign")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"otpCode\":\"482910\",\"signatureHash\":\"sha256-9f86d081884c7d659a2feaa0c55ad015\",\"agreedTerms\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Document digitally signed"))
                .andExpect(jsonPath("$.data.certificateId").value("ESIGN-VN-2026-9981"));
    }
}


package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.port.DocumentStorageService;
import com.nexus.commerce.application.dto.realestate.CounterOfferRequest;
import com.nexus.commerce.application.dto.realestate.CounterOfferResponse;
import com.nexus.commerce.application.dto.realestate.CreateDepositRequest;
import com.nexus.commerce.application.dto.realestate.CreateDepositResponse;
import com.nexus.commerce.application.dto.realestate.CreatePropertyOfferRequest;
import com.nexus.commerce.application.dto.realestate.CreatePropertyOfferResponse;
import com.nexus.commerce.application.dto.realestate.DepositPaymentOrderResponse;
import com.nexus.commerce.application.dto.realestate.PropertyDepositDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyOfferDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyTransactionDetailResponse;
import com.nexus.commerce.application.dto.realestate.RespondOfferRequest;
import com.nexus.commerce.application.dto.realestate.RespondOfferResponse;
import com.nexus.commerce.application.dto.realestate.SignDocumentRequest;
import com.nexus.commerce.application.dto.realestate.SignDocumentResponse;
import com.nexus.commerce.application.dto.realestate.TransactionDocumentResponse;
import com.nexus.commerce.application.dto.realestate.VerifyDepositPaymentRequest;
import com.nexus.commerce.application.dto.realestate.VerifyDepositPaymentResponse;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.infrastructure.gateway.vnpay.VnPayGatewayAdapter;
import com.nexus.commerce.infrastructure.persistence.entity.ReOfferNegotiationLogJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyDepositJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyOfferJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyTransactionJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.ReTransactionDocumentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ReOfferNegotiationLogSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyDepositSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyOfferSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyTransactionSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.ReTransactionDocumentSpringDataRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.web.MockMultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BuyerRealEstateServiceImplTest {

    @Mock
    private RePropertyOfferSpringDataRepository offerRepository;
    @Mock
    private ReOfferNegotiationLogSpringDataRepository negotiationLogRepository;
    @Mock
    private RePropertyDepositSpringDataRepository depositRepository;
    @Mock
    private RePropertyTransactionSpringDataRepository transactionRepository;
    @Mock
    private ReTransactionDocumentSpringDataRepository documentRepository;
    @Mock
    private VnPayGatewayAdapter vnPayGatewayAdapter;
    @Mock
    private DocumentStorageService documentStorageService;

    @InjectMocks
    private BuyerRealEstateServiceImpl service;

    private UUID buyerId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.fromString("11111111-1111-4111-8111-111111111111");
    }

    @Test
    void getOffers_WithStatusFilter_ReturnsMappedList() {
        RePropertyOfferJpaEntity offer = RePropertyOfferJpaEntity.builder()
                .offerId("off-301")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .listedPrice(new BigDecimal("4500000000"))
                .currentOfferedPrice(new BigDecimal("4350000000"))
                .lastCounterPrice(new BigDecimal("4420000000"))
                .status("COUNTERED")
                .updatedAt(Instant.parse("2026-11-02T09:30:00Z"))
                .build();

        when(offerRepository.findByStatusIgnoreCaseOrderByUpdatedAtDesc(eq("COUNTERED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(offer)));

        var result = service.getOffers(buyerId, "COUNTERED", 1, 10);

        assertEquals(1, result.size());
        assertEquals("off-301", result.get(0).getOfferId());
        assertEquals("prop-101", result.get(0).getProperty().getId());
        assertEquals("COUNTERED", result.get(0).getStatus());
    }

    @Test
    void getOfferDetail_ReturnsNegotiationHistory() {
        RePropertyOfferJpaEntity offer = RePropertyOfferJpaEntity.builder()
                .offerId("off-301")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .listedPrice(new BigDecimal("4500000000"))
                .currentOfferedPrice(new BigDecimal("4350000000"))
                .lastCounterPrice(new BigDecimal("4420000000"))
                .contingencies("Bao phí sang tên")
                .status("COUNTERED")
                .build();

        ReOfferNegotiationLogJpaEntity log1 = ReOfferNegotiationLogJpaEntity.builder()
                .offerId("off-301")
                .actorRole("BUYER")
                .proposedPrice(new BigDecimal("4350000000"))
                .message("Thanh toán nhanh")
                .createdAt(Instant.parse("2026-11-01T10:00:00Z"))
                .build();

        when(offerRepository.findById("off-301")).thenReturn(Optional.of(offer));
        when(negotiationLogRepository.findByOfferIdOrderByCreatedAtAsc("off-301")).thenReturn(List.of(log1));

        PropertyOfferDetailResponse detail = service.getOfferDetail("off-301", buyerId);

        assertEquals("off-301", detail.getOfferId());
        assertEquals(new BigDecimal("4420000000"), detail.getCurrentPrice());
        assertEquals(1, detail.getNegotiationLogs().size());
        assertEquals("BUYER", detail.getNegotiationLogs().get(0).getActorRole());
    }

    @Test
    void createCounterAndRespondOffer_FullFlowSucceeds() {
        CreatePropertyOfferRequest createReq = CreatePropertyOfferRequest.builder()
                .propertyId("prop-101")
                .offeredPrice(new BigDecimal("4350000000"))
                .paymentPlan("INSTALLMENT")
                .contingencies("Giữ lại nội thất liền tường")
                .validUntil("2026-11-07")
                .message("Thiện chí mua")
                .build();

        when(offerRepository.existsById(anyString())).thenReturn(false);
        when(offerRepository.save(any(RePropertyOfferJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CreatePropertyOfferResponse created = service.createOffer(createReq, buyerId);
        assertNotNull(created.getOfferId());
        assertEquals("PENDING_SELLER", created.getStatus());

        RePropertyOfferJpaEntity existingOffer = RePropertyOfferJpaEntity.builder()
                .offerId("off-301")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .listedPrice(new BigDecimal("4500000000"))
                .currentOfferedPrice(new BigDecimal("4350000000"))
                .lastCounterPrice(new BigDecimal("4420000000"))
                .status("COUNTERED")
                .build();

        when(offerRepository.findById("off-301")).thenReturn(Optional.of(existingOffer));

        CounterOfferResponse countered = service.submitCounterOffer(
                "off-301",
                new CounterOfferRequest(new BigDecimal("4400000000"), "Chốt 4.4 tỷ"),
                buyerId
        );
        assertEquals(new BigDecimal("4400000000"), countered.getCurrentOfferedPrice());
        assertEquals("PENDING_SELLER", countered.getStatus());

        RespondOfferResponse accepted = service.respondToOffer(
                "off-301",
                new RespondOfferRequest("ACCEPT", "Đồng ý mức giá 4.42 tỷ của Seller"),
                buyerId
        );
        assertEquals("ACCEPTED", accepted.getStatus());
        assertTrue(accepted.isCanProceedToDeposit());
        assertEquals(new BigDecimal("4420000000"), accepted.getFinalAgreedPrice());
    }

    @Test
    void depositAndVnPaySandboxPaymentOrder_FullFlowSucceeds() {
        CreateDepositRequest createReq = CreateDepositRequest.builder()
                .offerId("off-301")
                .propertyId("prop-101")
                .depositAmount(new BigDecimal("100000000"))
                .paymentMethod("QR_PAY")
                .agreedTerms(true)
                .build();

        when(depositRepository.existsById(anyString())).thenReturn(false);
        when(depositRepository.save(any(RePropertyDepositJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CreateDepositResponse created = service.createDeposit(createReq, buyerId);
        assertEquals("AWAITING_PAYMENT", created.getStatus());
        assertEquals(new BigDecimal("100000000"), created.getDepositAmount());

        RePropertyDepositJpaEntity depEntity = RePropertyDepositJpaEntity.builder()
                .depositId("dep-401")
                .offerId("off-301")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .buyerId(buyerId)
                .agreedPrice(new BigDecimal("4420000000"))
                .depositAmount(new BigDecimal("100000000"))
                .paymentMethod("QR_PAY")
                .status("AWAITING_PAYMENT")
                .build();

        when(depositRepository.findById("dep-401")).thenReturn(Optional.of(depEntity));
        when(vnPayGatewayAdapter.createPaymentSession(any(Payment.class), anyString(), anyString()))
                .thenReturn(PaymentSessionResult.builder()
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("NEXUS_DEP401_1")
                        .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=NEXUS_DEP401_1")
                        .expiresAt(Instant.parse("2026-11-02T14:15:00Z"))
                        .build());

        DepositPaymentOrderResponse paymentOrder = service.createDepositPaymentOrder("dep-401", buyerId, "127.0.0.1");
        assertEquals("dep-401", paymentOrder.getDepositId());
        assertEquals("NEXUS DEP401", paymentOrder.getTransferCode());
        assertTrue(paymentOrder.getPaymentUrl().startsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"));

        RePropertyTransactionJpaEntity txEntity = RePropertyTransactionJpaEntity.builder()
                .transactionId("trx-901")
                .depositId("dep-401")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .totalValue(new BigDecimal("4420000000"))
                .depositPaid(new BigDecimal("100000000"))
                .currentStage("CONTRACT_SIGNING")
                .buyerId(buyerId)
                .buyerName("Nguyễn Văn A")
                .sellerName("Công ty BĐS Nam Phát")
                .build();

        when(transactionRepository.findByDepositId("dep-401")).thenReturn(Optional.of(txEntity));

        VerifyDepositPaymentResponse verified = service.verifyDepositPayment(
                "dep-401",
                VerifyDepositPaymentRequest.builder()
                        .transferCode("NEXUS DEP401")
                        .vnpResponseCode("00")
                        .vnpTransactionNo("849201")
                        .build(),
                buyerId
        );

        assertEquals("ESCROW_HELD", verified.getStatus());
        assertEquals("TXN-849201", verified.getTransactionRef());
        assertEquals("trx-901", verified.getTransactionId());

        PropertyDepositDetailResponse depDetail = service.getDepositDetail("dep-401", buyerId);
        assertEquals("ESCROW_HELD", depDetail.getStatus());
    }

    @Test
    void transactionDocumentsAndESignature_FullFlowSucceeds() {
        RePropertyTransactionJpaEntity txEntity = RePropertyTransactionJpaEntity.builder()
                .transactionId("trx-901")
                .depositId("dep-401")
                .propertyId("prop-101")
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .legalStatus("Sổ hồng riêng")
                .totalValue(new BigDecimal("4420000000"))
                .depositPaid(new BigDecimal("100000000"))
                .currentStage("CONTRACT_SIGNING")
                .buyerId(buyerId)
                .buyerName("Nguyễn Văn A")
                .sellerName("BĐS Nam Phát")
                .build();

        when(transactionRepository.findById("trx-901")).thenReturn(Optional.of(txEntity));
        when(transactionRepository.existsById("trx-901")).thenReturn(true);

        PropertyTransactionDetailResponse detail = service.getTransactionDetail("trx-901", buyerId);
        assertEquals("trx-901", detail.getTransactionId());
        assertEquals(5, detail.getStages().size());

        when(documentRepository.existsById(anyString())).thenReturn(false);
        when(documentStorageService.put(anyString(), any(), anyLong(), any()))
                .thenReturn("http://localhost:9000/nexus-product-images/re-docs/trx-901/doc-cccd.pdf");
        when(documentRepository.save(any(ReTransactionDocumentJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile file = new MockMultipartFile("file", "cccd.pdf", "application/pdf", "pdf-bytes".getBytes());
        TransactionDocumentResponse uploaded = service.uploadTransactionDocument(
                "trx-901", "CCCD & Xác nhận độc thân", "IDENTITY_DOC", file, buyerId
        );
        assertEquals("PENDING_REVIEW", uploaded.getVerificationStatus());
        assertEquals("IDENTITY_DOC", uploaded.getDocType());
        assertEquals("http://localhost:9000/nexus-product-images/re-docs/trx-901/doc-cccd.pdf", uploaded.getFileUrl());

        ReTransactionDocumentJpaEntity contractDoc = ReTransactionDocumentJpaEntity.builder()
                .docId("doc-702")
                .transactionId("trx-901")
                .title("Hợp đồng mua bán chuyển nhượng")
                .docType("SALES_CONTRACT")
                .verificationStatus("VERIFIED")
                .isSignedByBuyer(false)
                .isSignedBySeller(true)
                .build();

        when(documentRepository.findById("doc-702")).thenReturn(Optional.of(contractDoc));

        SignDocumentResponse signed = service.signTransactionDocument(
                "trx-901",
                "doc-702",
                SignDocumentRequest.builder()
                        .otpCode("482910")
                        .signatureHash("sha256-9f86d081884c7d659a2feaa0c55ad015")
                        .agreedTerms(true)
                        .build(),
                buyerId
        );

        assertTrue(signed.isSignedByBuyer());
        assertTrue(signed.getCertificateId().startsWith("ESIGN-VN-2026-"));
    }
}


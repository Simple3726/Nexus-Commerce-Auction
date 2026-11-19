package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.request.SubmitConciergeRequestDto;
import com.nexus.catalog.application.dto.request.UpdateConciergeRequestStatusDto;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.PrivateConciergeRequestJpaEntity;
import com.nexus.catalog.infrastructure.persistence.PrivateConciergeRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

class PrivateConciergeServiceImplTest {

    private ProductJpaRepository productRepository;
    private ProductDomainEligibilityPolicy domainEligibilityPolicy;
    private PrivateConciergeRequestJpaRepository conciergeRepository;
    private PrivateConciergeServiceImpl service;

    private UUID sellerId;
    private UUID requesterId;
    private UUID productId;
    private ProductJpaEntity luxuryProduct;

    @BeforeEach
    void setUp() {
        productRepository = mock(ProductJpaRepository.class);
        domainEligibilityPolicy = mock(ProductDomainEligibilityPolicy.class);
        conciergeRepository = mock(PrivateConciergeRequestJpaRepository.class);

        PlatformTransactionManager txManager = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
            }

            @Override
            public void rollback(TransactionStatus status) {
            }
        };

        service = new PrivateConciergeServiceImpl(
                productRepository,
                domainEligibilityPolicy,
                conciergeRepository,
                new PostgresConstraintViolationInspector(),
                txManager
        );

        sellerId = UUID.randomUUID();
        requesterId = UUID.randomUUID();
        productId = UUID.randomUUID();
        luxuryProduct = ProductJpaEntity.builder()
                .id(productId)
                .sellerId(sellerId)
                .name("Patek Philippe Grand Complications")
                .status(ProductStatus.ACTIVE)
                .build();
    }

    @Test
    @DisplayName("PRIVATE_SALES requires NDA, stores independent budgetRange, and generates Base32 inquiryCode")
    void submitPrivateSalesAndRealEstateRequests() {
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(luxuryProduct));
        when(domainEligibilityPolicy.requireEligibleForConcierge(luxuryProduct))
                .thenReturn(ProductDomainType.PRIVATE_SALES);

        // Missing NDA on PRIVATE_SALES -> 400 CAT_CONCIERGE_NDA_REQUIRED
        SubmitConciergeRequestDto noNda = new SubmitConciergeRequestDto(
                "Tran Thi B", "+84987654321", "b@nexus.vn", "WHATSAPP_SIGNAL",
                "BESPOKE_ACQUISITION", "100K_500K_USD", "2026-11-20 PM", false, "Interested");
        assertErrorCode(() -> service.submitRequest(productId, requesterId, noNda),
                CatalogErrorCode.CONCIERGE_NDA_REQUIRED);

        // Valid PRIVATE_SALES submission
        UUID createdId = UUID.randomUUID();
        when(conciergeRepository.saveAndFlush(any(PrivateConciergeRequestJpaEntity.class))).thenAnswer(inv -> {
            PrivateConciergeRequestJpaEntity e = inv.getArgument(0);
            e.setId(createdId);
            e.setCreatedAt(Instant.now());
            e.setUpdatedAt(Instant.now());
            return e;
        });

        SubmitConciergeRequestDto validPrivateSales = new SubmitConciergeRequestDto(
                "Tran Thi B", "+84987654321", " ", "whatsapp_signal",
                null, "500K_1M_USD", null, "2026-11-22", "Afternoon", true, "Vault viewing");
        ConciergeRequestResponse resp = service.submitRequest(productId, requesterId, validPrivateSales);

        assertThat(resp.id()).isEqualTo(createdId);
        assertThat(resp.inquiryCode()).matches("^PRV-INQ-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$");
        assertThat(resp.consultationTopic()).isEqualTo("PRIVATE_ACQUISITION");
        assertThat(resp.budgetRange()).isEqualTo("500K_1M_USD");
        assertThat(resp.contactEmail()).isNull();
        assertThat(resp.preferredContactMethod()).isEqualTo("WHATSAPP_SIGNAL");
        assertThat(resp.appointmentWindow()).isEqualTo("2026-11-22 (Afternoon)");
        assertThat(resp.status()).isEqualTo(ConciergeRequestStatus.NEW);

        // REAL_ESTATE allows ndaAccepted = false and defaults PROPERTY_CONSULTATION topic
        when(domainEligibilityPolicy.requireEligibleForConcierge(luxuryProduct))
                .thenReturn(ProductDomainType.REAL_ESTATE);
        SubmitConciergeRequestDto realEstateDto = new SubmitConciergeRequestDto(
                "Buyer RE", "0901234567", "re@nexus.vn", "PHONE",
                null, "20B_50B_VND", "Next Monday", false, "Private tour");
        ConciergeRequestResponse reResp = service.submitRequest(productId, requesterId, realEstateDto);
        assertThat(reResp.consultationTopic()).isEqualTo("PROPERTY_CONSULTATION");
        assertThat(reResp.budgetRange()).isEqualTo("20B_50B_VND");
        assertThat(reResp.ndaAccepted()).isFalse();
    }

    @Test
    @DisplayName("Rejects ineligible domain, self-inquiry, invalid contact method, and oversized budgetRange")
    void submitConciergeGuards() {
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(luxuryProduct));
        when(domainEligibilityPolicy.requireEligibleForConcierge(luxuryProduct))
                .thenReturn(ProductDomainType.PRIVATE_SALES);

        SubmitConciergeRequestDto valid = new SubmitConciergeRequestDto(
                "Name", "0901234567", "a@b.com", "EMAIL",
                "TOPIC", "1M+", "Window", true, "Msg");

        // Self inquiry
        assertErrorCode(() -> service.submitRequest(productId, sellerId, valid),
                CatalogErrorCode.CONCIERGE_SELF_INQUIRY_FORBIDDEN);

        // Invalid preferredContactMethod
        SubmitConciergeRequestDto badMethod = new SubmitConciergeRequestDto(
                "Name", "0901234567", "a@b.com", "CARRIER_PIGEON",
                "TOPIC", "1M+", "Window", true, "Msg");
        assertErrorCode(() -> service.submitRequest(productId, requesterId, badMethod),
                CatalogErrorCode.INVALID_REQUEST);

        // Budget range > 100 chars
        SubmitConciergeRequestDto badBudget = new SubmitConciergeRequestDto(
                "Name", "0901234567", "a@b.com", "PHONE",
                "TOPIC", "X".repeat(101), "Window", true, "Msg");
        assertErrorCode(() -> service.submitRequest(productId, requesterId, badBudget),
                CatalogErrorCode.INVALID_REQUEST);

        // Wrong domain
        when(domainEligibilityPolicy.requireEligibleForConcierge(luxuryProduct))
                .thenThrow(new BusinessException(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE));
        assertErrorCode(() -> service.submitRequest(productId, requesterId, valid),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
    }

    @Test
    @DisplayName("Retries REQUIRES_NEW only when uq_concierge_requests_inquiry_code collides, never on FK/CHECK")
    void inquiryCodeRetryPolicy() {
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(luxuryProduct));
        when(domainEligibilityPolicy.requireEligibleForConcierge(luxuryProduct))
                .thenReturn(ProductDomainType.PRIVATE_SALES);

        DataIntegrityViolationException codeCollision = new DataIntegrityViolationException(
                "collision",
                new ConstraintViolationException("collision", new SQLException("23505", "23505"),
                        PostgresConstraintViolationInspector.UQ_CONCIERGE_REQUESTS_INQUIRY_CODE));
        when(conciergeRepository.saveAndFlush(any()))
                .thenThrow(codeCollision)
                .thenAnswer(inv -> {
                    PrivateConciergeRequestJpaEntity e = inv.getArgument(0);
                    e.setId(UUID.randomUUID());
                    return e;
                });

        SubmitConciergeRequestDto dto = new SubmitConciergeRequestDto(
                "Buyer", "0901234567", null, "PHONE", null, "2M USD", null, true, null);
        ConciergeRequestResponse resp = service.submitRequest(productId, requesterId, dto);
        assertThat(resp.inquiryCode()).startsWith("PRV-INQ-");
        verify(conciergeRepository, times(2)).saveAndFlush(any());

        // Non-inquiry-code constraint error fails immediately on first attempt without retry
        DataIntegrityViolationException checkViolation = new DataIntegrityViolationException(
                "check",
                new ConstraintViolationException("check", new SQLException("23514", "23514"),
                        "ck_concierge_budget_range_not_blank"));
        doThrow(checkViolation).when(conciergeRepository).saveAndFlush(any());
        assertThatThrownBy(() -> service.submitRequest(productId, requesterId, dto))
                .isSameAs(checkViolation);
    }

    @Test
    @DisplayName("Status updates normalize SCHEDULED -> CONSULTATION_SCHEDULED and enforce ownership/terminal states")
    void statusTransitionsCancellationAndAuthorization() {
        UUID reqId = UUID.randomUUID();
        PrivateConciergeRequestJpaEntity entity = PrivateConciergeRequestJpaEntity.builder()
                .id(reqId)
                .inquiryCode("PRV-INQ-ABCDEFGHJK")
                .productId(productId)
                .requesterId(requesterId)
                .status(ConciergeRequestStatus.NEW)
                .ndaAccepted(true)
                .build();

        when(conciergeRepository.findByIdForUpdate(reqId)).thenReturn(Optional.of(entity));
        when(productRepository.findById(productId)).thenReturn(Optional.of(luxuryProduct));
        when(conciergeRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        // Legacy alias "SCHEDULED" normalizes cleanly to CONSULTATION_SCHEDULED
        ConciergeRequestResponse scheduled = service.updateRequestStatus(
                reqId, sellerId, CatalogActorRole.SELLER, new UpdateConciergeRequestStatusDto("scheduled"));
        assertThat(scheduled.status()).isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);

        // Cannot regress CONSULTATION_SCHEDULED -> CONTACTED
        assertErrorCode(() -> service.updateRequestStatus(
                        reqId, sellerId, CatalogActorRole.SELLER,
                        new UpdateConciergeRequestStatusDto(ConciergeRequestStatus.CONTACTED)),
                CatalogErrorCode.CONCIERGE_INVALID_STATE_TRANSITION);

        // Seller closes request
        ConciergeRequestResponse closed = service.updateRequestStatus(
                reqId, sellerId, CatalogActorRole.SELLER,
                new UpdateConciergeRequestStatusDto(ConciergeRequestStatus.CLOSED));
        assertThat(closed.status()).isEqualTo(ConciergeRequestStatus.CLOSED);

        // Cannot cancel once CLOSED
        assertErrorCode(() -> service.cancelRequest(reqId, requesterId),
                CatalogErrorCode.CONCIERGE_INVALID_STATE_TRANSITION);

        // Unrelated user cannot cancel or read
        entity.setStatus(ConciergeRequestStatus.CONTACTED);
        when(conciergeRepository.findById(reqId)).thenReturn(Optional.of(entity));
        assertErrorCode(() -> service.cancelRequest(reqId, UUID.randomUUID()),
                CatalogErrorCode.CONCIERGE_REQUEST_ACCESS_DENIED);
        assertErrorCode(() -> service.getRequestDetail(reqId, UUID.randomUUID(), CatalogActorRole.SELLER),
                CatalogErrorCode.CONCIERGE_REQUEST_ACCESS_DENIED);
        assertThat(service.cancelRequest(reqId, requesterId).status()).isEqualTo(ConciergeRequestStatus.CANCELLED);

        // Buyer cannot list seller concierge requests
        assertErrorCode(() -> service.listSellerProductRequests(
                        productId, requesterId, CatalogActorRole.BUYER, null, 0, 20),
                CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);

        // List my requests works cleanly
        when(conciergeRepository.findRequesterRequests(eq(requesterId), eq(null), eq(null), any()))
                .thenReturn(new PageImpl<>(List.of(entity)));
        when(productRepository.findAllById(any())).thenReturn(List.of(luxuryProduct));
        assertThat(service.listMyRequests(requesterId, null, null, 0, 20).items()).hasSize(1);
    }

    private static void assertErrorCode(
            org.assertj.core.api.ThrowableAssert.ThrowingCallable action,
            CatalogErrorCode expectedCode
    ) {
        assertThatThrownBy(action)
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(expectedCode));
    }
}

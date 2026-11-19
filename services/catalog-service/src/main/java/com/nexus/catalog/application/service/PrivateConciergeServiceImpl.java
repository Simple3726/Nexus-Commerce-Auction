package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SubmitConciergeRequestDto;
import com.nexus.catalog.application.dto.request.UpdateConciergeRequestStatusDto;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.PrivateConciergeRequestJpaEntity;
import com.nexus.catalog.infrastructure.persistence.PrivateConciergeRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Application service implementation for BE2-04 Private Concierge APIs ({@code API 07..12}).
 */
@Service
public class PrivateConciergeServiceImpl implements PrivateConciergeService {

    static final int MAX_INQUIRY_CODE_RETRY_ATTEMPTS = 3;
    private static final String INQUIRY_CODE_PREFIX = "PRV-INQ-";
    private static final char[] BASE32_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private static final int INQUIRY_CODE_RANDOM_LENGTH = 10;
    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private static final Set<String> ALLOWED_CONTACT_METHODS = Set.of(
            "PHONE",
            "EMAIL",
            "WHATSAPP_SIGNAL",
            "PRIVATE_CONCIERGE_CALL",
            "IN_PERSON"
    );

    private final ProductJpaRepository productRepository;
    private final ProductDomainEligibilityPolicy domainEligibilityPolicy;
    private final PrivateConciergeRequestJpaRepository conciergeRepository;
    private final PostgresConstraintViolationInspector constraintInspector;
    private final TransactionTemplate transactionTemplate;
    private final TransactionTemplate readOnlyTemplate;
    private final TransactionTemplate requiresNewTemplate;
    private final SecureRandom secureRandom = new SecureRandom();

    @Autowired
    public PrivateConciergeServiceImpl(
            ProductJpaRepository productRepository,
            ProductDomainEligibilityPolicy domainEligibilityPolicy,
            PrivateConciergeRequestJpaRepository conciergeRepository,
            PostgresConstraintViolationInspector constraintInspector,
            PlatformTransactionManager transactionManager
    ) {
        this.productRepository = productRepository;
        this.domainEligibilityPolicy = domainEligibilityPolicy;
        this.conciergeRepository = conciergeRepository;
        this.constraintInspector = constraintInspector;
        this.transactionTemplate = new TransactionTemplate(transactionManager);

        TransactionTemplate readOnly = new TransactionTemplate(transactionManager);
        readOnly.setReadOnly(true);
        this.readOnlyTemplate = readOnly;

        TransactionTemplate requiresNew = new TransactionTemplate(transactionManager);
        requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.requiresNewTemplate = requiresNew;
    }

    @Override
    public ConciergeRequestResponse submitRequest(
            UUID productId,
            UUID requesterId,
            SubmitConciergeRequestDto request
    ) {
        requireAuthenticatedActor(requesterId);
        if (productId == null || request == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }

        String contactName = requireNonBlankTrimmed(request.contactName(), 150);
        String contactPhone = requireNonBlankTrimmed(request.contactPhone(), 30);
        String contactEmail = trimToNullBounded(request.contactEmail(), 150);
        String preferredContactMethod = normalizeAndValidateContactMethod(request.preferredContactMethod());
        String budgetRange = trimToNullBounded(request.budgetRange(), 100);
        String appointmentWindow = request.resolvedAppointmentWindow();
        String message = trimToNull(request.message());

        ProductJpaEntity product = Objects.requireNonNull(readOnlyTemplate.execute(tx ->
                productRepository.findByIdAndDeletedAtIsNull(productId)
                        .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND))
        ));

        ProductDomainType domainType = domainEligibilityPolicy.requireEligibleForConcierge(product);

        if (requesterId.equals(product.getSellerId())) {
            throw new BusinessException(CatalogErrorCode.CONCIERGE_SELF_INQUIRY_FORBIDDEN);
        }

        boolean ndaAccepted = Boolean.TRUE.equals(request.ndaAccepted());
        if (domainType == ProductDomainType.PRIVATE_SALES && !ndaAccepted) {
            throw new BusinessException(CatalogErrorCode.CONCIERGE_NDA_REQUIRED);
        }

        String consultationTopic = resolveConsultationTopic(request.consultationTopic(), domainType);

        for (int attempt = 1; attempt <= MAX_INQUIRY_CODE_RETRY_ATTEMPTS; attempt++) {
            String inquiryCode = generateCandidateInquiryCode();
            try {
                PrivateConciergeRequestJpaEntity saved = Objects.requireNonNull(requiresNewTemplate.execute(tx ->
                        conciergeRepository.saveAndFlush(
                                PrivateConciergeRequestJpaEntity.builder()
                                        .inquiryCode(inquiryCode)
                                        .productId(productId)
                                        .requesterId(requesterId)
                                        .contactName(contactName)
                                        .contactPhone(contactPhone)
                                        .contactEmail(contactEmail)
                                        .preferredContactMethod(preferredContactMethod)
                                        .consultationTopic(consultationTopic)
                                        .appointmentWindow(appointmentWindow)
                                        .budgetRange(budgetRange)
                                        .ndaAccepted(ndaAccepted)
                                        .message(message)
                                        .status(ConciergeRequestStatus.NEW)
                                        .build()
                        )
                ));
                return toResponse(saved, product.getName());
            } catch (DataIntegrityViolationException ex) {
                if (constraintInspector.isConstraintViolation(
                        ex, PostgresConstraintViolationInspector.UQ_CONCIERGE_REQUESTS_INQUIRY_CODE)
                        && attempt < MAX_INQUIRY_CODE_RETRY_ATTEMPTS) {
                    continue;
                }
                throw ex;
            }
        }
        throw new BusinessException(CatalogErrorCode.CATALOG_UNAVAILABLE);
    }

    @Override
    public PageResponse<ConciergeRequestResponse> listMyRequests(
            UUID requesterId,
            ConciergeRequestStatus status,
            UUID productId,
            int page,
            int limit
    ) {
        requireAuthenticatedActor(requesterId);
        Pageable pageable = createPageable(page, limit);
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            Page<PrivateConciergeRequestJpaEntity> entities =
                    conciergeRepository.findRequesterRequests(requesterId, productId, status, pageable);
            return mapPageWithProductNames(entities);
        }));
    }

    @Override
    public ConciergeRequestResponse getRequestDetail(UUID requestId, UUID actorId, CatalogActorRole role) {
        requireAuthenticatedActor(actorId);
        if (requestId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            PrivateConciergeRequestJpaEntity entity = conciergeRepository.findById(requestId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_NOT_FOUND));
            ProductJpaEntity product = productRepository.findById(entity.getProductId()).orElse(null);

            if (!canAccessRequest(entity, product, actorId, role)) {
                throw new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_ACCESS_DENIED);
            }
            return toResponse(entity, product != null ? product.getName() : null);
        }));
    }

    @Override
    public ConciergeRequestResponse cancelRequest(UUID requestId, UUID requesterId) {
        requireAuthenticatedActor(requesterId);
        if (requestId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return Objects.requireNonNull(transactionTemplate.execute(tx -> {
            PrivateConciergeRequestJpaEntity entity = conciergeRepository.findByIdForUpdate(requestId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_NOT_FOUND));

            if (!requesterId.equals(entity.getRequesterId())) {
                throw new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_ACCESS_DENIED);
            }
            if (!entity.getStatus().canTransitionTo(ConciergeRequestStatus.CANCELLED, true)) {
                throw new BusinessException(CatalogErrorCode.CONCIERGE_INVALID_STATE_TRANSITION);
            }

            entity.setStatus(ConciergeRequestStatus.CANCELLED);
            PrivateConciergeRequestJpaEntity saved = conciergeRepository.saveAndFlush(entity);
            String productName = productRepository.findById(saved.getProductId())
                    .map(ProductJpaEntity::getName)
                    .orElse(null);
            return toResponse(saved, productName);
        }));
    }

    @Override
    public PageResponse<ConciergeRequestResponse> listSellerProductRequests(
            UUID productId,
            UUID actorId,
            CatalogActorRole role,
            ConciergeRequestStatus status,
            int page,
            int limit
    ) {
        requireSellerOrAdmin(actorId, role);
        if (productId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        Pageable pageable = createPageable(page, limit);
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(productId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
            if (role != CatalogActorRole.ADMIN && !actorId.equals(product.getSellerId())) {
                throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
            }
            Page<PrivateConciergeRequestJpaEntity> entities =
                    conciergeRepository.findProductRequests(productId, status, pageable);
            return PageResponse.from(entities.map(entity -> toResponse(entity, product.getName())));
        }));
    }

    @Override
    public ConciergeRequestResponse updateRequestStatus(
            UUID requestId,
            UUID actorId,
            CatalogActorRole role,
            UpdateConciergeRequestStatusDto request
    ) {
        requireSellerOrAdmin(actorId, role);
        if (requestId == null || request == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        ConciergeRequestStatus targetStatus = request.toCanonicalStatus();

        return Objects.requireNonNull(transactionTemplate.execute(tx -> {
            PrivateConciergeRequestJpaEntity entity = conciergeRepository.findByIdForUpdate(requestId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_NOT_FOUND));

            ProductJpaEntity product = productRepository.findById(entity.getProductId())
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

            if (role != CatalogActorRole.ADMIN && !actorId.equals(product.getSellerId())) {
                throw new BusinessException(CatalogErrorCode.CONCIERGE_REQUEST_ACCESS_DENIED);
            }
            if (!entity.getStatus().canTransitionTo(targetStatus, false)) {
                throw new BusinessException(CatalogErrorCode.CONCIERGE_INVALID_STATE_TRANSITION);
            }

            entity.setStatus(targetStatus);
            PrivateConciergeRequestJpaEntity saved = conciergeRepository.saveAndFlush(entity);
            return toResponse(saved, product.getName());
        }));
    }

    String generateCandidateInquiryCode() {
        for (int check = 0; check < 5; check++) {
            String candidate = randomBase32InquiryCode();
            if (!conciergeRepository.existsByInquiryCode(candidate)) {
                return candidate;
            }
        }
        return randomBase32InquiryCode();
    }

    private String randomBase32InquiryCode() {
        StringBuilder sb = new StringBuilder(INQUIRY_CODE_PREFIX.length() + INQUIRY_CODE_RANDOM_LENGTH);
        sb.append(INQUIRY_CODE_PREFIX);
        for (int i = 0; i < INQUIRY_CODE_RANDOM_LENGTH; i++) {
            sb.append(BASE32_ALPHABET[secureRandom.nextInt(BASE32_ALPHABET.length)]);
        }
        return sb.toString();
    }

    private PageResponse<ConciergeRequestResponse> mapPageWithProductNames(
            Page<PrivateConciergeRequestJpaEntity> entities
    ) {
        Set<UUID> productIds = entities.getContent().stream()
                .map(PrivateConciergeRequestJpaEntity::getProductId)
                .collect(Collectors.toSet());
        Map<UUID, String> namesById = new HashMap<>();
        if (!productIds.isEmpty()) {
            for (ProductJpaEntity product : productRepository.findAllById(productIds)) {
                namesById.put(product.getId(), product.getName());
            }
        }
        return PageResponse.from(entities.map(entity -> toResponse(entity, namesById.get(entity.getProductId()))));
    }

    private ConciergeRequestResponse toResponse(PrivateConciergeRequestJpaEntity entity, String productName) {
        return new ConciergeRequestResponse(
                entity.getId(),
                entity.getInquiryCode(),
                entity.getProductId(),
                productName,
                entity.getRequesterId(),
                entity.getContactName(),
                entity.getContactPhone(),
                entity.getContactEmail(),
                entity.getPreferredContactMethod(),
                entity.getConsultationTopic(),
                entity.getBudgetRange(),
                entity.getAppointmentWindow(),
                entity.isNdaAccepted(),
                entity.getMessage(),
                entity.getStatus(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }

    private boolean canAccessRequest(
            PrivateConciergeRequestJpaEntity entity,
            ProductJpaEntity product,
            UUID actorId,
            CatalogActorRole role
    ) {
        if (actorId.equals(entity.getRequesterId())) {
            return true;
        }
        if (role == CatalogActorRole.ADMIN) {
            return true;
        }
        return role == CatalogActorRole.SELLER
                && product != null
                && actorId.equals(product.getSellerId());
    }

    private static String normalizeAndValidateContactMethod(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_CONTACT_METHODS.contains(normalized)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return normalized;
    }

    private static String resolveConsultationTopic(String rawTopic, ProductDomainType domainType) {
        String trimmed = trimToNullBounded(rawTopic, 50);
        if (trimmed != null) {
            return trimmed;
        }
        return domainType == ProductDomainType.PRIVATE_SALES
                ? "PRIVATE_ACQUISITION"
                : "PROPERTY_CONSULTATION";
    }

    private static Pageable createPageable(int page, int limit) {
        int normalizedPage = Math.max(0, page);
        int normalizedLimit = limit <= 0 ? DEFAULT_PAGE_SIZE : Math.min(limit, MAX_PAGE_SIZE);
        Sort sort = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
        return PageRequest.of(normalizedPage, normalizedLimit, sort);
    }

    private static void requireAuthenticatedActor(UUID actorId) {
        if (actorId == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
        }
    }

    private static void requireSellerOrAdmin(UUID actorId, CatalogActorRole role) {
        requireAuthenticatedActor(actorId);
        if (role != CatalogActorRole.SELLER && role != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }
    }

    private static String requireNonBlankTrimmed(String value, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return trimmed;
    }

    private static String trimToNullBounded(String value, int maxLength) {
        String trimmed = trimToNull(value);
        if (trimmed != null && trimmed.length() > maxLength) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return trimmed;
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}

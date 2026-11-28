package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.application.policy.CategorySlugGenerator;
import com.nexus.catalog.application.port.CategoryHierarchyLockManager;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.common.exception.BusinessException;
import com.nexus.catalog.domain.event.CategoryCreatedEvent;
import com.nexus.catalog.domain.event.CategoryDeletedEvent;
import com.nexus.catalog.domain.event.CategoryMappingReviewedEvent;
import com.nexus.catalog.domain.event.CategoryUpdatedEvent;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Collections;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse;

/**
 * Transactional internal implementation of category creation and mapping
 * review. Database V5/V6 constraints remain the final concurrency-safe
 * backstop; this service supplies deterministic business errors before write.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryManagementServiceImpl implements CategoryManagementService {

    private static final String ACTIVE_STATUS = "ACTIVE";

    private final CategoryJpaRepository categoryRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;
    private final CategoryMappingRequestJpaRepository categoryMappingRequestRepository;
    private final SellerVerificationService sellerVerificationService;
    private final CategoryHierarchyLockManager hierarchyLockManager;
    private final ProductJpaRepository productRepository;
    private final ProductCategoryMembershipJpaRepository productCategoryMembershipRepository;
    private final JdbcTemplate jdbcTemplate;
    private final CatalogOutboxPublisher outboxPublisher;

    @Override
    @Transactional
    public ManagedCategoryResponse createGlobalCategory(
            CategoryManagementActor actor,
            CreateGlobalCategoryCommand command
    ) {
        requireAdmin(actor);
        requireCommand(command);

        hierarchyLockManager.acquireHierarchyMutationLock();

        ParentContext parent = resolveParent(command.parentId(), CategoryScope.GLOBAL, null);
        com.nexus.catalog.domain.model.ProductDomainType domainType = com.nexus.catalog.domain.model.ProductDomainType.STANDARD;
        if (command.parentId() != null) {
            CategoryJpaEntity parentEntity = categoryRepository.findById(command.parentId()).orElse(null);
            if (parentEntity != null && parentEntity.getDomainType() != null) {
                domainType = parentEntity.getDomainType();
            }
        }
        String cleanName = requireName(command.name());
        String slug = resolveUniqueCategorySlug(cleanName, CategoryScope.GLOBAL, null, null);
        CategoryJpaEntity category = categoryRepository.save(CategoryJpaEntity.builder()
                .name(cleanName)
                .slug(slug)
                .parentId(command.parentId())
                .level(parent.nextLevel())
                .scope(CategoryScope.GLOBAL)
                .status(ACTIVE_STATUS)
                .domainType(domainType)
                .createdBy(actor.userId())
                .updatedBy(actor.userId())
                .build());

        outboxPublisher.publish(
                "CATEGORY",
                "catalog.category_created.v1",
                category.getId(),
                new CategoryCreatedEvent(
                        category.getId(),
                        category.getName(),
                        category.getParentId(),
                        category.getLevel(),
                        category.getScope().name(),
                        category.getStatus(),
                        category.getCreatedBy(),
                        category.getCreatedAt() != null ? category.getCreatedAt() : Instant.now()
                )
        );

        return toCategoryResponse(category, null);
    }

    @Override
    @Transactional
    public ManagedCategoryResponse createStoreCategory(
            CategoryManagementActor actor,
            CreateStoreCategoryCommand command
    ) {
        requireCommand(command);
        UUID sellerId = resolveStoreOwner(actor, command.targetSellerId());
        UUID globalCategoryId = requireId(command.globalCategoryId(), "globalCategoryId");

        // Lock acquired after resolveStoreOwner (no lock held during network calls)
        hierarchyLockManager.acquireHierarchyMutationLock();

        List<CategoryJpaEntity> targetGlobalLineage = requireValidLineage(
                globalCategoryId, CategoryScope.GLOBAL, null);
        ParentContext parent = resolveParent(command.parentId(), CategoryScope.STORE, sellerId);
        validateStoreParentTargetCompatibility(parent.parentId(), globalCategoryId, targetGlobalLineage);

        String cleanName = requireName(command.name());
        String slug = resolveUniqueCategorySlug(cleanName, CategoryScope.STORE, sellerId, null);
        CategoryJpaEntity category = categoryRepository.save(CategoryJpaEntity.builder()
                .name(cleanName)
                .slug(slug)
                .parentId(command.parentId())
                .level(parent.nextLevel())
                .scope(CategoryScope.STORE)
                .sellerId(sellerId)
                .status(ACTIVE_STATUS)
                .createdBy(actor.userId())
                .updatedBy(actor.userId())
                .description(command.description() != null ? command.description().trim() : null)
                .build());

        Instant now = Instant.now();
        UUID targetGlobalId = targetGlobalLineage.getFirst().getId();
        String reason = (command.requestReason() != null && !command.requestReason().isBlank())
                ? command.requestReason().trim()
                : null;

        CategoryMappingRequestJpaEntity request = categoryMappingRequestRepository.save(
                CategoryMappingRequestJpaEntity.builder()
                        .storeCategoryId(category.getId())
                        .globalCategoryId(targetGlobalId)
                        .status(StoreCategoryGlobalMappingStatus.PENDING)
                        .requestedBy(actor.userId())
                        .requestedAt(now)
                        .requestReason(reason)
                        .build());

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.save(
                StoreCategoryGlobalMappingJpaEntity.builder()
                        .storeCategoryId(category.getId())
                        .currentRequestId(request.getId())
                        .globalCategoryId(targetGlobalId)
                        .status(StoreCategoryGlobalMappingStatus.PENDING)
                        .requestedBy(actor.userId())
                        .requestedAt(now)
                        .requestReason(reason)
                        .build());

        outboxPublisher.publish(
                "CATEGORY_MAPPING",
                "catalog.category_mapping_requested.v1",
                category.getId(),
                Map.of(
                        "requestId", request.getId(),
                        "storeCategoryId", category.getId(),
                        "storeCategoryName", category.getName(),
                        "globalCategoryId", targetGlobalId,
                        "sellerId", sellerId,
                        "requestedBy", actor.userId(),
                        "requestedAt", now.toString(),
                        "requestReason", reason != null ? reason : "",
                        "requestedReason", reason != null ? reason : ""
                )
        );

        return toCategoryResponse(category, toMappingResponse(mapping));
    }

    @Override
    @Transactional
    public StoreCategoryMappingResponse reviewStoreCategoryMapping(
            CategoryManagementActor actor,
            ReviewStoreCategoryMappingCommand command
    ) {
        requireAdmin(actor);
        requireCommand(command);
        UUID storeCategoryId = requireId(command.storeCategoryId(), "storeCategoryId");
        MappingReviewDecision decision = requireDecision(command.decision());
        String reason = normalizeReviewReason(decision, command.reason());

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findByStoreCategoryIdForUpdate(storeCategoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND));
        if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.PENDING) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
        }

        if (mapping.getCurrentRequestId() == null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                    "Mapping request reference is missing");
        }

        CategoryMappingRequestJpaEntity currentRequest = categoryMappingRequestRepository
                .findByIdForUpdate(mapping.getCurrentRequestId())
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Mapping request not found"));
        if (currentRequest.getStatus() != StoreCategoryGlobalMappingStatus.PENDING) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
        }

        executeReview(actor, mapping, currentRequest, decision, reason, false);

        return toMappingResponse(mapping);
    }

    @Override
    @Transactional
    public com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse reviewAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            MappingReviewDecision decision,
            String rawReason
    ) {
        requireAdmin(actor);
        UUID requestId = requireId(mappingRequestId, "mappingRequestId");
        MappingReviewDecision reviewDecision = requireDecision(decision);
        String reason = normalizeReviewReason(reviewDecision, rawReason);

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findByCurrentRequestIdForUpdate(requestId)
                .or(() -> mappingRepository.findByStoreCategoryIdForUpdate(requestId))
                .orElse(null);

        if (mapping == null) {
            categoryMappingRequestRepository.findById(requestId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                            "Category mapping request not found"));
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                    "Mapping request is no longer the current active request");
        }

        if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.PENDING) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                    "Store category mapping has already been reviewed");
        }

        UUID effectiveRequestId = (mapping.getCurrentRequestId() != null)
                ? mapping.getCurrentRequestId()
                : requestId;

        CategoryMappingRequestJpaEntity currentRequest = categoryMappingRequestRepository
                .findByIdForUpdate(effectiveRequestId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Mapping request not found"));

        if (currentRequest.getStatus() != StoreCategoryGlobalMappingStatus.PENDING) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                    "Mapping request has already been reviewed");
        }
        if (!Objects.equals(mapping.getStoreCategoryId(), currentRequest.getStoreCategoryId())
                || !Objects.equals(mapping.getGlobalCategoryId(), currentRequest.getGlobalCategoryId())) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                    "Mapping request and current mapping mismatch");
        }

        executeReview(actor, mapping, currentRequest, reviewDecision, reason, true);

        return new com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse(
                currentRequest.getId(),
                mapping.getStoreCategoryId(),
                mapping.getGlobalCategoryId(),
                mapping.getStatus(),
                mapping.getReviewedBy(),
                mapping.getReviewedAt(),
                mapping.getReviewReason()
        );
    }

    @Override
    @Transactional
    public com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse approveAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            String reason
    ) {
        return reviewAdminCategoryMapping(actor, mappingRequestId, MappingReviewDecision.APPROVE, reason);
    }

    @Override
    @Transactional
    public com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse rejectAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            String reason
    ) {
        return reviewAdminCategoryMapping(actor, mappingRequestId, MappingReviewDecision.REJECT, reason);
    }

    private void executeReview(
            CategoryManagementActor actor,
            StoreCategoryGlobalMappingJpaEntity mapping,
            CategoryMappingRequestJpaEntity currentRequest,
            MappingReviewDecision decision,
            String reason,
            boolean requireActiveGlobal
    ) {
        CategoryJpaEntity mappingSource = categoryRepository.findByIdAndDeletedAtIsNull(mapping.getStoreCategoryId())
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND));
        if (mappingSource.getScope() != CategoryScope.STORE || mappingSource.getSellerId() == null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "STORE Category mapping source must have a seller owner");
        }
        CategoryJpaEntity storeCategory = requireValidLineage(
                mapping.getStoreCategoryId(), CategoryScope.STORE, mappingSource.getSellerId()).getFirst();

        String globalCategoryName = null;
        if (decision == MappingReviewDecision.APPROVE) {
            List<CategoryJpaEntity> globalTargetLineage = requireActiveGlobal
                    ? requireActiveGlobalLineage(mapping.getGlobalCategoryId())
                    : requireValidLineage(mapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null);
            validateStoreParentTargetCompatibility(
                    storeCategory.getParentId(), globalTargetLineage.getFirst().getId(), globalTargetLineage);
            globalCategoryName = globalTargetLineage.getFirst().getName();
        } else {
            globalCategoryName = categoryRepository.findByIdAndDeletedAtIsNull(mapping.getGlobalCategoryId())
                    .map(CategoryJpaEntity::getName)
                    .orElse(null);
        }

        StoreCategoryGlobalMappingStatus newStatus = decision == MappingReviewDecision.APPROVE
                ? StoreCategoryGlobalMappingStatus.APPROVED
                : StoreCategoryGlobalMappingStatus.REJECTED;
        Instant now = Instant.now();

        mapping.setStatus(newStatus);
        mapping.setReviewedBy(actor.userId());
        mapping.setReviewedAt(now);
        mapping.setReviewReason(reason);

        currentRequest.setStatus(newStatus);
        currentRequest.setReviewedBy(actor.userId());
        currentRequest.setReviewedAt(now);
        currentRequest.setReviewReason(reason);
        categoryMappingRequestRepository.save(currentRequest);

        mappingRepository.save(mapping);

        UUID eventId = UUID.randomUUID();
        String eventType = "catalog.category_mapping_reviewed.v1";
        outboxPublisher.publish(
                "CATEGORY_MAPPING",
                eventType,
                mapping.getStoreCategoryId(),
                new CategoryMappingReviewedEvent(
                        eventId,
                        eventType,
                        now,
                        currentRequest.getId(),
                        mapping.getStoreCategoryId(),
                        mapping.getGlobalCategoryId(),
                        mappingSource.getSellerId(),
                        newStatus.name(),
                        actor.userId(),
                        now,
                        reason,
                        storeCategory.getName(),
                        globalCategoryName
                )
        );
    }

    @Override
    @Transactional
    public StoreCategoryMappingResponse resubmitStoreCategoryMapping(
            CategoryManagementActor actor,
            ResubmitStoreCategoryMappingCommand command
    ) {
        requireSeller(actor);
        requireCommand(command);
        UUID storeCategoryId = requireId(command.storeCategoryId(), "storeCategoryId");
        UUID globalCategoryId = requireId(command.globalCategoryId(), "globalCategoryId");
        String reason = requireReason(command.reason());

        // Advisory lock protects hierarchy mutation and mapping resubmission
        hierarchyLockManager.acquireHierarchyMutationLock();

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findByStoreCategoryIdForUpdate(storeCategoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND));
        CategoryJpaEntity mappingSource = categoryRepository.findByIdAndDeletedAtIsNull(mapping.getStoreCategoryId())
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND));
        if (mappingSource.getScope() != CategoryScope.STORE || mappingSource.getSellerId() == null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "Mapping source must be a STORE Category with a seller owner");
        }
        if (!actor.userId().equals(mappingSource.getSellerId())) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
        }
        if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.REJECTED) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
        }
        if (categoryMappingRequestRepository.existsByStoreCategoryIdAndStatus(
                storeCategoryId, StoreCategoryGlobalMappingStatus.PENDING)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
        }

        CategoryJpaEntity storeCategory = requireValidLineage(
                mapping.getStoreCategoryId(), CategoryScope.STORE, actor.userId()).getFirst();
        List<CategoryJpaEntity> globalTargetLineage = requireActiveGlobalLineage(globalCategoryId);
        validateStoreParentTargetCompatibility(
                storeCategory.getParentId(), globalTargetLineage.getFirst().getId(), globalTargetLineage);
        validateStoreChildTargetCompatibility(storeCategory.getId(), globalTargetLineage.getFirst().getId());

        Instant now = Instant.now();
        UUID newGlobalId = globalTargetLineage.getFirst().getId();

        CategoryMappingRequestJpaEntity newRequest = categoryMappingRequestRepository.save(
                CategoryMappingRequestJpaEntity.builder()
                        .storeCategoryId(storeCategoryId)
                        .globalCategoryId(newGlobalId)
                        .status(StoreCategoryGlobalMappingStatus.PENDING)
                        .requestedBy(actor.userId())
                        .requestedAt(now)
                        .requestReason(reason)
                        .build());

        mapping.setCurrentRequestId(newRequest.getId());
        mapping.setGlobalCategoryId(newGlobalId);
        mapping.setStatus(StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setRequestedBy(actor.userId());
        mapping.setRequestedAt(now);
        mapping.setRequestReason(reason);
        mapping.setReviewedBy(null);
        mapping.setReviewedAt(null);
        mapping.setReviewReason(null);

        outboxPublisher.publish(
                "CATEGORY_MAPPING",
                "catalog.category_mapping_requested.v1",
                storeCategoryId,
                Map.of(
                        "requestId", newRequest.getId(),
                        "storeCategoryId", storeCategoryId,
                        "storeCategoryName", storeCategory.getName(),
                        "globalCategoryId", newGlobalId,
                        "sellerId", mappingSource.getSellerId(),
                        "requestedBy", actor.userId(),
                        "requestedAt", now.toString(),
                        "requestReason", reason,
                        "requestedReason", reason
                )
        );

        return toMappingResponse(mappingRepository.save(mapping));
    }

    @Override
    @Transactional
    public ManagedCategoryResponse updateCategory(
            CategoryManagementActor actor,
            UpdateCategoryCommand command
    ) {
        requireAdmin(actor);
        requireCommand(command);
        UUID categoryId = requireId(command.categoryId(), "categoryId");

        CategoryJpaEntity category = categoryRepository.findByIdAndDeletedAtIsNull(categoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"));

        // Admin category management strictly restricted to GLOBAL scope
        if (category.getScope() != CategoryScope.GLOBAL) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "Admin category management only applies to GLOBAL categories");
        }

        CategoryScope scope = category.getScope();
        boolean mutated = false;

        // 1. Update name if specified
        if (command.nameSpecified()) {
            String newName = requireName(command.name());
            if (!newName.equals(category.getName())) {
                category.setName(newName);
                category.setSlug(resolveUniqueCategorySlug(newName, CategoryScope.GLOBAL, null, category.getId()));
                mutated = true;
            }
        }

        if (mutated) {
            category.setUpdatedAt(Instant.now());
            category.setUpdatedBy(actor.userId());
            category = categoryRepository.save(category);

            outboxPublisher.publish(
                    "CATEGORY",
                    "catalog.category_updated.v1",
                    category.getId(),
                    new CategoryUpdatedEvent(
                            category.getId(),
                            category.getName(),
                            scope != null ? scope.name() : CategoryScope.GLOBAL.name(),
                            category.getParentId(),
                            category.getParentId(),
                            category.getLevel(),
                            category.getLevel(),
                            false,
                            List.of(),
                            category.getUpdatedBy(),
                            category.getUpdatedAt()
                    )
            );
        }

        return toCategoryResponse(category, null);
    }

    @Override
    @Transactional
    public void deleteCategory(CategoryManagementActor actor, UUID categoryId) {
        requireAdmin(actor);
        requireId(categoryId, "categoryId");

        // Acquire same transaction-scoped advisory lock before reading category and checking references
        hierarchyLockManager.acquireHierarchyMutationLock();

        CategoryJpaEntity category = categoryRepository.findByIdForUpdate(categoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"));

        if (category.getDeletedAt() != null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found");
        }

        // Guard 1: Only GLOBAL Category can be deleted by Admin
        if (category.getScope() != CategoryScope.GLOBAL) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "Admin category management only applies to GLOBAL categories");
        }

        // Guard 2: Category Children (No-Cascade)
        if (categoryRepository.existsByParentIdAndDeletedAtIsNull(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has active child categories and cannot be deleted");
        }

        // Guard 3: Product References (both legacy products.category_id and M:N memberships with non-deleted products)
        if (productRepository.existsByCategoryIdAndDeletedAtIsNull(categoryId)
                || productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated products and cannot be deleted");
        }

        // Guard 4: GLOBAL/STORE Mappings and Mapping Requests
        if (mappingRepository.existsByGlobalCategoryId(categoryId)
                || mappingRepository.existsById(categoryId)
                || categoryMappingRequestRepository.existsByGlobalCategoryId(categoryId)
                || categoryMappingRequestRepository.existsByStoreCategoryId(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated store category mappings and cannot be deleted");
        }

        // Guard 5: Other References (e.g., category_attributes)
        Long attributeCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.category_attributes WHERE category_id = ?",
                Long.class, categoryId);
        if (attributeCount != null && attributeCount > 0) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated attributes and cannot be deleted");
        }

        // Soft Delete: update status to INACTIVE, set deletedAt, update audit fields
        Instant now = Instant.now();
        category.setDeletedAt(now);
        category.setStatus("INACTIVE");
        category.setUpdatedAt(now);
        category.setUpdatedBy(actor.userId());
        category = categoryRepository.save(category);

        outboxPublisher.publish(
                "CATEGORY",
                "catalog.category_deleted.v1",
                category.getId(),
                new CategoryDeletedEvent(
                        category.getId(),
                        category.getName(),
                        category.getScope() != null ? category.getScope().name() : CategoryScope.GLOBAL.name(),
                        category.getStatus(),
                        category.getDeletedAt(),
                        category.getUpdatedBy()
                )
        );
    }

    private UUID resolveStoreOwner(CategoryManagementActor actor, UUID requestedSellerId) {
        requireAuthenticatedActor(actor);
        if (actor.role() == CatalogActorRole.SELLER) {
            if (requestedSellerId != null && !actor.userId().equals(requestedSellerId)) {
                throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                        "SELLER can create STORE Categories only for the JWT subject");
            }
            return actor.userId();
        }
        if (actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
        }

        UUID targetSellerId = requireId(requestedSellerId, "targetSellerId");
        if (actor.accessToken() == null || actor.accessToken().isBlank()) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_CATEGORY_ACCESS);
        }
        sellerVerificationService.requireActiveSeller(targetSellerId, actor.accessToken());
        return targetSellerId;
    }

    private ParentContext resolveParent(UUID parentId, CategoryScope scope, UUID sellerId) {
        if (parentId == null) {
            return new ParentContext(null, 1);
        }

        CategoryJpaEntity parent = requireValidLineage(parentId, scope, sellerId).getFirst();
        int nextLevel = parent.getLevel() + 1;
        if (nextLevel > CategoryHierarchyPolicy.maxDepth()) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "Category hierarchy exceeds the supported depth");
        }
        return new ParentContext(parent.getId(), nextLevel);
    }

    private void validateStoreParentTargetCompatibility(
            UUID storeParentId,
            UUID globalCategoryId,
            List<CategoryJpaEntity> globalTargetLineage
    ) {
        if (storeParentId == null) {
            return;
        }
        StoreCategoryGlobalMappingJpaEntity parentMapping = mappingRepository.findById(storeParentId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "STORE Category parent has no current GLOBAL mapping"));
        requireValidLineage(parentMapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null);

        boolean targetIsSameOrDescendant = globalTargetLineage.stream()
                .map(CategoryJpaEntity::getId)
                .anyMatch(parentMapping.getGlobalCategoryId()::equals);
        if (!targetIsSameOrDescendant) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "STORE child mapping must target its parent GLOBAL Category or a descendant");
        }
    }

    /**
     * Mirrors V6's reverse parent-to-child mapping invariant before changing
     * a parent target. The database trigger remains the final backstop for
     * concurrent child mapping updates after this read.
     */
    private void validateStoreChildTargetCompatibility(UUID storeCategoryId, UUID candidateGlobalCategoryId) {
        List<UUID> directChildIds = categoryRepository.findByParentId(storeCategoryId).stream()
                .map(CategoryJpaEntity::getId)
                .toList();
        if (directChildIds.isEmpty()) {
            return;
        }

        for (StoreCategoryGlobalMappingJpaEntity childMapping
                : mappingRepository.findByStoreCategoryIdIn(directChildIds)) {
            boolean childIsSameOrDescendant = requireValidLineage(
                    childMapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null).stream()
                    .map(CategoryJpaEntity::getId)
                    .anyMatch(candidateGlobalCategoryId::equals);
            if (!childIsSameOrDescendant) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "STORE child mapping must target the parent GLOBAL Category or a descendant");
            }
        }
    }

    private List<CategoryJpaEntity> requireActiveGlobalLineage(UUID globalCategoryId) {
        List<CategoryJpaEntity> lineage = requireValidLineage(globalCategoryId, CategoryScope.GLOBAL, null);
        if (lineage.stream().anyMatch(category -> !ACTIVE_STATUS.equals(category.getStatus()))) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_INACTIVE,
                    "GLOBAL mapping target and its ancestors must be ACTIVE");
        }
        return lineage;
    }

    /**
     * Traverses selected-to-root and rejects soft-deleted, malformed,
     * cross-context, cyclic, or over-depth ancestry. Status is intentionally
     * not an input here: an INACTIVE GLOBAL Category retains its mapping so
     * effective public visibility can be evaluated without mutating mapping
     * history.
     */
    private List<CategoryJpaEntity> requireValidLineage(
            UUID categoryId,
            CategoryScope expectedScope,
            UUID expectedSellerId
    ) {
        UUID currentId = requireId(categoryId, "categoryId");
        List<CategoryJpaEntity> lineage = new ArrayList<>();
        Set<UUID> visited = new HashSet<>();
        Integer childLevel = null;

        while (currentId != null) {
            if (lineage.size() >= CategoryHierarchyPolicy.maxDepth()) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy exceeds the supported depth");
            }
            if (!visited.add(currentId)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains a cycle");
            }

            boolean selectedCategory = lineage.isEmpty();
            CategoryJpaEntity category = categoryRepository.findByIdAndDeletedAtIsNull(currentId)
                    .orElseThrow(() -> new BusinessException(
                            selectedCategory ? CatalogErrorCode.CATEGORY_NOT_FOUND
                                    : CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                            selectedCategory ? "Category not found"
                                    : "Category hierarchy contains a missing or deleted ancestor"));
            if (category.getScope() != expectedScope
                    || !Objects.equals(category.getSellerId(), expectedSellerId)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains a context mismatch");
            }
            if (category.getLevel() == null || category.getLevel() < 1
                    || category.getLevel() > CategoryHierarchyPolicy.maxDepth()) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains an invalid level");
            }
            if (childLevel != null && category.getLevel() != childLevel - 1) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy has inconsistent levels");
            }

            lineage.add(category);
            if (category.getParentId() == null) {
                if (category.getLevel() != 1) {
                    throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                            "Category hierarchy root must be level 1");
                }
                return lineage;
            }
            childLevel = category.getLevel();
            currentId = category.getParentId();
        }

        throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID);
    }

    private void requireAdmin(CategoryManagementActor actor) {
        requireAuthenticatedActor(actor);
        if (actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
        }
    }

    private void requireSeller(CategoryManagementActor actor) {
        requireAuthenticatedActor(actor);
        if (actor.role() != CatalogActorRole.SELLER) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
        }
    }

    private void requireAuthenticatedActor(CategoryManagementActor actor) {
        if (actor == null || actor.userId() == null || actor.role() == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_CATEGORY_ACCESS);
        }
    }

    private UUID requireId(UUID value, String fieldName) {
        if (value == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, fieldName + " is required");
        }
        return value;
    }

    private String requireName(String name) {
        if (name == null || name.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Category name is required");
        }
        if (name.length() > 150) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Category name must not exceed 150 characters");
        }
        return name.trim();
    }

    private String requireReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Review reason is required");
        }
        return reason.trim();
    }

    private String normalizeReviewReason(MappingReviewDecision decision, String reason) {
        if (decision == MappingReviewDecision.REJECT) {
            if (reason == null || reason.isBlank()) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Review reason is required for rejection");
            }
            return reason.trim();
        }
        if (reason == null || reason.isBlank()) {
            return null;
        }
        return reason.trim();
    }

    private MappingReviewDecision requireDecision(MappingReviewDecision decision) {
        if (decision == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Review decision is required");
        }
        return decision;
    }

    private void requireCommand(Object command) {
        if (command == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Command is required");
        }
    }

    private ManagedCategoryResponse toCategoryResponse(
            CategoryJpaEntity category,
            StoreCategoryMappingResponse mapping
    ) {
        return new ManagedCategoryResponse(
                category.getId(),
                category.getName(),
                category.getParentId(),
                category.getLevel(),
                category.getScope(),
                category.getSellerId(),
                category.getStatus(),
                mapping);
    }

    private StoreCategoryMappingResponse toMappingResponse(StoreCategoryGlobalMappingJpaEntity mapping) {
        return new StoreCategoryMappingResponse(
                mapping.getStoreCategoryId(),
                mapping.getGlobalCategoryId(),
                mapping.getStatus(),
                mapping.getRequestedBy(),
                mapping.getRequestedAt(),
                mapping.getReviewedBy(),
                mapping.getReviewedAt(),
                mapping.getReviewReason(),
                mapping.getVersion(),
                mapping.getCurrentRequestId());
    }

    @Override
    public Page<SellerCategoryResponse> getSellerCategories(
            CategoryManagementActor actor,
            String mappingStatusFilter,
            Pageable pageable
    ) {
        requireAuthenticatedActor(actor);
        requireSeller(actor);

        StoreCategoryGlobalMappingStatus targetStatus = null;
        if (mappingStatusFilter != null && !mappingStatusFilter.isBlank() && !"ALL".equalsIgnoreCase(mappingStatusFilter.trim())) {
            try {
                targetStatus = StoreCategoryGlobalMappingStatus.valueOf(mappingStatusFilter.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                        "status must be PENDING, APPROVED, REJECTED, or ALL");
            }
        }

        String countSql;
        Long total;
        if (targetStatus != null) {
            countSql = "SELECT COUNT(*) FROM catalog_svc.categories c " +
                    "JOIN catalog_svc.store_category_global_mappings m ON m.store_category_id = c.id " +
                    "WHERE c.scope = 'STORE' AND c.seller_id = ? AND c.deleted_at IS NULL AND m.status = ?";
            total = jdbcTemplate.queryForObject(countSql, Long.class, actor.userId(), targetStatus.name());
        } else {
            countSql = "SELECT COUNT(*) FROM catalog_svc.categories c " +
                    "JOIN catalog_svc.store_category_global_mappings m ON m.store_category_id = c.id " +
                    "WHERE c.scope = 'STORE' AND c.seller_id = ? AND c.deleted_at IS NULL";
            total = jdbcTemplate.queryForObject(countSql, Long.class, actor.userId());
        }

        if (total == null || total == 0) {
            return new PageImpl<>(List.of(), pageable, 0);
        }

        String selectSql = "SELECT " +
                "c.id AS store_category_id, " +
                "c.name AS name, " +
                "c.parent_id AS parent_id, " +
                "c.level AS level, " +
                "c.description AS description, " +
                "c.created_at AS created_at, " +
                "m.global_category_id AS global_category_id, " +
                "g.name AS global_category_name, " +
                "m.current_request_id AS mapping_request_id, " +
                "m.status AS mapping_status, " +
                "r.review_reason AS review_reason, " +
                "r.reviewed_at AS reviewed_at, " +
                "r.reviewed_by AS reviewed_by, " +
                "COALESCE(prod_cnt.cnt, 0) AS product_count " +
                "FROM catalog_svc.categories c " +
                "JOIN catalog_svc.store_category_global_mappings m ON m.store_category_id = c.id " +
                "JOIN catalog_svc.categories g ON g.id = m.global_category_id " +
                "LEFT JOIN catalog_svc.category_mapping_requests r ON r.id = m.current_request_id " +
                "LEFT JOIN (" +
                "    SELECT cat_id, COUNT(DISTINCT p_id) AS cnt " +
                "    FROM (" +
                "        SELECT p.category_id AS cat_id, p.id AS p_id FROM catalog_svc.products p WHERE p.deleted_at IS NULL " +
                "        UNION " +
                "        SELECT pcm.category_id AS cat_id, pcm.product_id AS p_id FROM catalog_svc.product_category_memberships pcm " +
                "        JOIN catalog_svc.products p2 ON p2.id = pcm.product_id WHERE p2.deleted_at IS NULL " +
                "    ) active_prods GROUP BY cat_id" +
                ") prod_cnt ON prod_cnt.cat_id = c.id " +
                "WHERE c.scope = 'STORE' AND c.seller_id = ? AND c.deleted_at IS NULL ";

        List<Object> params = new ArrayList<>();
        params.add(actor.userId());
        if (targetStatus != null) {
            selectSql += "AND m.status = ? ";
            params.add(targetStatus.name());
        }
        selectSql += "ORDER BY c.created_at DESC, c.id ASC LIMIT ? OFFSET ?";
        params.add(pageable.getPageSize());
        params.add(pageable.getOffset());

        List<SellerCategoryResponse> items = jdbcTemplate.query(selectSql, (rs, rowNum) -> {
            UUID storeCatId = rs.getObject("store_category_id", UUID.class);
            String name = rs.getString("name");
            UUID parentId = rs.getObject("parent_id", UUID.class);
            int level = rs.getInt("level");
            String description = rs.getString("description");
            Timestamp createdAtTs = rs.getTimestamp("created_at");
            Instant createdAt = createdAtTs != null ? createdAtTs.toInstant() : null;
            UUID globalCatId = rs.getObject("global_category_id", UUID.class);
            String globalCatName = rs.getString("global_category_name");
            UUID mappingReqId = rs.getObject("mapping_request_id", UUID.class);
            String mappingStatusStr = rs.getString("mapping_status");
            StoreCategoryGlobalMappingStatus mappingStatus = mappingStatusStr != null
                    ? StoreCategoryGlobalMappingStatus.valueOf(mappingStatusStr)
                    : null;
            String reviewReason = rs.getString("review_reason");
            Timestamp reviewedAtTs = rs.getTimestamp("reviewed_at");
            Instant reviewedAt = reviewedAtTs != null ? reviewedAtTs.toInstant() : null;
            UUID reviewedBy = rs.getObject("reviewed_by", UUID.class);
            long productCount = rs.getLong("product_count");

            return new SellerCategoryResponse(
                    storeCatId,
                    storeCatId,
                    name,
                    parentId,
                    level,
                    globalCatId,
                    globalCatName,
                    mappingReqId,
                    mappingStatus,
                    mappingStatus,
                    reviewReason,
                    reviewedAt,
                    reviewedBy,
                    productCount,
                    description,
                    createdAt
            );
        }, params.toArray());

        return new PageImpl<>(items, pageable, total);
    }

    @Override
    @Transactional
    public SellerCategoryResponse updateSellerCategory(
            CategoryManagementActor actor,
            UUID categoryId,
            String name,
            UUID globalCategoryId,
            String description,
            String requestReason
    ) {
        requireAuthenticatedActor(actor);
        requireSeller(actor);
        requireId(categoryId, "categoryId");

        hierarchyLockManager.acquireHierarchyMutationLock();

        CategoryJpaEntity category = categoryRepository.findByIdAndDeletedAtIsNull(categoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"));

        if (category.getScope() != CategoryScope.STORE || !actor.userId().equals(category.getSellerId())) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "SELLER can only manage STORE categories they own");
        }

        StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findByStoreCategoryIdForUpdate(categoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "STORE Category mapping not found"));

        Instant now = Instant.now();

        // 1. Metadata update (Name & Description)
        boolean metadataChanged = false;
        if (name != null && !name.isBlank()) {
            String newName = requireName(name);
            if (!newName.equals(category.getName())) {
                category.setName(newName);
                category.setSlug(resolveUniqueCategorySlug(newName, CategoryScope.STORE, actor.userId(), category.getId()));
                metadataChanged = true;
            }
        }
        if (description != null) {
            String newDesc = description.trim();
            if (!java.util.Objects.equals(category.getDescription(), newDesc)) {
                category.setDescription(newDesc);
                metadataChanged = true;
            }
        }
        if (metadataChanged) {
            category.setUpdatedAt(now);
            category.setUpdatedBy(actor.userId());
            category = categoryRepository.save(category);

            outboxPublisher.publish(
                    "CATEGORY",
                    "catalog.category_updated.v1",
                    category.getId(),
                    new CategoryUpdatedEvent(
                            category.getId(),
                            category.getName(),
                            CategoryScope.STORE.name(),
                            category.getParentId(),
                            category.getParentId(),
                            category.getLevel(),
                            category.getLevel(),
                            false,
                            List.of(),
                            category.getUpdatedBy(),
                            category.getUpdatedAt()
                    )
            );
        }

        // 2. Mapping Resubmit (if globalCategoryId provided)
        if (globalCategoryId != null) {
            if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.REJECTED) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                        "Only REJECTED mappings can be resubmitted");
            }
            if (categoryMappingRequestRepository.existsByStoreCategoryIdAndStatus(
                    categoryId, StoreCategoryGlobalMappingStatus.PENDING)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT,
                        "A pending mapping request already exists");
            }

            List<CategoryJpaEntity> globalTargetLineage = requireActiveGlobalLineage(globalCategoryId);
            validateStoreParentTargetCompatibility(
                    category.getParentId(), globalTargetLineage.getFirst().getId(), globalTargetLineage);
            validateStoreChildTargetCompatibility(category.getId(), globalTargetLineage.getFirst().getId());

            UUID newGlobalId = globalTargetLineage.getFirst().getId();
            String reason = (requestReason != null && !requestReason.isBlank()) ? requestReason.trim() : null;

            CategoryMappingRequestJpaEntity newRequest = categoryMappingRequestRepository.save(
                    CategoryMappingRequestJpaEntity.builder()
                            .storeCategoryId(categoryId)
                            .globalCategoryId(newGlobalId)
                            .status(StoreCategoryGlobalMappingStatus.PENDING)
                            .requestedBy(actor.userId())
                            .requestedAt(now)
                            .requestReason(reason)
                            .build());

            mapping.setCurrentRequestId(newRequest.getId());
            mapping.setGlobalCategoryId(newGlobalId);
            mapping.setStatus(StoreCategoryGlobalMappingStatus.PENDING);
            mapping.setRequestedBy(actor.userId());
            mapping.setRequestedAt(now);
            mapping.setRequestReason(reason);
            mapping.setReviewedBy(null);
            mapping.setReviewedAt(null);
            mapping.setReviewReason(null);
            mapping = mappingRepository.save(mapping);
        }

        String globalCatName = categoryRepository.findByIdAndDeletedAtIsNull(mapping.getGlobalCategoryId())
                .map(CategoryJpaEntity::getName)
                .orElse("Global Category");

        Long productCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(DISTINCT p_id) FROM (" +
                        "  SELECT p.id as p_id FROM catalog_svc.products p WHERE p.category_id = ? AND p.deleted_at IS NULL " +
                        "  UNION " +
                        "  SELECT pcm.product_id as p_id FROM catalog_svc.product_category_memberships pcm " +
                        "  JOIN catalog_svc.products p2 ON p2.id = pcm.product_id WHERE pcm.category_id = ? AND p2.deleted_at IS NULL" +
                        ") active_prods",
                Long.class, categoryId, categoryId);

        return new SellerCategoryResponse(
                category.getId(),
                category.getId(),
                category.getName(),
                category.getParentId(),
                category.getLevel(),
                mapping.getGlobalCategoryId(),
                globalCatName,
                mapping.getCurrentRequestId(),
                mapping.getStatus(),
                mapping.getStatus(),
                mapping.getReviewReason(),
                mapping.getReviewedAt(),
                mapping.getReviewedBy(),
                productCount != null ? productCount : 0L,
                category.getDescription(),
                category.getCreatedAt()
        );
    }

    @Override
    @Transactional
    public void deleteSellerCategory(CategoryManagementActor actor, UUID categoryId) {
        requireAuthenticatedActor(actor);
        requireSeller(actor);
        requireId(categoryId, "categoryId");

        hierarchyLockManager.acquireHierarchyMutationLock();

        CategoryJpaEntity category = categoryRepository.findByIdForUpdate(categoryId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"));

        if (category.getDeletedAt() != null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found");
        }

        // Guard 1: Only STORE Category belonging to the authenticated SELLER
        if (category.getScope() != CategoryScope.STORE || !actor.userId().equals(category.getSellerId())) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "SELLER can only delete their own STORE categories");
        }

        // Guard 2: Category Children (No-Cascade)
        if (categoryRepository.existsByParentIdAndDeletedAtIsNull(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has active child categories and cannot be deleted");
        }

        // Guard 3: Product References (direct category_id and M:N memberships)
        if (productRepository.existsByCategoryIdAndDeletedAtIsNull(categoryId)
                || productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated products and cannot be deleted");
        }

        // Guard 4: Target References (if another category mapped to this category)
        if (mappingRepository.existsByGlobalCategoryId(categoryId)
                || categoryMappingRequestRepository.existsByGlobalCategoryId(categoryId)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated store category mappings and cannot be deleted");
        }

        // Guard 5: Category Attributes
        Long attributeCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.category_attributes WHERE category_id = ?",
                Long.class, categoryId);
        if (attributeCount != null && attributeCount > 0) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                    "Category has associated attributes and cannot be deleted");
        }

        // Soft Delete: update status to INACTIVE, set deletedAt, update audit fields
        Instant now = Instant.now();
        category.setDeletedAt(now);
        category.setStatus("INACTIVE");
        category.setUpdatedAt(now);
        category.setUpdatedBy(actor.userId());
        category = categoryRepository.save(category);

        outboxPublisher.publish(
                "CATEGORY",
                "catalog.category_deleted.v1",
                category.getId(),
                new CategoryDeletedEvent(
                        category.getId(),
                        category.getName(),
                        category.getScope() != null ? category.getScope().name() : CategoryScope.STORE.name(),
                        category.getStatus(),
                        category.getDeletedAt(),
                        category.getUpdatedBy()
                )
        );
    }

    @Override
    @Transactional(readOnly = true)
    public Page<AdminCategoryMappingResponse> getAdminCategoryMappings(
            CategoryManagementActor actor,
            String statusFilter,
            Pageable pageable
    ) {
        requireAuthenticatedActor(actor);
        requireAdmin(actor);

        StoreCategoryGlobalMappingStatus targetStatus = null;
        if (statusFilter != null && !statusFilter.isBlank() && !"ALL".equalsIgnoreCase(statusFilter.trim())) {
            try {
                targetStatus = StoreCategoryGlobalMappingStatus.valueOf(statusFilter.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                        "status must be PENDING, APPROVED, REJECTED, or ALL");
            }
        }

        Page<CategoryMappingRequestJpaEntity> requestsPage;
        if (targetStatus != null) {
            requestsPage = categoryMappingRequestRepository.findByStatusOrderByRequestedAtDescIdDesc(targetStatus, pageable);
        } else {
            requestsPage = categoryMappingRequestRepository.findAllByOrderByRequestedAtDescIdDesc(pageable);
        }

        List<CategoryMappingRequestJpaEntity> requests = requestsPage.getContent();
        if (requests.isEmpty()) {
            return new PageImpl<>(List.of(), pageable, requestsPage.getTotalElements());
        }

        // Batch pre-fetch all referenced store and global categories to eliminate N+1 queries
        Set<UUID> categoryIdsToFetch = new HashSet<>();
        for (CategoryMappingRequestJpaEntity r : requests) {
            if (r.getStoreCategoryId() != null) {
                categoryIdsToFetch.add(r.getStoreCategoryId());
            }
            if (r.getGlobalCategoryId() != null) {
                categoryIdsToFetch.add(r.getGlobalCategoryId());
            }
        }

        java.util.Map<UUID, CategoryJpaEntity> categoryCache = new java.util.HashMap<>();
        if (!categoryIdsToFetch.isEmpty()) {
            categoryRepository.findAllById(categoryIdsToFetch).forEach(c -> categoryCache.put(c.getId(), c));
        }

        List<AdminCategoryMappingResponse> items = requests.stream()
                .map(req -> toAdminCategoryMappingResponse(req, categoryCache))
                .toList();

        return new PageImpl<>(items, pageable, requestsPage.getTotalElements());
    }

    @Override
    @Transactional(readOnly = true)
    public AdminCategoryMappingResponse getAdminCategoryMappingDetail(CategoryManagementActor actor, UUID mappingRequestId) {
        requireAdmin(actor);
        UUID requestId = requireId(mappingRequestId, "mappingRequestId");
        CategoryMappingRequestJpaEntity request = categoryMappingRequestRepository.findById(requestId)
                .or(() -> mappingRepository.findById(requestId)
                        .flatMap(m -> categoryMappingRequestRepository.findById(m.getCurrentRequestId())))
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Category mapping request not found"));
        return toAdminCategoryMappingResponse(request);
    }

    AdminCategoryMappingResponse toAdminCategoryMappingResponse(CategoryMappingRequestJpaEntity request) {
        return toAdminCategoryMappingResponse(request, null);
    }

    AdminCategoryMappingResponse toAdminCategoryMappingResponse(
            CategoryMappingRequestJpaEntity request,
            java.util.Map<UUID, CategoryJpaEntity> cache
    ) {
        CategoryJpaEntity storeCategory = findCategoryWithCache(request.getStoreCategoryId(), cache);
        CategoryJpaEntity globalCategory = findCategoryWithCache(request.getGlobalCategoryId(), cache);

        String globalCategoryName = getGlobalCategoryBreadcrumb(globalCategory, cache);
        Integer globalCategoryLevel = globalCategory != null ? globalCategory.getLevel() : null;

        return new AdminCategoryMappingResponse(
                request.getId(),
                request.getStoreCategoryId(),
                request.getGlobalCategoryId(),
                storeCategory != null ? storeCategory.getName() : null,
                null, // slug
                globalCategoryName,
                globalCategoryLevel,
                storeCategory != null ? storeCategory.getDescription() : null,
                null, // suggestedTypes
                storeCategory != null && storeCategory.getSellerId() != null
                        ? storeCategory.getSellerId()
                        : request.getRequestedBy(),
                null, // sellerName
                request.getStatus(),
                request.getRequestedAt(),
                request.getRequestReason(),
                request.getReviewedBy(),
                request.getReviewedAt(),
                request.getReviewReason()
        );
    }

    private CategoryJpaEntity findCategoryWithCache(UUID id, java.util.Map<UUID, CategoryJpaEntity> cache) {
        if (id == null) {
            return null;
        }
        if (cache != null) {
            return cache.computeIfAbsent(id, k -> categoryRepository.findById(k).orElse(null));
        }
        return categoryRepository.findById(id).orElse(null);
    }

    String getGlobalCategoryBreadcrumb(UUID globalCategoryId) {
        if (globalCategoryId == null) {
            return null;
        }
        CategoryJpaEntity cat = categoryRepository.findById(globalCategoryId).orElse(null);
        return getGlobalCategoryBreadcrumb(cat, null);
    }

    String getGlobalCategoryBreadcrumb(CategoryJpaEntity globalCategory, java.util.Map<UUID, CategoryJpaEntity> cache) {
        if (globalCategory == null) {
            return null;
        }
        List<String> names = new ArrayList<>();
        CategoryJpaEntity current = globalCategory;
        Set<UUID> visited = new HashSet<>();
        while (current != null && visited.add(current.getId()) && names.size() < 10) {
            names.add(current.getName());
            UUID parentId = current.getParentId();
            if (parentId == null) {
                break;
            }
            current = findCategoryWithCache(parentId, cache);
        }
        Collections.reverse(names);
        return names.isEmpty() ? null : String.join(" > ", names);
    }

    private String resolveUniqueCategorySlug(
            String name,
            CategoryScope scope,
            UUID sellerId,
            UUID excludeId
    ) {
        return CategorySlugGenerator.generateUniqueSlug(
                name,
                excludeId,
                candidate -> categoryRepository.existsActiveSlugInContext(candidate, scope, sellerId, excludeId)
        );
    }

    private record ParentContext(UUID parentId, int nextLevel) {
    }
}

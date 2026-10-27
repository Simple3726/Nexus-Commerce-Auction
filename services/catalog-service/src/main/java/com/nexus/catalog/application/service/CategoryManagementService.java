package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;

import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import java.util.UUID;

/** Category-management use cases invoked by REST adapters with trusted actors. */
public interface CategoryManagementService {

    ManagedCategoryResponse createGlobalCategory(
            CategoryManagementActor actor,
            CreateGlobalCategoryCommand command
    );

    ManagedCategoryResponse createStoreCategory(
            CategoryManagementActor actor,
            CreateStoreCategoryCommand command
    );

    StoreCategoryMappingResponse reviewStoreCategoryMapping(
            CategoryManagementActor actor,
            ReviewStoreCategoryMappingCommand command
    );

    StoreCategoryMappingResponse resubmitStoreCategoryMapping(
            CategoryManagementActor actor,
            ResubmitStoreCategoryMappingCommand command
    );

    ManagedCategoryResponse updateCategory(
            CategoryManagementActor actor,
            UpdateCategoryCommand command
    );

    void deleteCategory(
            CategoryManagementActor actor,
            UUID categoryId
    );

    org.springframework.data.domain.Page<com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse> getSellerCategories(
            CategoryManagementActor actor,
            String mappingStatusFilter,
            org.springframework.data.domain.Pageable pageable
    );

    com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse updateSellerCategory(
            CategoryManagementActor actor,
            UUID categoryId,
            String name,
            UUID globalCategoryId,
            String description,
            String requestReason
    );

    void deleteSellerCategory(
            CategoryManagementActor actor,
            UUID categoryId
    );

    org.springframework.data.domain.Page<com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse> getAdminCategoryMappings(
            CategoryManagementActor actor,
            String statusFilter,
            org.springframework.data.domain.Pageable pageable
    );

    com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse getAdminCategoryMappingDetail(
            CategoryManagementActor actor,
            UUID mappingRequestId
    );

    com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse reviewAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            com.nexus.catalog.domain.model.MappingReviewDecision decision,
            String reason
    );

    default com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse approveAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            String reason
    ) {
        return reviewAdminCategoryMapping(actor, mappingRequestId, com.nexus.catalog.domain.model.MappingReviewDecision.APPROVE, reason);
    }

    default com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse rejectAdminCategoryMapping(
            CategoryManagementActor actor,
            UUID mappingRequestId,
            String reason
    ) {
        return reviewAdminCategoryMapping(actor, mappingRequestId, com.nexus.catalog.domain.model.MappingReviewDecision.REJECT, reason);
    }
}

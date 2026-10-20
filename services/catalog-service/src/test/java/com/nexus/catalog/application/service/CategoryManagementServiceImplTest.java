package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CategoryManagementServiceImplTest {

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Mock
    private SellerVerificationService sellerVerificationService;

    @InjectMocks
    private CategoryManagementServiceImpl service;

    private final Map<UUID, CategoryJpaEntity> categories = new HashMap<>();

    @BeforeEach
    void setUp() {
        lenient().when(categoryRepository.findByIdAndDeletedAtIsNull(any(UUID.class)))
                .thenAnswer(invocation -> Optional.ofNullable(categories.get(invocation.getArgument(0))));
        lenient().when(categoryRepository.save(any(CategoryJpaEntity.class))).thenAnswer(invocation -> {
            CategoryJpaEntity category = invocation.getArgument(0);
            if (category.getId() == null) {
                category.setId(UUID.randomUUID());
            }
            categories.put(category.getId(), category);
            return category;
        });
        lenient().when(mappingRepository.save(any(StoreCategoryGlobalMappingJpaEntity.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void adminCreatesGlobalCategoryWithoutMapping() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        ManagedCategoryResponse result = service.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Other", null));

        assertThat(result.scope()).isEqualTo(CategoryScope.GLOBAL);
        assertThat(result.sellerId()).isNull();
        assertThat(result.level()).isOne();
        assertThat(result.status()).isEqualTo("ACTIVE");
        assertThat(result.mapping()).isNull();
        verify(mappingRepository, never()).save(any());
    }

    @Test
    void sellerCannotCreateGlobalCategory() {
        assertThatThrownBy(() -> service.createGlobalCategory(
                actor(CatalogActorRole.SELLER), new CreateGlobalCategoryCommand("Global", null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
        verifyNoInteractions(categoryRepository, mappingRepository, sellerVerificationService);
    }

    @Test
    void createCategoryRejectsParentAtConfiguredMaximumDepth() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity root = globalRoot("Root");
        CategoryJpaEntity levelTwo = category(root.getId(), "Level 2", 2, CategoryScope.GLOBAL, null);
        CategoryJpaEntity levelThree = category(levelTwo.getId(), "Level 3", 3, CategoryScope.GLOBAL, null);

        assertThatThrownBy(() -> service.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Level 4", levelThree.getId())))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(categoryRepository, never()).save(any());
    }

    @Test
    void sellerCreatesOwnStoreCategoryAndPendingMappingAtomicallyAtServiceBoundary() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Global Other");

        ManagedCategoryResponse result = service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Other", null, globalTarget.getId(), null));

        assertThat(result.scope()).isEqualTo(CategoryScope.STORE);
        assertThat(result.sellerId()).isEqualTo(seller.userId());
        assertThat(result.mapping()).isNotNull();
        assertThat(result.mapping().globalCategoryId()).isEqualTo(globalTarget.getId());
        assertThat(result.mapping().status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(result.mapping().requestedBy()).isEqualTo(seller.userId());
        verify(sellerVerificationService, never()).requireActiveSeller(any(), any());
    }

    @Test
    void sellerCannotCreateStoreCategoryForAnotherSeller() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);

        assertThatThrownBy(() -> service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store", null, UUID.randomUUID(), UUID.randomUUID())))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
        verifyNoInteractions(categoryRepository, mappingRepository, sellerVerificationService);
    }

    @Test
    void adminCreatesStoreCategoryForVerifiedSellerOnly() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID targetSellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");

        ManagedCategoryResponse result = service.createStoreCategory(admin,
                new CreateStoreCategoryCommand("Store", null, globalTarget.getId(), targetSellerId));

        assertThat(result.sellerId()).isEqualTo(targetSellerId);
        verify(sellerVerificationService).requireActiveSeller(targetSellerId, admin.accessToken());
    }

    @Test
    void storeCategoryRequiresGlobalTargetBeforeAnyWrite() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);

        assertThatThrownBy(() -> service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store", null, null, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verify(categoryRepository, never()).save(any());
        verify(mappingRepository, never()).save(any());
    }

    @Test
    void storeChildMustTargetSameOrDescendantGlobalBranch() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalRoot = globalRoot("Global root");
        CategoryJpaEntity unrelatedGlobal = globalRoot("Unrelated global");
        CategoryJpaEntity storeParent = storeRoot(seller.userId(), "Store parent");
        when(mappingRepository.findById(storeParent.getId())).thenReturn(Optional.of(mapping(
                storeParent.getId(), globalRoot.getId(), StoreCategoryGlobalMappingStatus.PENDING)));

        assertThatThrownBy(() -> service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store child", storeParent.getId(), unrelatedGlobal.getId(), null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(categoryRepository, never()).save(any());
    }

    @Test
    void adminApproveRecordsReviewerReasonAndRetainsPendingRequester() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), globalTarget.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "Validated"));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewedBy()).isEqualTo(admin.userId());
        assertThat(response.reviewedAt()).isNotNull();
        assertThat(response.reviewReason()).isEqualTo("Validated");
        assertThat(response.requestedBy()).isEqualTo(mapping.getRequestedBy());
        verify(mappingRepository).save(mapping);
    }

    @Test
    void adminRejectRecordsTerminalStateAndSellerCannotReview() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), globalTarget.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse rejected = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.REJECT, "Wrong taxonomy"));
        assertThat(rejected.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(actor(CatalogActorRole.SELLER),
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "Self approve")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void reviewedMappingCannotBeReviewedAgain() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                UUID.randomUUID(), UUID.randomUUID(), StoreCategoryGlobalMappingStatus.APPROVED);
        when(mappingRepository.findByStoreCategoryIdForUpdate(mapping.getStoreCategoryId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(mapping.getStoreCategoryId(), MappingReviewDecision.REJECT, "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
        verify(mappingRepository, never()).save(mapping);
    }

    @Test
    void sellerCanResubmitRejectedMappingToTheSameGlobalTargetAndClearsTheOldReview() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), globalTarget.getId(), StoreCategoryGlobalMappingStatus.REJECTED);
        mapping.setReviewedBy(UUID.randomUUID());
        mapping.setReviewedAt(java.time.Instant.now());
        mapping.setReviewReason("Original rejection");
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse response = service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), globalTarget.getId(), "  Corrected evidence  "));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(response.globalCategoryId()).isEqualTo(globalTarget.getId());
        assertThat(mapping.getRequestedBy()).isEqualTo(seller.userId());
        assertThat(mapping.getRequestReason()).isEqualTo("Corrected evidence");
        assertThat(mapping.getReviewedBy()).isNull();
        assertThat(mapping.getReviewedAt()).isNull();
        assertThat(mapping.getReviewReason()).isNull();
        verify(mappingRepository).save(mapping);
    }

    @Test
    void sellerCanResubmitRejectedMappingToAnotherValidGlobalTarget() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity originalGlobalTarget = globalRoot("Original global");
        CategoryJpaEntity replacementGlobalTarget = globalRoot("Replacement global");
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), originalGlobalTarget.getId(), StoreCategoryGlobalMappingStatus.REJECTED);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse response = service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), replacementGlobalTarget.getId(), "Use the new branch"));

        assertThat(response.globalCategoryId()).isEqualTo(replacementGlobalTarget.getId());
        assertThat(mapping.getGlobalCategoryId()).isEqualTo(replacementGlobalTarget.getId());
        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
    }

    @Test
    void sellerCannotResubmitAnotherSellersRejectedMapping() {
        CategoryManagementActor owner = actor(CatalogActorRole.SELLER);
        CategoryManagementActor foreignSeller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(owner.userId(), "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), globalTarget.getId(), StoreCategoryGlobalMappingStatus.REJECTED);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(foreignSeller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), globalTarget.getId(), "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
        verify(mappingRepository, never()).save(mapping);
    }

    @Test
    void onlyRejectedMappingsCanBeResubmitted() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "Store");
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), globalTarget.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), globalTarget.getId(), "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
        verify(mappingRepository, never()).save(mapping);
    }

    @Test
    void missingCurrentMappingUsesTheExistingNotFoundConvention() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID storeCategoryId = UUID.randomUUID();
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategoryId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategoryId, UUID.randomUUID(), "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND));
    }

    @Test
    void resubmissionRejectsDeletedOrMissingGlobalTargetBeforeAnyWrite() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "Store");
        UUID deletedGlobalTargetId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                storeCategory.getId(), UUID.randomUUID(), StoreCategoryGlobalMappingStatus.REJECTED);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), deletedGlobalTargetId, "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(mappingRepository, never()).save(mapping);
    }

    @Test
    void resubmissionRejectsInactiveGlobalTargetAndParentBranchMismatch() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity activeGlobal = globalRoot("Active global");
        CategoryJpaEntity inactiveGlobal = globalRoot("Inactive global");
        inactiveGlobal.setStatus("INACTIVE");
        CategoryJpaEntity storeRoot = storeRoot(seller.userId(), "Store root");
        StoreCategoryGlobalMappingJpaEntity rootMapping = mapping(
                storeRoot.getId(), activeGlobal.getId(), StoreCategoryGlobalMappingStatus.APPROVED);
        CategoryJpaEntity storeChild = category(storeRoot.getId(), "Store child", 2, CategoryScope.STORE, seller.userId());
        StoreCategoryGlobalMappingJpaEntity childMapping = mapping(
                storeChild.getId(), activeGlobal.getId(), StoreCategoryGlobalMappingStatus.REJECTED);
        when(mappingRepository.findByStoreCategoryIdForUpdate(storeChild.getId())).thenReturn(Optional.of(childMapping));
        when(mappingRepository.findById(storeRoot.getId())).thenReturn(Optional.of(rootMapping));

        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeChild.getId(), inactiveGlobal.getId(), "Retry")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));

        CategoryJpaEntity unrelatedGlobal = globalRoot("Unrelated global");
        assertThatThrownBy(() -> service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeChild.getId(), unrelatedGlobal.getId(), "Wrong branch")))
                .isInstanceOf(BusinessException.class)
                .satisfies(exception -> assertThat(((BusinessException) exception).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(mappingRepository, never()).save(childMapping);
    }

    private CategoryManagementActor actor(CatalogActorRole role) {
        return new CategoryManagementActor(UUID.randomUUID(), role, "trusted-jwt");
    }

    private CategoryJpaEntity globalRoot(String name) {
        return category(null, name, 1, CategoryScope.GLOBAL, null);
    }

    private CategoryJpaEntity storeRoot(UUID sellerId, String name) {
        return category(null, name, 1, CategoryScope.STORE, sellerId);
    }

    private CategoryJpaEntity category(
            UUID parentId,
            String name,
            int level,
            CategoryScope scope,
            UUID sellerId
    ) {
        CategoryJpaEntity category = CategoryJpaEntity.builder()
                .id(UUID.randomUUID())
                .parentId(parentId)
                .name(name)
                .level(level)
                .scope(scope)
                .sellerId(sellerId)
                .status("ACTIVE")
                .build();
        categories.put(category.getId(), category);
        return category;
    }

    private StoreCategoryGlobalMappingJpaEntity mapping(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    ) {
        return StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategoryId)
                .globalCategoryId(globalCategoryId)
                .status(status)
                .requestedBy(UUID.randomUUID())
                .build();
    }
}

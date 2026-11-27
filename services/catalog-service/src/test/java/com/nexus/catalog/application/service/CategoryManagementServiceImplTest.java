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
import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.port.CategoryHierarchyLockManager;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.ProductDomainType;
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
import com.nexus.catalog.domain.event.CategoryCreatedEvent;
import com.nexus.catalog.domain.event.CategoryDeletedEvent;
import com.nexus.catalog.domain.event.CategoryMappingReviewedEvent;
import com.nexus.catalog.domain.event.CategoryUpdatedEvent;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.List;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse;

@ExtendWith(MockitoExtension.class)
class CategoryManagementServiceImplTest {

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Mock
    private CategoryMappingRequestJpaRepository categoryMappingRequestRepository;

    @Mock
    private SellerVerificationService sellerVerificationService;

    @Mock
    private CategoryHierarchyLockManager hierarchyLockManager;

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private ProductCategoryMembershipJpaRepository productCategoryMembershipRepository;

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private CatalogOutboxPublisher outboxPublisher;

    @InjectMocks
    private CategoryManagementServiceImpl service;

    private final Map<UUID, CategoryJpaEntity> categories = new HashMap<>();

    @BeforeEach
    void setUp() {
        lenient().when(categoryRepository.findByIdAndDeletedAtIsNull(any(UUID.class)))
                .thenAnswer(invocation -> {
                    CategoryJpaEntity c = categories.get(invocation.getArgument(0));
                    return c != null && c.getDeletedAt() == null ? Optional.of(c) : Optional.empty();
                });
        lenient().when(categoryRepository.findById(any(UUID.class)))
                .thenAnswer(invocation -> Optional.ofNullable(categories.get(invocation.getArgument(0))));
        lenient().when(categoryRepository.findByIdForUpdate(any(UUID.class)))
                .thenAnswer(invocation -> Optional.ofNullable(categories.get(invocation.getArgument(0))));
        lenient().when(categoryRepository.existsByParentIdAndDeletedAtIsNull(any(UUID.class)))
                .thenAnswer(invocation -> {
                    UUID pId = invocation.getArgument(0);
                    return categories.values().stream()
                            .anyMatch(c -> Objects.equals(c.getParentId(), pId) && c.getDeletedAt() == null);
                });
        lenient().when(categoryRepository.findByParentId(any(UUID.class)))
                .thenAnswer(invocation -> {
                    UUID pId = invocation.getArgument(0);
                    return categories.values().stream()
                            .filter(c -> Objects.equals(c.getParentId(), pId))
                            .toList();
                });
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
        lenient().when(categoryMappingRequestRepository.save(any(CategoryMappingRequestJpaEntity.class)))
                .thenAnswer(invocation -> {
                    CategoryMappingRequestJpaEntity req = invocation.getArgument(0);
                    if (req.getId() == null) {
                        req.setId(UUID.randomUUID());
                    }
                    return req;
                });
        lenient().when(categoryMappingRequestRepository.findByIdForUpdate(any(UUID.class)))
                .thenAnswer(invocation -> Optional.of(CategoryMappingRequestJpaEntity.builder()
                        .id(invocation.getArgument(0))
                        .storeCategoryId(UUID.randomUUID())
                        .globalCategoryId(UUID.randomUUID())
                        .status(StoreCategoryGlobalMappingStatus.PENDING)
                        .requestedBy(UUID.randomUUID())
                        .requestedAt(Instant.now())
                        .build()));
        lenient().when(jdbcTemplate.queryForObject(any(String.class), eq(Long.class), any(UUID.class)))
                .thenReturn(0L);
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

    @Test
    void adminUpdatesCategoryNameSuccessfully() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity root = globalRoot("Old Name");

        ManagedCategoryResponse response = service.updateCategory(
                admin,
                new UpdateCategoryCommand(root.getId(), "New Name", true)
        );

        assertThat(response.name()).isEqualTo("New Name");
        assertThat(categories.get(root.getId()).getName()).isEqualTo("New Name");
    }

    @Test
    void updateCategoryNamePreservesCurrentParentAndLevel() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity root = globalRoot("Root");
        CategoryJpaEntity child = category(root.getId(), "Child", 2, CategoryScope.GLOBAL, null);

        ManagedCategoryResponse response = service.updateCategory(
                admin,
                new UpdateCategoryCommand(child.getId(), "Updated Child", true)
        );

        assertThat(response.name()).isEqualTo("Updated Child");
        assertThat(response.parentId()).isEqualTo(root.getId());
        assertThat(response.level()).isEqualTo(2);
    }

    @Test
    void updateCategoryRejectsStoreCategory() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity storeCategory = storeRoot(UUID.randomUUID(), "Store Root");

        assertThatThrownBy(() -> service.updateCategory(
                admin,
                new UpdateCategoryCommand(storeCategory.getId(), "Updated Store", true)
        )).isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void hierarchyLockAcquiredOnHierarchyMutations() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        service.createGlobalCategory(admin, new CreateGlobalCategoryCommand("New Tree Node", null));
        verify(hierarchyLockManager).acquireHierarchyMutationLock();
    }

    @Test
    void updateCategoryRejectsNonExistentOrSoftDeleted() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID nonExistentId = UUID.randomUUID();

        assertThatThrownBy(() -> service.updateCategory(
                admin,
                new UpdateCategoryCommand(nonExistentId, "New Name", true)
        )).isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void sellerCannotUpdateCategory() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity root = globalRoot("Root");

        assertThatThrownBy(() -> service.updateCategory(
                seller,
                new UpdateCategoryCommand(root.getId(), "Hacked", true)
        )).isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void adminSoftDeletesEmptyCategorySuccessfully() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity root = globalRoot("Empty Global");

        service.deleteCategory(admin, root.getId());

        assertThat(root.getDeletedAt()).isNotNull();
        assertThat(root.getStatus()).isEqualTo("INACTIVE");
        assertThat(root.getUpdatedBy()).isEqualTo(admin.userId());
        assertThat(root.getUpdatedAt()).isNotNull();

        verify(hierarchyLockManager).acquireHierarchyMutationLock();
        verify(categoryRepository).save(root);
        verify(categoryRepository, never()).delete(any());
        verify(categoryRepository, never()).deleteAll(any());
    }

    @Test
    void deleteRejectsNonExistentCategory() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID nonExistentId = UUID.randomUUID();

        assertThatThrownBy(() -> service.deleteCategory(admin, nonExistentId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void deleteRejectsAlreadySoftDeletedCategory() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity root = globalRoot("Already Deleted");
        root.setDeletedAt(java.time.Instant.now());

        assertThatThrownBy(() -> service.deleteCategory(admin, root.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void deleteRejectsStoreCategory() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity store = storeRoot(UUID.randomUUID(), "Store Cat");

        assertThatThrownBy(() -> service.deleteCategory(admin, store.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void deleteRejectsCategoryWithActiveChildren() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity parent = globalRoot("Parent with child");
        when(categoryRepository.existsByParentIdAndDeletedAtIsNull(parent.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, parent.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteRejectsCategoryWithLegacyProduct() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity category = globalRoot("Category with product");
        when(productRepository.existsByCategoryIdAndDeletedAtIsNull(category.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteRejectsCategoryWithMembershipProduct() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity category = globalRoot("Category with membership");
        when(productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(category.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteRejectsCategoryWithStoreCategoryMapping() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity category = globalRoot("Category with mapping");
        when(mappingRepository.existsByGlobalCategoryId(category.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteRejectsCategoryWithAttributes() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity category = globalRoot("Category with attributes");
        when(jdbcTemplate.queryForObject(any(String.class), eq(Long.class), eq(category.getId())))
                .thenReturn(2L);

        assertThatThrownBy(() -> service.deleteCategory(admin, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteRejectsNonAdminActor() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity category = globalRoot("Global");

        assertThatThrownBy(() -> service.deleteCategory(seller, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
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
                .currentRequestId(UUID.randomUUID())
                .globalCategoryId(globalCategoryId)
                .status(status)
                .requestedBy(UUID.randomUUID())
                .build();
    }

    // =========================================================================
    // Mapping Request Core Tests (Feature 1)
    // =========================================================================

    @Test
    void createStoreCategory_persistsIndependentMappingRequestAndLinksCurrentRequestId() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Target Global");

        ManagedCategoryResponse response = service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Electronics", null, globalTarget.getId(), null));

        assertThat(response.mapping()).isNotNull();
        assertThat(response.mapping().currentRequestId()).isNotNull();
        assertThat(response.mapping().currentRequestId()).isNotEqualTo(response.id());

        ArgumentCaptor<CategoryMappingRequestJpaEntity> requestCaptor =
                ArgumentCaptor.forClass(CategoryMappingRequestJpaEntity.class);
        verify(categoryMappingRequestRepository).save(requestCaptor.capture());

        CategoryMappingRequestJpaEntity savedRequest = requestCaptor.getValue();
        assertThat(savedRequest.getStoreCategoryId()).isEqualTo(response.id());
        assertThat(savedRequest.getGlobalCategoryId()).isEqualTo(globalTarget.getId());
        assertThat(savedRequest.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(savedRequest.getRequestedBy()).isEqualTo(seller.userId());
        assertThat(response.mapping().currentRequestId()).isEqualTo(savedRequest.getId());
    }

    @Test
    void resubmitStoreCategoryMapping_createsNewPendingRequestWithoutMutatingOldRequest() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity originalGlobal = globalRoot("Original Global");
        CategoryJpaEntity replacementGlobal = globalRoot("Replacement Global");
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "My Store");

        UUID oldRequestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(oldRequestId)
                .globalCategoryId(originalGlobal.getId())
                .status(StoreCategoryGlobalMappingStatus.REJECTED)
                .requestedBy(seller.userId())
                .reviewReason("Rejected initially")
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse response = service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), replacementGlobal.getId(), "Updated proof"));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(response.currentRequestId()).isNotNull();
        assertThat(response.currentRequestId()).isNotEqualTo(oldRequestId);

        ArgumentCaptor<CategoryMappingRequestJpaEntity> captor =
                ArgumentCaptor.forClass(CategoryMappingRequestJpaEntity.class);
        verify(categoryMappingRequestRepository).save(captor.capture());

        CategoryMappingRequestJpaEntity newReq = captor.getValue();
        assertThat(newReq.getStoreCategoryId()).isEqualTo(storeCategory.getId());
        assertThat(newReq.getGlobalCategoryId()).isEqualTo(replacementGlobal.getId());
        assertThat(newReq.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(newReq.getRequestReason()).isEqualTo("Updated proof");
        assertThat(mapping.getCurrentRequestId()).isEqualTo(newReq.getId());
    }

    @Test
    void reviewStoreCategoryMapping_updatesBothMappingAndRequestAtomically() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCategory.getId())
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "Good"));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(mapping.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(request.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(request.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(request.getReviewReason()).isEqualTo("Good");
        verify(categoryMappingRequestRepository).save(request);
        verify(mappingRepository).save(mapping);
    }

    @Test
    void reviewStoreCategoryMapping_throwsWhenCurrentRequestIdIsNull() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");
        CategoryJpaEntity globalTarget = globalRoot("Global");

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(null)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "Good")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND);
                    assertThat(be.getMessage()).isEqualTo("Mapping request reference is missing");
                });

        assertThat(mapping.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(mapping.getReviewedBy()).isNull();
        verify(categoryMappingRequestRepository, never()).findByIdForUpdate(any());
        verify(mappingRepository, never()).save(any());
    }

    @Test
    void reviewStoreCategoryMapping_throwsWhenCurrentRequestNotFound() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");
        CategoryJpaEntity globalTarget = globalRoot("Global");
        UUID nonExistentRequestId = UUID.randomUUID();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(nonExistentRequestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(nonExistentRequestId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "Good")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND);
                    assertThat(be.getMessage()).isEqualTo("Mapping request not found");
                });

        assertThat(mapping.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(mapping.getReviewedBy()).isNull();
        verify(mappingRepository, never()).save(any());
    }

    @Test
    void reviewStoreCategoryMapping_approveWithNullReason_savesReviewReasonNull() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCategory.getId())
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, null));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewReason()).isNull();
        assertThat(mapping.getReviewReason()).isNull();
        assertThat(request.getReviewReason()).isNull();
        assertThat(mapping.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(mapping.getReviewedAt()).isNotNull();
        assertThat(request.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(request.getReviewedAt()).isNotNull();
    }

    @Test
    void reviewStoreCategoryMapping_approveWithWhitespaceReason_savesReviewReasonNull() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCategory.getId())
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, "   "));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewReason()).isNull();
        assertThat(mapping.getReviewReason()).isNull();
        assertThat(request.getReviewReason()).isNull();
    }

    @Test
    void reviewStoreCategoryMapping_approveWithValidReason_savesTrimmedReason() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCategory.getId())
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.APPROVE, " Taxonomy verified "));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewReason()).isEqualTo("Taxonomy verified");
        assertThat(mapping.getReviewReason()).isEqualTo("Taxonomy verified");
        assertThat(request.getReviewReason()).isEqualTo("Taxonomy verified");

        ArgumentCaptor<CategoryMappingReviewedEvent> eventCaptor = ArgumentCaptor.forClass(CategoryMappingReviewedEvent.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_reviewed.v1"),
                eq(storeCategory.getId()),
                eventCaptor.capture()
        );
        CategoryMappingReviewedEvent event = eventCaptor.getValue();
        assertThat(event.status()).isEqualTo("APPROVED");
        assertThat(event.sellerId()).isEqualTo(sellerId);
        assertThat(event.mappingRequestId()).isEqualTo(requestId);
        assertThat(event.storeCategoryId()).isEqualTo(storeCategory.getId());
        assertThat(event.globalCategoryId()).isEqualTo(globalTarget.getId());
        assertThat(event.reviewReason()).isEqualTo("Taxonomy verified");
        assertThat(event.reviewedBy()).isEqualTo(admin.userId());
        assertThat(event.reviewedAt()).isNotNull();
    }

    @Test
    void reviewStoreCategoryMapping_rejectWithNullReason_throwsInvalidRequest() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID storeCategoryId = UUID.randomUUID();

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CatalogErrorCode.INVALID_REQUEST);
                    assertThat(be.getMessage()).isEqualTo("Review reason is required for rejection");
                });
    }

    @Test
    void reviewStoreCategoryMapping_rejectWithBlankReason_throwsInvalidRequest() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID storeCategoryId = UUID.randomUUID();

        assertThatThrownBy(() -> service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "   ")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CatalogErrorCode.INVALID_REQUEST);
                    assertThat(be.getMessage()).isEqualTo("Review reason is required for rejection");
                });
    }

    @Test
    void reviewStoreCategoryMapping_rejectWithValidReason_savesTrimmedReasonAndAuditFields() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalTarget = globalRoot("Global");
        CategoryJpaEntity storeCategory = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCategory.getId())
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalTarget.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        StoreCategoryMappingResponse response = service.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeCategory.getId(), MappingReviewDecision.REJECT, " Invalid category target "));

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(response.reviewReason()).isEqualTo("Invalid category target");
        assertThat(mapping.getReviewReason()).isEqualTo("Invalid category target");
        assertThat(mapping.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(mapping.getReviewedAt()).isNotNull();
        assertThat(request.getReviewReason()).isEqualTo("Invalid category target");
        assertThat(request.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(request.getReviewedAt()).isNotNull();

        ArgumentCaptor<CategoryMappingReviewedEvent> eventCaptor = ArgumentCaptor.forClass(CategoryMappingReviewedEvent.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_reviewed.v1"),
                eq(storeCategory.getId()),
                eventCaptor.capture()
        );
        CategoryMappingReviewedEvent event = eventCaptor.getValue();
        assertThat(event.status()).isEqualTo("REJECTED");
        assertThat(event.sellerId()).isEqualTo(sellerId);
        assertThat(event.mappingRequestId()).isEqualTo(requestId);
        assertThat(event.reviewReason()).isEqualTo("Invalid category target");
        assertThat(event.reviewedBy()).isEqualTo(admin.userId());
    }

    @Test
    void deleteCategory_rejectsWhenCategoryHasMappingRequests() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity category = globalRoot("Global with mapping request");
        when(categoryMappingRequestRepository.existsByGlobalCategoryId(category.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, category.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void getSellerCategories_requiresSellerRole() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        assertThatThrownBy(() -> service.getSellerCategories(admin, "ALL", PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void getSellerCategories_validatesStatusFilter() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        assertThatThrownBy(() -> service.getSellerCategories(seller, "INVALID_STATUS", PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void getSellerCategories_returnsEmptyPageWhenNoCategories() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        when(jdbcTemplate.queryForObject(any(String.class), eq(Long.class), eq(seller.userId()))).thenReturn(0L);

        Page<SellerCategoryResponse> result = service.getSellerCategories(seller, "ALL", PageRequest.of(0, 20));

        assertThat(result.getTotalElements()).isZero();
        assertThat(result.getContent()).isEmpty();
    }

    @Test
    void updateSellerCategory_requiresSellerOwner() {
        CategoryManagementActor otherSeller = actor(CatalogActorRole.SELLER);
        UUID realSellerId = UUID.randomUUID();
        CategoryJpaEntity cat = storeRoot(realSellerId, "Seller Cat");
        categories.put(cat.getId(), cat);

        assertThatThrownBy(() -> service.updateSellerCategory(otherSeller, cat.getId(), "New Name", null, null, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void updateSellerCategory_rejectsResubmitWhenMappingNotRejected() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity cat = storeRoot(seller.userId(), "Seller Cat");
        categories.put(cat.getId(), cat);
        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(cat.getId())
                .currentRequestId(UUID.randomUUID())
                .globalCategoryId(UUID.randomUUID())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(seller.userId())
                .build();
        when(mappingRepository.findByStoreCategoryIdForUpdate(cat.getId())).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.updateSellerCategory(seller, cat.getId(), null, UUID.randomUUID(), null, "Resubmit reason"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
    }

    @Test
    void deleteSellerCategory_rejectsWhenHasChildCategories() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity parent = storeRoot(seller.userId(), "Parent Cat");
        categories.put(parent.getId(), parent);
        when(categoryRepository.existsByParentIdAndDeletedAtIsNull(parent.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteSellerCategory(seller, parent.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteSellerCategory_rejectsWhenHasAssociatedProducts() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity cat = storeRoot(seller.userId(), "Cat With Products");
        categories.put(cat.getId(), cat);
        when(productRepository.existsByCategoryIdAndDeletedAtIsNull(cat.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteSellerCategory(seller, cat.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    void deleteSellerCategory_softDeletesSuccessfully() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity cat = storeRoot(seller.userId(), "Store Cat To Delete");
        categories.put(cat.getId(), cat);
        when(categoryRepository.save(any(CategoryJpaEntity.class))).thenAnswer(i -> i.getArgument(0));

        service.deleteSellerCategory(seller, cat.getId());

        assertThat(cat.getDeletedAt()).isNotNull();
        assertThat(cat.getStatus()).isEqualTo("INACTIVE");
        verify(outboxPublisher).publish(eq("CATEGORY"), eq("catalog.category_deleted.v1"), eq(cat.getId()), any(CategoryDeletedEvent.class));
    }

    @Test
    void deleteSellerCategory_rejectsWhenHasMembershipProducts() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity cat = storeRoot(seller.userId(), "Cat With M2M Products");
        when(productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(cat.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteSellerCategory(seller, cat.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
        verify(categoryRepository, never()).save(any());
    }

    @Test
    void deleteSellerCategory_rejectsGlobalCategory() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalCat = globalRoot("Global Cat");

        assertThatThrownBy(() -> service.deleteSellerCategory(seller, globalCat.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
        verify(categoryRepository, never()).save(any());
    }

    @Test
    void deleteSellerCategory_rejectsAnotherSellersStoreCategory() {
        CategoryManagementActor owner = actor(CatalogActorRole.SELLER);
        CategoryManagementActor otherSeller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity storeCat = storeRoot(owner.userId(), "Owner Store Cat");

        assertThatThrownBy(() -> service.deleteSellerCategory(otherSeller, storeCat.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
        verify(categoryRepository, never()).save(any());
    }

    @Test
    void deleteSellerCategory_rejectsAlreadySoftDeletedCategory() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity storeCat = storeRoot(seller.userId(), "Deleted Store Cat");
        storeCat.setDeletedAt(Instant.now());

        assertThatThrownBy(() -> service.deleteSellerCategory(seller, storeCat.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(categoryRepository, never()).save(any());
    }

    // =========================================================================
    // Outbox Event Publishing Tests (F28 / F29 / F30)
    // =========================================================================

    @Test
    void createGlobalCategory_publishesCategoryCreatedEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CreateGlobalCategoryCommand command = new CreateGlobalCategoryCommand("Outbox Root", null);

        ManagedCategoryResponse response = service.createGlobalCategory(admin, command);

        ArgumentCaptor<CategoryCreatedEvent> captor = ArgumentCaptor.forClass(CategoryCreatedEvent.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY"),
                eq("catalog.category_created.v1"),
                eq(response.id()),
                captor.capture()
        );

        CategoryCreatedEvent event = captor.getValue();
        assertThat(event.categoryId()).isEqualTo(response.id());
        assertThat(event.name()).isEqualTo("Outbox Root");
        assertThat(event.parentId()).isNull();
        assertThat(event.level()).isEqualTo(1);
        assertThat(event.scope()).isEqualTo("GLOBAL");
        assertThat(event.status()).isEqualTo("ACTIVE");
        assertThat(event.createdBy()).isEqualTo(admin.userId());
        assertThat(event.createdAt()).isNotNull();
    }

    @Test
    void createGlobalCategory_validationFailure_doesNotPublishEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CreateGlobalCategoryCommand invalidCommand = new CreateGlobalCategoryCommand("   ", null);

        assertThatThrownBy(() -> service.createGlobalCategory(admin, invalidCommand))
                .isInstanceOf(BusinessException.class);

        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void updateCategory_nameOnly_publishesCategoryUpdatedEventWithoutMove() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Old Name", 1, CategoryScope.GLOBAL, null);

        UpdateCategoryCommand command = new UpdateCategoryCommand(cat.getId(), "New Name", true);
        service.updateCategory(admin, command);

        ArgumentCaptor<CategoryUpdatedEvent> captor = ArgumentCaptor.forClass(CategoryUpdatedEvent.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY"),
                eq("catalog.category_updated.v1"),
                eq(cat.getId()),
                captor.capture()
        );

        CategoryUpdatedEvent event = captor.getValue();
        assertThat(event.categoryId()).isEqualTo(cat.getId());
        assertThat(event.name()).isEqualTo("New Name");
        assertThat(event.scope()).isEqualTo("GLOBAL");
        assertThat(event.oldParentId()).isNull();
        assertThat(event.newParentId()).isNull();
        assertThat(event.oldLevel()).isEqualTo(1);
        assertThat(event.newLevel()).isEqualTo(1);
        assertThat(event.isMoved()).isFalse();
        assertThat(event.affectedSubtree()).isEmpty();
        assertThat(event.updatedBy()).isEqualTo(admin.userId());
        assertThat(event.updatedAt()).isNotNull();
    }

    @Test
    void updateCategory_noOp_doesNotPublishEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Exact Name", 1, CategoryScope.GLOBAL, null);

        // Update with identical name
        UpdateCategoryCommand command = new UpdateCategoryCommand(cat.getId(), "Exact Name", true);
        service.updateCategory(admin, command);

        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void deleteCategory_publishesCategoryDeletedEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "To Delete", 1, CategoryScope.GLOBAL, null);

        service.deleteCategory(admin, cat.getId());

        ArgumentCaptor<CategoryDeletedEvent> captor = ArgumentCaptor.forClass(CategoryDeletedEvent.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY"),
                eq("catalog.category_deleted.v1"),
                eq(cat.getId()),
                captor.capture()
        );

        CategoryDeletedEvent event = captor.getValue();
        assertThat(event.categoryId()).isEqualTo(cat.getId());
        assertThat(event.name()).isEqualTo("To Delete");
        assertThat(event.scope()).isEqualTo("GLOBAL");
        assertThat(event.status()).isEqualTo("INACTIVE");
        assertThat(event.deletedAt()).isNotNull();
        assertThat(event.deletedBy()).isEqualTo(admin.userId());
    }

    @Test
    void deleteCategory_withActiveProduct_doesNotPublishEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Protected", 1, CategoryScope.GLOBAL, null);
        when(productRepository.existsByCategoryIdAndDeletedAtIsNull(cat.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, cat.getId()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("associated products");

        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void deleteCategory_withActiveMembershipProduct_doesNotPublishEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Protected M:N", 1, CategoryScope.GLOBAL, null);
        when(productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(cat.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.deleteCategory(admin, cat.getId()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("associated products");

        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void deleteCategory_withLegacyProductSoftDeleted_succeedsAndPublishesEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Has Soft-Deleted Product", 1, CategoryScope.GLOBAL, null);
        when(productRepository.existsByCategoryIdAndDeletedAtIsNull(cat.getId())).thenReturn(false);
        when(productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(cat.getId())).thenReturn(false);

        service.deleteCategory(admin, cat.getId());

        ArgumentCaptor<CategoryDeletedEvent> captor = ArgumentCaptor.forClass(CategoryDeletedEvent.class);
        verify(outboxPublisher).publish(eq("CATEGORY"), eq("catalog.category_deleted.v1"), eq(cat.getId()), captor.capture());
        assertThat(captor.getValue().categoryId()).isEqualTo(cat.getId());
        assertThat(cat.getStatus()).isEqualTo("INACTIVE");
        assertThat(cat.getDeletedAt()).isNotNull();
    }

    @Test
    void deleteCategory_withMembershipProductSoftDeleted_succeedsAndPublishesEvent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity cat = category(null, "Has Soft-Deleted M:N", 1, CategoryScope.GLOBAL, null);
        when(productRepository.existsByCategoryIdAndDeletedAtIsNull(cat.getId())).thenReturn(false);
        when(productCategoryMembershipRepository.existsByCategoryIdAndProductDeletedAtIsNull(cat.getId())).thenReturn(false);

        service.deleteCategory(admin, cat.getId());

        ArgumentCaptor<CategoryDeletedEvent> captor = ArgumentCaptor.forClass(CategoryDeletedEvent.class);
        verify(outboxPublisher).publish(eq("CATEGORY"), eq("catalog.category_deleted.v1"), eq(cat.getId()), captor.capture());
        assertThat(captor.getValue().categoryId()).isEqualTo(cat.getId());
        assertThat(cat.getStatus()).isEqualTo("INACTIVE");
        assertThat(cat.getDeletedAt()).isNotNull();
    }

    @Test
    void getAdminCategoryMappings_requiresAdminRole() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        assertThatThrownBy(() -> service.getAdminCategoryMappings(seller, "ALL", PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void getAdminCategoryMappings_validatesStatusFilter() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        assertThatThrownBy(() -> service.getAdminCategoryMappings(admin, "INVALID_STATUS", PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void getAdminCategoryMappings_returnsPageWithBreadcrumbsAndDescriptions() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalRootId = UUID.randomUUID();
        CategoryJpaEntity globalRoot = CategoryJpaEntity.builder()
                .id(globalRootId)
                .name("Electronics")
                .level(1)
                .scope(CategoryScope.GLOBAL)
                .status("ACTIVE")
                .build();
        categories.put(globalRootId, globalRoot);

        UUID globalChildId = UUID.randomUUID();
        CategoryJpaEntity globalChild = CategoryJpaEntity.builder()
                .id(globalChildId)
                .name("Audio")
                .parentId(globalRootId)
                .level(2)
                .scope(CategoryScope.GLOBAL)
                .status("ACTIVE")
                .build();
        categories.put(globalChildId, globalChild);

        UUID sellerId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        CategoryJpaEntity storeCat = CategoryJpaEntity.builder()
                .id(storeCatId)
                .name("HiFi Store Headphones")
                .description("Audiophile headphone selection")
                .level(1)
                .scope(CategoryScope.STORE)
                .sellerId(sellerId)
                .status("ACTIVE")
                .build();
        categories.put(storeCatId, storeCat);

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCatId)
                .globalCategoryId(globalChildId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .requestReason("Initial mapping")
                .build();

        when(categoryMappingRequestRepository.findAllByOrderByRequestedAtDescIdDesc(PageRequest.of(0, 20)))
                .thenReturn(new PageImpl<>(List.of(request), PageRequest.of(0, 20), 1));

        Page<AdminCategoryMappingResponse> page = service.getAdminCategoryMappings(admin, "ALL", PageRequest.of(0, 20));

        assertThat(page.getTotalElements()).isEqualTo(1);
        AdminCategoryMappingResponse item = page.getContent().get(0);
        assertThat(item.mappingRequestId()).isEqualTo(requestId);
        assertThat(item.storeCategoryId()).isEqualTo(storeCatId);
        assertThat(item.name()).isEqualTo("HiFi Store Headphones");
        assertThat(item.description()).isEqualTo("Audiophile headphone selection");
        assertThat(item.globalCategoryId()).isEqualTo(globalChildId);
        assertThat(item.globalCategoryName()).isEqualTo("Electronics > Audio");
        assertThat(item.globalCategoryLevel()).isEqualTo(2);
        assertThat(item.sellerId()).isEqualTo(sellerId);
        assertThat(item.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
    }

    @Test
    void getAdminCategoryMappingDetail_success() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        UUID globalRootId = UUID.randomUUID();
        UUID globalChildId = UUID.randomUUID();

        CategoryJpaEntity rootGlobal = CategoryJpaEntity.builder()
                .id(globalRootId)
                .name("Electronics")
                .scope(CategoryScope.GLOBAL)
                .level(1)
                .status("ACTIVE")
                .build();
        CategoryJpaEntity childGlobal = CategoryJpaEntity.builder()
                .id(globalChildId)
                .parentId(globalRootId)
                .name("Audio")
                .scope(CategoryScope.GLOBAL)
                .level(2)
                .status("ACTIVE")
                .build();
        CategoryJpaEntity storeCategory = CategoryJpaEntity.builder()
                .id(storeCatId)
                .sellerId(sellerId)
                .name("HiFi Store Headphones")
                .description("Audiophile headphone selection")
                .scope(CategoryScope.STORE)
                .level(1)
                .status("ACTIVE")
                .build();

        categories.put(globalRootId, rootGlobal);
        categories.put(globalChildId, childGlobal);
        categories.put(storeCatId, storeCategory);

        UUID reviewerId = UUID.randomUUID();
        Instant reviewedTime = Instant.now();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCatId)
                .globalCategoryId(globalChildId)
                .status(StoreCategoryGlobalMappingStatus.APPROVED)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(3600))
                .requestReason("Initial mapping")
                .reviewedBy(reviewerId)
                .reviewedAt(reviewedTime)
                .reviewReason("Approved by admin")
                .build();

        when(categoryMappingRequestRepository.findById(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingResponse detail = service.getAdminCategoryMappingDetail(admin, requestId);

        assertThat(detail.mappingRequestId()).isEqualTo(requestId);
        assertThat(detail.storeCategoryId()).isEqualTo(storeCatId);
        assertThat(detail.name()).isEqualTo("HiFi Store Headphones");
        assertThat(detail.description()).isEqualTo("Audiophile headphone selection");
        assertThat(detail.globalCategoryId()).isEqualTo(globalChildId);
        assertThat(detail.globalCategoryName()).isEqualTo("Electronics > Audio");
        assertThat(detail.globalCategoryLevel()).isEqualTo(2);
        assertThat(detail.sellerId()).isEqualTo(sellerId);
        assertThat(detail.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(detail.reviewedBy()).isEqualTo(reviewerId);
        assertThat(detail.reviewedAt()).isEqualTo(reviewedTime);
        assertThat(detail.reviewReason()).isEqualTo("Approved by admin");
    }

    @Test
    void getAdminCategoryMappingDetail_notFoundThrows404() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID nonExistentId = UUID.randomUUID();
        when(categoryMappingRequestRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getAdminCategoryMappingDetail(admin, nonExistentId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND);
    }

    @Test
    void getAdminCategoryMappingDetail_nonAdminThrowsForbidden() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID requestId = UUID.randomUUID();

        assertThatThrownBy(() -> service.getAdminCategoryMappingDetail(seller, requestId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
    }

    @Test
    void getAdminCategoryMappingDetail_supportsStoreCategoryIdLookup() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCatId)
                .currentRequestId(requestId)
                .globalCategoryId(UUID.randomUUID())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeCatId)
                .globalCategoryId(mapping.getGlobalCategoryId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(UUID.randomUUID())
                .requestedAt(Instant.now())
                .build();

        when(categoryMappingRequestRepository.findById(storeCatId)).thenReturn(Optional.empty());
        when(mappingRepository.findById(storeCatId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findById(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingResponse detail = service.getAdminCategoryMappingDetail(admin, storeCatId);

        assertThat(detail.mappingRequestId()).isEqualTo(requestId);
        assertThat(detail.storeCategoryId()).isEqualTo(storeCatId);
    }

    @Test
    void toAdminCategoryMappingResponse_fallsBackToRequestedByWhenStoreCategoryNull() {
        UUID sellerId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(UUID.randomUUID())
                .storeCategoryId(UUID.randomUUID())
                .globalCategoryId(UUID.randomUUID())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .build();

        AdminCategoryMappingResponse response = service.toAdminCategoryMappingResponse(request);

        assertThat(response.sellerId()).isEqualTo(sellerId);
    }

    // =========================================================================
    // Admin Mapping Review Tests (F35 Approve & F36 Reject)
    // =========================================================================

    @Test
    void adminApproveCategoryMapping_successWithValidReason() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity global = globalRoot("Global Category");
        CategoryJpaEntity store = storeRoot(sellerId, "Store Category");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), global.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(global.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(60))
                .requestReason("Initial request")
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingReviewResponse response = service.approveAdminCategoryMapping(
                admin, requestId, "  Taxonomy is valid  ");

        assertThat(response.mappingRequestId()).isEqualTo(requestId);
        assertThat(response.storeCategoryId()).isEqualTo(store.getId());
        assertThat(response.globalCategoryId()).isEqualTo(global.getId());
        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewedBy()).isEqualTo(admin.userId());
        assertThat(response.reviewedAt()).isNotNull();
        assertThat(response.reviewReason()).isEqualTo("Taxonomy is valid");

        assertThat(request.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(request.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(request.getReviewedAt()).isNotNull();
        assertThat(request.getReviewReason()).isEqualTo("Taxonomy is valid");

        assertThat(mapping.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(mapping.getReviewedBy()).isEqualTo(admin.userId());
        assertThat(mapping.getReviewedAt()).isNotNull();
        assertThat(mapping.getReviewReason()).isEqualTo("Taxonomy is valid");

        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_reviewed.v1"),
                eq(store.getId()),
                any(CategoryMappingReviewedEvent.class)
        );
    }

    @Test
    void adminApproveCategoryMapping_successWithNullReason() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity global = globalRoot("Global Category");
        CategoryJpaEntity store = storeRoot(sellerId, "Store Category");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), global.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(global.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(60))
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingReviewResponse response = service.approveAdminCategoryMapping(admin, requestId, null);

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewReason()).isNull();
        assertThat(request.getReviewReason()).isNull();
        assertThat(mapping.getReviewReason()).isNull();
    }

    @Test
    void adminApproveCategoryMapping_nonExistentRequestThrows404() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID nonExistentId = UUID.randomUUID();
        when(mappingRepository.findByCurrentRequestIdForUpdate(nonExistentId)).thenReturn(Optional.empty());
        when(categoryMappingRequestRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, nonExistentId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND));
    }

    @Test
    void adminApproveCategoryMapping_nonAdminThrowsForbidden() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID requestId = UUID.randomUUID();

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(seller, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void adminApproveCategoryMapping_alreadyProcessedRequestThrowsConflict() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                UUID.randomUUID(), UUID.randomUUID(), StoreCategoryGlobalMappingStatus.APPROVED);
        mapping.setCurrentRequestId(requestId);

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
    }

    @Test
    void adminApproveCategoryMapping_staleRequestThrowsConflict() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity global = globalRoot("Global");
        CategoryJpaEntity store = storeRoot(sellerId, "Store");

        UUID staleRequestId = UUID.randomUUID();

        CategoryMappingRequestJpaEntity staleRequest = CategoryMappingRequestJpaEntity.builder()
                .id(staleRequestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(global.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(staleRequestId)).thenReturn(Optional.empty());
        when(categoryMappingRequestRepository.findById(staleRequestId)).thenReturn(Optional.of(staleRequest));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, staleRequestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
    }

    @Test
    void adminApproveCategoryMapping_softDeletedStoreCategoryThrows404() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity global = globalRoot("Global");
        CategoryJpaEntity store = storeRoot(sellerId, "Store");
        store.setDeletedAt(Instant.now()); // Soft deleted

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), global.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(global.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void adminApproveCategoryMapping_inactiveGlobalTargetThrowsBadReq() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity inactiveGlobal = globalRoot("Inactive Global");
        inactiveGlobal.setStatus("INACTIVE");
        CategoryJpaEntity store = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), inactiveGlobal.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(inactiveGlobal.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
    }

    @Test
    void adminApproveCategoryMapping_inactiveGlobalAncestorThrowsBadReq() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity rootGlobal = globalRoot("Inactive Root Global");
        rootGlobal.setStatus("INACTIVE");
        CategoryJpaEntity childGlobal = category(rootGlobal.getId(), "Active Child Global", 2, CategoryScope.GLOBAL, null);
        childGlobal.setStatus("ACTIVE");

        CategoryJpaEntity store = storeRoot(sellerId, "Store");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), childGlobal.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(childGlobal.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
    }

    @Test
    void adminApproveCategoryMapping_violatesMap03ThrowsInvalid() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity globalRoot1 = globalRoot("Global Branch 1");
        CategoryJpaEntity globalRoot2 = globalRoot("Global Branch 2");

        CategoryJpaEntity storeParent = storeRoot(sellerId, "Store Parent");
        StoreCategoryGlobalMappingJpaEntity parentMapping = mapping(
                storeParent.getId(), globalRoot1.getId(), StoreCategoryGlobalMappingStatus.APPROVED);
        when(mappingRepository.findById(storeParent.getId())).thenReturn(Optional.of(parentMapping));

        CategoryJpaEntity storeChild = category(storeParent.getId(), "Store Child", 2, CategoryScope.STORE, sellerId);

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity childMapping = mapping(
                storeChild.getId(), globalRoot2.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        childMapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(storeChild.getId())
                .globalCategoryId(globalRoot2.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(childMapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin, requestId, "OK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
    }

    @Test
    void adminRejectCategoryMapping_successWithMandatoryReason() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity global = globalRoot("Global Category");
        CategoryJpaEntity store = storeRoot(sellerId, "Store Category");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), global.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(global.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(120))
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingReviewResponse response = service.rejectAdminCategoryMapping(
                admin, requestId, "  Incorrect branch category  ");

        assertThat(response.mappingRequestId()).isEqualTo(requestId);
        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(response.reviewedBy()).isEqualTo(admin.userId());
        assertThat(response.reviewedAt()).isNotNull();
        assertThat(response.reviewReason()).isEqualTo("Incorrect branch category");

        assertThat(request.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(request.getReviewReason()).isEqualTo("Incorrect branch category");

        assertThat(mapping.getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(mapping.getReviewReason()).isEqualTo("Incorrect branch category");

        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_reviewed.v1"),
                eq(store.getId()),
                any(CategoryMappingReviewedEvent.class)
        );
    }

    @Test
    void adminRejectCategoryMapping_nullReasonThrowsInvalidRequest() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        assertThatThrownBy(() -> service.rejectAdminCategoryMapping(admin, requestId, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void adminRejectCategoryMapping_blankReasonThrowsInvalidRequest() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        assertThatThrownBy(() -> service.rejectAdminCategoryMapping(admin, requestId, "    "))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
    }

    @Test
    void adminRejectCategoryMapping_succeedsEvenIfGlobalCategoryInactive() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity inactiveGlobal = globalRoot("Inactive Global");
        inactiveGlobal.setStatus("INACTIVE");
        CategoryJpaEntity store = storeRoot(sellerId, "Store Category");

        UUID requestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = mapping(
                store.getId(), inactiveGlobal.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        mapping.setCurrentRequestId(requestId);

        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(inactiveGlobal.getId())
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(120))
                .build();

        when(mappingRepository.findByCurrentRequestIdForUpdate(requestId)).thenReturn(Optional.of(mapping));
        when(categoryMappingRequestRepository.findByIdForUpdate(requestId)).thenReturn(Optional.of(request));

        AdminCategoryMappingReviewResponse response = service.rejectAdminCategoryMapping(
                admin, requestId, "Rejecting because global category is inactive");

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(response.reviewReason()).isEqualTo("Rejecting because global category is inactive");
    }

    @Test
    void adminCreatesChildGlobalCategory_inheritsParentDomainType() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryJpaEntity jobsRoot = CategoryJpaEntity.builder()
                .id(UUID.fromString("a0000000-0000-4000-8000-000000000001"))
                .name("Tuyển dụng & Việc làm")
                .level(1)
                .scope(CategoryScope.GLOBAL)
                .status("ACTIVE")
                .domainType(ProductDomainType.JOBS)
                .build();
        categories.put(jobsRoot.getId(), jobsRoot);

        service.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Software Engineering", jobsRoot.getId()));

        ArgumentCaptor<CategoryJpaEntity> captor = ArgumentCaptor.forClass(CategoryJpaEntity.class);
        verify(categoryRepository).save(captor.capture());
        assertThat(captor.getValue().getDomainType()).isEqualTo(ProductDomainType.JOBS);
        assertThat(captor.getValue().getLevel()).isEqualTo(2);
    }

    @Test
    void createStoreCategory_publishesCategoryMappingRequestedOutboxEvent() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity globalTarget = globalRoot("Target Global");

        ManagedCategoryResponse response = service.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Electronics", null, globalTarget.getId(), null));

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_requested.v1"),
                eq(response.id()),
                payloadCaptor.capture()
        );

        Map<String, Object> payload = payloadCaptor.getValue();
        assertThat(payload.get("storeCategoryId")).isEqualTo(response.id());
        assertThat(payload.get("globalCategoryId")).isEqualTo(globalTarget.getId());
        assertThat(payload.get("sellerId")).isEqualTo(seller.userId());
        assertThat(payload.get("storeCategoryName")).isEqualTo("Electronics");
        assertThat(payload.get("requestId")).isNotNull();
    }

    @Test
    void resubmitStoreCategoryMapping_publishesCategoryMappingRequestedOutboxEvent() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryJpaEntity originalGlobal = globalRoot("Original Global");
        CategoryJpaEntity replacementGlobal = globalRoot("Replacement Global");
        CategoryJpaEntity storeCategory = storeRoot(seller.userId(), "My Store");

        UUID oldRequestId = UUID.randomUUID();
        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategory.getId())
                .currentRequestId(oldRequestId)
                .globalCategoryId(originalGlobal.getId())
                .status(StoreCategoryGlobalMappingStatus.REJECTED)
                .requestedBy(seller.userId())
                .reviewReason("Rejected initially")
                .build();

        when(mappingRepository.findByStoreCategoryIdForUpdate(storeCategory.getId())).thenReturn(Optional.of(mapping));

        StoreCategoryMappingResponse response = service.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeCategory.getId(), replacementGlobal.getId(), "Updated proof"));

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(outboxPublisher).publish(
                eq("CATEGORY_MAPPING"),
                eq("catalog.category_mapping_requested.v1"),
                eq(storeCategory.getId()),
                payloadCaptor.capture()
        );

        Map<String, Object> payload = payloadCaptor.getValue();
        assertThat(payload.get("storeCategoryId")).isEqualTo(storeCategory.getId());
        assertThat(payload.get("globalCategoryId")).isEqualTo(replacementGlobal.getId());
        assertThat(payload.get("sellerId")).isEqualTo(seller.userId());
        assertThat(payload.get("requestReason")).isEqualTo("Updated proof");
        assertThat(payload.get("requestId")).isEqualTo(response.currentRequestId());
    }
}

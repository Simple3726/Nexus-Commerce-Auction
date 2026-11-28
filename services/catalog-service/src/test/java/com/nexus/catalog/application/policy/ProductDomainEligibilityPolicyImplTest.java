package com.nexus.catalog.application.policy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.CatalogVerticalProperties;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipId;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ProductDomainEligibilityPolicyImplTest {

    private EffectiveProductVisibilityPolicy visibilityPolicy;
    private ProductCategoryMembershipJpaRepository membershipRepository;
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;
    private CategoryJpaRepository categoryRepository;
    private ProductDomainEligibilityPolicyImpl policy;

    private UUID productId;
    private ProductJpaEntity product;

    @BeforeEach
    void setUp() {
        visibilityPolicy = mock(EffectiveProductVisibilityPolicy.class);
        membershipRepository = mock(ProductCategoryMembershipJpaRepository.class);
        mappingRepository = mock(StoreCategoryGlobalMappingJpaRepository.class);
        categoryRepository = mock(CategoryJpaRepository.class);
        policy = new ProductDomainEligibilityPolicyImpl(
                visibilityPolicy,
                membershipRepository,
                mappingRepository,
                categoryRepository,
                CatalogVerticalProperties.empty()
        );

        productId = UUID.randomUUID();
        product = ProductJpaEntity.builder()
                .id(productId)
                .sellerId(UUID.randomUUID())
                .name("Test Listing")
                .status(ProductStatus.ACTIVE)
                .build();
        when(visibilityPolicy.evaluate(product))
                .thenReturn(new EffectiveProductVisibility(true, EffectiveProductVisibilityReason.VISIBLE));
    }

    @Test
    @DisplayName("Invisible or null product fails closed with PRODUCT_NOT_FOUND")
    void invisibleOrNullProductRejected() {
        when(visibilityPolicy.evaluate(product))
                .thenReturn(new EffectiveProductVisibility(false, EffectiveProductVisibilityReason.INDIVIDUALLY_HIDDEN));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertThat(policy.resolveSingleEligibleDomain(null)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product), CatalogErrorCode.PRODUCT_NOT_FOUND);
        assertErrorCode(() -> policy.requireEligibleForConcierge(product), CatalogErrorCode.PRODUCT_NOT_FOUND);
        assertErrorCode(() -> policy.requireEligibleForJobApplication(null), CatalogErrorCode.PRODUCT_NOT_FOUND);
    }

    @Test
    @DisplayName("Case G: Direct GLOBAL JOBS membership without active own-STORE cannot bypass STORE-only eligibility")
    void directGlobalOnlyCannotBypassStoreOnlyEligibility() {
        UUID jobsId = UUID.randomUUID();
        stubMemberships(jobsId);
        when(categoryRepository.findById(jobsId))
                .thenReturn(Optional.of(activeGlobalCategory(jobsId, ProductDomainType.JOBS)));
        when(mappingRepository.findByStoreCategoryIdIn(List.of())).thenReturn(List.of());
        when(categoryRepository.findLineageInContext(eq(jobsId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(jobsId, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);
    }

    @Test
    @DisplayName("Case A: Active own-STORE mapped to APPROVED JOBS global category resolves JOBS")
    void activeOwnStoreJobsMappingResolvesJobs() {
        UUID storeId = UUID.randomUUID();
        UUID jobsId = UUID.randomUUID();
        stubApprovedMapping(storeId, jobsId);
        when(categoryRepository.findLineageInContext(eq(jobsId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(jobsId, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
    }

    @Test
    @DisplayName("GLOBAL child category inherits REAL_ESTATE from ancestor and permits Concierge")
    void globalChildInheritsSpecializedAncestor() {
        UUID parentId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        stubApprovedMapping(storeId, childId);
        when(categoryRepository.findLineageInContext(eq(childId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(
                        activeGlobalCategory(parentId, ProductDomainType.REAL_ESTATE),
                        activeGlobalCategory(childId, ProductDomainType.STANDARD)
                ));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.REAL_ESTATE);
        assertThat(policy.requireEligibleForConcierge(product)).isEqualTo(ProductDomainType.REAL_ESTATE);
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);
    }

    @Test
    @DisplayName("Approved PRIVATE_SALES mapping resolves PRIVATE_SALES and permits Concierge")
    void approvedPrivateSalesMapping() {
        UUID storeId = UUID.randomUUID();
        UUID globalId = UUID.randomUUID();
        stubApprovedMapping(storeId, globalId);
        when(categoryRepository.findLineageInContext(eq(globalId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalId, ProductDomainType.PRIVATE_SALES)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.PRIVATE_SALES);
        assertThat(policy.requireEligibleForConcierge(product)).isEqualTo(ProductDomainType.PRIVATE_SALES);
    }

    @Test
    @DisplayName("STANDARD domain is ineligible for both Job Applications and Private Concierge")
    void standardDomainRejectedForSpecializedApis() {
        UUID storeId = UUID.randomUUID();
        UUID globalId = UUID.randomUUID();
        stubApprovedMapping(storeId, globalId);
        when(categoryRepository.findLineageInContext(eq(globalId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalId, ProductDomainType.STANDARD)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.STANDARD);
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
    }

    @Test
    @DisplayName("PENDING or REJECTED mapping does not grant eligibility")
    void unapprovedMappingsDoNotGrantEligibility() {
        UUID pendingStoreId = UUID.randomUUID();
        UUID rejectedStoreId = UUID.randomUUID();
        UUID globalId = UUID.randomUUID();

        stubMemberships(pendingStoreId);
        when(categoryRepository.findById(pendingStoreId))
                .thenReturn(Optional.of(activeStoreRoot(pendingStoreId, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(pendingStoreId)))
                .thenReturn(List.of(mapping(pendingStoreId, globalId, StoreCategoryGlobalMappingStatus.PENDING)));
        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);

        stubMemberships(rejectedStoreId);
        when(categoryRepository.findById(rejectedStoreId))
                .thenReturn(Optional.of(activeStoreRoot(rejectedStoreId, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(rejectedStoreId)))
                .thenReturn(List.of(mapping(rejectedStoreId, globalId, StoreCategoryGlobalMappingStatus.REJECTED)));
        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
    }

    @Test
    @DisplayName("Inactive or soft-deleted Global ancestor fails closed")
    void inactiveGlobalAncestorFailsClosed() {
        UUID storeId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        stubApprovedMapping(storeId, childId);

        CategoryJpaEntity inactiveParent = activeGlobalCategory(parentId, ProductDomainType.JOBS);
        inactiveParent.setStatus("INACTIVE");
        when(categoryRepository.findLineageInContext(eq(childId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(inactiveParent, activeGlobalCategory(childId, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);

        CategoryJpaEntity deletedParent = activeGlobalCategory(parentId, ProductDomainType.JOBS);
        deletedParent.setDeletedAt(Instant.now());
        when(categoryRepository.findLineageInContext(eq(childId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(deletedParent, activeGlobalCategory(childId, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
    }

    @Test
    @DisplayName("Multiple APPROVED categories sharing the same JOBS domain remain eligible")
    void multiCategorySameDomainAllowed() {
        UUID store1 = UUID.randomUUID();
        UUID store2 = UUID.randomUUID();
        UUID global1 = UUID.randomUUID();
        UUID global2 = UUID.randomUUID();

        stubMemberships(store1, store2);
        when(categoryRepository.findById(store1))
                .thenReturn(Optional.of(activeStoreRoot(store1, product.getSellerId())));
        when(categoryRepository.findById(store2))
                .thenReturn(Optional.of(activeStoreRoot(store2, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(store1, store2))).thenReturn(List.of(
                mapping(store1, global1, StoreCategoryGlobalMappingStatus.APPROVED),
                mapping(store2, global2, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(global1), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(global1, ProductDomainType.JOBS)));
        when(categoryRepository.findLineageInContext(eq(global2), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(global2, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
    }

    @Test
    @DisplayName("Conflicting domains across memberships (JOBS + STANDARD or JOBS + REAL_ESTATE) fail closed with PRODUCT_DOMAIN_CONFLICT")
    void conflictingDomainsAcrossMembershipsRejected() {
        UUID store1 = UUID.randomUUID();
        UUID store2 = UUID.randomUUID();
        UUID globalJobs = UUID.randomUUID();
        UUID globalStandard = UUID.randomUUID();
        UUID globalRealEstate = UUID.randomUUID();

        stubMemberships(store1, store2);
        when(categoryRepository.findById(store1))
                .thenReturn(Optional.of(activeStoreRoot(store1, product.getSellerId())));
        when(categoryRepository.findById(store2))
                .thenReturn(Optional.of(activeStoreRoot(store2, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(store1, store2))).thenReturn(List.of(
                mapping(store1, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED),
                mapping(store2, globalStandard, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(globalJobs), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalJobs, ProductDomainType.JOBS)));
        when(categoryRepository.findLineageInContext(eq(globalStandard), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalStandard, ProductDomainType.STANDARD)));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT);
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT);

        when(mappingRepository.findByStoreCategoryIdIn(List.of(store1, store2))).thenReturn(List.of(
                mapping(store1, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED),
                mapping(store2, globalRealEstate, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(globalRealEstate), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalRealEstate, ProductDomainType.REAL_ESTATE)));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT);
    }

    @Test
    @DisplayName("Corrupted single lineage containing two specialized domains fails closed with PRODUCT_DOMAIN_CONFLICT")
    void conflictingSingleLineageRejected() {
        UUID storeId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        stubApprovedMapping(storeId, childId);

        when(categoryRepository.findLineageInContext(eq(childId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(
                        activeGlobalCategory(parentId, ProductDomainType.JOBS),
                        activeGlobalCategory(childId, ProductDomainType.REAL_ESTATE)
                ));

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT);
    }

    @Test
    @DisplayName("One APPROVED JOBS mapping + one PENDING mapping resolves JOBS without false conflict")
    void approvedPlusPendingResolvesApprovedOnly() {
        UUID storeApproved = UUID.randomUUID();
        UUID storePending = UUID.randomUUID();
        UUID globalJobs = UUID.randomUUID();
        UUID globalRealEstate = UUID.randomUUID();

        stubMemberships(storeApproved, storePending);
        when(categoryRepository.findById(storeApproved))
                .thenReturn(Optional.of(activeStoreRoot(storeApproved, product.getSellerId())));
        when(categoryRepository.findById(storePending))
                .thenReturn(Optional.of(activeStoreRoot(storePending, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(storeApproved, storePending))).thenReturn(List.of(
                mapping(storeApproved, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED),
                mapping(storePending, globalRealEstate, StoreCategoryGlobalMappingStatus.PENDING)
        ));
        when(categoryRepository.findLineageInContext(eq(globalJobs), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalJobs, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
    }

    @Test
    @DisplayName("Product without categories or with empty lineage fails closed")
    void noCategoriesOrEmptyLineageFailsClosed() {
        when(membershipRepository.findByIdProductId(productId)).thenReturn(List.of());
        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForJobApplication(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);

        UUID storeId = UUID.randomUUID();
        UUID globalId = UUID.randomUUID();
        stubApprovedMapping(storeId, globalId);
        when(categoryRepository.findLineageInContext(eq(globalId), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of());

        assertThat(policy.resolveSingleEligibleDomain(product)).isEmpty();
        assertErrorCode(() -> policy.requireEligibleForConcierge(product),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
    }

    @Test
    @DisplayName("CatalogVerticalProperties resolves override when category column is STANDARD while DB domain_type keeps priority")
    void verticalPropertiesFallback() {
        UUID storeId = UUID.randomUUID();
        UUID jobsRoot = UUID.randomUUID();
        ProductDomainEligibilityPolicyImpl configuredPolicy = new ProductDomainEligibilityPolicyImpl(
                visibilityPolicy,
                membershipRepository,
                mappingRepository,
                categoryRepository,
                new CatalogVerticalProperties(jobsRoot, null, null)
        );
        stubApprovedMapping(storeId, jobsRoot);
        when(categoryRepository.findLineageInContext(eq(jobsRoot), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(jobsRoot, ProductDomainType.STANDARD)));

        assertThat(configuredPolicy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);

        // Non-STANDARD DB domain_type always takes precedence over configured fallback
        when(categoryRepository.findLineageInContext(eq(jobsRoot), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(jobsRoot, ProductDomainType.REAL_ESTATE)));
        assertThat(configuredPolicy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.REAL_ESTATE);
    }

    @Test
    @DisplayName("Cases B & C: INACTIVE or soft-deleted secondary own-STORE category is ignored and causes no conflict")
    void inactiveOrSoftDeletedSecondaryOwnStoreIgnored() {
        UUID activeStoreJobs = UUID.randomUUID();
        UUID inactiveStoreRealEstate = UUID.randomUUID();
        UUID deletedStoreStandard = UUID.randomUUID();
        UUID globalJobs = UUID.randomUUID();
        UUID globalRealEstate = UUID.randomUUID();
        UUID globalStandard = UUID.randomUUID();

        CategoryJpaEntity inactiveStore = activeStoreRoot(inactiveStoreRealEstate, product.getSellerId());
        inactiveStore.setStatus("INACTIVE");
        CategoryJpaEntity deletedStore = activeStoreRoot(deletedStoreStandard, product.getSellerId());
        deletedStore.setDeletedAt(Instant.now());

        stubMemberships(activeStoreJobs, inactiveStoreRealEstate, deletedStoreStandard);
        when(categoryRepository.findById(activeStoreJobs))
                .thenReturn(Optional.of(activeStoreRoot(activeStoreJobs, product.getSellerId())));
        when(categoryRepository.findById(inactiveStoreRealEstate)).thenReturn(Optional.of(inactiveStore));
        when(categoryRepository.findById(deletedStoreStandard)).thenReturn(Optional.of(deletedStore));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(activeStoreJobs))).thenReturn(List.of(
                mapping(activeStoreJobs, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(globalJobs), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalJobs, ProductDomainType.JOBS)));
        when(categoryRepository.findLineageInContext(eq(globalRealEstate), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalRealEstate, ProductDomainType.REAL_ESTATE)));
        when(categoryRepository.findLineageInContext(eq(globalStandard), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalStandard, ProductDomainType.STANDARD)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
    }

    @Test
    @DisplayName("Case D: Active child own-STORE under INACTIVE/soft-deleted STORE ancestor is ignored")
    void ownStoreWithInactiveAncestorIgnored() {
        UUID activeStoreJobs = UUID.randomUUID();
        UUID parentStoreId = UUID.randomUUID();
        UUID childStoreId = UUID.randomUUID();
        UUID globalJobs = UUID.randomUUID();

        CategoryJpaEntity inactiveStoreParent = activeStoreRoot(parentStoreId, product.getSellerId());
        inactiveStoreParent.setStatus("INACTIVE");
        CategoryJpaEntity activeStoreChild = activeStoreChild(childStoreId, parentStoreId, product.getSellerId(), 2);

        stubMemberships(activeStoreJobs, childStoreId);
        when(categoryRepository.findById(activeStoreJobs))
                .thenReturn(Optional.of(activeStoreRoot(activeStoreJobs, product.getSellerId())));
        when(categoryRepository.findById(childStoreId)).thenReturn(Optional.of(activeStoreChild));
        when(categoryRepository.findById(parentStoreId)).thenReturn(Optional.of(inactiveStoreParent));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(activeStoreJobs))).thenReturn(List.of(
                mapping(activeStoreJobs, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(globalJobs), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalJobs, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
    }

    @Test
    @DisplayName("Cases E & F: Foreign STORE and legacy direct GLOBAL memberships are ignored alongside active own-STORE")
    void foreignStoreAndLegacyGlobalMembershipsIgnored() {
        UUID activeStoreJobs = UUID.randomUUID();
        UUID foreignStoreId = UUID.randomUUID();
        UUID legacyGlobalId = UUID.randomUUID();
        UUID globalJobs = UUID.randomUUID();

        stubMemberships(activeStoreJobs, foreignStoreId, legacyGlobalId);
        when(categoryRepository.findById(activeStoreJobs))
                .thenReturn(Optional.of(activeStoreRoot(activeStoreJobs, product.getSellerId())));
        when(categoryRepository.findById(foreignStoreId))
                .thenReturn(Optional.of(activeStoreRoot(foreignStoreId, UUID.randomUUID())));
        when(categoryRepository.findById(legacyGlobalId))
                .thenReturn(Optional.of(activeGlobalCategory(legacyGlobalId, ProductDomainType.STANDARD)));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(activeStoreJobs))).thenReturn(List.of(
                mapping(activeStoreJobs, globalJobs, StoreCategoryGlobalMappingStatus.APPROVED)
        ));
        when(categoryRepository.findLineageInContext(eq(globalJobs), eq("GLOBAL"), eq(null), anyInt()))
                .thenReturn(List.of(activeGlobalCategory(globalJobs, ProductDomainType.JOBS)));

        assertThat(policy.resolveSingleEligibleDomain(product)).contains(ProductDomainType.JOBS);
        assertThat(policy.requireEligibleForJobApplication(product)).isEqualTo(ProductDomainType.JOBS);
    }

    private void stubMemberships(UUID... categoryIds) {
        List<ProductCategoryMembershipJpaEntity> rows = java.util.Arrays.stream(categoryIds)
                .map(catId -> ProductCategoryMembershipJpaEntity.builder()
                        .id(new ProductCategoryMembershipId(productId, catId))
                        .build())
                .toList();
        when(membershipRepository.findByIdProductId(productId)).thenReturn(rows);
    }

    private void stubApprovedMapping(UUID storeId, UUID globalId) {
        stubMemberships(storeId);
        when(categoryRepository.findById(storeId))
                .thenReturn(Optional.of(activeStoreRoot(storeId, product.getSellerId())));
        when(mappingRepository.findByStoreCategoryIdIn(List.of(storeId)))
                .thenReturn(List.of(mapping(storeId, globalId, StoreCategoryGlobalMappingStatus.APPROVED)));
    }

    private StoreCategoryGlobalMappingJpaEntity mapping(
            UUID storeId,
            UUID globalId,
            StoreCategoryGlobalMappingStatus status
    ) {
        StoreCategoryGlobalMappingJpaEntity entity = new StoreCategoryGlobalMappingJpaEntity();
        entity.setStoreCategoryId(storeId);
        entity.setGlobalCategoryId(globalId);
        entity.setStatus(status);
        return entity;
    }

    private CategoryJpaEntity activeStoreRoot(UUID id, UUID sellerId) {
        CategoryJpaEntity cat = new CategoryJpaEntity();
        cat.setId(id);
        cat.setScope(CategoryScope.STORE);
        cat.setSellerId(sellerId);
        cat.setLevel(1);
        cat.setStatus("ACTIVE");
        cat.setDomainType(ProductDomainType.STANDARD);
        return cat;
    }

    private CategoryJpaEntity activeStoreChild(UUID id, UUID parentId, UUID sellerId, int level) {
        CategoryJpaEntity cat = activeStoreRoot(id, sellerId);
        cat.setParentId(parentId);
        cat.setLevel(level);
        return cat;
    }

    private CategoryJpaEntity activeGlobalCategory(UUID id, ProductDomainType domainType) {
        CategoryJpaEntity cat = new CategoryJpaEntity();
        cat.setId(id);
        cat.setScope(CategoryScope.GLOBAL);
        cat.setLevel(1);
        cat.setStatus("ACTIVE");
        cat.setDomainType(domainType);
        return cat;
    }

    private void assertErrorCode(
            org.assertj.core.api.ThrowableAssert.ThrowingCallable action,
            CatalogErrorCode expectedCode
    ) {
        assertThatThrownBy(action)
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(expectedCode));
    }
}

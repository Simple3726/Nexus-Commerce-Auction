package com.nexus.catalog.application.policy;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.CatalogVerticalProperties;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;

/**
 * Default implementation of {@link ProductDomainEligibilityPolicy}.
 * Evaluates {@link EffectiveProductVisibilityPolicy} first, traverses approved Global category
 * lineages via {@link CategoryJpaRepository#findLineageInContext}, inherits specialized ancestor
 * domains, and fails closed on missing, unapproved, inactive, or conflicting category domains.
 */
@Service
@EnableConfigurationProperties(CatalogVerticalProperties.class)
public class ProductDomainEligibilityPolicyImpl implements ProductDomainEligibilityPolicy {

    private final EffectiveProductVisibilityPolicy effectiveProductVisibilityPolicy;
    private final ProductCategoryMembershipJpaRepository membershipRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;
    private final CategoryJpaRepository categoryRepository;
    private final CatalogVerticalProperties verticalProperties;

    @Autowired
    public ProductDomainEligibilityPolicyImpl(
            EffectiveProductVisibilityPolicy effectiveProductVisibilityPolicy,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            CategoryJpaRepository categoryRepository,
            CatalogVerticalProperties verticalProperties
    ) {
        this.effectiveProductVisibilityPolicy = effectiveProductVisibilityPolicy;
        this.membershipRepository = membershipRepository;
        this.mappingRepository = mappingRepository;
        this.categoryRepository = categoryRepository;
        this.verticalProperties = verticalProperties != null
                ? verticalProperties
                : CatalogVerticalProperties.empty();
    }

    public ProductDomainEligibilityPolicyImpl(
            EffectiveProductVisibilityPolicy effectiveProductVisibilityPolicy,
            ProductCategoryMembershipJpaRepository membershipRepository,
            StoreCategoryGlobalMappingJpaRepository mappingRepository,
            CategoryJpaRepository categoryRepository
    ) {
        this(
                effectiveProductVisibilityPolicy,
                membershipRepository,
                mappingRepository,
                categoryRepository,
                CatalogVerticalProperties.empty()
        );
    }

    @Override
    public Optional<ProductDomainType> resolveSingleEligibleDomain(ProductJpaEntity product) {
        ResolutionResult result = resolveInternal(product);
        if (!result.visible() || result.conflict() || result.invalidLineage() || result.domains().size() != 1) {
            return Optional.empty();
        }
        return Optional.of(result.domains().iterator().next());
    }

    @Override
    public ProductDomainType requireEligibleForJobApplication(ProductJpaEntity product) {
        ProductDomainType domain = requireResolvedDomain(
                product,
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION
        );
        if (domain != ProductDomainType.JOBS) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);
        }
        return domain;
    }

    @Override
    public ProductDomainType requireEligibleForConcierge(ProductJpaEntity product) {
        ProductDomainType domain = requireResolvedDomain(
                product,
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE
        );
        if (domain != ProductDomainType.REAL_ESTATE && domain != ProductDomainType.PRIVATE_SALES) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE);
        }
        return domain;
    }

    private ProductDomainType requireResolvedDomain(ProductJpaEntity product, CatalogErrorCode notEligibleCode) {
        ResolutionResult result = resolveInternal(product);
        if (!result.visible()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND);
        }
        if (result.conflict() || result.domains().size() > 1) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT);
        }
        if (result.invalidLineage() || result.domains().isEmpty()) {
            throw new BusinessException(notEligibleCode);
        }
        return result.domains().iterator().next();
    }

    private ResolutionResult resolveInternal(ProductJpaEntity product) {
        if (product == null || product.getId() == null) {
            return ResolutionResult.hidden();
        }
        EffectiveProductVisibility visibility = effectiveProductVisibilityPolicy.evaluate(product);
        if (visibility == null || !visibility.publiclyVisible()) {
            return ResolutionResult.hidden();
        }

        List<UUID> candidateCategoryIds = collectCandidateCategoryIds(product);
        if (candidateCategoryIds.isEmpty()) {
            return new ResolutionResult(true, false, false, Set.of());
        }

        // Apply the exact same own-STORE ownership, active status, soft-delete, level,
        // and STORE ancestor lineage rules as EffectiveProductVisibilityPolicyImpl so
        // INACTIVE, soft-deleted, foreign STORE, and legacy direct GLOBAL links are ignored.
        List<UUID> eligibleOwnStoreIds = new ArrayList<>();
        for (UUID categoryId : candidateCategoryIds) {
            if (CategoryLineageEligibilitySupport.hasActiveValidLineage(
                    categoryRepository,
                    categoryId,
                    CategoryScope.STORE,
                    product.getSellerId()
            )) {
                eligibleOwnStoreIds.add(categoryId);
            }
        }

        if (eligibleOwnStoreIds.isEmpty()) {
            return new ResolutionResult(true, false, false, Set.of());
        }

        Map<UUID, StoreCategoryGlobalMappingJpaEntity> mappingsByStoreCat =
                loadMappingsByStoreCategoryId(eligibleOwnStoreIds);

        Set<ProductDomainType> resolvedDomains = EnumSet.noneOf(ProductDomainType.class);
        boolean conflict = false;
        boolean invalidLineage = false;

        for (UUID storeCategoryId : eligibleOwnStoreIds) {
            StoreCategoryGlobalMappingJpaEntity mapping = mappingsByStoreCat.get(storeCategoryId);
            if (mapping == null) {
                invalidLineage = true;
                continue;
            }
            if (mapping.getStatus() != StoreCategoryGlobalMappingStatus.APPROVED) {
                continue;
            }
            UUID globalCategoryId = mapping.getGlobalCategoryId();
            if (globalCategoryId == null) {
                invalidLineage = true;
                continue;
            }
            LineageOutcome outcome = resolveGlobalLineage(globalCategoryId);
            if (!outcome.valid()) {
                invalidLineage = true;
            } else if (outcome.conflict()) {
                conflict = true;
            } else {
                resolvedDomains.add(outcome.domain());
            }
        }

        return new ResolutionResult(true, conflict, invalidLineage, resolvedDomains);
    }

    private List<UUID> collectCandidateCategoryIds(ProductJpaEntity product) {
        List<ProductCategoryMembershipJpaEntity> memberships =
                membershipRepository.findByIdProductId(product.getId());
        if (memberships != null && !memberships.isEmpty()) {
            List<UUID> ids = new ArrayList<>(memberships.size());
            for (ProductCategoryMembershipJpaEntity membership : memberships) {
                if (membership != null && membership.getId() != null && membership.getId().getCategoryId() != null) {
                    ids.add(membership.getId().getCategoryId());
                }
            }
            return ids;
        }
        if (product.getCategoryId() != null) {
            return List.of(product.getCategoryId());
        }
        return List.of();
    }

    private Map<UUID, StoreCategoryGlobalMappingJpaEntity> loadMappingsByStoreCategoryId(List<UUID> categoryIds) {
        List<StoreCategoryGlobalMappingJpaEntity> mappings =
                mappingRepository.findByStoreCategoryIdIn(categoryIds);
        if (mappings == null || mappings.isEmpty()) {
            return Map.of();
        }
        Map<UUID, StoreCategoryGlobalMappingJpaEntity> byStoreCat = new LinkedHashMap<>();
        for (StoreCategoryGlobalMappingJpaEntity mapping : mappings) {
            if (mapping != null && mapping.getStoreCategoryId() != null) {
                byStoreCat.put(mapping.getStoreCategoryId(), mapping);
            }
        }
        return byStoreCat;
    }

    private LineageOutcome resolveGlobalLineage(UUID globalCategoryId) {
        List<CategoryJpaEntity> lineage = categoryRepository.findLineageInContext(
                globalCategoryId,
                CategoryScope.GLOBAL.name(),
                null,
                CategoryHierarchyPolicy.maxDepth()
        );
        if (lineage == null || lineage.isEmpty()) {
            return LineageOutcome.invalid();
        }

        Set<ProductDomainType> specializedDomains = EnumSet.noneOf(ProductDomainType.class);
        for (CategoryJpaEntity node : lineage) {
            if (!CategoryLineageEligibilitySupport.isActiveGlobalLineageNode(node)) {
                return LineageOutcome.invalid();
            }
            ProductDomainType nodeDomain = extractNodeDomain(node);
            if (nodeDomain != ProductDomainType.STANDARD) {
                specializedDomains.add(nodeDomain);
            }
        }

        if (specializedDomains.size() > 1) {
            return LineageOutcome.conflicting();
        }
        ProductDomainType resolved = specializedDomains.isEmpty()
                ? ProductDomainType.STANDARD
                : specializedDomains.iterator().next();
        return LineageOutcome.of(resolved);
    }

    private ProductDomainType extractNodeDomain(CategoryJpaEntity node) {
        ProductDomainType columnDomain = node.getDomainType() != null
                ? node.getDomainType()
                : ProductDomainType.STANDARD;
        if (columnDomain != ProductDomainType.STANDARD) {
            return columnDomain;
        }
        return verticalProperties.resolveConfiguredDomain(node.getId())
                .orElse(ProductDomainType.STANDARD);
    }

    private record ResolutionResult(
            boolean visible,
            boolean conflict,
            boolean invalidLineage,
            Set<ProductDomainType> domains
    ) {
        static ResolutionResult hidden() {
            return new ResolutionResult(false, false, false, Set.of());
        }
    }

    private record LineageOutcome(boolean valid, boolean conflict, ProductDomainType domain) {
        static LineageOutcome invalid() {
            return new LineageOutcome(false, false, null);
        }

        static LineageOutcome conflicting() {
            return new LineageOutcome(true, true, null);
        }

        static LineageOutcome of(ProductDomainType domain) {
            return new LineageOutcome(true, false, domain);
        }
    }
}

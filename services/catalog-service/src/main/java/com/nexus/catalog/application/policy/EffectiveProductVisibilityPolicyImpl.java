package com.nexus.catalog.application.policy;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Effective visibility for a Product under the v1.4 STORE-only placement
 * rules. Public read queries apply the same contract through shared,
 * set-based effective-visibility SQL.
 */
@Component
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EffectiveProductVisibilityPolicyImpl implements EffectiveProductVisibilityPolicy {

    private final ProductHideStateJpaRepository hideStateRepository;
    private final ProductCategoryMembershipJpaRepository membershipRepository;
    private final CategoryJpaRepository categoryRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Override
    public EffectiveProductVisibility evaluate(ProductJpaEntity product) {
        if (product.getStatus() != ProductStatus.ACTIVE) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.PRODUCT_INACTIVE);
        }
        if (product.getDeletedAt() != null) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.PRODUCT_SOFT_DELETED);
        }
        if (hideStateRepository.existsByProductIdAndHiddenTrue(product.getId())) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.INDIVIDUALLY_HIDDEN);
        }

        boolean hasEligibleOwnStoreMembership = false;
        boolean hasGlobalHideVeto = false;
        for (var membership : membershipRepository.findByIdProductId(product.getId())) {
            CategoryJpaEntity storeCategory = categoryRepository.findById(membership.getId().getCategoryId())
                    .orElse(null);
            if (!CategoryLineageEligibilitySupport.isDirectOwnStoreCategory(storeCategory, product.getSellerId())) {
                // Legacy GLOBAL and foreign-STORE links neither grant visibility
                // nor trigger the own-STORE global-hide veto.
                continue;
            }

            StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findById(storeCategory.getId())
                    .orElse(null);
            // A malformed or missing GLOBAL target must fail closed.  It is
            // treated the same as a GLOBAL Hide veto so another otherwise
            // eligible membership cannot make a corrupted Product public.
            if (mapping == null || !CategoryLineageEligibilitySupport.hasActiveValidLineage(
                    categoryRepository, mapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null)) {
                hasGlobalHideVeto = true;
                continue;
            }
            if (mapping.getStatus() == StoreCategoryGlobalMappingStatus.APPROVED
                    && CategoryLineageEligibilitySupport.hasActiveValidLineage(
                            categoryRepository, storeCategory.getId(), CategoryScope.STORE, product.getSellerId())
            ) {
                hasEligibleOwnStoreMembership = true;
            }
        }

        if (hasGlobalHideVeto) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN);
        }
        if (!hasEligibleOwnStoreMembership) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.NO_ELIGIBLE_OWN_STORE_MEMBERSHIP);
        }
        return EffectiveProductVisibility.visible();
    }

}

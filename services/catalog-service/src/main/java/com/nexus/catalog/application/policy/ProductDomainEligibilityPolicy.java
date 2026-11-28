package com.nexus.catalog.application.policy;

import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.util.Optional;

/**
 * Resolves a product's single eligible vertical domain and enforces fail-closed domain
 * eligibility checks for Job Applications and Private Concierge requests.
 */
public interface ProductDomainEligibilityPolicy {

    /**
     * Resolves the product's single effective {@link ProductDomainType} when publicly visible and
     * free of domain conflicts or invalid/unapproved category lineages; returns empty otherwise.
     */
    Optional<ProductDomainType> resolveSingleEligibleDomain(ProductJpaEntity product);

    /**
     * Ensures the product is publicly visible and uniquely classified under {@link ProductDomainType#JOBS}.
     */
    ProductDomainType requireEligibleForJobApplication(ProductJpaEntity product);

    /**
     * Ensures the product is publicly visible and uniquely classified under
     * {@link ProductDomainType#REAL_ESTATE} or {@link ProductDomainType#PRIVATE_SALES}.
     */
    ProductDomainType requireEligibleForConcierge(ProductJpaEntity product);
}

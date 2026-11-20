package com.nexus.catalog.infrastructure.config;

import com.nexus.catalog.domain.model.ProductDomainType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Optional configuration overrides binding vertical root category UUIDs.
 * Primary domain resolution uses {@code categories.domain_type} from V18; these properties
 * provide an optional environment-level fallback when needed.
 */
@ConfigurationProperties(prefix = "catalog.verticals")
public record CatalogVerticalProperties(
        UUID jobsRootCategoryId,
        UUID realEstateRootCategoryId,
        UUID privateSalesRootCategoryId
) {

    public static CatalogVerticalProperties empty() {
        return new CatalogVerticalProperties(null, null, null);
    }

    public Optional<ProductDomainType> resolveConfiguredDomain(UUID categoryId) {
        if (categoryId == null) {
            return Optional.empty();
        }
        if (categoryId.equals(jobsRootCategoryId)) {
            return Optional.of(ProductDomainType.JOBS);
        }
        if (categoryId.equals(realEstateRootCategoryId)) {
            return Optional.of(ProductDomainType.REAL_ESTATE);
        }
        if (categoryId.equals(privateSalesRootCategoryId)) {
            return Optional.of(ProductDomainType.PRIVATE_SALES);
        }
        return Optional.empty();
    }
}

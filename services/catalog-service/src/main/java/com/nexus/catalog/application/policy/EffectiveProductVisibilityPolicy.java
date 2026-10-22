package com.nexus.catalog.application.policy;

import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;

/**
 * Canonical application-level effective visibility contract. Phase 5 public
 * read SQL must preserve these semantics rather than reintroduce any-active
 * category visibility.
 */
public interface EffectiveProductVisibilityPolicy {

    EffectiveProductVisibility evaluate(ProductJpaEntity product);
}

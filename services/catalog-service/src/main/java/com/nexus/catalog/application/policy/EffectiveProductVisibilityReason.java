package com.nexus.catalog.application.policy;

/** Reasons exposed internally to make Phase 5 SQL implementation auditable. */
public enum EffectiveProductVisibilityReason {
    PRODUCT_INACTIVE,
    PRODUCT_SOFT_DELETED,
    INDIVIDUALLY_HIDDEN,
    GLOBAL_MAPPING_HIDDEN,
    NO_ELIGIBLE_OWN_STORE_MEMBERSHIP,
    VISIBLE
}

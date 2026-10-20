package com.nexus.catalog.application.policy;

/**
 * Single runtime policy for catalog category hierarchy traversal.
 *
 * <p>The V1 {@code ck_categories_level} database constraint permits levels
 * one through three. Runtime traversal and native public-visibility queries
 * must therefore use this same limit; it is deliberately not client
 * configurable.</p>
 */
public final class CategoryHierarchyPolicy {

    private static final int DATABASE_MAX_DEPTH = 3;

    private CategoryHierarchyPolicy() {
    }

    public static int maxDepth() {
        return DATABASE_MAX_DEPTH;
    }
}

package com.nexus.catalog.application.policy;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class CategoryHierarchyPolicyTest {

    @Test
    void maxDepthMatchesTheV1CategoryLevelConstraint() {
        assertThat(CategoryHierarchyPolicy.maxDepth()).isEqualTo(3);
    }
}

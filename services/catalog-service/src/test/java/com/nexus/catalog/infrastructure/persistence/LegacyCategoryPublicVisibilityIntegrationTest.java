package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
class LegacyCategoryPublicVisibilityIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
    }

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void v5DoesNotExposeProductsWhoseOnlyCategoriesAreLegacyUnclassified() {
        java.util.UUID legacyCategoryId = jdbcTemplate.queryForObject(
                "SELECT id FROM catalog_svc.categories WHERE scope IS NULL ORDER BY id LIMIT 1",
                java.util.UUID.class
        );

        assertThat(productRepository.findActivePublicProducts(
                CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20))).isEmpty();
        assertThat(productRepository.findActivePublicProductsBySelectedCategory(
                legacyCategoryId,
                CategoryScope.GLOBAL.name(),
                null,
                1,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 20))).isEmpty();
        assertThat(categoryRepository.findPublicRootsInContext(
                CategoryScope.GLOBAL, null, PageRequest.of(0, 20)).getContent())
                .noneMatch(category -> category.getId().equals(legacyCategoryId) || category.getScope() == null);
    }
}

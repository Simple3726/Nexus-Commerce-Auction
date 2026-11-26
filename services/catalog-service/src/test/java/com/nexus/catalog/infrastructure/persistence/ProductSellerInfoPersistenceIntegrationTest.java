package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional
class ProductSellerInfoPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductHideStateJpaRepository hideStateRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private UUID existingCategoryId;
    private final List<UUID> testProductIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        existingCategoryId = jdbcTemplate.queryForObject(
                """
                SELECT id FROM catalog_svc.categories
                WHERE scope = 'GLOBAL' AND parent_id IS NULL AND status = 'ACTIVE' AND deleted_at IS NULL
                ORDER BY id LIMIT 1
                """,
                UUID.class
        );
    }

    @AfterEach
    void cleanUp() {
        for (UUID id : testProductIds) {
            jdbcTemplate.update("DELETE FROM catalog_svc.product_category_memberships WHERE product_id = ?", id);
            hideStateRepository.deleteById(id);
            productRepository.deleteById(id);
        }
    }

    @Test
    void countActivePublicProductsBySellerId_countsOnlyEffectivelyPublicVisibleProducts() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID storeCategoryA = createApprovedStoreCategory(sellerA, existingCategoryId);
        UUID storeCategoryB = createApprovedStoreCategory(sellerB, existingCategoryId);

        // 2 Active + approved store membership products for sellerA
        ProductJpaEntity p1 = saveWithMembership(createProduct(sellerA, storeCategoryA, ProductStatus.ACTIVE, null), storeCategoryA);
        ProductJpaEntity p2 = saveWithMembership(createProduct(sellerA, storeCategoryA, ProductStatus.ACTIVE, null), storeCategoryA);

        // 1 Active product for sellerA WITHOUT approved store-to-global mapping (must NOT be counted as public)
        save(createProduct(sellerA, existingCategoryId, ProductStatus.ACTIVE, null));

        // 1 Draft product for sellerA (not active)
        saveWithMembership(createProduct(sellerA, storeCategoryA, ProductStatus.DRAFT, null), storeCategoryA);

        // 1 Soft-deleted active product for sellerA
        saveWithMembership(createProduct(sellerA, storeCategoryA, ProductStatus.ACTIVE, Instant.now()), storeCategoryA);

        // 1 Inactive product for sellerA
        saveWithMembership(createProduct(sellerA, storeCategoryA, ProductStatus.INACTIVE, null), storeCategoryA);

        // 1 Active + approved store membership product for sellerB
        saveWithMembership(createProduct(sellerB, storeCategoryB, ProductStatus.ACTIVE, null), storeCategoryB);

        long countSellerA = productRepository.countActivePublicProductsBySellerId(sellerA);
        long countSellerB = productRepository.countActivePublicProductsBySellerId(sellerB);
        long countNonExistent = productRepository.countActivePublicProductsBySellerId(UUID.randomUUID());

        assertThat(countSellerA).isEqualTo(2L);
        assertThat(countSellerB).isEqualTo(1L);
        assertThat(countNonExistent).isZero();

        // Now moderate/hide p2 for sellerA
        hideStateRepository.save(ProductHideStateJpaEntity.hidden(p2.getId(), UUID.randomUUID(), "Violates policy"));
        hideStateRepository.flush();

        long countSellerAAfterHide = productRepository.countActivePublicProductsBySellerId(sellerA);
        assertThat(countSellerAAfterHide).isEqualTo(1L);
    }

    private UUID createApprovedStoreCategory(UUID sellerId, UUID globalCategoryId) {
        UUID storeCategoryId = UUID.randomUUID();
        UUID reviewerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope, seller_id)
                VALUES (?, ?, 1, 'ACTIVE', 'STORE', ?)
                """, storeCategoryId, "Store Cat " + storeCategoryId, sellerId);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.store_category_global_mappings (
                    store_category_id, global_category_id, status,
                    requested_by, requested_at, reviewed_by, reviewed_at, review_reason
                ) VALUES (?, ?, 'APPROVED', ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 'test')
                """, storeCategoryId, globalCategoryId, reviewerId, reviewerId);
        return storeCategoryId;
    }

    private ProductJpaEntity saveWithMembership(ProductJpaEntity product, UUID storeCategoryId) {
        ProductJpaEntity saved = save(product);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, saved.getId(), storeCategoryId);
        return saved;
    }

    private ProductJpaEntity save(ProductJpaEntity product) {
        ProductJpaEntity saved = productRepository.saveAndFlush(product);
        testProductIds.add(saved.getId());
        return saved;
    }

    private ProductJpaEntity createProduct(UUID sellerId, UUID categoryId, ProductStatus status, Instant deletedAt) {
        ProductJpaEntity product = ProductJpaEntity.builder()
                .categoryId(categoryId)
                .sellerId(sellerId)
                .createdBy(sellerId)
                .name("Test Product " + UUID.randomUUID())
                .description("Test description")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("100000"))
                .currency(ProductCurrencyPolicy.VND)
                .isAuctionEnabled(false)
                .status(status)
                .build();
        product.setDeletedAt(deletedAt);
        return product;
    }
}

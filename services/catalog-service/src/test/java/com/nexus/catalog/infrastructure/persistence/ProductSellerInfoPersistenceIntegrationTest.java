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
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:postgresql://localhost:5434/postgres?sslmode=disable&currentSchema=catalog_svc&prepareThreshold=0",
        "spring.datasource.username=catalog_app",
        "spring.datasource.password=local_catalog_pw",
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.flyway.enabled=false"
})
@Transactional
class ProductSellerInfoPersistenceIntegrationTest {

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductHideStateJpaRepository hideStateRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    private UUID existingCategoryId;
    private final List<UUID> testProductIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        existingCategoryId = categoryRepository.findAll().stream()
                .findFirst()
                .map(CategoryJpaEntity::getId)
                .orElse(UUID.fromString("00000000-0000-0000-0000-000000000001"));
    }

    @AfterEach
    void cleanUp() {
        for (UUID id : testProductIds) {
            hideStateRepository.deleteById(id);
            productRepository.deleteById(id);
        }
    }

    @Test
    void countActivePublicProductsBySellerId_countsOnlyActiveNonDeletedNonHiddenProducts() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();

        // 2 Active products for sellerA
        ProductJpaEntity p1 = save(createProduct(sellerA, ProductStatus.ACTIVE, null));
        ProductJpaEntity p2 = save(createProduct(sellerA, ProductStatus.ACTIVE, null));

        // 1 Draft product for sellerA (not active)
        save(createProduct(sellerA, ProductStatus.DRAFT, null));

        // 1 Soft-deleted active product for sellerA
        save(createProduct(sellerA, ProductStatus.ACTIVE, Instant.now()));

        // 1 Inactive product for sellerA
        save(createProduct(sellerA, ProductStatus.INACTIVE, null));

        // 1 Active product for sellerB
        save(createProduct(sellerB, ProductStatus.ACTIVE, null));

        long countSellerA = productRepository.countActivePublicProductsBySellerId(sellerA);
        long countSellerB = productRepository.countActivePublicProductsBySellerId(sellerB);
        long countNonExistent = productRepository.countActivePublicProductsBySellerId(UUID.randomUUID());

        assertThat(countSellerA).isEqualTo(2L);
        assertThat(countSellerB).isEqualTo(1L);
        assertThat(countNonExistent).isZero();

        // Now moderate/hide p2 for sellerA
        hideStateRepository.save(ProductHideStateJpaEntity.hidden(p2.getId(), UUID.randomUUID(), "Violates policy"));

        long countSellerAAfterHide = productRepository.countActivePublicProductsBySellerId(sellerA);
        assertThat(countSellerAAfterHide).isEqualTo(1L);
    }

    private ProductJpaEntity save(ProductJpaEntity product) {
        ProductJpaEntity saved = productRepository.save(product);
        testProductIds.add(saved.getId());
        return saved;
    }

    private ProductJpaEntity createProduct(UUID sellerId, ProductStatus status, Instant deletedAt) {
        ProductJpaEntity product = ProductJpaEntity.builder()
                .categoryId(existingCategoryId)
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

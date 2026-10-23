package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.policy.EffectiveProductVisibilityPolicy;
import com.nexus.catalog.application.policy.EffectiveProductVisibilityReason;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.application.service.ProductModerationService;
import com.nexus.catalog.application.service.ProductModerationServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@Import({
        CategoryManagementServiceImpl.class,
        PostgresCategoryHierarchyLockManager.class,
        ProductModerationServiceImpl.class,
        com.nexus.catalog.application.policy.EffectiveProductVisibilityPolicyImpl.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class EffectiveProductVisibilityPolicyIntegrationTest {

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
    private CategoryManagementService categoryManagementService;

    @Autowired
    private ProductModerationService moderationService;

    @Autowired
    private EffectiveProductVisibilityPolicy visibilityPolicy;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @MockBean
    private com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher outboxPublisher;

    @BeforeEach
    void resetCatalogData() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.products, catalog_svc.categories RESTART IDENTITY CASCADE");
    }

    @Test
    void globalInactiveAncestorVetoesEveryOwnStoreMembershipAndReactivationReevaluates() {
        UUID sellerId = UUID.randomUUID();
        UUID globalRootId = createGlobal("Phones", null);
        UUID hiddenGlobalChildId = createGlobal("Mobile", globalRootId);
        UUID activeGlobalId = createGlobal("Accessories", null);
        UUID hiddenStoreId = createApprovedStore("Seller phones", sellerId, hiddenGlobalChildId);
        UUID activeStoreId = createApprovedStore("Seller accessories", sellerId, activeGlobalId);
        ProductJpaEntity product = createActiveProduct(sellerId, hiddenStoreId, List.of(hiddenStoreId, activeStoreId));

        assertThat(visibilityPolicy.evaluate(reload(product.getId())).publiclyVisible()).isTrue();

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", globalRootId);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())))
                .isEqualTo(new com.nexus.catalog.application.policy.EffectiveProductVisibility(
                        false, EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN));

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'ACTIVE' WHERE id = ?", globalRootId);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).publiclyVisible()).isTrue();
    }

    @Test
    void pendingRejectedAndLegacyGlobalMembershipsDoNotGrantVisibility() {
        UUID sellerId = UUID.randomUUID();
        UUID globalId = createGlobal("Global legacy", null);
        UUID pendingStoreId = createStore("Pending store", sellerId, globalId);
        UUID rejectedStoreId = createStore("Rejected store", sellerId, globalId);
        reject(rejectedStoreId);
        ProductJpaEntity product = createActiveProduct(sellerId, pendingStoreId,
                List.of(pendingStoreId, rejectedStoreId, globalId));

        assertThat(visibilityPolicy.evaluate(reload(product.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.NO_ELIGIBLE_OWN_STORE_MEMBERSHIP);
    }

    @Test
    void foreignStoreMembershipNeitherGrantsVisibilityNorVetoesAnOwnActiveMapping() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID activeGlobalId = createGlobal("Own global", null);
        UUID hiddenGlobalId = createGlobal("Foreign global", null);
        UUID ownActiveStoreId = createApprovedStore("Own store", sellerA, activeGlobalId);
        UUID foreignStoreId = createApprovedStore("Foreign store", sellerB, hiddenGlobalId);
        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", hiddenGlobalId);

        ProductJpaEntity ownAndForeign = createActiveProduct(sellerA, ownActiveStoreId,
                List.of(ownActiveStoreId, foreignStoreId));
        ProductJpaEntity foreignOnly = createActiveProduct(sellerA, foreignStoreId, List.of(foreignStoreId));

        assertThat(visibilityPolicy.evaluate(reload(ownAndForeign.getId())).publiclyVisible()).isTrue();
        assertThat(visibilityPolicy.evaluate(reload(foreignOnly.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.NO_ELIGIBLE_OWN_STORE_MEMBERSHIP);
    }

    @Test
    void localStoreInactiveDoesNotVetoAnotherEligibleStoreButGlobalOtherInactiveDoes() {
        UUID sellerId = UUID.randomUUID();
        UUID globalOtherId = createGlobal("Other", null);
        UUID globalActiveId = createGlobal("General", null);
        UUID localInactiveStoreId = createApprovedStore("Other", sellerId, globalOtherId);
        UUID activeStoreId = createApprovedStore("General", sellerId, globalActiveId);
        ProductJpaEntity product = createActiveProduct(sellerId, localInactiveStoreId,
                List.of(localInactiveStoreId, activeStoreId));

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", localInactiveStoreId);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).publiclyVisible()).isTrue();

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", globalOtherId);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN);
    }

    @Test
    void individualHideIsIndependentAndUnhideCannotBypassInactiveGlobalOrSoftDelete() {
        UUID sellerId = UUID.randomUUID();
        UUID globalId = createGlobal("Moderated global", null);
        UUID storeId = createApprovedStore("Moderated store", sellerId, globalId);
        ProductJpaEntity product = createActiveProduct(sellerId, storeId, List.of(storeId));
        CategoryManagementActor admin = admin();

        moderationService.hideProduct(admin, new ProductHideCommand(product.getId(), "moderation"));
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.INDIVIDUALLY_HIDDEN);

        moderationService.unhideProduct(admin, new ProductHideCommand(product.getId(), "cleared"));
        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", globalId);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN);

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'ACTIVE' WHERE id = ?", globalId);
        ProductJpaEntity softDeleted = reload(product.getId());
        softDeleted.setDeletedAt(Instant.now());
        productRepository.saveAndFlush(softDeleted);
        assertThat(visibilityPolicy.evaluate(reload(product.getId())).reason())
                .isEqualTo(EffectiveProductVisibilityReason.PRODUCT_SOFT_DELETED);
    }

    private UUID createGlobal(String name, UUID parentId) {
        return categoryManagementService.createGlobalCategory(admin(),
                new CreateGlobalCategoryCommand(name, parentId)).id();
    }

    private UUID createStore(String name, UUID sellerId, UUID globalId) {
        return categoryManagementService.createStoreCategory(seller(sellerId),
                new CreateStoreCategoryCommand(name, null, globalId, null)).id();
    }

    private UUID createApprovedStore(String name, UUID sellerId, UUID globalId) {
        UUID storeId = createStore(name, sellerId, globalId);
        categoryManagementService.reviewStoreCategoryMapping(admin(),
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Approved for visibility test"));
        return storeId;
    }

    private void reject(UUID storeId) {
        categoryManagementService.reviewStoreCategoryMapping(admin(),
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.REJECT, "Rejected for visibility test"));
    }

    private ProductJpaEntity createActiveProduct(UUID sellerId, UUID anchorCategoryId, List<UUID> categoryIds) {
        ProductJpaEntity product = productRepository.saveAndFlush(ProductJpaEntity.builder()
                .categoryId(anchorCategoryId)
                .sellerId(sellerId)
                .createdBy(sellerId)
                .name("Visibility product " + UUID.randomUUID())
                .description("Visibility fixture")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("100000"))
                .currency(ProductCurrencyPolicy.VND)
                .status(ProductStatus.ACTIVE)
                .build());
        membershipRepository.saveAllAndFlush(categoryIds.stream()
                .map(categoryId -> ProductCategoryMembershipJpaEntity.current(product.getId(), categoryId, sellerId))
                .toList());
        return product;
    }

    private ProductJpaEntity reload(UUID productId) {
        return productRepository.findById(productId).orElseThrow();
    }

    private CategoryManagementActor admin() {
        return new CategoryManagementActor(UUID.randomUUID(), CatalogActorRole.ADMIN, "trusted-test-jwt");
    }

    private CategoryManagementActor seller(UUID sellerId) {
        return new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "trusted-test-jwt");
    }
}

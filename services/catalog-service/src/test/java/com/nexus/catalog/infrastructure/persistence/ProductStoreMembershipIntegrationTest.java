package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.application.service.ProductServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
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
@Import({ProductServiceImpl.class, CategoryManagementServiceImpl.class, PostgresCategoryHierarchyLockManager.class})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class ProductStoreMembershipIntegrationTest {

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
    private ProductService productService;

    @Autowired
    private CategoryManagementService categoryManagementService;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private CatalogOutboxPublisher outboxPublisher;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @BeforeEach
    void resetCatalogData() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories RESTART IDENTITY CASCADE");
    }

    @Test
    void createPersistsDistinctOwnStoreMembershipsOnlyWhenMappingsAreApproved() {
        UUID sellerId = UUID.randomUUID();
        UUID globalOtherId = createGlobal("Other", null);
        UUID globalGeneralId = createGlobal("General", null);
        UUID storeOtherId = createApprovedStore("Other", sellerId, globalOtherId);
        UUID storeGeneralId = createApprovedStore("General", sellerId, globalGeneralId);

        ProductResponse response = productService.createProduct(sellerId, sellerId, request(
                storeOtherId, sellerId, "Own-store memberships", List.of(storeOtherId, storeGeneralId)));

        assertThat(response.sellerId()).isEqualTo(sellerId);
        assertThat(response.categoryIds()).containsExactly(storeOtherId, storeGeneralId);
        assertThat(membershipRepository.findByIdProductId(response.id()))
                .extracting(membership -> membership.getId().getCategoryId())
                .containsExactlyInAnyOrder(storeOtherId, storeGeneralId);
    }

    @Test
    void createRejectsDirectGlobalForeignAndRejectedStoreMembershipsWithoutPartialProduct() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalId = createGlobal("Global", null);
        UUID ownRejectedStoreId = createStore("Rejected", sellerA, globalId);
        reject(ownRejectedStoreId);
        UUID foreignStoreId = createApprovedStore("Foreign", sellerB, globalId);

        assertRejected(sellerA, globalId, "Direct global");
        assertRejected(sellerA, ownRejectedStoreId, "Rejected mapping");
        assertRejected(sellerA, foreignStoreId, "Foreign store");

        assertThat(productRepository.count()).isZero();
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.product_category_memberships")).isZero();
    }

    @Test
    void createAllowsOwnPendingStoreMembershipAsDraftAndBlocksActivationUntilApproved() {
        UUID sellerA = UUID.randomUUID();
        UUID globalId = createGlobal("Global", null);
        UUID ownPendingStoreId = createStore("Pending", sellerA, globalId);

        ProductResponse created = productService.createProduct(sellerA, sellerA, request(
                ownPendingStoreId, sellerA, "Pending store draft", List.of(ownPendingStoreId)));

        assertThat(created.status()).isEqualTo(ProductStatus.DRAFT);
        assertThat(created.categoryIds()).containsExactly(ownPendingStoreId);
        assertThat(membershipRepository.findByIdProductId(created.id()))
                .extracting(membership -> membership.getId().getCategoryId())
                .containsExactly(ownPendingStoreId);

        assertThatThrownBy(() -> productService.updateProduct(created.id(), sellerA, false,
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE)))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        categoryManagementService.reviewStoreCategoryMapping(admin(),
                new ReviewStoreCategoryMappingCommand(ownPendingStoreId, MappingReviewDecision.APPROVE, "Approved"));

        ProductResponse activated = productService.updateProduct(created.id(), sellerA, false,
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE));
        assertThat(activated.status()).isEqualTo(ProductStatus.ACTIVE);
    }

    @Test
    void createRejectsApprovedMappingWhenGlobalAncestorIsInactiveWithoutPersistingProduct() {
        UUID sellerId = UUID.randomUUID();
        UUID inactiveGlobalRootId = createGlobal("Inactive root", null);
        UUID globalChildId = createGlobal("Global child", inactiveGlobalRootId);
        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", inactiveGlobalRootId);
        UUID storeId = createApprovedStore("Store", sellerId, globalChildId);

        assertThatThrownBy(() -> productService.createProduct(sellerId, sellerId,
                request(storeId, sellerId, "Inactive global lineage", List.of(storeId))))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));

        assertThat(productRepository.count()).isZero();
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.product_category_memberships")).isZero();
    }

    @Test
    void patchPreservesLegacyGlobalMembershipWhenOmittedAndRollsBackInvalidNewMembership() {
        UUID sellerId = UUID.randomUUID();
        UUID legacyGlobalId = createGlobal("Legacy global", null);
        UUID anchorStoreId = createApprovedStore("Anchor", sellerId, legacyGlobalId);
        UUID removableStoreId = createApprovedStore("Removable", sellerId, legacyGlobalId);
        UUID pendingStoreId = createStore("Pending", sellerId, legacyGlobalId);

        ProductJpaEntity legacyProduct = productRepository.saveAndFlush(product(legacyGlobalId, sellerId, "Legacy"));
        membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.current(
                legacyProduct.getId(), legacyGlobalId, sellerId));

        ProductResponse renamed = productService.updateProduct(legacyProduct.getId(), sellerId, false,
                new UpdateProductRequest(null, "Renamed legacy", null, null, null, null, null, null));
        assertThat(renamed.categoryIds()).containsExactly(legacyGlobalId);
        assertThat(membershipRepository.findByIdProductId(legacyProduct.getId()))
                .extracting(membership -> membership.getId().getCategoryId())
                .containsExactly(legacyGlobalId);

        ProductJpaEntity activeStoreProduct = product(anchorStoreId, sellerId, "Store product");
        activeStoreProduct.setStatus(ProductStatus.ACTIVE);
        ProductJpaEntity storeProduct = productRepository.saveAndFlush(activeStoreProduct);
        membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.current(
                storeProduct.getId(), anchorStoreId, sellerId));
        membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.current(
                storeProduct.getId(), removableStoreId, sellerId));

        assertThatThrownBy(() -> productService.updateProduct(storeProduct.getId(), sellerId, false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        List.of(pendingStoreId), List.of(removableStoreId))))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        assertThat(membershipRepository.findByIdProductId(storeProduct.getId()))
                .extracting(membership -> membership.getId().getCategoryId())
                .containsExactlyInAnyOrder(anchorStoreId, removableStoreId);
    }

    private UUID createGlobal(String name, UUID parentId) {
        return categoryManagementService.createGlobalCategory(admin(),
                new CreateGlobalCategoryCommand(name, parentId)).id();
    }

    private UUID createStore(String name, UUID sellerId, UUID globalCategoryId) {
        return categoryManagementService.createStoreCategory(seller(sellerId),
                new CreateStoreCategoryCommand(name, null, globalCategoryId, null)).id();
    }

    private UUID createApprovedStore(String name, UUID sellerId, UUID globalCategoryId) {
        UUID storeCategoryId = createStore(name, sellerId, globalCategoryId);
        categoryManagementService.reviewStoreCategoryMapping(admin(),
                new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.APPROVE, "Approved for test"));
        return storeCategoryId;
    }

    private void reject(UUID storeCategoryId) {
        categoryManagementService.reviewStoreCategoryMapping(admin(),
                new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "Rejected for test"));
    }

    private CategoryManagementActor admin() {
        return new CategoryManagementActor(UUID.randomUUID(), CatalogActorRole.ADMIN, "trusted-test-jwt");
    }

    private CategoryManagementActor seller(UUID sellerId) {
        return new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "trusted-test-jwt");
    }

    private void assertRejected(UUID sellerId, UUID categoryId, String name) {
        assertThatThrownBy(() -> productService.createProduct(sellerId, sellerId,
                request(categoryId, sellerId, name, List.of(categoryId))))
                .isInstanceOf(BusinessException.class);
    }

    private CreateProductRequest request(UUID categoryId, UUID sellerId, String name, List<UUID> categoryIds) {
        return new CreateProductRequest(categoryId, sellerId, name, "Description", ProductCondition.NEW,
                new BigDecimal("100000"), ProductCurrencyPolicy.VND, false, categoryIds);
    }

    private ProductJpaEntity product(UUID categoryId, UUID sellerId, String name) {
        return ProductJpaEntity.builder()
                .categoryId(categoryId)
                .sellerId(sellerId)
                .createdBy(sellerId)
                .name(name)
                .description("Description")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("100000"))
                .currency(ProductCurrencyPolicy.VND)
                .status(ProductStatus.DRAFT)
                .build();
    }

    private long count(String sql) {
        return jdbcTemplate.queryForObject(sql, Long.class);
    }
}

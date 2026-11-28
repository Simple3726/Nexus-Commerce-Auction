package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.PublicProductDetailResponse;
import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.dto.request.CategoryProductSort;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.application.service.CategoryNavigationServiceImpl;
import com.nexus.catalog.application.service.ProductModerationService;
import com.nexus.catalog.application.service.ProductModerationServiceImpl;
import com.nexus.catalog.application.service.ProductServiceImpl;
import com.nexus.catalog.application.service.SearchServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@Import({CategoryNavigationServiceImpl.class, ProductModerationServiceImpl.class})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
class ProductPublicVisibilityIntegrationTest {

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
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Autowired
    private ProductVariantJpaRepository variantRepository;

    @Autowired
    private ProductImageJpaRepository imageRepository;

    @Autowired
    private CategoryNavigationService categoryNavigationService;

    @Autowired
    private ProductModerationService moderationService;

    private ProductServiceImpl productService;

    private SearchServiceImpl searchService;

    @BeforeEach
    void resetCatalogData() {
        jdbcTemplate.execute("""
                TRUNCATE TABLE catalog_svc.product_category_memberships,
                               catalog_svc.product_images,
                               catalog_svc.product_variants,
                               catalog_svc.product_attribute_values,
                               catalog_svc.products,
                               catalog_svc.category_attributes,
                               catalog_svc.categories
                RESTART IDENTITY CASCADE
                """);
        productService = new ProductServiceImpl(
                productRepository,
                categoryRepository,
                membershipRepository,
                mappingRepository,
                variantRepository,
                imageRepository,
                org.mockito.Mockito.mock(CatalogOutboxPublisher.class)
        );
        searchService = new SearchServiceImpl(productRepository, variantRepository, imageRepository);
    }

    @Test
    void unifiedSearchUsesOnlyEligibleMembershipsAndDoesNotExposeInvalidCategoryAnchor() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID storeCategoryA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID storeCategoryB = insertStoreCategory(null, "Store B", 1, "ACTIVE", sellerB);

        UUID crossSellerOnly = insertProductForSeller(storeCategoryB, sellerA, "Cross seller only",
                Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(crossSellerOnly, storeCategoryB);

        UUID globalFallback = insertProductForSeller(storeCategoryB, sellerA, "Global fallback",
                Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(globalFallback, globalCategory);
        addMembership(globalFallback, storeCategoryB);

        UUID ownStoreFallback = insertProductForSeller(storeCategoryA, sellerA, "Own store fallback",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(ownStoreFallback, storeCategoryA);
        addMembership(ownStoreFallback, storeCategoryB);

        ProductListEnvelope firstPage = searchService.searchProducts(
                new SearchProductQuery(null, null, null, null, null, null, null, null, "newest", 1, 1));
        ProductListEnvelope secondPage = searchService.searchProducts(
                new SearchProductQuery(null, null, null, null, null, null, null, null, "newest", 2, 1));

        assertThat(firstPage.data().pagination().total()).isEqualTo(2);
        assertThat(firstPage.data().items()).extracting(item -> item.id())
                .containsExactly(globalFallback)
                .doesNotContain(crossSellerOnly);
        assertThat(secondPage.data().items()).extracting(item -> item.id())
                .containsExactly(ownStoreFallback)
                .doesNotContain(crossSellerOnly);
        assertThat(firstPage.data().items().get(0).category().id()).isEqualTo(globalCategory);
        assertThat(secondPage.data().items().get(0).category().id()).isEqualTo(globalCategory);
    }

    @Test
    void unifiedSearchCategoryFilterUsesGlobalTargetsAndDoesNotOpenStoreScopedSearch() {
        UUID sellerA = UUID.randomUUID();
        UUID globalRoot = insertCategory(null, "Global root", 1, "ACTIVE", null);
        UUID globalChild = insertCategory(globalRoot, "Global child", 2, "ACTIVE", null);
        UUID storeRoot = insertStoreCategory(null, "Store root", 1, "ACTIVE", sellerA);
        UUID globalDirect = insertProduct(globalRoot, "Global direct", Instant.parse("2026-10-10T12:00:00Z"));
        UUID globalDescendant = insertProduct(globalChild, "Global descendant", Instant.parse("2026-10-10T11:00:00Z"));
        UUID storeOnly = insertProductForSeller(storeRoot, sellerA, "Store only", Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(globalDirect, globalRoot);
        addMembership(globalDescendant, globalChild);
        addMembership(storeOnly, storeRoot);

        ProductListEnvelope globalResult = searchService.searchProducts(
                new SearchProductQuery(null, globalRoot, null, null, null, null, null, null, "newest", 1, 20));
        ProductListEnvelope storeResult = searchService.searchProducts(
                new SearchProductQuery(null, storeRoot, null, null, null, null, null, null, "newest", 1, 20));

        assertThat(globalResult.data().items()).extracting(item -> item.id())
                .containsExactly(globalDirect, globalDescendant, storeOnly);
        assertThat(storeResult.data().items()).isEmpty();
    }

    @Test
    void unifiedSearchAppliesAncestorGatingAndDeduplicatesManyToManyMembershipsBeforeCount() {
        UUID activeRoot = insertCategory(null, "Active root", 1, "ACTIVE", null);
        UUID activeChild = insertCategory(activeRoot, "Active child", 2, "ACTIVE", null);
        UUID inactiveRoot = insertCategory(null, "Inactive root", 1, "INACTIVE", null);
        UUID hiddenChild = insertCategory(inactiveRoot, "Hidden child", 2, "ACTIVE", null);

        UUID duplicateEligible = insertProduct(activeRoot, "Duplicate eligible", Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(duplicateEligible, activeRoot);
        addMembership(duplicateEligible, activeChild);
        UUID hiddenOnly = insertProduct(hiddenChild, "Hidden only", Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(hiddenOnly, hiddenChild);

        ProductListEnvelope result = searchService.searchProducts(
                new SearchProductQuery(null, null, null, null, null, null, null, null, "newest", 1, 20));

        assertThat(result.data().pagination().total()).isEqualTo(1);
        assertThat(result.data().items()).extracting(item -> item.id()).containsExactly(duplicateEligible);
    }

    @Test
    void unifiedSearchUsesVndDisplayPriceForFilteringAndStablePriceSort() {
        UUID category = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID expensiveVnd = insertProductWithAttributes(category, UUID.randomUUID(), "Expensive VND", "NEW",
                new BigDecimal("200"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T12:00:00Z"));
        UUID cheapVnd = insertProductWithAttributes(category, UUID.randomUUID(), "Cheap VND", "USED",
                new BigDecimal("100"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T11:00:00Z"));
        UUID legacyUsd = insertProductWithAttributes(category, UUID.randomUUID(), "Legacy USD", "NEW",
                new BigDecimal("1"), "USD", Instant.parse("2026-10-10T13:00:00Z"));
        addMembership(expensiveVnd, category);
        addMembership(cheapVnd, category);
        addMembership(legacyUsd, category);

        ProductListEnvelope result = searchService.searchProducts(new SearchProductQuery(
                null, null, new BigDecimal("100"), new BigDecimal("200"), null, null, null, null, "price_asc", 1, 20));

        assertThat(result.data().pagination().total()).isEqualTo(2);
        assertThat(result.data().items()).extracting(item -> item.id())
                .containsExactly(cheapVnd, expensiveVnd)
                .doesNotContain(legacyUsd);
        assertThat(result.data().items()).extracting(item -> item.displayPrice())
                .containsExactly(new BigDecimal("100.00"), new BigDecimal("200.00"));
    }

    @Test
    void generalVisibilityUsesAnyEligibleMembershipAndCountsEachProductOnce() {
        UUID activeRoot = insertCategory(null, "Active root", 1, "ACTIVE", null);
        UUID activeChild = insertCategory(activeRoot, "Active child", 2, "ACTIVE", null);
        UUID inactiveRoot = insertCategory(null, "Inactive root", 1, "INACTIVE", null);
        UUID activeChildBelowInactiveRoot = insertCategory(inactiveRoot, "Hidden child", 2, "ACTIVE", null);

        UUID directParentProduct = insertProduct(activeRoot, "Direct parent", Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(directParentProduct, activeRoot);

        UUID parentAndChildProduct = insertProduct(activeRoot, "Parent and child", Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(parentAndChildProduct, activeRoot);
        addMembership(parentAndChildProduct, activeChild);

        UUID fallbackProduct = insertProduct(activeChildBelowInactiveRoot, "Fallback", Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(fallbackProduct, activeChildBelowInactiveRoot);
        addMembership(fallbackProduct, activeRoot);

        UUID hiddenOnlyProduct = insertProduct(activeChildBelowInactiveRoot, "Hidden only", Instant.parse("2026-10-10T13:00:00Z"));
        addMembership(hiddenOnlyProduct, activeChildBelowInactiveRoot);

        Page<ProductJpaEntity> result = productRepository.findActivePublicProducts(
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 10)
        );

        // An OWN STORE membership mapped to an inactive GLOBAL lineage is a
        // product-wide veto.  The otherwise eligible root membership cannot
        // bypass that GLOBAL hide.
        assertThat(result.getTotalElements()).isEqualTo(2);
        assertThat(result.getContent()).extracting(ProductJpaEntity::getId)
                .containsExactly(parentAndChildProduct, directParentProduct);
        assertThat(productRepository.findActivePublicById(fallbackProduct, CategoryHierarchyPolicy.maxDepth())).isEmpty();
        assertThat(productRepository.findActivePublicById(hiddenOnlyProduct, CategoryHierarchyPolicy.maxDepth())).isEmpty();
    }

    @Test
    void genericPublicListExcludesCrossSellerStoreOnlyMembershipsAndCountsValidProductsOnce() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID storeCategoryA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID storeCategoryB = insertStoreCategory(null, "Store B", 1, "ACTIVE", sellerB);

        UUID crossSellerOnly = insertProductForSeller(storeCategoryB, sellerA, "Cross-seller only",
                Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(crossSellerOnly, storeCategoryB);

        UUID globalFallback = insertProductForSeller(globalCategory, sellerA, "Global fallback",
                Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(globalFallback, globalCategory);
        addMembership(globalFallback, storeCategoryB);

        UUID ownStoreFallback = insertProductForSeller(storeCategoryA, sellerA, "Own-store fallback",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(ownStoreFallback, storeCategoryA);
        addMembership(ownStoreFallback, storeCategoryB);

        Page<ProductJpaEntity> firstPage = productRepository.findActivePublicProducts(
                CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 1));
        Page<ProductJpaEntity> secondPage = productRepository.findActivePublicProducts(
                CategoryHierarchyPolicy.maxDepth(), PageRequest.of(1, 1));

        assertThat(firstPage.getTotalElements()).isEqualTo(2);
        assertThat(firstPage.getContent()).extracting(ProductJpaEntity::getId).containsExactly(globalFallback);
        assertThat(secondPage.getContent()).extracting(ProductJpaEntity::getId).containsExactly(ownStoreFallback);
        assertThat(firstPage.getContent()).extracting(ProductJpaEntity::getId).doesNotContain(crossSellerOnly);
        assertThat(secondPage.getContent()).extracting(ProductJpaEntity::getId).doesNotContain(crossSellerOnly);
    }

    @Test
    void genericPublicListFiltersOutProductsWithoutActiveVariantsBeforeCountAndPagination() {
        UUID sellerId = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Listing global", 1, "ACTIVE", null);
        UUID noVariant = insertProductWithoutVariants(globalCategory, sellerId, "No active variant",
                Instant.parse("2026-10-10T14:00:00Z"));
        UUID inactiveOnly = insertProductWithoutVariants(globalCategory, sellerId, "Inactive variant only",
                Instant.parse("2026-10-10T13:00:00Z"));
        UUID firstEligible = insertProductForSeller(globalCategory, sellerId, "First eligible",
                Instant.parse("2026-10-10T12:00:00Z"));
        UUID secondEligible = insertProductForSeller(globalCategory, sellerId, "Second eligible",
                Instant.parse("2026-10-10T11:00:00Z"));

        addMembership(noVariant, globalCategory);
        addMembership(inactiveOnly, globalCategory);
        addMembership(firstEligible, globalCategory);
        addMembership(secondEligible, globalCategory);
        insertVariant(inactiveOnly, "INACTIVE");
        insertVariant(secondEligible, "ACTIVE");

        ProductListEnvelope firstPage = productService.getProductCards(1, 1, "newest");
        ProductListEnvelope secondPage = productService.getProductCards(2, 1, "newest");

        assertThat(firstPage.data().pagination().total()).isEqualTo(2);
        assertThat(firstPage.data().items()).extracting(item -> item.id()).containsExactly(firstEligible);
        assertThat(secondPage.data().items()).extracting(item -> item.id()).containsExactly(secondEligible);
        assertThat(firstPage.data().items().get(0).variantCount()).isEqualTo(1);
        assertThat(secondPage.data().items().get(0).variantCount()).isEqualTo(2);
    }

    @Test
    void genericPublicDetailHidesProductWithOnlyCrossSellerStoreMembership() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID storeCategoryB = insertStoreCategory(null, "Store B", 1, "ACTIVE", sellerB);
        UUID productId = insertProductForSeller(storeCategoryB, sellerA, "Cross-seller only",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(productId, storeCategoryB);

        assertThat(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth())).isEmpty();
        assertThatThrownBy(() -> productService.getProductById(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
    }

    @Test
    void selectedCategoryQueryIncludesParentAndLeafLinksWithoutDuplicatesAndSupportsLeafSelection() {
        UUID root = insertCategory(null, "Root", 1, "ACTIVE", null);
        UUID child = insertCategory(root, "Child", 2, "ACTIVE", null);
        UUID leaf = insertCategory(child, "Leaf", 3, "ACTIVE", null);

        UUID directProduct = insertProduct(root, "Direct", Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(directProduct, root);
        UUID leafProduct = insertProduct(leaf, "Leaf product", Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(leafProduct, leaf);
        UUID parentAndLeafProduct = insertProduct(root, "Both", Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(parentAndLeafProduct, root);
        addMembership(parentAndLeafProduct, leaf);

        Page<ProductJpaEntity> result = productRepository.findActivePublicProductsBySelectedCategory(
                root,
                CategoryScope.GLOBAL.name(),
                null,
                1,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 2)
        );
        Page<ProductJpaEntity> nextPage = productRepository.findActivePublicProductsBySelectedCategory(
                root,
                CategoryScope.GLOBAL.name(),
                null,
                1,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(1, 2)
        );
        Page<ProductJpaEntity> leafResult = productRepository.findActivePublicProductsBySelectedCategory(
                leaf,
                CategoryScope.GLOBAL.name(),
                null,
                CategoryHierarchyPolicy.maxDepth(),
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 10)
        );

        assertThat(result.getTotalElements()).isEqualTo(3);
        assertThat(result.getContent()).extracting(ProductJpaEntity::getId)
                .containsExactly(parentAndLeafProduct, leafProduct);
        assertThat(nextPage.getTotalElements()).isEqualTo(3);
        assertThat(nextPage.getContent()).extracting(ProductJpaEntity::getId)
                .containsExactly(directProduct);
        assertThat(leafResult.getTotalElements()).isEqualTo(2);
        assertThat(leafResult.getContent()).extracting(ProductJpaEntity::getId)
                .containsExactly(parentAndLeafProduct, leafProduct);
    }

    @Test
    void selectedCategoryQueryUsesIdAsStableTieBreakerAcrossPages() {
        UUID root = insertCategory(null, "Root", 1, "ACTIVE", null);
        Instant createdAt = Instant.parse("2026-10-10T10:00:00Z");
        UUID lowerId = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID higherId = UUID.fromString("00000000-0000-4000-8000-000000000002");

        insertProduct(lowerId, root, "Lower id", createdAt);
        addMembership(lowerId, root);
        insertProduct(higherId, root, "Higher id", createdAt);
        addMembership(higherId, root);

        Page<ProductJpaEntity> firstPage = productRepository.findActivePublicProductsBySelectedCategory(
                root,
                CategoryScope.GLOBAL.name(),
                null,
                1,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 1)
        );
        Page<ProductJpaEntity> secondPage = productRepository.findActivePublicProductsBySelectedCategory(
                root,
                CategoryScope.GLOBAL.name(),
                null,
                1,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(1, 1)
        );

        assertThat(firstPage.getTotalElements()).isEqualTo(2);
        assertThat(firstPage.getContent()).extracting(ProductJpaEntity::getId).containsExactly(lowerId);
        assertThat(secondPage.getTotalElements()).isEqualTo(2);
        assertThat(secondPage.getContent()).extracting(ProductJpaEntity::getId).containsExactly(higherId);
    }

    @Test
    void selectedCategoryQueryHidesProductsBelowInactiveOrSoftDeletedAncestors() {
        UUID inactiveRoot = insertCategory(null, "Inactive root", 1, "INACTIVE", null);
        UUID childBelowInactiveRoot = insertCategory(inactiveRoot, "Hidden child", 2, "ACTIVE", null);
        UUID deletedRoot = insertCategory(
                null, "Deleted root", 1, "ACTIVE", Instant.parse("2026-10-10T09:00:00Z"));
        UUID childBelowDeletedRoot = insertCategory(deletedRoot, "Deleted hidden child", 2, "ACTIVE", null);
        addMembership(insertProduct(childBelowInactiveRoot, "Inactive ancestor product",
                Instant.parse("2026-10-10T10:00:00Z")), childBelowInactiveRoot);
        addMembership(insertProduct(childBelowDeletedRoot, "Deleted ancestor product",
                Instant.parse("2026-10-10T11:00:00Z")), childBelowDeletedRoot);

        assertThat(productRepository.findActivePublicProductsBySelectedCategory(
                childBelowInactiveRoot,
                CategoryScope.GLOBAL.name(),
                null,
                2,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 20))).isEmpty();
        assertThat(productRepository.findActivePublicProductsBySelectedCategory(
                childBelowDeletedRoot,
                CategoryScope.GLOBAL.name(),
                null,
                2,
                CategoryHierarchyPolicy.maxDepth(),
                PageRequest.of(0, 20))).isEmpty();
    }

    @Test
    void globalCategoryProductsApplyPriceRangesConditionsAndMCountBeforePagination() {
        UUID root = insertCategory(null, "Root", 1, "ACTIVE", null);
        UUID child = insertCategory(root, "Child", 2, "ACTIVE", null);
        UUID inactiveChild = insertCategory(root, "Inactive child", 2, "INACTIVE", null);

        UUID newLow = insertProductWithAttributes(root, UUID.randomUUID(), "New low", "NEW",
                new BigDecimal("100"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T10:00:00Z"));
        UUID usedFirst = insertProductWithAttributes(child, UUID.randomUUID(), "Used first", "USED",
                new BigDecimal("200"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T11:00:00Z"));
        UUID usedSecond = insertProductWithAttributes(child, UUID.randomUUID(), "Used second", "USED",
                new BigDecimal("200"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T12:00:00Z"));
        UUID likeNew = insertProductWithAttributes(child, UUID.randomUUID(), "Like new", "LIKE_NEW",
                new BigDecimal("150"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T13:00:00Z"));
        UUID parentAndChild = insertProductWithAttributes(root, UUID.randomUUID(), "Parent and child", "NEW",
                new BigDecimal("300"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T14:00:00Z"));
        UUID legacyUsd = insertProductWithAttributes(root, UUID.randomUUID(), "Legacy USD", "NEW",
                new BigDecimal("1"), "USD", Instant.parse("2026-10-10T15:00:00Z"));
        UUID hiddenBelowInactiveAncestor = insertProductWithAttributes(inactiveChild, UUID.randomUUID(), "Hidden", "NEW",
                new BigDecimal("120"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T16:00:00Z"));
        addMembership(newLow, root);
        addMembership(usedFirst, child);
        addMembership(usedSecond, child);
        addMembership(likeNew, child);
        addMembership(parentAndChild, root);
        addMembership(parentAndChild, child);
        addMembership(legacyUsd, root);
        addMembership(hiddenBelowInactiveAncestor, inactiveChild);

        Page<CategoryProductResponse> minOnly = listGlobalProducts(root,
                new CategoryProductFilter(new BigDecimal("150"), null, null, CategoryProductSort.NEWEST), 0, 20);
        Page<CategoryProductResponse> maxOnly = listGlobalProducts(root,
                new CategoryProductFilter(null, new BigDecimal("150"), null, CategoryProductSort.NEWEST), 0, 20);
        Page<CategoryProductResponse> range = listGlobalProducts(root,
                new CategoryProductFilter(new BigDecimal("100"), new BigDecimal("200"), null,
                        CategoryProductSort.NEWEST), 0, 20);
        Page<CategoryProductResponse> newCondition = listGlobalProducts(root,
                new CategoryProductFilter(null, null, ProductCondition.NEW, CategoryProductSort.NEWEST), 0, 20);
        Page<CategoryProductResponse> usedCondition = listGlobalProducts(root,
                new CategoryProductFilter(null, null, ProductCondition.USED, CategoryProductSort.NEWEST), 0, 20);
        Page<CategoryProductResponse> firstRangePage = listGlobalProducts(root,
                new CategoryProductFilter(new BigDecimal("100"), new BigDecimal("300"), null,
                        CategoryProductSort.NEWEST), 0, 2);
        Page<CategoryProductResponse> secondRangePage = listGlobalProducts(root,
                new CategoryProductFilter(new BigDecimal("100"), new BigDecimal("300"), null,
                        CategoryProductSort.NEWEST), 1, 2);

        assertThat(ids(minOnly)).containsExactly(parentAndChild, likeNew, usedSecond, usedFirst);
        assertThat(ids(maxOnly)).containsExactly(likeNew, newLow);
        assertThat(ids(range)).containsExactly(likeNew, usedSecond, usedFirst, newLow)
                .doesNotContain(legacyUsd, hiddenBelowInactiveAncestor);
        assertThat(ids(newCondition)).containsExactly(legacyUsd, parentAndChild, newLow);
        assertThat(ids(usedCondition)).containsExactly(usedSecond, usedFirst);
        assertThat(firstRangePage.getTotalElements()).isEqualTo(5);
        assertThat(ids(firstRangePage)).containsExactly(parentAndChild, likeNew);
        assertThat(secondRangePage.getTotalElements()).isEqualTo(5);
        assertThat(ids(secondRangePage)).containsExactly(usedSecond, usedFirst);
    }

    @Test
    void globalCategoryProductsSortByDisplayPriceWithStableIdTieBreakerAndExcludeLegacyCurrency() {
        UUID root = insertCategory(null, "Root", 1, "ACTIVE", null);
        UUID low = insertProductWithAttributes(root, UUID.randomUUID(), "Low", "NEW",
                new BigDecimal("100"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T10:00:00Z"));
        UUID equalPriceA = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID equalPriceB = UUID.fromString("00000000-0000-4000-8000-000000000002");
        insertProductWithAttributes(root, UUID.randomUUID(), "Equal A", "USED",
                new BigDecimal("200"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T11:00:00Z"), equalPriceA);
        insertProductWithAttributes(root, UUID.randomUUID(), "Equal B", "USED",
                new BigDecimal("200"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T12:00:00Z"), equalPriceB);
        UUID high = insertProductWithAttributes(root, UUID.randomUUID(), "High", "NEW",
                new BigDecimal("300"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T13:00:00Z"));
        UUID legacyUsd = insertProductWithAttributes(root, UUID.randomUUID(), "Legacy USD", "NEW",
                new BigDecimal("1"), "USD", Instant.parse("2026-10-10T14:00:00Z"));
        for (UUID productId : List.of(low, equalPriceA, equalPriceB, high, legacyUsd)) {
            addMembership(productId, root);
        }
        List<UUID> priceTieAscending = List.of(equalPriceA, equalPriceB).stream().sorted().toList();

        Page<CategoryProductResponse> newest = listGlobalProducts(root, CategoryProductFilter.defaults(), 0, 20);
        Page<CategoryProductResponse> priceAsc = listGlobalProducts(root,
                new CategoryProductFilter(null, null, null, CategoryProductSort.PRICE_ASC), 0, 20);
        Page<CategoryProductResponse> priceDesc = listGlobalProducts(root,
                new CategoryProductFilter(null, null, null, CategoryProductSort.PRICE_DESC), 0, 20);

        assertThat(ids(newest)).containsExactly(legacyUsd, high, equalPriceB, equalPriceA, low);
        assertThat(ids(priceAsc)).containsExactly(low, priceTieAscending.get(0), priceTieAscending.get(1), high)
                .doesNotContain(legacyUsd);
        assertThat(ids(priceDesc)).containsExactly(high, priceTieAscending.get(0), priceTieAscending.get(1), low)
                .doesNotContain(legacyUsd);
    }

    @Test
    void recursiveCategoryCtesReturnRootToLeafAndPruneInactiveDescendantBranches() {
        UUID root = insertCategory(null, "Root", 1, "ACTIVE", null);
        UUID child = insertCategory(root, "Child", 2, "ACTIVE", null);
        UUID leaf = insertCategory(child, "Leaf", 3, "ACTIVE", null);
        UUID inactiveChild = insertCategory(root, "Inactive child", 2, "INACTIVE", null);
        UUID activeBelowInactiveChild = insertCategory(inactiveChild, "Hidden leaf", 3, "ACTIVE", null);

        List<CategoryJpaEntity> lineage = categoryRepository.findLineageInContext(
                leaf, CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth());
        List<CategoryTraversalRow> descendants = categoryRepository.findPublicDescendantTraversalInContext(
                root, CategoryScope.GLOBAL.name(), null, 1, CategoryHierarchyPolicy.maxDepth());

        assertThat(lineage).extracting(CategoryJpaEntity::getId).containsExactly(root, child, leaf);
        assertThat(descendants).allSatisfy(row -> assertThat(row.isCycleDetected()).isFalse());
        assertThat(descendants).extracting(CategoryTraversalRow::getCategoryId)
                .containsExactlyInAnyOrder(root, child, leaf)
                .doesNotContain(inactiveChild, activeBelowInactiveChild);
    }

    @Test
    void recursiveCategoryCtesDoNotCrossStoreSellerContext() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID storeRootA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID storeChildA = insertStoreCategory(storeRootA, "Store A child", 2, "ACTIVE", sellerA);

        assertThat(categoryRepository.findLineageInContext(
                storeChildA, CategoryScope.STORE.name(), sellerA, CategoryHierarchyPolicy.maxDepth()))
                .extracting(CategoryJpaEntity::getId)
                .containsExactly(storeRootA, storeChildA);
        assertThat(categoryRepository.findLineageInContext(
                storeChildA, CategoryScope.STORE.name(), sellerB, CategoryHierarchyPolicy.maxDepth()))
                .isEmpty();
        assertThat(categoryRepository.findPublicDescendantTraversalInContext(
                storeRootA, CategoryScope.STORE.name(), sellerB, 1, CategoryHierarchyPolicy.maxDepth()))
                .isEmpty();
    }

    @Test
    void storeListingFiltersOutCrossSellerLegacyMemberships() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID storeRootA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID ownProduct = insertProductForSeller(storeRootA, sellerA, "Seller A product",
                Instant.parse("2026-10-10T10:00:00Z"));
        UUID crossSellerProduct = insertProductForSeller(storeRootA, sellerB, "Seller B product",
                Instant.parse("2026-10-10T11:00:00Z"));
        addMembership(ownProduct, storeRootA);
        // This simulates a pre-V4/manual invalid link. The public STORE query
        // must not expose it even though it is retained for data remediation.
        addMembership(crossSellerProduct, storeRootA);

        Page<ProductJpaEntity> result = productRepository.findActiveProductsByEligibleCategoryIdsForSeller(
                java.util.Set.of(storeRootA), sellerA, PageRequest.of(0, 20));

        assertThat(result.getTotalElements()).isEqualTo(1);
        assertThat(result.getContent()).extracting(ProductJpaEntity::getId).containsExactly(ownProduct);
    }

    @Test
    void storeCategoryPriceFilteringKeepsSellerIsolationAndExcludesLegacyNonVndProducts() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID storeRootA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID ownVnd = insertProductWithAttributes(storeRootA, sellerA, "Seller A VND", "NEW",
                new BigDecimal("100"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T10:00:00Z"));
        UUID ownLegacyUsd = insertProductWithAttributes(storeRootA, sellerA, "Seller A USD", "NEW",
                new BigDecimal("1"), "USD", Instant.parse("2026-10-10T11:00:00Z"));
        UUID sellerBProduct = insertProductWithAttributes(storeRootA, sellerB, "Seller B", "NEW",
                new BigDecimal("1"), ProductCurrencyPolicy.VND, Instant.parse("2026-10-10T12:00:00Z"));
        addMembership(ownVnd, storeRootA);
        addMembership(ownLegacyUsd, storeRootA);
        addMembership(sellerBProduct, storeRootA);

        Page<CategoryProductResponse> result = categoryNavigationService.getPublicProductsByCategory(
                CategoryScope.STORE,
                sellerA,
                storeRootA,
                new CategoryProductFilter(null, null, null, CategoryProductSort.PRICE_ASC),
                PageRequest.of(0, 20));

        assertThat(result.getTotalElements()).isEqualTo(1);
        assertThat(ids(result)).containsExactly(ownVnd);
    }

    @Test
    void storeCategoryProductsNeverExposeGlobalOrOtherStoreMemberships() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID storeCategoryA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID storeCategoryB = insertStoreCategory(null, "Store B", 1, "ACTIVE", sellerB);
        UUID product = insertProductForSeller(globalCategory, sellerA, "Seller A product",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(product, globalCategory);
        addMembership(product, storeCategoryA);
        // Retained legacy violation: this other-store membership must never be
        // serialized by Function 24 when browsing Store A.
        addMembership(product, storeCategoryB);

        Page<CategoryProductResponse> result = categoryNavigationService.getPublicProductsByCategory(
                CategoryScope.STORE, sellerA, storeCategoryA, PageRequest.of(0, 20));

        assertThat(result.getContent()).extracting(CategoryProductResponse::id).containsExactly(product);
        assertThat(CategoryProductResponse.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("categoryId", "categoryIds");
    }

    @Test
    void publicProductDetailUsesEligibleMembershipWithoutSerializingAnyMembership() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID storeCategoryA = insertStoreCategory(null, "Store A", 1, "ACTIVE", sellerA);
        UUID legacyStoreCategoryB = insertStoreCategory(null, "Store B", 1, "ACTIVE", sellerB);
        UUID inactiveCategory = insertCategory(null, "Inactive", 1, "INACTIVE", null);
        UUID deletedCategory = insertCategory(null, "Deleted", 1, "ACTIVE", Instant.parse("2026-10-10T09:00:00Z"));
        UUID productId = insertProductForSeller(globalCategory, sellerA, "Public product",
                Instant.parse("2026-10-10T10:00:00Z"));

        addMembership(productId, globalCategory);
        addMembership(productId, storeCategoryA);
        addMembership(productId, legacyStoreCategoryB);
        // Retained direct-GLOBAL legacy links neither grant visibility nor
        // participate in the STORE-to-GLOBAL hide veto.
        addRawMembership(productId, inactiveCategory);
        addRawMembership(productId, deletedCategory);

        PublicProductDetailResponse detail = productService.getProductById(productId);

        assertThat(detail.id()).isEqualTo(productId);
        assertThat(detail.sellerId()).isEqualTo(sellerA);
        assertThat(PublicProductDetailResponse.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("categoryId", "categoryIds");
    }

    @Test
    void publicProductDetailHidesProductWithoutAnyEligibleMembership() {
        UUID sellerA = UUID.randomUUID();
        UUID inactiveCategory = insertCategory(null, "Inactive", 1, "INACTIVE", null);
        UUID deletedCategory = insertCategory(null, "Deleted", 1, "ACTIVE", Instant.parse("2026-10-10T09:00:00Z"));
        UUID productId = insertProductForSeller(inactiveCategory, sellerA, "Hidden product",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(productId, inactiveCategory);
        addMembership(productId, deletedCategory);

        assertThatThrownBy(() -> productService.getProductById(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
    }

    @Test
    void publicProductDetailScopesRecursiveVisibilityToTheRequestedProduct() {
        UUID sellerId = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Detail global", 1, "ACTIVE", null);
        UUID storeCategory = insertStoreCategoryWithMapping(
                null, "Detail store", 1, "ACTIVE", sellerId, globalCategory, "APPROVED");
        UUID targetProduct = insertProductForSeller(globalCategory, sellerId, "Detail target",
                Instant.parse("2026-10-10T15:00:00Z"));
        addRawMembership(targetProduct, storeCategory);

        jdbcTemplate.update("""
                WITH unrelated_products AS (
                    INSERT INTO catalog_svc.products
                        (id, category_id, seller_id, name, condition, display_price, currency, status)
                    SELECT gen_random_uuid(), ?, ?, 'Unrelated detail candidate ' || sequence,
                           'NEW', 10, 'VND', 'ACTIVE'
                    FROM generate_series(1, 4096) AS series(sequence)
                    RETURNING id
                )
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                SELECT id, ?
                FROM unrelated_products
                """, globalCategory, sellerId, storeCategory);
        jdbcTemplate.execute("ANALYZE catalog_svc.product_category_memberships");

        assertThat(productService.getProductById(targetProduct).id()).isEqualTo(targetProduct);

        String genericPlan = explainDetailQuery(
                PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCTS_CTE + """
                        SELECT p.id
                        FROM catalog_svc.products p
                        JOIN effective_public_products visible ON visible.product_id = p.id
                        WHERE p.id = :productId
                        """,
                targetProduct);
        String scopedPlan = explainDetailQuery(
                PublicProductVisibilitySql.EFFECTIVE_PUBLIC_PRODUCT_BY_ID_CTE + """
                        SELECT p.id
                        FROM catalog_svc.products p
                        JOIN effective_public_products visible ON visible.product_id = p.id
                        WHERE p.id = :productId
                        """,
                targetProduct);

        double genericExecutionMillis = executionTimeMillis(genericPlan);
        double scopedExecutionMillis = executionTimeMillis(scopedPlan);
        assertThat(genericPlan).doesNotContain("CTE detail_product");
        assertThat(scopedPlan).contains("CTE detail_product");
        assertThat(scopedExecutionMillis).isLessThan(genericExecutionMillis);
        System.out.printf("%nDETAIL_VISIBILITY_EXPLAIN generic_ms=%.3f scoped_ms=%.3f%n",
                genericExecutionMillis, scopedExecutionMillis);
    }

    @Test
    void individualHideAndUnhideAreAppliedToEveryPublicProductSurface() {
        UUID sellerId = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Visible global", 1, "ACTIVE", null);
        UUID storeCategory = insertStoreCategory(null, "Visible store", 1, "ACTIVE", sellerId);
        UUID productId = insertProductForSeller(globalCategory, sellerId, "Moderated product",
                Instant.parse("2026-10-10T10:00:00Z"));
        addMembership(productId, storeCategory);

        assertThat(productRepository.findActivePublicProducts(CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20)))
                .extracting(ProductJpaEntity::getId).contains(productId);
        assertThat(productService.getProductById(productId).id()).isEqualTo(productId);
        assertThat(ids(listGlobalProducts(globalCategory, null, 0, 20))).contains(productId);
        assertThat(searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, null, "newest", 1, 20)).data().items())
                .extracting(item -> item.id()).contains(productId);

        moderationService.hideProduct(admin(), new ProductHideCommand(productId, "public visibility moderation"));

        assertThat(productRepository.findActivePublicProducts(CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20)))
                .extracting(ProductJpaEntity::getId).doesNotContain(productId);
        assertThatThrownBy(() -> productService.getProductById(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
        assertThat(ids(listGlobalProducts(globalCategory, null, 0, 20))).doesNotContain(productId);
        assertThat(searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, null, "newest", 1, 20)).data().items())
                .extracting(item -> item.id()).doesNotContain(productId);

        moderationService.unhideProduct(admin(), new ProductHideCommand(productId, "moderation cleared"));

        assertThat(productService.getProductById(productId).id()).isEqualTo(productId);
        assertThat(ids(listGlobalProducts(globalCategory, null, 0, 20))).contains(productId);
    }

    @Test
    void globalHideVetoAppliesAcrossListDetailCategoryProductsAndSearch() {
        UUID sellerId = UUID.randomUUID();
        UUID hiddenGlobal = insertCategory(null, "Global to hide", 1, "ACTIVE", null);
        UUID activeGlobal = insertCategory(null, "Other global", 1, "ACTIVE", null);
        UUID hiddenStore = insertStoreCategoryWithMapping(
                null, "Store mapped to hidden global", 1, "ACTIVE", sellerId, hiddenGlobal, "APPROVED");
        UUID activeStore = insertStoreCategoryWithMapping(
                null, "Store mapped to active global", 1, "ACTIVE", sellerId, activeGlobal, "APPROVED");
        UUID productId = insertProductForSeller(activeGlobal, sellerId, "Global veto product",
                Instant.parse("2026-10-10T10:00:00Z"));
        addRawMembership(productId, hiddenStore);
        addRawMembership(productId, activeStore);

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", hiddenGlobal);

        assertThat(productRepository.findActivePublicProducts(CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20)))
                .extracting(ProductJpaEntity::getId).doesNotContain(productId);
        assertThatThrownBy(() -> productService.getProductById(productId))
                .isInstanceOf(BusinessException.class);
        assertThat(ids(listGlobalProducts(activeGlobal, null, 0, 20))).doesNotContain(productId);
        assertThat(searchService.searchProducts(new SearchProductQuery(
                null, activeGlobal, null, null, null, null, null, null, "newest", 1, 20)).data().items())
                .extracting(item -> item.id()).doesNotContain(productId);

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'ACTIVE' WHERE id = ?", hiddenGlobal);

        assertThat(productRepository.findActivePublicProducts(CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20)))
                .extracting(ProductJpaEntity::getId).contains(productId);
        assertThat(ids(listGlobalProducts(activeGlobal, null, 0, 20))).contains(productId);
        assertThat(searchService.searchProducts(new SearchProductQuery(
                null, activeGlobal, null, null, null, null, null, null, "newest", 1, 20)).data().items())
                .extracting(item -> item.id()).contains(productId);
    }

    @Test
    void publicStoreNavigationRequiresApprovedMappingAndAnActiveGlobalLineage() {
        UUID sellerId = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Mapping target", 1, "ACTIVE", null);
        UUID approved = insertStoreCategoryWithMapping(
                null, "Approved store", 1, "ACTIVE", sellerId, globalCategory, "APPROVED");
        UUID pending = insertStoreCategoryWithMapping(
                null, "Pending store", 1, "ACTIVE", sellerId, globalCategory, "PENDING");
        UUID rejected = insertStoreCategoryWithMapping(
                null, "Rejected store", 1, "ACTIVE", sellerId, globalCategory, "REJECTED");

        assertThat(categoryNavigationService.getPublicCategories(
                CategoryScope.STORE, sellerId, null, PageRequest.of(0, 20)).getContent())
                .extracting(item -> item.id()).containsExactly(approved);
        assertThatThrownBy(() -> categoryNavigationService.getPublicCategoryDetail(
                CategoryScope.STORE, sellerId, pending)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> categoryNavigationService.getPublicCategoryDetail(
                CategoryScope.STORE, sellerId, rejected)).isInstanceOf(BusinessException.class);

        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", globalCategory);

        assertThat(categoryNavigationService.getPublicCategories(
                CategoryScope.STORE, sellerId, null, PageRequest.of(0, 20))).isEmpty();
        assertThatThrownBy(() -> categoryNavigationService.getPublicCategoryDetail(
                CategoryScope.STORE, sellerId, approved)).isInstanceOf(BusinessException.class);
    }

    @Test
    void publicPredicateFailsClosedForPendingRejectedForeignAndDirectGlobalMemberships() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        UUID globalCategory = insertCategory(null, "Global", 1, "ACTIVE", null);
        UUID pendingStore = insertStoreCategoryWithMapping(
                null, "Pending", 1, "ACTIVE", sellerA, globalCategory, "PENDING");
        UUID rejectedStore = insertStoreCategoryWithMapping(
                null, "Rejected", 1, "ACTIVE", sellerA, globalCategory, "REJECTED");
        UUID foreignStore = insertStoreCategoryWithMapping(
                null, "Foreign", 1, "ACTIVE", sellerB, globalCategory, "APPROVED");
        UUID pendingProduct = insertProductForSeller(globalCategory, sellerA, "Pending product",
                Instant.parse("2026-10-10T10:00:00Z"));
        UUID rejectedProduct = insertProductForSeller(globalCategory, sellerA, "Rejected product",
                Instant.parse("2026-10-10T10:00:00Z"));
        UUID foreignProduct = insertProductForSeller(globalCategory, sellerA, "Foreign product",
                Instant.parse("2026-10-10T10:00:00Z"));
        UUID legacyGlobalProduct = insertProductForSeller(globalCategory, sellerA, "Legacy global product",
                Instant.parse("2026-10-10T10:00:00Z"));
        addRawMembership(pendingProduct, pendingStore);
        addRawMembership(rejectedProduct, rejectedStore);
        addRawMembership(foreignProduct, foreignStore);
        addRawMembership(legacyGlobalProduct, globalCategory);

        assertThat(productRepository.findActivePublicProducts(CategoryHierarchyPolicy.maxDepth(), PageRequest.of(0, 20)))
                .isEmpty();
        assertThat(ids(listGlobalProducts(globalCategory, null, 0, 20))).isEmpty();
        assertThat(searchService.searchProducts(new SearchProductQuery(
                null, globalCategory, null, null, null, null, null, null, "newest", 1, 20)).data().items()).isEmpty();
        for (UUID productId : List.of(pendingProduct, rejectedProduct, foreignProduct, legacyGlobalProduct)) {
            assertThatThrownBy(() -> productService.getProductById(productId))
                    .isInstanceOf(BusinessException.class)
                    .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                            .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
        }
    }

    private UUID insertCategory(UUID parentId, String name, int level, String status, Instant deletedAt) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, deleted_at, scope)
                VALUES (?, ?, ?, ?, ?, ?, 'GLOBAL')
                """, id, parentId, name, level, status,
                deletedAt == null ? null : OffsetDateTime.ofInstant(deletedAt, ZoneOffset.UTC));
        return id;
    }

    private UUID insertStoreCategory(UUID parentId, String name, int level, String status, UUID sellerId) {
        return insertStoreCategoryWithMapping(parentId, name, level, status, sellerId,
                firstOrCreateGlobalRoot(), "APPROVED");
    }

    private UUID insertStoreCategoryWithMapping(
            UUID parentId,
            String name,
            int level,
            String status,
            UUID sellerId,
            UUID globalCategoryId,
            String mappingStatus
    ) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, scope, seller_id)
                VALUES (?, ?, ?, ?, ?, 'STORE', ?)
                """, id, parentId, name, level, status, sellerId);
        createStoreMapping(id, globalCategoryId, mappingStatus);
        return id;
    }

    private UUID insertProduct(UUID legacyCategoryId, String name, Instant createdAt) {
        UUID id = UUID.randomUUID();
        return insertProduct(id, legacyCategoryId, name, createdAt);
    }

    private UUID insertProduct(UUID id, UUID legacyCategoryId, String name, Instant createdAt) {
        return insertProductForSeller(id, legacyCategoryId, UUID.randomUUID(), name, createdAt);
    }

    private UUID insertProductForSeller(UUID legacyCategoryId, UUID sellerId, String name, Instant createdAt) {
        return insertProductForSeller(UUID.randomUUID(), legacyCategoryId, sellerId, name, createdAt);
    }

    private UUID insertProductForSeller(UUID id, UUID legacyCategoryId, UUID sellerId, String name, Instant createdAt) {
        return insertProductWithAttributes(legacyCategoryId, sellerId, name, "NEW", BigDecimal.TEN,
                ProductCurrencyPolicy.VND, createdAt, id);
    }

    private UUID insertProductWithoutVariants(UUID legacyCategoryId, UUID sellerId, String name, Instant createdAt) {
        return insertProductWithAttributes(legacyCategoryId, sellerId, name, "NEW", BigDecimal.TEN,
                ProductCurrencyPolicy.VND, createdAt, UUID.randomUUID(), false);
    }

    private UUID insertProductWithAttributes(
            UUID legacyCategoryId,
            UUID sellerId,
            String name,
            String condition,
            BigDecimal displayPrice,
            String currency,
            Instant createdAt
    ) {
        return insertProductWithAttributes(legacyCategoryId, sellerId, name, condition, displayPrice, currency,
                createdAt, UUID.randomUUID());
    }

    private UUID insertProductWithAttributes(
            UUID legacyCategoryId,
            UUID sellerId,
            String name,
            String condition,
            BigDecimal displayPrice,
            String currency,
            Instant createdAt,
            UUID id
    ) {
        return insertProductWithAttributes(legacyCategoryId, sellerId, name, condition, displayPrice, currency,
                createdAt, id, true);
    }

    private UUID insertProductWithAttributes(
            UUID legacyCategoryId,
            UUID sellerId,
            String name,
            String condition,
            BigDecimal displayPrice,
            String currency,
            Instant createdAt,
            UUID id,
            boolean createActiveVariant
    ) {
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products
                    (id, category_id, seller_id, name, condition, display_price, currency, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
                """, id, legacyCategoryId, sellerId, name, condition, displayPrice, currency,
                OffsetDateTime.ofInstant(createdAt, ZoneOffset.UTC));
        if (createActiveVariant) {
            insertVariant(id, "ACTIVE");
        }
        return id;
    }

    private Page<CategoryProductResponse> listGlobalProducts(
            UUID categoryId,
            CategoryProductFilter filter,
            int page,
            int size
    ) {
        return categoryNavigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, categoryId, filter, PageRequest.of(page, size));
    }

    private List<UUID> ids(Page<CategoryProductResponse> page) {
        return page.getContent().stream().map(CategoryProductResponse::id).toList();
    }

    private void addMembership(UUID productId, UUID categoryId) {
        String scope = jdbcTemplate.queryForObject(
                "SELECT scope FROM catalog_svc.categories WHERE id = ?", String.class, categoryId);
        if ("GLOBAL".equals(scope)) {
            UUID sellerId = jdbcTemplate.queryForObject(
                    "SELECT seller_id FROM catalog_svc.products WHERE id = ?", UUID.class, productId);
            categoryId = createApprovedStoreCategoryForGlobal(sellerId, categoryId);
        }
        addRawMembership(productId, categoryId);
    }

    private void addRawMembership(UUID productId, UUID categoryId) {
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, productId, categoryId);
    }

    private void insertVariant(UUID productId, String status) {
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_variants
                    (id, product_id, sku, variant_name, price, status)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), productId, "SKU-" + UUID.randomUUID(), "Fixture variant",
                BigDecimal.TEN, status);
    }

    private String explainDetailQuery(String sql, UUID productId) {
        NamedParameterJdbcTemplate namedJdbc = new NamedParameterJdbcTemplate(jdbcTemplate);
        return String.join(System.lineSeparator(), namedJdbc.query(
                "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) " + sql,
                Map.of("productId", productId, "maxDepth", CategoryHierarchyPolicy.maxDepth()),
                (resultSet, rowNum) -> resultSet.getString(1)
        ));
    }

    private double executionTimeMillis(String explainPlan) {
        String marker = "Execution Time: ";
        int start = explainPlan.lastIndexOf(marker);
        int end = explainPlan.indexOf(" ms", start);
        return Double.parseDouble(explainPlan.substring(start + marker.length(), end));
    }

    private UUID firstOrCreateGlobalRoot() {
        List<UUID> globalRoots = jdbcTemplate.query(
                """
                SELECT id FROM catalog_svc.categories
                WHERE scope = 'GLOBAL' AND parent_id IS NULL AND status = 'ACTIVE' AND deleted_at IS NULL
                ORDER BY id
                LIMIT 1
                """,
                (resultSet, rowNum) -> resultSet.getObject(1, UUID.class));
        return globalRoots.isEmpty()
                ? insertCategory(null, "Fixture mapping root " + UUID.randomUUID(), 1, "ACTIVE", null)
                : globalRoots.get(0);
    }

    private UUID createApprovedStoreCategoryForGlobal(UUID sellerId, UUID globalCategoryId) {
        UUID storeCategoryId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, name, level, status, scope, seller_id)
                VALUES (?, ?, 1, 'ACTIVE', 'STORE', ?)
                """, storeCategoryId, "Fixture mapped store " + UUID.randomUUID(), sellerId);
        approveStoreMapping(storeCategoryId, globalCategoryId);
        return storeCategoryId;
    }

    private void approveStoreMapping(UUID storeCategoryId, UUID globalCategoryId) {
        createStoreMapping(storeCategoryId, globalCategoryId, "APPROVED");
    }

    private void createStoreMapping(UUID storeCategoryId, UUID globalCategoryId, String status) {
        UUID reviewerId = UUID.randomUUID();
        if ("PENDING".equals(status)) {
            jdbcTemplate.update("""
                    INSERT INTO catalog_svc.store_category_global_mappings (
                        store_category_id, global_category_id, status, requested_by, requested_at
                    ) VALUES (?, ?, 'PENDING', ?, CURRENT_TIMESTAMP)
                    """, storeCategoryId, globalCategoryId, reviewerId);
            return;
        }
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.store_category_global_mappings (
                    store_category_id, global_category_id, status,
                    requested_by, requested_at, reviewed_by, reviewed_at, review_reason
                ) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 'fixture review')
                """, storeCategoryId, globalCategoryId, status, reviewerId, reviewerId);
    }

    private CategoryManagementActor admin() {
        return new CategoryManagementActor(UUID.randomUUID(), CatalogActorRole.ADMIN, "test-jwt");
    }
}

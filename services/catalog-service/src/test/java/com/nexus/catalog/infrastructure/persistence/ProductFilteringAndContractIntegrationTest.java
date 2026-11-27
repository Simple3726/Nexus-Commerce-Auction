package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.SearchService;
import com.nexus.catalog.application.service.SearchServiceImpl;
import com.nexus.catalog.domain.model.ProductCondition;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@DataJpaTest
@Import(SearchServiceImpl.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class ProductFilteringAndContractIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private SearchService searchService;

    private UUID sellerId;
    private UUID rootWatchGlobalId;
    private UUID leafMechanicalWatchGlobalId;
    private UUID electronicsGlobalId;
    private UUID storeWatchCatId;
    private UUID storeElectronicsCatId;

    private UUID seikoWatchId;
    private UUID casioWatchId;
    private UUID sonyHeadphoneId;
    private UUID draftWatchId;
    private UUID deletedWatchId;
    private UUID unrelatedToolKitId;

    @BeforeEach
    void setUpCatalogDataset() {
        jdbcTemplate.execute("""
                TRUNCATE TABLE catalog_svc.product_category_memberships,
                               catalog_svc.product_images,
                               catalog_svc.product_variants,
                               catalog_svc.product_attribute_values,
                               catalog_svc.store_category_global_mappings,
                               catalog_svc.products,
                               catalog_svc.category_attributes,
                               catalog_svc.categories
                RESTART IDENTITY CASCADE
                """);

        sellerId = UUID.randomUUID();
        rootWatchGlobalId = UUID.randomUUID();
        leafMechanicalWatchGlobalId = UUID.randomUUID();
        electronicsGlobalId = UUID.randomUUID();
        storeWatchCatId = UUID.randomUUID();
        storeElectronicsCatId = UUID.randomUUID();

        insertGlobalCategory(rootWatchGlobalId, null, "Đồng hồ", 1);
        insertGlobalCategory(leafMechanicalWatchGlobalId, rootWatchGlobalId, "Đồng hồ cơ", 2);
        insertGlobalCategory(electronicsGlobalId, null, "Điện tử", 1);

        insertStoreCategoryWithApprovedMapping(storeWatchCatId, sellerId, "Shop Đồng hồ", leafMechanicalWatchGlobalId);
        insertStoreCategoryWithApprovedMapping(storeElectronicsCatId, sellerId, "Shop Điện tử", electronicsGlobalId);

        seikoWatchId = insertProduct(
                "Đồng hồ Seiko 5 Automatic",
                "Đồng hồ cơ chính hãng Nhật Bản",
                new BigDecimal("3500000"),
                "LIKE_NEW",
                "ACTIVE",
                true,
                null,
                storeWatchCatId,
                Instant.now().minusSeconds(60)
        );
        // Multi-SKU variants on Seiko watch to verify COUNT(DISTINCT p.id) & deduplication
        insertVariant(seikoWatchId, "SEIKO-5-BLK", new BigDecimal("3500000"), 5);
        insertVariant(seikoWatchId, "SEIKO-5-SLV", new BigDecimal("3600000"), 3);

        casioWatchId = insertProduct(
                "Đồng hồ Casio G-Shock",
                "Đồng hồ thể thao chống nước",
                new BigDecimal("1800000"),
                "NEW",
                "ACTIVE",
                false,
                null,
                storeWatchCatId,
                Instant.now().minusSeconds(120)
        );
        insertVariant(casioWatchId, "CASIO-GS-01", new BigDecimal("1800000"), 10);

        sonyHeadphoneId = insertProduct(
                "Tai nghe Sony WH-1000XM5",
                "Tai nghe chống ồn cao cấp",
                new BigDecimal("7500000"),
                "NEW",
                "ACTIVE",
                false,
                null,
                storeElectronicsCatId,
                Instant.now().minusSeconds(180)
        );
        insertVariant(sonyHeadphoneId, "SONY-XM5-BLK", new BigDecimal("7500000"), 4);

        unrelatedToolKitId = insertProduct(
                "Bộ Đồ Nghề Sửa Chữa Đa Năng",
                "Dụng cụ sửa chữa gia đình",
                new BigDecimal("450000"),
                "NEW",
                "ACTIVE",
                false,
                null,
                storeElectronicsCatId,
                Instant.now().minusSeconds(240)
        );
        insertVariant(unrelatedToolKitId, "TOOL-KIT-01", new BigDecimal("450000"), 8);

        // Non-public items (must never appear in public filtered results)
        draftWatchId = insertProduct(
                "Đồng hồ Seiko Draft Hidden",
                "Draft product",
                new BigDecimal("3000000"),
                "NEW",
                "DRAFT",
                false,
                null,
                storeWatchCatId,
                Instant.now().minusSeconds(30)
        );
        deletedWatchId = insertProduct(
                "Đồng hồ Seiko Deleted",
                "Soft deleted product",
                new BigDecimal("3000000"),
                "NEW",
                "ACTIVE",
                false,
                Instant.now().minusSeconds(10),
                storeWatchCatId,
                Instant.now().minusSeconds(30)
        );
    }

    @Test
    void nonexistentQueryAndExtremeMinPriceReturnsEmptyPage() {
        ProductListEnvelope result = searchService.searchProducts(new SearchProductQuery(
                "xyznonexistent12345",
                null,
                new BigDecimal("999999999"),
                null,
                null,
                null,
                null,
                null,
                "newest",
                1,
                20
        ));

        assertThat(result.data().items()).isEmpty();
        assertThat(result.data().pagination().total()).isZero();
        assertThat(result.data().pagination().totalPages()).isZero();
    }

    @Test
    void individualAndCombinedFiltersEnforceExactSemanticsAndDedupMultiSkuProducts() {
        // Parent GLOBAL category includes descendant leaf GLOBAL category products
        ProductListEnvelope byParentCategory = searchService.searchProducts(new SearchProductQuery(
                null, rootWatchGlobalId, null, null, null, null, null, null, "price_asc", 1, 20
        ));
        assertThat(byParentCategory.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(casioWatchId, seikoWatchId);
        assertThat(byParentCategory.data().pagination().total()).isEqualTo(2L);

        // Combined filters: q + categoryId + minPrice + maxPrice + condition + isAuction + brand
        ProductListEnvelope combined = searchService.searchProducts(new SearchProductQuery(
                "dong ho",
                rootWatchGlobalId,
                new BigDecimal("2000000"),
                new BigDecimal("5000000"),
                ProductCondition.LIKE_NEW,
                true,
                "Seiko",
                null,
                "relevance",
                1,
                20
        ));
        assertThat(combined.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(seikoWatchId);
        assertThat(combined.data().items().get(0).variantCount()).isEqualTo(2);
        assertThat(combined.data().pagination().total()).isEqualTo(1L);

        // Pagination & count parity across 4 active public products
        ProductListEnvelope page1 = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, null, "price_desc", 1, 2
        ));
        ProductListEnvelope page2 = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, null, "price_desc", 2, 2
        ));
        assertThat(page1.data().pagination().total()).isEqualTo(4L);
        assertThat(page1.data().pagination().totalPages()).isEqualTo(2);
        assertThat(page1.data().items()).extracting(ProductCardResponse::id)
                .containsExactly(sonyHeadphoneId, seikoWatchId);
        assertThat(page2.data().items()).extracting(ProductCardResponse::id)
                .containsExactly(casioWatchId, unrelatedToolKitId);
    }

    @Test
    void sqlInjectionAndLikeWildcardsAreSafelyEscaped() {
        ProductListEnvelope wildcardPercent = searchService.searchProducts(new SearchProductQuery(
                "%", null, null, null, null, null, null, null, "newest", 1, 20
        ));
        assertThat(wildcardPercent.data().items()).isEmpty();

        ProductListEnvelope wildcardUnderscoreBrand = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, "_", null, "newest", 1, 20
        ));
        assertThat(wildcardUnderscoreBrand.data().items()).isEmpty();

        ProductListEnvelope sqlInjection = searchService.searchProducts(new SearchProductQuery(
                "' OR 1=1 --", null, null, null, null, null, null, null, "newest", 1, 20
        ));
        assertThat(sqlInjection.data().items()).isEmpty();
    }

    @Test
    void searchRelevanceAndAutocompleteExcludeFalsePositivesAndRankAccurately() {
        // Short query "dong" must match Đồng hồ watches and NOT "Bộ Đồ Nghề Sửa Chữa Đa Năng"
        ProductListEnvelope dongResults = searchService.searchProducts(new SearchProductQuery(
                "dong", null, null, null, null, null, null, null, "relevance", 1, 20
        ));
        assertThat(dongResults.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactlyInAnyOrder(seikoWatchId, casioWatchId)
                .doesNotContain(unrelatedToolKitId, draftWatchId, deletedWatchId);

        // Autocomplete for "Đồng hồ" returns only matching watches, never unrelated items
        AutocompleteResponse autocomplete = searchService.autocomplete("Đồng hồ");
        assertThat(autocomplete.keywords())
                .containsExactlyInAnyOrder("Đồng hồ Casio G-Shock", "Đồng hồ Seiko 5 Automatic");
        assertThat(autocomplete.products())
                .extracting(AutocompleteResponse.AutocompleteProductResponse::id)
                .containsExactlyInAnyOrder(seikoWatchId, casioWatchId);
    }

    @Test
    void sellerIdFilterIsolatesStorefrontProductsAndCombinesWithOtherFilters() {
        UUID sellerBId = UUID.randomUUID();
        UUID sellerBWatchCatId = UUID.randomUUID();
        insertStoreCategoryWithApprovedMapping(sellerBWatchCatId, sellerBId, "Shop B Đồng hồ", leafMechanicalWatchGlobalId);
        UUID sellerBWatchId = insertProductForSeller(
                sellerBId,
                "Đồng hồ Citizen Eco-Drive",
                "Đồng hồ năng lượng ánh sáng",
                new BigDecimal("4200000"),
                "NEW",
                "ACTIVE",
                false,
                null,
                sellerBWatchCatId,
                Instant.now().minusSeconds(45)
        );
        insertVariant(sellerBWatchId, "CITIZEN-ECO-01", new BigDecimal("4200000"), 6);

        ProductListEnvelope sellerBOnly = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, sellerBId, "newest", 1, 20
        ));
        assertThat(sellerBOnly.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(sellerBWatchId);
        assertThat(sellerBOnly.data().pagination().total()).isEqualTo(1L);

        ProductListEnvelope sellerAOnly = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, sellerId, "price_desc", 1, 20
        ));
        assertThat(sellerAOnly.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(sonyHeadphoneId, seikoWatchId, casioWatchId, unrelatedToolKitId)
                .doesNotContain(sellerBWatchId, draftWatchId, deletedWatchId);
        assertThat(sellerAOnly.data().pagination().total()).isEqualTo(4L);

        ProductListEnvelope sellerAWithCategoryAndMinPrice = searchService.searchProducts(new SearchProductQuery(
                null, rootWatchGlobalId, new BigDecimal("2000000"), null, null, null, null, sellerId, "price_asc", 1, 20
        ));
        assertThat(sellerAWithCategoryAndMinPrice.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(seikoWatchId);
        assertThat(sellerAWithCategoryAndMinPrice.data().pagination().total()).isEqualTo(1L);

        // sellerId + q isolation
        ProductListEnvelope sellerBWithQ = searchService.searchProducts(new SearchProductQuery(
                "dong ho", null, null, null, null, null, null, sellerBId, "relevance", 1, 20
        ));
        assertThat(sellerBWithQ.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactly(sellerBWatchId);
        assertThat(sellerBWithQ.data().pagination().total()).isEqualTo(1L);
    }

    @Test
    void nativeSqlParameterBindingsHandleAllQueryVariantsSortsFuzzyAndAutocomplete() {
        UUID macbookId = insertProduct(
                "MacBook Pro 16 M3",
                "Laptop Apple MacBook Pro chinh hang",
                new BigDecimal("45000000"),
                "NEW",
                "ACTIVE",
                false,
                null,
                storeElectronicsCatId,
                Instant.now().minusSeconds(15)
        );
        insertVariant(macbookId, "MBP-16-M3", new BigDecimal("45000000"), 2);

        // Single-character q with limit=1 (forces BOTH dataSql and countSql without unused :q binding error)
        for (String sort : List.of("newest", "relevance", "price_asc", "price_desc")) {
            ProductListEnvelope singleChar = searchService.searchProducts(new SearchProductQuery(
                    "d", null, null, null, null, null, null, null, sort, 1, 1
            ));
            assertThat(singleChar.data().pagination().total()).isGreaterThanOrEqualTo(2L);
        }

        // Punctuation-only q on newest, relevance, and autocomplete (no SQL or binding exception)
        assertThat(searchService.searchProducts(new SearchProductQuery(
                "!!!", null, null, null, null, null, null, null, "newest", 1, 20
        )).data().items()).isEmpty();
        assertThat(searchService.searchProducts(new SearchProductQuery(
                "!!!", null, null, null, null, null, null, null, "relevance", 1, 20
        )).data().items()).isEmpty();
        assertThat(searchService.autocomplete("!!!").keywords()).isEmpty();

        // Unicode NFD equivalence with NFC
        String nfdWatch = java.text.Normalizer.normalize("Đồng hồ", java.text.Normalizer.Form.NFD);
        ProductListEnvelope nfdResults = searchService.searchProducts(new SearchProductQuery(
                nfdWatch, null, null, null, null, null, null, null, "relevance", 1, 20
        ));
        assertThat(nfdResults.data().items())
                .extracting(ProductCardResponse::id)
                .containsExactlyInAnyOrder(seikoWatchId, casioWatchId);

        // Controlled fuzzy typo tolerance ("dong hoo" and "macbok")
        ProductListEnvelope fuzzyWatch = searchService.searchProducts(new SearchProductQuery(
                "dong hoo", null, null, null, null, null, null, null, "relevance", 1, 20
        ));
        assertThat(fuzzyWatch.data().items())
                .extracting(ProductCardResponse::id)
                .contains(seikoWatchId, casioWatchId);

        ProductListEnvelope fuzzyMacbook = searchService.searchProducts(new SearchProductQuery(
                "macbok", null, null, null, null, null, null, null, "relevance", 1, 20
        ));
        assertThat(fuzzyMacbook.data().items())
                .extracting(ProductCardResponse::id)
                .contains(macbookId);

        // Brand containing wildcard characters (literal matching, no wildcard leak)
        ProductListEnvelope brandWildcard = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, "100%_Real", null, "newest", 1, 20
        ));
        assertThat(brandWildcard.data().items()).isEmpty();

        // Autocomplete query over 200 characters (truncated cleanly without throwing INVALID_REQUEST)
        String over200 = "z".repeat(250);
        AutocompleteResponse longAuto = searchService.autocomplete(over200);
        assertThat(longAuto.keywords()).isEmpty();
        assertThat(longAuto.products()).isEmpty();
    }

    private void insertGlobalCategory(UUID id, UUID parentId, String name, int level) {
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories
                    (id, parent_id, name, level, scope, seller_id, status)
                VALUES (?, ?, ?, ?, 'GLOBAL', NULL, 'ACTIVE')
                """, id, parentId, name, level);
    }

    private void insertStoreCategoryWithApprovedMapping(
            UUID storeCategoryId,
            UUID ownerSellerId,
            String name,
            UUID globalCategoryId
    ) {
        UUID reviewerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories
                    (id, parent_id, name, level, scope, seller_id, status)
                VALUES (?, NULL, ?, 1, 'STORE', ?, 'ACTIVE')
                """, storeCategoryId, name, ownerSellerId);

        jdbcTemplate.update("""
                INSERT INTO catalog_svc.store_category_global_mappings
                    (store_category_id, global_category_id, status, requested_by, requested_at, reviewed_by, reviewed_at, review_reason)
                VALUES (?, ?, 'APPROVED', ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 'approved for test')
                """, storeCategoryId, globalCategoryId, reviewerId, reviewerId);
    }

    private UUID insertProduct(
            String name,
            String description,
            BigDecimal displayPrice,
            String condition,
            String status,
            boolean isAuctionEnabled,
            Instant deletedAt,
            UUID storeCategoryId,
            Instant createdAt
    ) {
        return insertProductForSeller(
                sellerId,
                name,
                description,
                displayPrice,
                condition,
                status,
                isAuctionEnabled,
                deletedAt,
                storeCategoryId,
                createdAt
        );
    }

    private UUID insertProductForSeller(
            UUID ownerSellerId,
            String name,
            String description,
            BigDecimal displayPrice,
            String condition,
            String status,
            boolean isAuctionEnabled,
            Instant deletedAt,
            UUID storeCategoryId,
            Instant createdAt
    ) {
        UUID productId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products
                    (id, seller_id, category_id, name, description, display_price, currency, condition,
                     status, is_auction_enabled, created_at, updated_at, deleted_at)
                VALUES (?, ?, ?, ?, ?, ?, 'VND', ?, ?, ?, ?, ?, ?)
                """,
                productId,
                ownerSellerId,
                storeCategoryId,
                name,
                description,
                displayPrice,
                condition,
                status,
                isAuctionEnabled,
                Timestamp.from(createdAt),
                Timestamp.from(createdAt),
                deletedAt != null ? Timestamp.from(deletedAt) : null
        );
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships
                    (product_id, category_id)
                VALUES (?, ?)
                """, productId, storeCategoryId);
        return productId;
    }

    private void insertVariant(UUID productId, String sku, BigDecimal price, int stock) {
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_variants
                    (id, product_id, sku, variant_name, price, stock_quantity, status)
                VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
                """, UUID.randomUUID(), productId, sku, "Variant " + sku, price, stock);
    }
}

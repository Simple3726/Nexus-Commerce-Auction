package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.SearchServiceImpl;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class SearchRelevanceAndAutocompleteIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductVariantJpaRepository variantRepository;

    @Autowired
    private ProductImageJpaRepository imageRepository;

    private SearchServiceImpl searchService;
    private UUID sellerId;
    private UUID watchGlobalCat;
    private UUID techGlobalCat;
    private UUID watchStoreCat;
    private UUID techStoreCat;

    @BeforeEach
    void setUpDataset() {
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

        searchService = new SearchServiceImpl(productRepository, variantRepository, imageRepository);
        sellerId = UUID.randomUUID();
        watchGlobalCat = insertGlobalCategory("Đồng hồ");
        techGlobalCat = insertGlobalCategory("Công nghệ & Đời sống");
        watchStoreCat = insertApprovedStoreCategory("Shop Đồng Hồ", sellerId, watchGlobalCat);
        techStoreCat = insertApprovedStoreCategory("Shop Tổng Hợp", sellerId, techGlobalCat);

        Instant baseTime = Instant.parse("2026-11-01T10:00:00Z");

        // Relevant watch products
        insertPublicProduct("Đồng hồ Casio G-Shock", "Đồng hồ thể thao chống nước", new BigDecimal("3500000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(10), "CASIO-GSHOCK-01");
        insertPublicProduct("Đồng hồ Rolex Submariner", "Đồng hồ cơ cao cấp Thụy Sĩ", new BigDecimal("18000000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", true, baseTime.plusSeconds(20), "ROLEX-SUB-41");
        insertPublicProduct("Đồng hồ Seiko 5", "Đồng hồ cơ tự động Nhật Bản", new BigDecimal("4500000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(30), "SEIKO-5-AUTO");
        insertPublicProduct("Đồng hồ thông minh Apple Watch", "Smartwatch GPS", new BigDecimal("9500000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(40), "APPLE-WATCH-9");
        insertPublicProduct("Đồng hồ Citizen Eco-Drive", "Năng lượng ánh sáng", new BigDecimal("6200000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(50), "CITIZEN-ECO-01");
        insertPublicProduct("Bộ sưu tập Đồng hồ cổ điển Limited", "Phiên bản giới hạn", new BigDecimal("12000000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(55), "VINTAGE-WATCH-01");

        // Irrelevant products (cheaper/newer to catch bad eligibility + sorting bugs!)
        insertPublicProduct("Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen", "Laptop cao cấp", new BigDecimal("1500000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(100), "MACBOOK-M3-14");
        insertPublicProduct("Biệt Thự Đơn Lập", "Bất động sản nghỉ dưỡng", new BigDecimal("1200000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(110), "VILLA-01");
        insertPublicProduct("Bộ ấm chén Hoàng Cung", "Gốm sứ Bát Tràng", new BigDecimal("1100000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(120), "TEASET-HC-01");
        insertPublicProduct("Điện thoại di động Samsung", "Smartphone màn hình AMOLED", new BigDecimal("1300000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(130), "SAMSUNG-S24");
        insertPublicProduct("Tai nghe không dây", "Bluetooth 5.3 chống ồn", new BigDecimal("1400000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(140), "EARBUD-BT-01");
        insertPublicProduct("Laptop văn phòng", "Máy tính xách tay mỏng nhẹ", new BigDecimal("1600000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(150), "LAPTOP-OFF-01");

        // Other legitimate products
        insertPublicProduct("Đồng phục", "Áo sơ mi công sở", new BigDecimal("1500000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(160), "UNIFORM-01");
        insertPublicProduct("Đồng xu sưu tầm", "Tiền cổ hiếm", new BigDecimal("2000000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(170), "COIN-01");
        insertPublicProduct("Điện thoại iPhone", "Apple iPhone 15 Pro", new BigDecimal("19000000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(180), "IPHONE-15P");
        insertPublicProduct("Máy ảnh Canon", "DSLR Full Frame", new BigDecimal("15000000"),
                techStoreCat, techGlobalCat, "ACTIVE", false, baseTime.plusSeconds(190), "CANON-R6");

        // Hidden / Draft / Deleted products that MUST NEVER appear
        insertPublicProduct("Đồng hồ Draft Secret", "Draft", new BigDecimal("2000000"),
                watchStoreCat, watchGlobalCat, "DRAFT", false, baseTime.plusSeconds(200), "DRAFT-01");
        UUID hiddenId = insertPublicProduct("Đồng hồ Hidden Secret", "Hidden", new BigDecimal("2000000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(201), "HIDDEN-01");
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_hide_states (product_id, is_hidden, hidden_by, hidden_at, hide_reason)
                VALUES (?, true, ?, now(), 'moderation test')
                """, hiddenId, UUID.randomUUID());
        UUID deletedId = insertPublicProduct("Đồng hồ Deleted Secret", "Deleted", new BigDecimal("2000000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, baseTime.plusSeconds(202), "DEL-01");
        jdbcTemplate.update("UPDATE catalog_svc.products SET deleted_at = now() WHERE id = ?", deletedId);
    }

    // Group A (A01-A12): Search Relevance
    @Test
    void groupA_searchDongHoReturnsWatchesAndRejectsIrrelevantFuzzyMatches() {
        List<String> namesAccented = searchNames("Đồng hồ", null, null, null, "relevance");
        List<String> namesUnaccented = searchNames("dong ho", null, null, null, "relevance");
        List<String> namesUpper = searchNames("DONG HO", null, null, null, "relevance");

        assertThat(namesAccented).containsExactlyInAnyOrder(
                "Đồng hồ Casio G-Shock",
                "Đồng hồ Rolex Submariner",
                "Đồng hồ Seiko 5",
                "Đồng hồ thông minh Apple Watch",
                "Đồng hồ Citizen Eco-Drive",
                "Bộ sưu tập Đồng hồ cổ điển Limited"
        );
        assertThat(namesUnaccented).containsExactlyInAnyOrderElementsOf(namesAccented);
        assertThat(namesUpper).containsExactlyInAnyOrderElementsOf(namesAccented);

        // A04-A08: Irrelevant items rejected
        assertThat(namesAccented).doesNotContain(
                "Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen",
                "Biệt Thự Đơn Lập",
                "Bộ ấm chén Hoàng Cung",
                "Điện thoại di động Samsung",
                "Tai nghe không dây",
                "Đồng phục",
                "Đồng xu sưu tầm"
        );

        // A09: Match inside longer name remains eligible
        assertThat(namesAccented).contains("Bộ sưu tập Đồng hồ cổ điển Limited");

        // A10: Multi-token query cannot match solely through one unrelated word
        assertThat(searchNames("khong day", null, null, null, "relevance"))
                .containsExactly("Tai nghe không dây");

        // A11: Supported genuine spelling mistakes remain searchable
        assertThat(searchNames("dong hoo", null, null, null, "relevance"))
                .contains("Đồng hồ Casio G-Shock", "Đồng hồ Rolex Submariner", "Đồng hồ Seiko 5")
                .doesNotContain("Điện thoại di động Samsung", "Đồng phục");
        assertThat(searchNames("seikoo", null, null, null, "relevance"))
                .contains("Đồng hồ Seiko 5");
        assertThat(searchNames("macbok", null, null, null, "relevance"))
                .contains("Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen");

        // A12: Random unrelated query returns empty
        assertThat(searchNames("zzzzqwx12345", null, null, null, "relevance")).isEmpty();
    }

    // Group B (B01-B10): Autocomplete
    @Test
    void groupB_autocompletePrioritizesLexicalMatchesAndExcludesIrrelevantFuzzyResults() {
        AutocompleteResponse res1 = searchService.autocomplete("dong");
        AutocompleteResponse res2 = searchService.autocomplete("dong");

        // B07: Deterministic ordering across repeated requests
        assertThat(res1.keywords()).isEqualTo(res2.keywords());
        // B05: Max 5 keyword suggestions
        assertThat(res1.keywords()).hasSize(5);
        // B01, B02, B04: Starts-with lexical matches (Đồng ...) rank first; irrelevant MacBook/Biệt Thự/Hoàng Cung excluded
        assertThat(res1.keywords()).allSatisfy(kw -> assertThat(kw).startsWith("Đồng"));
        assertThat(res1.keywords()).doesNotContain(
                "Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen",
                "Biệt Thự Đơn Lập",
                "Bộ ấm chén Hoàng Cung",
                "Tai nghe không dây",
                "Laptop văn phòng",
                "Đồng hồ Draft Secret",
                "Đồng hồ Hidden Secret",
                "Đồng hồ Deleted Secret"
        );
        assertThat(res1.products()).isNotEmpty();
        assertThat(res1.products()).extracting(AutocompleteResponse.AutocompleteProductResponse::name)
                .doesNotContain(
                        "Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen",
                        "Biệt Thự Đơn Lập",
                        "Bộ ấm chén Hoàng Cung"
                );

        // B03: Word-prefix matches
        AutocompleteResponse prefixRes = searchService.autocomplete("dong h");
        assertThat(prefixRes.keywords()).isNotEmpty()
                .allSatisfy(kw -> assertThat(kw.toLowerCase()).contains("đồng hồ"));

        // B06: Duplicate product names deduplicated
        insertPublicProduct("Đồng hồ Casio G-Shock", "Duplicate name listing", new BigDecimal("3600000"),
                watchStoreCat, watchGlobalCat, "ACTIVE", false, Instant.parse("2026-11-02T10:00:00Z"), "CASIO-GSHOCK-02");
        AutocompleteResponse dupRes = searchService.autocomplete("casio");
        assertThat(dupRes.keywords()).containsExactly("Đồng hồ Casio G-Shock");

        // B08: Blank & whitespace input returns empty
        assertThat(searchService.autocomplete("   ").keywords()).isEmpty();
        assertThat(searchService.autocomplete("").products()).isEmpty();

        // B09: Very short input stays safe and lexical-only
        AutocompleteResponse shortRes = searchService.autocomplete("c");
        assertThat(shortRes.keywords()).doesNotContain("Biệt Thự Đơn Lập");
    }

    // Group C (C01-C10): Filtering, Sorting, Pagination & Count Consistency
    @Test
    void groupC_priceRangeSortingCategoryFilterAndPaginationCountStayConsistent() {
        // C01, C02, C08, C09: minPrice=1M, maxPrice=20M, sort=price_asc
        ProductListEnvelope page1 = searchService.searchProducts(new SearchProductQuery(
                "Đồng hồ", null, new BigDecimal("1000000"), new BigDecimal("20000000"),
                null, null, null, null, "price_asc", 1, 3
        ));
        ProductListEnvelope page2 = searchService.searchProducts(new SearchProductQuery(
                "Đồng hồ", null, new BigDecimal("1000000"), new BigDecimal("20000000"),
                null, null, null, null, "price_asc", 2, 3
        ));

        assertThat(page1.data().pagination().total()).isEqualTo(6L);
        assertThat(page2.data().pagination().total()).isEqualTo(6L);
        assertThat(page1.data().items()).extracting(ProductCardResponse::name).containsExactly(
                "Đồng hồ Casio G-Shock",
                "Đồng hồ Seiko 5",
                "Đồng hồ Citizen Eco-Drive"
        );
        assertThat(page2.data().items()).extracting(ProductCardResponse::name).containsExactly(
                "Đồng hồ thông minh Apple Watch",
                "Bộ sưu tập Đồng hồ cổ điển Limited",
                "Đồng hồ Rolex Submariner"
        );

        // C03: price_desc
        List<String> descNames = searchNames("Đồng hồ", null, new BigDecimal("1000000"), new BigDecimal("20000000"), "price_desc");
        assertThat(descNames.get(0)).isEqualTo("Đồng hồ Rolex Submariner");
        assertThat(descNames.get(descNames.size() - 1)).isEqualTo("Đồng hồ Casio G-Shock");

        // C04: newest
        List<String> newestNames = searchNames("Đồng hồ", null, null, null, "newest");
        assertThat(newestNames.get(0)).isEqualTo("Bộ sưu tập Đồng hồ cổ điển Limited");

        // C06: category filter
        List<String> filteredByTech = searchNames("Đồng hồ", techGlobalCat, null, null, "newest");
        assertThat(filteredByTech).isEmpty();
        List<String> filteredByWatch = searchNames("Đồng hồ", watchGlobalCat, null, null, "newest");
        assertThat(filteredByWatch).hasSize(6);
    }

    // Group D & E (D01-D10, E01-E05): Vietnamese, Unicode, Punctuation, Wildcards & Injection Safety
    @Test
    void groupDE_vietnameseNormalizationPunctuationWildcardsAndInjectionAreSafe() {
        // D01-D05: Vietnamese + NFD Unicode equivalence
        String nfdDongHo = Normalizer.normalize("Đồng hồ", Normalizer.Form.NFD);
        assertThat(searchNames(nfdDongHo, null, null, null, "relevance"))
                .containsExactlyInAnyOrderElementsOf(searchNames("dong ho", null, null, null, "relevance"));
        assertThat(searchNames("Điện thoại", null, null, null, "relevance"))
                .containsExactlyInAnyOrderElementsOf(searchNames("dien thoai", null, null, null, "relevance"));
        assertThat(searchNames("Không dây", null, null, null, "relevance"))
                .containsExactlyInAnyOrderElementsOf(searchNames("khong day", null, null, null, "relevance"));

        // D06-D09: Repeated whitespace, hyphens, brands, Đồng phục / Đồng xu
        assertThat(searchNames("  Đồng    hồ  ", null, null, null, "relevance")).hasSize(6);
        assertThat(searchNames("G-Shock", null, null, null, "relevance")).containsExactly("Đồng hồ Casio G-Shock");
        assertThat(searchNames("Eco-Drive", null, null, null, "relevance")).containsExactly("Đồng hồ Citizen Eco-Drive");
        assertThat(searchNames("Rolex", null, null, null, "relevance")).containsExactly("Đồng hồ Rolex Submariner");
        assertThat(searchNames("iPhone", null, null, null, "relevance")).containsExactly("Điện thoại iPhone");
        assertThat(searchNames("MacBook", null, null, null, "relevance"))
                .containsExactly("Apple MacBook Pro 14 M3 Pro 18GB/512GB Không Gian Đen");
        assertThat(searchNames("Đồng phục", null, null, null, "relevance")).containsExactly("Đồng phục");
        assertThat(searchNames("Đồng xu", null, null, null, "relevance")).containsExactly("Đồng xu sưu tầm");

        // D10, E01, E02: Wildcard, regex metacharacters, and SQL injection payloads must not match arbitrarily or fail
        assertThat(searchNames("%", null, null, null, "relevance")).isEmpty();
        assertThat(searchNames("___", null, null, null, "relevance")).isEmpty();
        assertThat(searchNames(".*(foo)[bar]+?", null, null, null, "relevance")).isEmpty();
        assertThat(searchNames("' OR 1=1 --", null, null, null, "relevance")).isEmpty();
        assertThat(searchService.autocomplete("%").keywords()).isEmpty();
        assertThat(searchService.autocomplete("' OR 1=1 --").keywords()).isEmpty();
    }

    @Test
    void groupF_storefrontSellerIdFilterIsolatesSellersAndMatchesPaginationTotal() {
        UUID sellerB = UUID.randomUUID();
        UUID sellerBWatchStoreCat = insertApprovedStoreCategory("Seller B Watches", sellerB, watchGlobalCat);
        UUID sellerBProductId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (
                    id, category_id, seller_id, name, description, condition, display_price, currency,
                    is_auction_enabled, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 'NEW', ?, 'VND', FALSE, 'ACTIVE', NOW(), NOW())
                """, sellerBProductId, sellerBWatchStoreCat, sellerB, "Đồng hồ Omega Seamaster Seller B",
                "Đồng hồ cơ Seller B", new BigDecimal("12000000"));
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, sellerBProductId, sellerBWatchStoreCat);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_variants (id, product_id, sku, variant_name, price, status)
                VALUES (?, ?, 'OMEGA-SB-01', 'Default', ?, 'ACTIVE')
                """, UUID.randomUUID(), sellerBProductId, new BigDecimal("12000000"));

        // Seller A search for "Đồng hồ" returns ONLY Seller A's 6 watches (excludes Seller B)
        ProductListEnvelope sellerAResult = searchService.searchProducts(new SearchProductQuery(
                "Đồng hồ", null, null, null, null, null, null, sellerId, "relevance", 1, 20
        ));
        assertThat(sellerAResult.data().pagination().total()).isEqualTo(6L);
        assertThat(sellerAResult.data().items())
                .extracting(ProductCardResponse::sellerId)
                .containsOnly(sellerId);

        // Seller B storefront search returns ONLY Seller B's 1 watch with exact total=1
        ProductListEnvelope sellerBResult = searchService.searchProducts(new SearchProductQuery(
                null, null, null, null, null, null, null, sellerB, "newest", 1, 20
        ));
        assertThat(sellerBResult.data().pagination().total()).isEqualTo(1L);
        assertThat(sellerBResult.data().items())
                .extracting(ProductCardResponse::name)
                .containsExactly("Đồng hồ Omega Seamaster Seller B");
    }

    private List<String> searchNames(String q, UUID categoryId, BigDecimal minPrice, BigDecimal maxPrice, String sort) {
        ProductListEnvelope env = searchService.searchProducts(new SearchProductQuery(
                q, categoryId, minPrice, maxPrice, null, null, null, null, sort, 1, 20
        ));
        return env.data().items().stream().map(ProductCardResponse::name).toList();
    }

    private UUID insertGlobalCategory(String name) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, deleted_at, scope)
                VALUES (?, NULL, ?, 1, 'ACTIVE', NULL, 'GLOBAL')
                """, id, name);
        return id;
    }

    private UUID insertApprovedStoreCategory(String name, UUID ownerSellerId, UUID globalTargetId) {
        UUID storeCatId = UUID.randomUUID();
        UUID reviewerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.categories (id, parent_id, name, level, status, deleted_at, scope, seller_id)
                VALUES (?, NULL, ?, 1, 'ACTIVE', NULL, 'STORE', ?)
                """, storeCatId, name, ownerSellerId);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.store_category_global_mappings (
                    store_category_id, global_category_id, status,
                    requested_by, requested_at, reviewed_by, reviewed_at, review_reason
                ) VALUES (?, ?, 'APPROVED', ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 'test fixture')
                """, storeCatId, globalTargetId, ownerSellerId, reviewerId);
        return storeCatId;
    }

    private UUID insertPublicProduct(
            String name,
            String description,
            BigDecimal price,
            UUID storeCatId,
            UUID globalCatId,
            String status,
            boolean isAuction,
            Instant createdAt,
            String sku
    ) {
        UUID productId = UUID.randomUUID();
        OffsetDateTime ts = OffsetDateTime.ofInstant(createdAt, ZoneOffset.UTC);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (
                    id, category_id, seller_id, name, description, condition,
                    display_price, currency, is_auction_enabled, status, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, 'NEW', ?, ?, ?, ?, ?, ?)
                """, productId, globalCatId, sellerId, name, description, price,
                ProductCurrencyPolicy.VND, isAuction, status, ts, ts);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id, created_at)
                VALUES (?, ?, ?)
                """, productId, storeCatId, ts);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_variants (
                    id, product_id, sku, variant_name, price, stock_quantity, status, created_at, updated_at
                )
                VALUES (?, ?, ?, 'Default', ?, 10, 'ACTIVE', ?, ?)
                """, UUID.randomUUID(), productId, sku, price, ts, ts);
        return productId;
    }
}

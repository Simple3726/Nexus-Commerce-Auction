package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.application.service.ProductServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@Import({
        CategoryManagementServiceImpl.class,
        PostgresCategoryHierarchyLockManager.class,
        ProductServiceImpl.class,
        CatalogOutboxPublisher.class,
        CategoryOutboxIntegrationTest.TestJacksonConfig.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CategoryOutboxIntegrationTest {

    @TestConfiguration
    static class TestJacksonConfig {
        @Bean
        public ObjectMapper testObjectMapper() {
            ObjectMapper mapper = new ObjectMapper();
            mapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());
            mapper.disable(com.fasterxml.jackson.databind.SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
            return mapper;
        }
    }

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> postgres.getJdbcUrl() + "&currentSchema=catalog_svc");
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
    }

    @Autowired
    private CategoryManagementService categoryManagementService;

    @Autowired
    private ProductService productService;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private CatalogOutboxPublisher outboxPublisher;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.products RESTART IDENTITY CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories RESTART IDENTITY CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");
    }

    private CategoryManagementActor adminActor() {
        return new CategoryManagementActor(
                UUID.fromString("00000000-0000-0000-0000-000000000099"),
                CatalogActorRole.ADMIN,
                "admin-token"
        );
    }

    // 1. F28 tạo một row aggregate_type=CATEGORY
    @Test
    void f28_createGlobalCategory_persistsOutboxRowWithCategoryAggregateType() throws Exception {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Electronics", null)
        );

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, event_type, aggregate_type, aggregate_id, payload::text, created_at, published_at " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                created.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("CATEGORY");
        assertThat(row.get("event_type")).isEqualTo("catalog.category_created.v1");
        assertThat(row.get("aggregate_id")).isEqualTo(created.id());
        assertThat(row.get("published_at")).isNull();

        JsonNode payload = objectMapper.readTree((String) row.get("payload"));
        assertThat(payload.get("categoryId").asText()).isEqualTo(created.id().toString());
        assertThat(payload.get("name").asText()).isEqualTo("Electronics");
        assertThat(payload.get("parentId").isNull()).isTrue();
        assertThat(payload.get("level").asInt()).isEqualTo(1);
        assertThat(payload.get("scope").asText()).isEqualTo("GLOBAL");
        assertThat(payload.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(payload.get("createdBy").asText()).isEqualTo(adminActor().userId().toString());
    }

    // 2. F29 đổi tên tạo CategoryUpdated với JSONB đúng
    @Test
    void f29_updateCategoryNameOnly_persistsCategoryUpdatedWithCorrectJsonb() throws Exception {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Old Name", null)
        );
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.updateCategory(
                adminActor(),
                new UpdateCategoryCommand(created.id(), "New Name", true)
        );

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                created.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("CATEGORY");
        assertThat(row.get("event_type")).isEqualTo("catalog.category_updated.v1");

        JsonNode payload = objectMapper.readTree((String) row.get("payload"));
        assertThat(payload.get("categoryId").asText()).isEqualTo(created.id().toString());
        assertThat(payload.get("name").asText()).isEqualTo("New Name");
        assertThat(payload.get("scope").asText()).isEqualTo("GLOBAL");
        assertThat(payload.get("oldParentId").isNull()).isTrue();
        assertThat(payload.get("newParentId").isNull()).isTrue();
        assertThat(payload.get("oldLevel").asInt()).isEqualTo(1);
        assertThat(payload.get("newLevel").asInt()).isEqualTo(1);
        assertThat(payload.get("isMoved").asBoolean()).isFalse();
        assertThat(payload.get("affectedSubtree").isEmpty()).isTrue();
    }

    // 4. F30 Soft Delete tạo CategoryDeleted
    @Test
    void f30_softDeleteCategory_persistsCategoryDeletedOutboxRow() throws Exception {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("To Delete", null)
        );
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.deleteCategory(adminActor(), created.id());

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                created.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("CATEGORY");
        assertThat(row.get("event_type")).isEqualTo("catalog.category_deleted.v1");

        JsonNode payload = objectMapper.readTree((String) row.get("payload"));
        assertThat(payload.get("categoryId").asText()).isEqualTo(created.id().toString());
        assertThat(payload.get("name").asText()).isEqualTo("To Delete");
        assertThat(payload.get("scope").asText()).isEqualTo("GLOBAL");
        assertThat(payload.get("status").asText()).isEqualTo("INACTIVE");
        assertThat(payload.get("deletedAt").asText()).isNotBlank();
        assertThat(payload.get("deletedBy").asText()).isEqualTo(adminActor().userId().toString());
    }

    // 5. Rollback không để lại event
    @Test
    void transactionRollback_leavesNoOutboxEvent() {
        TransactionTemplate txTemplate = new TransactionTemplate(transactionManager);
        UUID catId = UUID.randomUUID();

        assertThatThrownBy(() -> txTemplate.execute(status -> {
            categoryRepository.save(CategoryJpaEntity.builder()
                    .id(catId)
                    .name("Will Rollback")
                    .level(1)
                    .scope(CategoryScope.GLOBAL)
                    .status("ACTIVE")
                    .build());

            outboxPublisher.publish(
                    "CATEGORY",
                    "catalog.category_created.v1",
                    catId,
                    Map.of("name", "Will Rollback")
            );

            throw new RuntimeException("Simulated Failure to Trigger Rollback");
        })).isInstanceOf(RuntimeException.class);

        // Assert neither category nor outbox event exists in database
        assertThat(categoryRepository.findById(catId)).isEmpty();
        Integer eventCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                Integer.class,
                catId
        );
        assertThat(eventCount).isEqualTo(0);
    }

    // 6. Outbox INSERT lỗi khiến Category mutation rollback
    @Test
    void outboxInsertFailure_rollsBackCategoryMutation() {
        TransactionTemplate txTemplate = new TransactionTemplate(transactionManager);
        UUID catId = UUID.randomUUID();

        assertThatThrownBy(() -> txTemplate.execute(status -> {
            categoryRepository.save(CategoryJpaEntity.builder()
                    .id(catId)
                    .name("Category Failing Outbox")
                    .level(1)
                    .scope(CategoryScope.GLOBAL)
                    .status("ACTIVE")
                    .build());

            // Passing an un-serializable payload (self-referencing map) causes outboxPublisher to throw IllegalStateException
            Object unSerializablePayload = new Object() {
                public Object getSelf() {
                    return this;
                }
            };
            outboxPublisher.publish("CATEGORY", "catalog.category_created.v1", catId, unSerializablePayload);
            return null;
        })).isInstanceOf(IllegalStateException.class);

        // Verification: Category was NOT committed to the database
        assertThat(categoryRepository.findById(catId)).isEmpty();
    }

    // 7. Product Events vẫn có aggregate_type=PRODUCT
    @Test
    void productCreate_persistsOutboxRowWithProductAggregateType() throws Exception {
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");

        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Anchor", null)
        );

        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Store Cat", null, globalCat.id(), null)
        );

        categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.APPROVE, "Approved for testing")
        );

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        CreateProductRequest request = new CreateProductRequest(
                storeCat.id(),
                sellerId,
                "Integration Product",
                "Product description",
                ProductCondition.NEW,
                new BigDecimal("250000.00"),
                "VND",
                false,
                List.of(storeCat.id())
        );

        ProductResponse product = productService.createProduct(sellerId, sellerId, request);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                product.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("PRODUCT");
        assertThat(row.get("event_type")).isEqualTo("catalog.product_created.v1");
        assertThat(row.get("aggregate_id")).isEqualTo(product.id());
    }

    // 8. Không có event trùng khi một request không tạo thay đổi nghiệp vụ
    @Test
    void updateCategory_noOpRequest_persistsNoOutboxEvent() {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Exact Name", null)
        );
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        // Submit exact same name
        categoryManagementService.updateCategory(
                adminActor(),
                new UpdateCategoryCommand(created.id(), "Exact Name", true)
        );

        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event",
                Integer.class
        );
        assertThat(count).isEqualTo(0);
    }

    // 9. Guard 3 - Product ACTIVE, deleted_at NULL -> 409 & 0 outbox event
    @Test
    void deleteCategory_withProductActive_blockedWithConflictAndNoOutboxEvent() {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Protected Active", null)
        );
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Active Product', 'NEW', 100000, 'ACTIVE')
                """, productId, created.id(), sellerId);

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(adminActor(), created.id()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        Integer outboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                Integer.class, created.id()
        );
        assertThat(outboxCount).isEqualTo(0);
    }

    // 10. Guard 3 - Product INACTIVE, deleted_at NULL -> 409 & 0 outbox event
    @Test
    void deleteCategory_withProductInactive_blockedWithConflictAndNoOutboxEvent() {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Protected Inactive", null)
        );
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Inactive Product', 'NEW', 100000, 'INACTIVE')
                """, productId, created.id(), sellerId);

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(adminActor(), created.id()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        Integer outboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                Integer.class, created.id()
        );
        assertThat(outboxCount).isEqualTo(0);
    }

    // 11. Guard 3 - Product DRAFT, deleted_at NULL -> 409 & 0 outbox event
    @Test
    void deleteCategory_withProductDraft_blockedWithConflictAndNoOutboxEvent() {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Protected Draft", null)
        );
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Draft Product', 'NEW', 100000, 'DRAFT')
                """, productId, created.id(), sellerId);

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(adminActor(), created.id()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        Integer outboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                Integer.class, created.id()
        );
        assertThat(outboxCount).isEqualTo(0);
    }

    // 12. Guard 3 - Chỉ còn legacy Product đã Soft Delete -> Delete thành công, không sửa Product, Outbox row CategoryDeleted được tạo
    @Test
    void deleteCategory_withOnlySoftDeletedLegacyProduct_succeedsAndPublishesOutboxWithoutTouchingProduct() throws Exception {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Cat With Soft-Deleted Product", null)
        );
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status, deleted_at)
                VALUES (?, ?, ?, 'Soft Deleted Product', 'NEW', 100000, 'INACTIVE', now())
                """, productId, created.id(), sellerId);

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.deleteCategory(adminActor(), created.id());

        // Category is soft-deleted
        String catStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.categories WHERE id = ?",
                String.class, created.id()
        );
        assertThat(catStatus).isEqualTo("INACTIVE");

        // Product is completely untouched
        Map<String, Object> productRow = jdbcTemplate.queryForMap(
                "SELECT status, deleted_at, category_id FROM catalog_svc.products WHERE id = ?",
                productId
        );
        assertThat(productRow.get("status")).isEqualTo("INACTIVE");
        assertThat(productRow.get("deleted_at")).isNotNull();
        assertThat(productRow.get("category_id")).isEqualTo(created.id());

        // Outbox event CategoryDeleted exists
        List<Map<String, Object>> outboxRows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                created.id()
        );
        assertThat(outboxRows).hasSize(1);
        assertThat(outboxRows.get(0).get("aggregate_type")).isEqualTo("CATEGORY");
        assertThat(outboxRows.get(0).get("event_type")).isEqualTo("catalog.category_deleted.v1");
        JsonNode payload = objectMapper.readTree((String) outboxRows.get(0).get("payload"));
        assertThat(payload.get("status").asText()).isEqualTo("INACTIVE");
        assertThat(payload.get("categoryId").asText()).isEqualTo(created.id().toString());
    }

    // 13. Guard 3 - Chỉ còn M:N Product đã Soft Delete -> Delete thành công, không sửa Membership, Outbox row CategoryDeleted được tạo
    @Test
    void deleteCategory_withOnlySoftDeletedMembershipProduct_succeedsAndPublishesOutboxWithoutTouchingMembership() throws Exception {
        ManagedCategoryResponse catA = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Primary Cat", null)
        );
        ManagedCategoryResponse catB = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Secondary Membership Cat", null)
        );
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        // Product's primary category is catA, and it is soft deleted
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status, deleted_at)
                VALUES (?, ?, ?, 'Soft Deleted MN Product', 'NEW', 150000, 'INACTIVE', now())
                """, productId, catA.id(), sellerId);

        // Membership in catB
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, productId, catB.id());

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.deleteCategory(adminActor(), catB.id());

        // catB is soft-deleted
        String catStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.categories WHERE id = ?",
                String.class, catB.id()
        );
        assertThat(catStatus).isEqualTo("INACTIVE");

        // Membership is completely untouched
        Integer membershipCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.product_category_memberships WHERE category_id = ? AND product_id = ?",
                Integer.class, catB.id(), productId
        );
        assertThat(membershipCount).isEqualTo(1);

        // Outbox event CategoryDeleted exists for catB
        List<Map<String, Object>> outboxRows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text " +
                "FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                catB.id()
        );
        assertThat(outboxRows).hasSize(1);
        assertThat(outboxRows.get(0).get("aggregate_type")).isEqualTo("CATEGORY");
        assertThat(outboxRows.get(0).get("event_type")).isEqualTo("catalog.category_deleted.v1");
    }

    // 14. Guard 3 - Có cả Product đã Soft Delete và chưa Soft Delete -> 409 & 0 outbox event
    @Test
    void deleteCategory_withBothSoftDeletedAndNonDeletedProducts_blockedWithConflictAndNoOutboxEvent() {
        ManagedCategoryResponse created = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Mixed Products Cat", null)
        );
        UUID p1 = UUID.randomUUID();
        UUID p2 = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        // p1 is soft deleted
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status, deleted_at)
                VALUES (?, ?, ?, 'Deleted Product', 'NEW', 100000, 'INACTIVE', now())
                """, p1, created.id(), sellerId);

        // p2 is active (not soft deleted)
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Non-Deleted Product', 'NEW', 100000, 'ACTIVE')
                """, p2, created.id(), sellerId);

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(adminActor(), created.id()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        Integer outboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                Integer.class, created.id()
        );
        assertThat(outboxCount).isEqualTo(0);
    }

    // 15. Review Outbox Event - APPROVE tạo Review Event
    @Test
    void reviewStoreCategoryMapping_approve_persistsOutboxRowWithCategoryMappingReviewedEvent() throws Exception {
        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Target", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");
        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Store Source", null, globalCat.id(), null, "Initial request")
        );

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.APPROVE, "Taxonomy approved")
        );

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                storeCat.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("CATEGORY_MAPPING");
        assertThat(row.get("event_type")).isEqualTo("catalog.category_mapping_reviewed.v1");
        assertThat(row.get("aggregate_id")).isEqualTo(storeCat.id());

        JsonNode payload = objectMapper.readTree((String) row.get("payload"));
        assertThat(payload.get("status").asText()).isEqualTo("APPROVED");
        assertThat(payload.get("sellerId").asText()).isEqualTo(sellerId.toString());
        assertThat(payload.get("storeCategoryId").asText()).isEqualTo(storeCat.id().toString());
        assertThat(payload.get("globalCategoryId").asText()).isEqualTo(globalCat.id().toString());
        assertThat(payload.get("mappingRequestId").asText()).isEqualTo(storeCat.mapping().currentRequestId().toString());
        assertThat(payload.get("reviewedBy").asText()).isEqualTo(adminActor().userId().toString());
        assertThat(payload.get("reviewedAt")).isNotNull();
        assertThat(payload.get("reviewReason").asText()).isEqualTo("Taxonomy approved");
    }

    // 16. Review Outbox Event - REJECT tạo Review Event
    @Test
    void reviewStoreCategoryMapping_reject_persistsOutboxRowWithRejectionReason() throws Exception {
        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Target 2", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");
        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Store Source 2", null, globalCat.id(), null, "Initial request")
        );

        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");

        categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.REJECT, "Invalid store taxonomy")
        );

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT event_type, aggregate_type, aggregate_id, payload::text FROM catalog_svc.outbox_event WHERE aggregate_id = ?",
                storeCat.id()
        );

        assertThat(rows).hasSize(1);
        Map<String, Object> row = rows.get(0);
        assertThat(row.get("aggregate_type")).isEqualTo("CATEGORY_MAPPING");
        assertThat(row.get("event_type")).isEqualTo("catalog.category_mapping_reviewed.v1");

        JsonNode payload = objectMapper.readTree((String) row.get("payload"));
        assertThat(payload.get("status").asText()).isEqualTo("REJECTED");
        assertThat(payload.get("sellerId").asText()).isEqualTo(sellerId.toString());
        assertThat(payload.get("reviewReason").asText()).isEqualTo("Invalid store taxonomy");
    }

    // 17. Review Outbox Event - Duplicate review không sinh thêm event
    @Test
    void reviewStoreCategoryMapping_conflictDoesNotEmitExtraEvent() {
        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Target 3", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");
        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Store Source 3", null, globalCat.id(), null, "Initial request")
        );

        categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.APPROVE, null)
        );

        int countBefore = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ? AND event_type = 'catalog.category_mapping_reviewed.v1'",
                Integer.class, storeCat.id()
        );
        assertThat(countBefore).isEqualTo(1);

        // Second review attempt fails with CONFLICT
        assertThatThrownBy(() -> categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.REJECT, "Second attempt")
        )).isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));

        int countAfter = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ? AND event_type = 'catalog.category_mapping_reviewed.v1'",
                Integer.class, storeCat.id()
        );
        assertThat(countAfter).isEqualTo(1);
    }

    // 18. Publisher Transaction - createStoreCategory commits both mapping request and outbox event
    @Test
    void createStoreCategory_commitsMappingRowAndOutboxEvent() {
        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Books", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");

        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("My Store Books", null, globalCat.id(), null, "Initial proof")
        );

        // Verify outbox row exists
        List<Map<String, Object>> outboxRows = jdbcTemplate.queryForList(
                "SELECT id, event_type, aggregate_type, aggregate_id, payload FROM catalog_svc.outbox_event WHERE aggregate_id = ? AND event_type = 'catalog.category_mapping_requested.v1'",
                storeCat.id()
        );
        assertThat(outboxRows).hasSize(1);
        Map<String, Object> outbox = outboxRows.get(0);
        assertThat(outbox.get("aggregate_type")).isEqualTo("CATEGORY_MAPPING");
        assertThat(outbox.get("aggregate_id")).isEqualTo(storeCat.id());
        assertThat(outbox.get("payload").toString()).contains("Initial proof");

        // Verify category_mapping_requests row exists
        Integer reqCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.category_mapping_requests WHERE store_category_id = ? AND global_category_id = ?",
                Integer.class,
                storeCat.id(), globalCat.id()
        );
        assertThat(reqCount).isEqualTo(1);
    }

    // 19. Publisher Transaction - resubmitStoreCategoryMapping commits new request and new outbox event
    @Test
    void resubmitStoreCategoryMapping_commitsNewRequestAndNewOutboxEvent() {
        ManagedCategoryResponse global1 = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Target A", null)
        );
        ManagedCategoryResponse global2 = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Target B", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");

        ManagedCategoryResponse storeCat = categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Store Target A", null, global1.id(), null, "First request")
        );

        // Admin rejects first mapping
        categoryManagementService.reviewStoreCategoryMapping(
                adminActor(),
                new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.REJECT, "Needs better mapping")
        );

        int countBeforeResubmit = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ? AND event_type = 'catalog.category_mapping_requested.v1'",
                Integer.class, storeCat.id()
        );
        assertThat(countBeforeResubmit).isEqualTo(1);

        // Seller resubmits to global2
        categoryManagementService.resubmitStoreCategoryMapping(
                sellerActor,
                new ResubmitStoreCategoryMappingCommand(storeCat.id(), global2.id(), "Mapped to correct target B")
        );

        int countAfterResubmit = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_id = ? AND event_type = 'catalog.category_mapping_requested.v1'",
                Integer.class, storeCat.id()
        );
        assertThat(countAfterResubmit).isEqualTo(2);

        // Verify two requests exist in category_mapping_requests
        Integer totalRequests = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.category_mapping_requests WHERE store_category_id = ?",
                Integer.class,
                storeCat.id()
        );
        assertThat(totalRequests).isEqualTo(2);
    }

    // 20. Publisher Transaction - Validation failure persists no outbox event
    @Test
    void createStoreCategory_validationFailure_persistsNoOutboxEvent() {
        UUID nonExistentGlobalId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");

        assertThatThrownBy(() -> categoryManagementService.createStoreCategory(
                sellerActor,
                new CreateStoreCategoryCommand("Invalid Store", null, nonExistentGlobalId, null, "Should fail")
        )).isInstanceOf(BusinessException.class);

        Integer eventCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE event_type = 'catalog.category_mapping_requested.v1'",
                Integer.class
        );
        assertThat(eventCount).isEqualTo(0);
    }

    // 21. Publisher Transaction - Transaction rollback leaves no orphan outbox event
    @Test
    void createStoreCategory_transactionRollback_leavesNoOrphanOutboxEvent() {
        ManagedCategoryResponse globalCat = categoryManagementService.createGlobalCategory(
                adminActor(),
                new CreateGlobalCategoryCommand("Global Fashion", null)
        );
        UUID sellerId = UUID.randomUUID();
        CategoryManagementActor sellerActor = new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");

        TransactionTemplate txTemplate = new TransactionTemplate(transactionManager);

        assertThatThrownBy(() -> txTemplate.execute(status -> {
            categoryManagementService.createStoreCategory(
                    sellerActor,
                    new CreateStoreCategoryCommand("Store Fashion", null, globalCat.id(), null, "Will rollback")
            );
            throw new RuntimeException("Forced rollback in store category creation");
        })).isInstanceOf(RuntimeException.class);

        Integer categoryCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.categories WHERE name = 'Store Fashion'",
                Integer.class
        );
        assertThat(categoryCount).isEqualTo(0);

        Integer outboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE payload::text LIKE '%Store Fashion%'",
                Integer.class
        );
        assertThat(outboxCount).isEqualTo(0);
    }
}

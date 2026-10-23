package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.application.service.ProductServiceImpl;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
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
        ProductServiceImpl.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CategoryManagementIntegrationTest {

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
    private ProductService productService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @MockBean
    private CatalogOutboxPublisher outboxPublisher;

    @BeforeEach
    void resetCatalogData() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories RESTART IDENTITY CASCADE");
    }

    @Test
    void storeCreatePersistsCategoryAndPendingMappingInOneCommittedTransaction() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID targetSellerId = UUID.randomUUID();
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global", null)).id();

        UUID storeId = categoryManagementService.createStoreCategory(admin,
                new CreateStoreCategoryCommand("Store", null, globalId, targetSellerId)).id();

        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE id = ?", storeId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ? AND global_category_id = ? AND status = 'PENDING'
                """, storeId, globalId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'INSERT' AND status = 'PENDING'
                """, storeId)).isEqualTo(1);
    }

    @Test
    void invalidStoreChildTargetRollsBackWithoutPersistingChildOrMapping() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID globalRootId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global root", null)).id();
        UUID unrelatedGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Unrelated global", null)).id();
        UUID parentStoreId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store parent", null, globalRootId, null)).id();

        assertThatThrownBy(() -> categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store child", parentStoreId, unrelatedGlobalId, null)))
                .isInstanceOf(BusinessException.class);

        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE name = 'Store child'")).isZero();
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id <> ?
                """, parentStoreId)).isZero();
    }

    @Test
    void sellerCannotCreateStoreChildUnderAnotherSellersParent() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor sellerA = actor(CatalogActorRole.SELLER);
        CategoryManagementActor sellerB = actor(CatalogActorRole.SELLER);
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global", null)).id();
        UUID sellerAParentId = categoryManagementService.createStoreCategory(sellerA,
                new CreateStoreCategoryCommand("Seller A parent", null, globalId, null)).id();

        assertThatThrownBy(() -> categoryManagementService.createStoreCategory(sellerB,
                new CreateStoreCategoryCommand("Foreign child", sellerAParentId, globalId, null)))
                .isInstanceOf(BusinessException.class);

        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE name = 'Foreign child'"))
                .isZero();
    }

    @Test
    void reviewPersistsApprovalAndDatabaseAuditMetadata() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Other", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Other", null, globalId, null)).id();

        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Taxonomy approved"));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED.name());
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ?
                  AND event_type = 'UPDATE'
                  AND status = 'APPROVED'
                  AND reviewed_by = ?
                  AND review_reason = 'Taxonomy approved'
                """, storeId, admin.userId())).isEqualTo(1);
    }

    @Test
    void inactiveGlobalTargetRetainsPendingMappingAndCanBeReviewed() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Inactive global", null)).id();
        jdbcTemplate.update("UPDATE catalog_svc.categories SET status = 'INACTIVE' WHERE id = ?", globalId);

        UUID storeId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store proposal", null, globalId, null)).id();
        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Approved for later use"));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED.name());
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", globalId))
                .isEqualTo("INACTIVE");
    }

    @Test
    void concurrentReviewSerializesAndCannotOverwriteTheFirstDecision() throws Exception {
        CategoryManagementActor creator = actor(CatalogActorRole.SELLER);
        CategoryManagementActor firstAdmin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor secondAdmin = actor(CatalogActorRole.ADMIN);
        UUID globalId = categoryManagementService.createGlobalCategory(
                firstAdmin, new CreateGlobalCategoryCommand("Global", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(creator,
                new CreateStoreCategoryCommand("Store", null, globalId, null)).id();

        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> first = executor.submit(reviewPendingMapping(
                    firstAdmin, storeId, MappingReviewDecision.APPROVE, "Approved", startTogether));
            Future<Throwable> second = executor.submit(reviewPendingMapping(
                    secondAdmin, storeId, MappingReviewDecision.REJECT, "Rejected", startTogether));
            startTogether.countDown();

            Throwable firstResult = first.get(10, TimeUnit.SECONDS);
            Throwable secondResult = second.get(10, TimeUnit.SECONDS);
            assertThat(Stream.of(firstResult, secondResult).filter(result -> result == null).count()).isEqualTo(1);

            Throwable rejectedReviewer = firstResult == null ? secondResult : firstResult;
            assertThat(rejectedReviewer).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) rejectedReviewer).getErrorCode())
                    .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
            assertThat(count("""
                    SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                    WHERE store_category_id = ? AND event_type = 'UPDATE'
                    """, storeId)).isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void resubmissionPersistsNewRequesterMetadataPreservesAuditAndAllowsAnotherAdminReview() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID originalGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Original global", null)).id();
        UUID replacementGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Replacement global", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(admin,
                new CreateStoreCategoryCommand("Store", null, originalGlobalId, seller.userId())).id();

        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.REJECT, "Needs correction"));
        OffsetDateTime previousRequestedAt = queryOffsetDateTime("""
                SELECT requested_at FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId);
        Thread.sleep(2);
        categoryManagementService.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(storeId, replacementGlobalId, "Corrected taxonomy"));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING.name());
        assertThat(queryString("""
                SELECT global_category_id::text FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(replacementGlobalId.toString());
        assertThat(queryUuid("""
                SELECT requested_by FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(seller.userId());
        assertThat(queryOffsetDateTime("""
                SELECT requested_at FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isAfter(previousRequestedAt);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE' AND status = 'REJECTED'
                  AND review_reason = 'Needs correction'
                """, storeId)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE' AND status = 'PENDING'
                  AND request_reason = 'Corrected taxonomy'
                  AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_reason IS NULL
                """, storeId)).isEqualTo(1);

        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Corrected mapping approved"));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeId)).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED.name());
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE'
                """, storeId)).isEqualTo(3);
    }

    @Test
    void parentResubmissionAcceptsACompatibleExistingChildMapping() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalRootId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global root", null)).id();
        UUID candidateParentTargetId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Candidate parent target", globalRootId)).id();
        UUID childTargetId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Compatible child target", candidateParentTargetId)).id();
        UUID storeParentId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store parent", null, globalRootId, null)).id();
        categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store child", storeParentId, childTargetId, null));
        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeParentId, MappingReviewDecision.REJECT, "Needs correction"));

        categoryManagementService.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(
                        storeParentId, candidateParentTargetId, "Move parent to compatible branch"));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeParentId)).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING.name());
        assertThat(queryUuid("""
                SELECT global_category_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeParentId)).isEqualTo(candidateParentTargetId);
    }

    @Test
    void parentResubmissionRejectsAnyIncompatibleChildWithoutAuditOrCurrentStateChanges() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalRootId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global root", null)).id();
        UUID candidateParentTargetId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Candidate parent target", globalRootId)).id();
        UUID compatibleChildTargetId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Compatible child target", candidateParentTargetId)).id();
        UUID incompatibleChildTargetId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Incompatible child target", globalRootId)).id();
        UUID storeParentId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store parent", null, globalRootId, null)).id();
        categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Compatible child", storeParentId, compatibleChildTargetId, null));
        categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Incompatible child", storeParentId, incompatibleChildTargetId, null));
        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeParentId, MappingReviewDecision.REJECT, "Needs correction"));
        long auditUpdatesBefore = count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE'
                """, storeParentId);
        long versionBefore = jdbcTemplate.queryForObject("""
                SELECT version FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, Long.class, storeParentId);

        assertThatThrownBy(() -> categoryManagementService.resubmitStoreCategoryMapping(seller,
                new ResubmitStoreCategoryMappingCommand(
                        storeParentId, candidateParentTargetId, "Invalid parent move")))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));

        assertThat(queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeParentId)).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED.name());
        assertThat(queryUuid("""
                SELECT global_category_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeParentId)).isEqualTo(globalRootId);
        assertThat(jdbcTemplate.queryForObject("""
                SELECT version FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, Long.class, storeParentId)).isEqualTo(versionBefore);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE'
                """, storeParentId)).isEqualTo(auditUpdatesBefore);
        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                WHERE store_category_id = ? AND event_type = 'UPDATE' AND status = 'PENDING'
                """, storeParentId)).isZero();
    }

    @Test
    void concurrentResubmissionAndReviewCannotLoseTheCurrentMappingState() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store", null, globalId, null)).id();
        categoryManagementService.reviewStoreCategoryMapping(admin,
                new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.REJECT, "Needs correction"));

        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> resubmit = executor.submit(resubmitRejectedMapping(seller, storeId, globalId, startTogether));
            Future<Throwable> review = executor.submit(reviewPendingMapping(
                    admin, storeId, MappingReviewDecision.APPROVE, "Approved", startTogether));
            startTogether.countDown();

            Throwable resubmitResult = resubmit.get(10, TimeUnit.SECONDS);
            Throwable reviewResult = review.get(10, TimeUnit.SECONDS);
            assertThat(resubmitResult).isNull();
            if (reviewResult != null) {
                assertThat(reviewResult).isInstanceOf(BusinessException.class);
                assertThat(((BusinessException) reviewResult).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);
            }
            String currentStatus = queryString("""
                    SELECT status FROM catalog_svc.store_category_global_mappings
                    WHERE store_category_id = ?
                    """, storeId);
            assertThat(currentStatus).isIn(
                    StoreCategoryGlobalMappingStatus.PENDING.name(), StoreCategoryGlobalMappingStatus.APPROVED.name());
            assertThat(count("""
                    SELECT COUNT(*) FROM catalog_svc.store_category_global_mapping_audit
                    WHERE store_category_id = ? AND event_type = 'UPDATE'
                    """, storeId)).isIn(2L, 3L);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void updateCategoryNamePersistsInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID catId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Original Name", null)).id();

        categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(catId, "Updated Name", true, null, false));

        assertThat(queryString("SELECT name FROM catalog_svc.categories WHERE id = ?", catId))
                .isEqualTo("Updated Name");
        assertThat(queryUuid("SELECT updated_by FROM catalog_svc.categories WHERE id = ?", catId))
                .isEqualTo(admin.userId());
        assertThat(queryOffsetDateTime("SELECT updated_at FROM catalog_svc.categories WHERE id = ?", catId))
                .isNotNull();
    }

    @Test
    void moveCategorySubtreeUpdatesLevelsAndParentInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID rootA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root A", null)).id();
        UUID childA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child A1", rootA)).id();
        UUID grandchildA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Grandchild A1", childA1)).id();

        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, rootA)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, childA1)).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, grandchildA1)).isEqualTo(3);

        categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(childA1, "Child A1 as Root", true, null, true));

        assertThat(queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", childA1)).isNull();
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, childA1)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, grandchildA1)).isEqualTo(2);

        categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(childA1, null, false, rootA, true));

        assertThat(queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", childA1)).isEqualTo(rootA);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, childA1)).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, grandchildA1)).isEqualTo(3);
    }

    @Test
    void moveCategoryExceedingMaxDepthRollsBackWithoutModifyingPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID rootA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root A", null)).id();
        UUID childA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child A1", rootA)).id();
        UUID grandchildA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Grandchild A1", childA1)).id();

        UUID rootB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root B", null)).id();
        UUID childB1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child B1", rootB)).id();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(childA1, null, false, childB1, true)))
                .isInstanceOf(BusinessException.class);

        assertThat(queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", childA1)).isEqualTo(rootA);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, childA1)).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, grandchildA1)).isEqualTo(3);
    }

    @Test
    void moveCategoryRejectsSelfParentAndCircularHierarchyInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID root = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root", null)).id();
        UUID child = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child", root)).id();
        UUID grandchild = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Grandchild", child)).id();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(root, null, false, root, true)))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(root, null, false, grandchild, true)))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(child, null, false, grandchild, true)))
                .isInstanceOf(BusinessException.class);

        assertThat(queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", root)).isNull();
        assertThat(queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", child)).isEqualTo(root);
    }

    @Test
    void moveCategoryPreservesProductCategoryMembershipsInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID rootA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root A", null)).id();
        UUID childA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child A1", rootA)).id();
        UUID rootB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root B", null)).id();

        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Test Product', 'NEW', 100000, 'ACTIVE')
                """, productId, childA1, sellerId);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, productId, childA1);

        categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(childA1, "Moved Child", true, rootB, true));

        assertThat(count("""
                SELECT COUNT(*) FROM catalog_svc.product_category_memberships
                WHERE product_id = ? AND category_id = ?
                """, productId, childA1)).isEqualTo(1);
        assertThat(queryUuid("SELECT category_id FROM catalog_svc.products WHERE id = ?", productId))
                .isEqualTo(childA1);
    }

    @Test
    void moveCategoryCrossScopeAndCrossOwnerRejectedInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller1 = actor(CatalogActorRole.SELLER);
        CategoryManagementActor seller2 = actor(CatalogActorRole.SELLER);

        UUID globalCat = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global Root", null)).id();
        UUID storeCat1 = categoryManagementService.createStoreCategory(seller1,
                new CreateStoreCategoryCommand("Store Cat 1", null, globalCat, null)).id();
        UUID storeCat2 = categoryManagementService.createStoreCategory(seller2,
                new CreateStoreCategoryCommand("Store Cat 2", null, globalCat, null)).id();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(storeCat1, null, false, globalCat, true)))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(globalCat, null, false, storeCat1, true)))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(storeCat1, null, false, storeCat2, true)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void updateCategoryNonExistentOrSoftDeletedRejectedInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID nonExistentId = UUID.randomUUID();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(nonExistentId, "New Name", true, null, false)))
                .isInstanceOf(BusinessException.class);

        UUID activeId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Active", null)).id();
        jdbcTemplate.update("UPDATE catalog_svc.categories SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", activeId);

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(activeId, "New Name", true, null, false)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void adminUpdateStoreCategoryRejectedInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalCat = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global", null)).id();
        UUID storeCat = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store", null, globalCat, null)).id();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(storeCat, "Updated Store", true, null, false)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void adminMoveGlobalIntoStoreCategoryRejectedInPostgres() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID globalCat = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global", null)).id();
        UUID storeCat = categoryManagementService.createStoreCategory(seller,
                new CreateStoreCategoryCommand("Store", null, globalCat, null)).id();

        assertThatThrownBy(() -> categoryManagementService.updateCategory(
                admin, new UpdateCategoryCommand(globalCat, null, false, storeCat, true)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS));
    }

    @Test
    void concurrentOppositeMovesPreventCycleAndSerializeThroughAdvisoryLock() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID catA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category A", null)).id();
        UUID catB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category B", null)).id();

        // Attach a product to Category A to verify membership is preserved
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Product on Cat A', 'NEW', 50000, 'ACTIVE')
                """, productId, catA, sellerId);
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                """, productId, catA);

        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> moveAtoB = executor.submit(() -> {
                try {
                    startTogether.await(10, TimeUnit.SECONDS);
                    categoryManagementService.updateCategory(
                            admin, new UpdateCategoryCommand(catA, null, false, catB, true));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> moveBtoA = executor.submit(() -> {
                try {
                    startTogether.await(10, TimeUnit.SECONDS);
                    categoryManagementService.updateCategory(
                            admin, new UpdateCategoryCommand(catB, null, false, catA, true));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startTogether.countDown();

            Throwable resultA = moveAtoB.get(10, TimeUnit.SECONDS);
            Throwable resultB = moveBtoA.get(10, TimeUnit.SECONDS);

            // Exactly one must succeed and exactly one must fail with CATEGORY_HIERARCHY_INVALID
            assertThat(Stream.of(resultA, resultB).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failedResult = resultA != null ? resultA : resultB;
            assertThat(failedResult).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failedResult).getErrorCode())
                    .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_HIERARCHY_INVALID);

            // Verify in PostgreSQL: valid tree hierarchy, no cycles, level bounds [1..3]
            UUID parentOfA = queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", catA);
            UUID parentOfB = queryUuid("SELECT parent_id FROM catalog_svc.categories WHERE id = ?", catB);
            int levelOfA = jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, catA);
            int levelOfB = jdbcTemplate.queryForObject("SELECT level FROM catalog_svc.categories WHERE id = ?", Integer.class, catB);

            if (resultA == null) {
                // T1 won: A is child of B
                assertThat(parentOfA).isEqualTo(catB);
                assertThat(parentOfB).isNull();
                assertThat(levelOfB).isEqualTo(1);
                assertThat(levelOfA).isEqualTo(2);
            } else {
                // T2 won: B is child of A
                assertThat(parentOfB).isEqualTo(catA);
                assertThat(parentOfA).isNull();
                assertThat(levelOfA).isEqualTo(1);
                assertThat(levelOfB).isEqualTo(2);
            }

            // Verify product membership is completely intact
            assertThat(count("""
                    SELECT COUNT(*) FROM catalog_svc.product_category_memberships
                    WHERE product_id = ? AND category_id = ?
                    """, productId, catA)).isEqualTo(1);
            assertThat(queryUuid("SELECT category_id FROM catalog_svc.products WHERE id = ?", productId))
                    .isEqualTo(catA);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void concurrentCreateAndMoveSerializeThroughAdvisoryLockPreventingDepthViolation() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID rootA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root A", null)).id();
        UUID childA1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child A1", rootA)).id();

        UUID rootB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Root B", null)).id();
        UUID childB1 = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child B1", rootB)).id();

        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> createA2 = executor.submit(() -> {
                try {
                    startTogether.await(10, TimeUnit.SECONDS);
                    categoryManagementService.createGlobalCategory(
                            admin, new CreateGlobalCategoryCommand("Child A2", childA1));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> moveA1toB1 = executor.submit(() -> {
                try {
                    startTogether.await(10, TimeUnit.SECONDS);
                    categoryManagementService.updateCategory(
                            admin, new UpdateCategoryCommand(childA1, null, false, childB1, true));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startTogether.countDown();

            Throwable resultCreate = createA2.get(10, TimeUnit.SECONDS);
            Throwable resultMove = moveA1toB1.get(10, TimeUnit.SECONDS);

            // Because both operations together would violate max depth 3, advisory lock serializes them:
            // One succeeds and the other fails with CATEGORY_HIERARCHY_INVALID!
            assertThat(Stream.of(resultCreate, resultMove).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failed = resultCreate != null ? resultCreate : resultMove;
            assertThat(failed).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failed).getErrorCode())
                    .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_HIERARCHY_INVALID);

            // In all cases, no category in PostgreSQL ever has level > 3
            int maxLevelInDb = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(MAX(level), 0) FROM catalog_svc.categories", Integer.class);
            assertThat(maxLevelInDb).isLessThanOrEqualTo(3);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void adminCanSoftDeleteGlobalCategory() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID categoryId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Leaf Category", null)).id();

        categoryManagementService.deleteCategory(admin, categoryId);

        // Verify soft-deleted in database
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE id = ?", categoryId)).isEqualTo(1);
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", categoryId)).isEqualTo("INACTIVE");
        assertThat(queryOffsetDateTime("SELECT deleted_at FROM catalog_svc.categories WHERE id = ?", categoryId)).isNotNull();
        assertThat(queryUuid("SELECT updated_by FROM catalog_svc.categories WHERE id = ?", categoryId)).isEqualTo(admin.userId());
        assertThat(queryOffsetDateTime("SELECT updated_at FROM catalog_svc.categories WHERE id = ?", categoryId)).isNotNull();

        // Verify public category navigation excludes soft-deleted category
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.categories WHERE id = ? AND deleted_at IS NULL AND status = 'ACTIVE'", categoryId)).isZero();
    }

    @Test
    void deleteCategoryBlockedWhenHasActiveChild() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID parentId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Parent Category", null)).id();
        UUID childId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Child Category", parentId)).id();

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, parentId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        // Parent and child remain active
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", parentId)).isEqualTo("ACTIVE");
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", childId)).isEqualTo("ACTIVE");
    }

    @Test
    void deleteCategoryBlockedWhenHasLegacyProductReference() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID categoryId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category With Product", null)).id();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Test Product', 'NEW', 100000, 'ACTIVE')
                """, productId, categoryId, sellerId);

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, categoryId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        // No-cascade: category and product still exist untouched
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", categoryId)).isEqualTo("ACTIVE");
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.products WHERE id = ?", productId)).isEqualTo(1);
    }

    @Test
    void deleteCategoryBlockedWhenHasProductMembership() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID catA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category A", null)).id();
        UUID catB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category B", null)).id();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        // Product's primary category is catA
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Multi-Category Product', 'NEW', 150000, 'ACTIVE')
                """, productId, catA, sellerId);

        // Membership in catB
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.product_category_memberships (product_id, category_id)
                VALUES (?, ?)
                ON CONFLICT DO NOTHING
                """, productId, catB);

        // Deleting catB must be blocked by membership guard
        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, catB))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        // No-cascade: catB and membership still intact
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", catB)).isEqualTo("ACTIVE");
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.product_category_memberships WHERE category_id = ?", catB)).isEqualTo(1);
    }

    @Test
    void deleteCategoryBlockedWhenHasStoreMapping() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global For Store", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(admin,
                new CreateStoreCategoryCommand("Store Cat", null, globalId, UUID.randomUUID())).id();

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, globalId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", globalId)).isEqualTo("ACTIVE");
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings WHERE global_category_id = ?", globalId)).isEqualTo(1);
    }

    @Test
    void deleteCategoryBlockedWhenHasCategoryAttributes() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID categoryId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Category With Attr", null)).id();

        jdbcTemplate.update("""
                INSERT INTO catalog_svc.category_attributes (category_id, code, name, scope, data_type)
                VALUES (?, 'attr_1', 'Color', 'PRODUCT', 'TEXT')
                """, categoryId);

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, categoryId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", categoryId)).isEqualTo("ACTIVE");
    }

    @Test
    void concurrentDeleteAndCreateChildSerializedByAdvisoryLock() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        UUID parentId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Target Parent", null)).id();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch startSignal = new CountDownLatch(1);

            Future<Throwable> deleteOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.deleteCategory(admin, parentId);
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> createChildOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.createGlobalCategory(
                            admin, new CreateGlobalCategoryCommand("Child Node", parentId));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable deleteResult = deleteOp.get(10, TimeUnit.SECONDS);
            Throwable createResult = createChildOp.get(10, TimeUnit.SECONDS);

            // One operation must succeed and the other must fail:
            // If delete runs first -> parent deleted -> create child fails (parent not found)
            // If create runs first -> child created -> delete fails (CATEGORY_DELETE_CONFLICT)
            assertThat(Stream.of(deleteResult, createResult).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failed = deleteResult != null ? deleteResult : createResult;
            assertThat(failed).isInstanceOf(BusinessException.class);

            // In all cases, no active child ever exists under a soft-deleted parent!
            int activeChildrenUnderDeletedParent = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM catalog_svc.categories c
                    JOIN catalog_svc.categories p ON c.parent_id = p.id
                    WHERE p.deleted_at IS NOT NULL AND c.deleted_at IS NULL
                    """, Integer.class);
            assertThat(activeChildrenUnderDeletedParent).isZero();
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void productAssignmentBeforeDeleteBlocksCategoryDelete() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID sellerId = seller.userId();

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global For Assigned Product", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Store For Assigned Product", null, globalId, null)).id();
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Approved"));

        // Product assigned first
        productService.createProduct(sellerId, sellerId, new CreateProductRequest(
                storeId, sellerId, "Assigned Product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), ProductCurrencyPolicy.VND, false, List.of(storeId)
        ));

        // Delete must be blocked
        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, globalId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", globalId)).isEqualTo("ACTIVE");
    }

    @Test
    void deleteCategoryBeforeProductAssignmentRejectsProduct() {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global To Be Deleted", null)).id();

        // Admin soft-deletes global category
        categoryManagementService.deleteCategory(admin, globalId);

        // Attempting to create store category under deleted global fails
        assertThatThrownBy(() -> categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Store Under Deleted", null, globalId, null)))
                .isInstanceOf(BusinessException.class);

        // In database, global remains soft-deleted
        assertThat(queryString("SELECT status FROM catalog_svc.categories WHERE id = ?", globalId)).isEqualTo("INACTIVE");
    }

    @Test
    void concurrentDeleteAndProductAssignmentBlockedByRowLevelLock() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        UUID sellerId = seller.userId();

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Target Global For Prod", null)).id();
        UUID storeId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Store Under Global", null, globalId, null)).id();
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.APPROVE, "Approved for testing"));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch startSignal = new CountDownLatch(1);

            Future<Throwable> deleteOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.deleteCategory(admin, globalId);
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> createProductOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    productService.createProduct(sellerId, sellerId, new CreateProductRequest(
                            storeId, sellerId, "Concurrent Product", "Description", ProductCondition.NEW,
                            new BigDecimal("100000"), ProductCurrencyPolicy.VND, false, List.of(storeId)
                    ));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable deleteResult = deleteOp.get(10, TimeUnit.SECONDS);
            Throwable productResult = createProductOp.get(10, TimeUnit.SECONDS);

            // One operation must succeed, one must fail:
            // If delete runs first -> globalId soft-deleted -> product creation fails with CATEGORY_INACTIVE
            // If product creation runs first -> product created -> delete fails with CATEGORY_DELETE_CONFLICT
            assertThat(Stream.of(deleteResult, productResult).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failed = deleteResult != null ? deleteResult : productResult;
            assertThat(failed).isInstanceOf(BusinessException.class);

            // In all cases, no active product membership ever points to a soft-deleted category!
            int productsPointingToDeletedCategories = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM catalog_svc.products p
                    JOIN catalog_svc.categories c ON p.category_id = c.id
                    WHERE c.deleted_at IS NOT NULL
                    """, Integer.class);
            assertThat(productsPointingToDeletedCategories).isZero();

            int membershipsPointingToDeletedCategories = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM catalog_svc.product_category_memberships m
                    JOIN catalog_svc.categories c ON m.category_id = c.id
                    WHERE c.deleted_at IS NOT NULL
                    """, Integer.class);
            assertThat(membershipsPointingToDeletedCategories).isZero();
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void concurrentDeleteAndStoreCategoryMappingResubmitSerialized() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);

        UUID oldGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Old Global Target", null)).id();
        UUID newGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("New Global Target", null)).id();

        UUID storeId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Resubmit Store Cat", null, oldGlobalId, null)).id();
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeId, MappingReviewDecision.REJECT, "Rejected for resubmission"));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch startSignal = new CountDownLatch(1);

            Future<Throwable> deleteOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.deleteCategory(admin, newGlobalId);
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> resubmitOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.resubmitStoreCategoryMapping(
                            seller, new ResubmitStoreCategoryMappingCommand(storeId, newGlobalId, "Resubmitted to new global"));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable deleteResult = deleteOp.get(10, TimeUnit.SECONDS);
            Throwable resubmitResult = resubmitOp.get(10, TimeUnit.SECONDS);

            // One succeeds, one fails
            assertThat(Stream.of(deleteResult, resubmitResult).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failed = deleteResult != null ? deleteResult : resubmitResult;
            assertThat(failed).isInstanceOf(BusinessException.class);

            // In all cases, no mapping points to a soft-deleted global category!
            int mappingsPointingToDeletedGlobal = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings m
                    JOIN catalog_svc.categories c ON m.global_category_id = c.id
                    WHERE c.deleted_at IS NOT NULL
                    """, Integer.class);
            assertThat(mappingsPointingToDeletedGlobal).isZero();
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void concurrentDeleteAndCreateStoreCategorySerialized() throws Exception {
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);

        UUID targetGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Target Global For Create Store", null)).id();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch startSignal = new CountDownLatch(1);

            Future<Throwable> deleteOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.deleteCategory(admin, targetGlobalId);
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> createStoreOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.createStoreCategory(
                            seller, new CreateStoreCategoryCommand("Store Under Target", null, targetGlobalId, null));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable deleteResult = deleteOp.get(10, TimeUnit.SECONDS);
            Throwable createResult = createStoreOp.get(10, TimeUnit.SECONDS);

            // Serialized by advisory lock: one succeeds, one fails
            assertThat(Stream.of(deleteResult, createResult).filter(Objects::isNull).count()).isEqualTo(1);
            Throwable failed = deleteResult != null ? deleteResult : createResult;
            assertThat(failed).isInstanceOf(BusinessException.class);

            // No mapping points to soft-deleted global category
            int mappingsPointingToDeletedGlobal = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings m
                    JOIN catalog_svc.categories c ON m.global_category_id = c.id
                    WHERE c.deleted_at IS NOT NULL
                    """, Integer.class);
            assertThat(mappingsPointingToDeletedGlobal).isZero();
        } finally {
            executor.shutdownNow();
        }
    }

    private Callable<Throwable> reviewPendingMapping(
            CategoryManagementActor actor,
            UUID storeId,
            MappingReviewDecision decision,
            String reason,
            CountDownLatch startTogether
    ) {
        return () -> {
            try {
                if (!startTogether.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timed out waiting to start mapping review");
                }
                categoryManagementService.reviewStoreCategoryMapping(actor,
                        new ReviewStoreCategoryMappingCommand(storeId, decision, reason));
                return null;
            } catch (Throwable throwable) {
                return throwable;
            }
        };
    }

    private Callable<Throwable> resubmitRejectedMapping(
            CategoryManagementActor actor,
            UUID storeId,
            UUID globalId,
            CountDownLatch startTogether
    ) {
        return () -> {
            try {
                if (!startTogether.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timed out waiting to start mapping resubmission");
                }
                categoryManagementService.resubmitStoreCategoryMapping(actor,
                        new ResubmitStoreCategoryMappingCommand(storeId, globalId, "Corrected mapping"));
                return null;
            } catch (Throwable throwable) {
                return throwable;
            }
        };
    }

    private CategoryManagementActor actor(CatalogActorRole role) {
        return new CategoryManagementActor(UUID.randomUUID(), role, "trusted-jwt");
    }

    private long count(String sql, Object... parameters) {
        return jdbcTemplate.queryForObject(sql, Long.class, parameters);
    }

    private String queryString(String sql, Object... parameters) {
        return jdbcTemplate.queryForObject(sql, String.class, parameters);
    }

    private UUID queryUuid(String sql, Object... parameters) {
        return jdbcTemplate.queryForObject(sql, UUID.class, parameters);
    }

    private OffsetDateTime queryOffsetDateTime(String sql, Object... parameters) {
        return jdbcTemplate.queryForObject(sql, OffsetDateTime.class, parameters);
    }
}

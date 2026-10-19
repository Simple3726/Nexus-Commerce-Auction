package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.common.exception.BusinessException;
import java.time.OffsetDateTime;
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
@Import(CategoryManagementServiceImpl.class)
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
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private SellerVerificationService sellerVerificationService;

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

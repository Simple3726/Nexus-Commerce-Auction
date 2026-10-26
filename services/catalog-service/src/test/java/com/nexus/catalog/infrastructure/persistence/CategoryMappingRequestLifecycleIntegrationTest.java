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
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
        PostgresCategoryHierarchyLockManager.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CategoryMappingRequestLifecycleIntegrationTest {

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

    @MockBean
    private CatalogOutboxPublisher outboxPublisher;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories RESTART IDENTITY CASCADE");
    }

    @Test
    @DisplayName("Seller creates STORE Category: creates independent request, links current_request_id, status PENDING")
    void sellerCreateStoreCategory_persistsMappingRequest_withUniqueIdAndCurrentRequestIdLinked() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Electronics", null)).id();

        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Audio Shop", null, globalId, null)).id();

        UUID currentRequestId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId);

        assertThat(currentRequestId).isNotNull();
        assertThat(currentRequestId).isNotEqualTo(storeCategoryId);

        String mappingStatus = queryString("""
                SELECT status FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId);
        assertThat(mappingStatus).isEqualTo("PENDING");

        String requestStatus = queryString("""
                SELECT status FROM catalog_svc.category_mapping_requests
                WHERE id = ?
                """, currentRequestId);
        assertThat(requestStatus).isEqualTo("PENDING");

        UUID requestStoreCatId = queryUuid("""
                SELECT store_category_id FROM catalog_svc.category_mapping_requests
                WHERE id = ?
                """, currentRequestId);
        UUID requestGlobalCatId = queryUuid("""
                SELECT global_category_id FROM catalog_svc.category_mapping_requests
                WHERE id = ?
                """, currentRequestId);
        UUID requestedBy = queryUuid("""
                SELECT requested_by FROM catalog_svc.category_mapping_requests
                WHERE id = ?
                """, currentRequestId);

        assertThat(requestStoreCatId).isEqualTo(storeCategoryId);
        assertThat(requestGlobalCatId).isEqualTo(globalId);
        assertThat(requestedBy).isEqualTo(seller.userId());
    }

    @Test
    @DisplayName("Seller resubmits rejected mapping: preserves historical request as REJECTED, creates new PENDING request")
    void sellerResubmit_createsNewMappingRequest_andKeepsHistoricalRequestRejected() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID originalGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Computers", null)).id();
        UUID newGlobalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Smartphones", null)).id();

        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Tech Store", null, originalGlobalId, null)).id();

        UUID firstRequestId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId);

        // 1. Admin rejects initial mapping
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "Wrong taxonomy"));

        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo("REJECTED");
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("REJECTED");
        assertThat(queryString("SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("Wrong taxonomy");

        // 2. Seller resubmits to newGlobalId
        categoryManagementService.resubmitStoreCategoryMapping(
                seller, new ResubmitStoreCategoryMappingCommand(storeCategoryId, newGlobalId, "Corrected to Smartphones"));

        UUID secondRequestId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId);

        assertThat(secondRequestId).isNotNull();
        assertThat(secondRequestId).isNotEqualTo(firstRequestId);

        // Verify Mapping state
        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo("PENDING");
        assertThat(queryUuid("SELECT global_category_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo(newGlobalId);
        assertThat(queryString("SELECT request_reason FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo("Corrected to Smartphones");

        // Verify Historical Request: untouched, remains REJECTED
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("REJECTED");
        assertThat(queryString("SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("Wrong taxonomy");

        // Verify New Request: PENDING
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", secondRequestId))
                .isEqualTo("PENDING");
        assertThat(queryUuid("SELECT global_category_id FROM catalog_svc.category_mapping_requests WHERE id = ?", secondRequestId))
                .isEqualTo(newGlobalId);
        assertThat(queryString("SELECT request_reason FROM catalog_svc.category_mapping_requests WHERE id = ?", secondRequestId))
                .isEqualTo("Corrected to Smartphones");

        // Total requests for this store category is exactly 2
        assertThat(count("SELECT COUNT(*) FROM catalog_svc.category_mapping_requests WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo(2);

        // 3. Admin approves second request
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.APPROVE, "Taxonomy verified"));

        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId))
                .isEqualTo("APPROVED");
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", secondRequestId))
                .isEqualTo("APPROVED");
        // Historical request 1 remains REJECTED
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("REJECTED");
    }

    @Test
    @DisplayName("Concurrent Resubmit: only one succeeds, exactly one PENDING request created")
    void concurrentResubmit_onlyOneSucceeds_andExactlyOnePendingRequestCreated() throws Exception {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalA = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global A", null)).id();
        UUID globalB = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Global B", null)).id();

        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Store Under Concurrency", null, globalA, null)).id();

        // Reject initial mapping
        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "Initial reject"));

        CountDownLatch startSignal = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Throwable> task1 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.resubmitStoreCategoryMapping(
                            seller, new ResubmitStoreCategoryMappingCommand(storeCategoryId, globalA, "Attempt 1"));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> task2 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.resubmitStoreCategoryMapping(
                            seller, new ResubmitStoreCategoryMappingCommand(storeCategoryId, globalB, "Attempt 2"));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable res1 = task1.get(10, TimeUnit.SECONDS);
            Throwable res2 = task2.get(10, TimeUnit.SECONDS);

            // Exactly one succeeds, one fails
            long successCount = Stream.of(res1, res2).filter(Objects::isNull).count();
            assertThat(successCount).isEqualTo(1);

            Throwable failed = res1 != null ? res1 : res2;
            assertThat(failed).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failed).getErrorCode())
                    .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);

            // Exactly one PENDING request exists in database
            long pendingRequests = count("""
                    SELECT COUNT(*) FROM catalog_svc.category_mapping_requests
                    WHERE store_category_id = ? AND status = 'PENDING'
                    """, storeCategoryId);
            assertThat(pendingRequests).isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Concurrent Review (Approve vs Reject): exactly one wins, request and mapping remain consistent")
    void concurrentReview_approveAndReject_onlyOneWins() throws Exception {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor adminA = actor(CatalogActorRole.ADMIN);
        CategoryManagementActor adminB = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                adminA, new CreateGlobalCategoryCommand("Apparel", null)).id();

        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Boutique", null, globalId, null)).id();

        CountDownLatch startSignal = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Throwable> approveOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.reviewStoreCategoryMapping(
                            adminA, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.APPROVE, "Good"));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> rejectOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    categoryManagementService.reviewStoreCategoryMapping(
                            adminB, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "Bad"));
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable approveRes = approveOp.get(10, TimeUnit.SECONDS);
            Throwable rejectRes = rejectOp.get(10, TimeUnit.SECONDS);

            assertThat(Stream.of(approveRes, rejectRes).filter(Objects::isNull).count()).isEqualTo(1);

            Throwable failure = approveRes != null ? approveRes : rejectRes;
            assertThat(failure).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failure).getErrorCode())
                    .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);

            // Verify mapping and request both match the winning decision
            String finalMappingStatus = queryString(
                    "SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId);
            UUID currentRequestId = queryUuid(
                    "SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCategoryId);
            String finalRequestStatus = queryString(
                    "SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", currentRequestId);

            assertThat(finalMappingStatus).isEqualTo(finalRequestStatus);
            assertThat(finalMappingStatus).isIn("APPROVED", "REJECTED");
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Double Review is rejected: cannot review an already processed mapping")
    void doubleReview_isRejected() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Home Goods", null)).id();
        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Home Decor", null, globalId, null)).id();

        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.APPROVE, "First review"));

        assertThatThrownBy(() -> categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "Second review")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
    }

    @Test
    @DisplayName("Admin cannot delete Category with associated mapping requests")
    void adminCannotDeleteCategory_withAssociatedMappingRequests() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Parent Category", null)).id();
        categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Child Store Category", null, globalId, null));

        assertThatThrownBy(() -> categoryManagementService.deleteCategory(admin, globalId))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));
    }

    @Test
    @DisplayName("Admin approves mapping without reason: review_reason is persisted as NULL in DB")
    void adminApproveWithoutReason_persistsNullReviewReasonInDb() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Electronics Null Reason", null)).id();
        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Audio Null Reason", null, globalId, null)).id();

        categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.APPROVE, null));

        UUID currentRequestId = queryUuid("""
                SELECT current_request_id FROM catalog_svc.store_category_global_mappings
                WHERE store_category_id = ?
                """, storeCategoryId);

        String mappingReason = jdbcTemplate.queryForObject(
                "SELECT review_reason FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?",
                String.class, storeCategoryId);
        String requestReason = jdbcTemplate.queryForObject(
                "SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?",
                String.class, currentRequestId);

        assertThat(mappingReason).isNull();
        assertThat(requestReason).isNull();

        UUID reviewedBy = queryUuid(
                "SELECT reviewed_by FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?",
                storeCategoryId);
        assertThat(reviewedBy).isEqualTo(admin.userId());
    }

    @Test
    @DisplayName("Admin rejects mapping without reason: rejected by business validation with HTTP 400 error code")
    void adminRejectWithoutReason_isRejectedByBusinessValidation() {
        CategoryManagementActor seller = actor(CatalogActorRole.SELLER);
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        UUID globalId = categoryManagementService.createGlobalCategory(
                admin, new CreateGlobalCategoryCommand("Electronics Reject Test", null)).id();
        UUID storeCategoryId = categoryManagementService.createStoreCategory(
                seller, new CreateStoreCategoryCommand("Audio Reject Test", null, globalId, null)).id();

        assertThatThrownBy(() -> categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));

        assertThatThrownBy(() -> categoryManagementService.reviewStoreCategoryMapping(
                admin, new ReviewStoreCategoryMappingCommand(storeCategoryId, MappingReviewDecision.REJECT, "   ")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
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
}

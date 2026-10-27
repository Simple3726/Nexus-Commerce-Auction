package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryManagementServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse;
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
        PostgresCategoryHierarchyLockManager.class,
        CatalogOutboxPublisher.class,
        CategoryOutboxIntegrationTest.TestJacksonConfig.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class AdminCategoryMappingReviewIntegrationTest {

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
    private CategoryManagementService service;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    private final UUID adminId = UUID.randomUUID();
    private final UUID adminBId = UUID.randomUUID();
    private final UUID sellerId = UUID.randomUUID();

    private CategoryManagementActor admin() {
        return new CategoryManagementActor(adminId, CatalogActorRole.ADMIN, "admin-token");
    }

    private CategoryManagementActor adminB() {
        return new CategoryManagementActor(adminBId, CatalogActorRole.ADMIN, "admin-b-token");
    }

    private CategoryManagementActor seller() {
        return new CategoryManagementActor(sellerId, CatalogActorRole.SELLER, "seller-token");
    }

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.category_mapping_requests CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.store_category_global_mappings CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event CASCADE");
    }

    // =========================================================================
    // F35: State Transition & Outbox Tests
    // =========================================================================

    @Test
    @DisplayName("F35: Admin approves category mapping: transitions PENDING to APPROVED, syncs DB tables, and publishes outbox event")
    void f35_adminApproveMapping_transitionsToApproved_syncsTables_andPublishesOutboxEvent() throws Exception {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Electronics", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Mechanical Keyboards", null, global.id(), null, "Store open", "Bespoke boards"));

        UUID storeCatId = store.id();
        UUID requestId = store.mapping().currentRequestId();

        AdminCategoryMappingReviewResponse response = service.approveAdminCategoryMapping(
                admin(), requestId, "Verified mapping taxonomy");

        assertThat(response.mappingRequestId()).isEqualTo(requestId);
        assertThat(response.storeCategoryId()).isEqualTo(storeCatId);
        assertThat(response.globalCategoryId()).isEqualTo(global.id());
        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewedBy()).isEqualTo(adminId);
        assertThat(response.reviewedAt()).isNotNull();
        assertThat(response.reviewReason()).isEqualTo("Verified mapping taxonomy");

        // Verify DB State in category_mapping_requests
        String requestStatus = queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId);
        UUID requestReviewedBy = queryUuid("SELECT reviewed_by FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId);
        String requestReviewReason = queryString("SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId);
        assertThat(requestStatus).isEqualTo("APPROVED");
        assertThat(requestReviewedBy).isEqualTo(adminId);
        assertThat(requestReviewReason).isEqualTo("Verified mapping taxonomy");

        // Verify DB State in store_category_global_mappings
        String mappingStatus = queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId);
        UUID mappingCurrentReqId = queryUuid("SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId);
        UUID mappingReviewedBy = queryUuid("SELECT reviewed_by FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId);
        String mappingReviewReason = queryString("SELECT review_reason FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId);
        assertThat(mappingStatus).isEqualTo("APPROVED");
        assertThat(mappingCurrentReqId).isEqualTo(requestId);
        assertThat(mappingReviewedBy).isEqualTo(adminId);
        assertThat(mappingReviewReason).isEqualTo("Verified mapping taxonomy");

        // Verify Outbox Event
        Long outboxCount = count("SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
        assertThat(outboxCount).isEqualTo(1L);

        String payloadJson = queryString("SELECT payload::text FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
        JsonNode payload = objectMapper.readTree(payloadJson);
        assertThat(payload.get("mappingRequestId").asText()).isEqualTo(requestId.toString());
        assertThat(payload.get("storeCategoryId").asText()).isEqualTo(storeCatId.toString());
        assertThat(payload.get("globalCategoryId").asText()).isEqualTo(global.id().toString());
        assertThat(payload.get("sellerId").asText()).isEqualTo(sellerId.toString());
        assertThat(payload.get("status").asText()).isEqualTo("APPROVED");
        assertThat(payload.get("reviewedBy").asText()).isEqualTo(adminId.toString());
        assertThat(payload.get("reviewReason").asText()).isEqualTo("Verified mapping taxonomy");
    }

    @Test
    @DisplayName("F35: Admin approves category mapping with null reason: succeeds and retains null reason")
    void f35_adminApproveMapping_withNullReason_succeedsAndRetainsNullReason() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Home Goods", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Kitchen Goods", null, global.id(), null));

        UUID requestId = store.mapping().currentRequestId();

        AdminCategoryMappingReviewResponse response = service.approveAdminCategoryMapping(admin(), requestId, null);

        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(response.reviewReason()).isNull();

        String requestReviewReason = queryString("SELECT review_reason FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId);
        assertThat(requestReviewReason).isNull();
    }

    // =========================================================================
    // F36: State Transition & Outbox Tests
    // =========================================================================

    @Test
    @DisplayName("F36: Admin rejects category mapping: transitions to REJECTED, publishes outbox event, and allows seller resubmission")
    void f36_adminRejectMapping_transitionsToRejected_andAllowsResubmission() throws Exception {
        ManagedCategoryResponse global1 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Fashion", null));
        ManagedCategoryResponse global2 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Footwear", null));

        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Sneakers Store", null, global1.id(), null));

        UUID storeCatId = store.id();
        UUID firstRequestId = store.mapping().currentRequestId();

        AdminCategoryMappingReviewResponse response = service.rejectAdminCategoryMapping(
                admin(), firstRequestId, "Incorrect taxonomy, should be Footwear");

        assertThat(response.mappingRequestId()).isEqualTo(firstRequestId);
        assertThat(response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(response.reviewReason()).isEqualTo("Incorrect taxonomy, should be Footwear");

        // Verify DB status
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("REJECTED");
        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId))
                .isEqualTo("REJECTED");

        // Verify Outbox Event for REJECT
        String payloadJson = queryString("SELECT payload::text FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
        JsonNode payload = objectMapper.readTree(payloadJson);
        assertThat(payload.get("status").asText()).isEqualTo("REJECTED");
        assertThat(payload.get("reviewReason").asText()).isEqualTo("Incorrect taxonomy, should be Footwear");

        // Seller resubmits (F39)
        StoreCategoryMappingResponse resubmitted = service.resubmitStoreCategoryMapping(
                seller(), new ResubmitStoreCategoryMappingCommand(storeCatId, global2.id(), "Resubmitted to Footwear"));

        UUID secondRequestId = resubmitted.currentRequestId();
        assertThat(secondRequestId).isNotEqualTo(firstRequestId);
        assertThat(resubmitted.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(resubmitted.globalCategoryId()).isEqualTo(global2.id());

        // First request remains REJECTED in historical record
        assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", firstRequestId))
                .isEqualTo("REJECTED");
        // Mapping current request is now secondRequestId with status PENDING
        assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId))
                .isEqualTo("PENDING");
        assertThat(queryUuid("SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId))
                .isEqualTo(secondRequestId);
    }

    // =========================================================================
    // State Machine & Stale Review Protection
    // =========================================================================

    @Test
    @DisplayName("Double Review Protection: Cannot review an already APPROVED or REJECTED request")
    void doubleReview_isPreventedWithConflict() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Books", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Novel Store", null, global.id(), null));

        UUID requestId = store.mapping().currentRequestId();

        // 1. Initial review: APPROVE
        service.approveAdminCategoryMapping(admin(), requestId, "Approved");

        // 2. Second approve -> 409 Conflict
        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin(), requestId, "Approve again"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));

        // 3. Reject on approved -> 409 Conflict
        assertThatThrownBy(() -> service.rejectAdminCategoryMapping(admin(), requestId, "Reject approved"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));
    }

    @Test
    @DisplayName("Stale Request Review: Admin cannot approve or reject a historical superseded request")
    void staleRequestReview_isPreventedWithConflict() {
        ManagedCategoryResponse global1 = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Music", null));
        ManagedCategoryResponse global2 = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Instruments", null));

        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Guitar Store", null, global1.id(), null));

        UUID storeCatId = store.id();
        UUID firstRequestId = store.mapping().currentRequestId();

        // Reject first request
        service.rejectAdminCategoryMapping(admin(), firstRequestId, "Wrong category");

        // Seller resubmits -> creates M002
        service.resubmitStoreCategoryMapping(
                seller(), new ResubmitStoreCategoryMappingCommand(storeCatId, global2.id(), "Resubmit"));

        UUID secondRequestId = queryUuid("SELECT current_request_id FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", storeCatId);

        // Attempting to approve M001 is rejected with conflict
        assertThatThrownBy(() -> service.approveAdminCategoryMapping(admin(), firstRequestId, "Try approve old"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));

        // Attempting to reject M001 is rejected with conflict
        assertThatThrownBy(() -> service.rejectAdminCategoryMapping(admin(), firstRequestId, "Try reject old"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT));

        // F35 Approve M002 succeeds
        AdminCategoryMappingReviewResponse m2Response = service.approveAdminCategoryMapping(admin(), secondRequestId, "Approved M2");
        assertThat(m2Response.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);

        // F34 Detail check: M001 is still REJECTED, M002 is APPROVED
        AdminCategoryMappingResponse m1Detail = service.getAdminCategoryMappingDetail(admin(), firstRequestId);
        assertThat(m1Detail.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);

        AdminCategoryMappingResponse m2Detail = service.getAdminCategoryMappingDetail(admin(), secondRequestId);
        assertThat(m2Detail.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
    }

    // =========================================================================
    // Concurrency Tests (Race Conditions)
    // =========================================================================

    @Test
    @DisplayName("Concurrency: Two Admins approve same request concurrently -> exactly 1 succeeds, 1 conflict, 1 outbox event")
    void concurrentTwoAdminsApprove_onlyOneSucceeds() throws Exception {
        ManagedCategoryResponse global = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Jewelry", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Rings Store", null, global.id(), null));

        UUID requestId = store.mapping().currentRequestId();
        CountDownLatch startSignal = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Throwable> admin1 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.approveAdminCategoryMapping(admin(), requestId, "Admin 1 approve");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> admin2 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.approveAdminCategoryMapping(adminB(), requestId, "Admin 2 approve");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable res1 = admin1.get(10, TimeUnit.SECONDS);
            Throwable res2 = admin2.get(10, TimeUnit.SECONDS);

            assertThat(Stream.of(res1, res2).filter(Objects::isNull).count()).isEqualTo(1);

            Throwable failure = res1 != null ? res1 : res2;
            assertThat(failure).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failure).getErrorCode())
                    .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);

            // Exactly 1 outbox event
            Long outboxCount = count("SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
            assertThat(outboxCount).isEqualTo(1L);

            // Both tables APPROVED
            assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId))
                    .isEqualTo("APPROVED");
            assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", store.id()))
                    .isEqualTo("APPROVED");
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Concurrency: Two Admins reject same request concurrently -> exactly 1 succeeds, 1 conflict, 1 outbox event")
    void concurrentTwoAdminsReject_onlyOneSucceeds() throws Exception {
        ManagedCategoryResponse global = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Toys", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Lego Store", null, global.id(), null));

        UUID requestId = store.mapping().currentRequestId();
        CountDownLatch startSignal = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Throwable> admin1 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.rejectAdminCategoryMapping(admin(), requestId, "Admin 1 reject");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> admin2 = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.rejectAdminCategoryMapping(adminB(), requestId, "Admin 2 reject");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable res1 = admin1.get(10, TimeUnit.SECONDS);
            Throwable res2 = admin2.get(10, TimeUnit.SECONDS);

            assertThat(Stream.of(res1, res2).filter(Objects::isNull).count()).isEqualTo(1);

            Throwable failure = res1 != null ? res1 : res2;
            assertThat(failure).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failure).getErrorCode())
                    .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);

            Long outboxCount = count("SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
            assertThat(outboxCount).isEqualTo(1L);

            assertThat(queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId))
                    .isEqualTo("REJECTED");
            assertThat(queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", store.id()))
                    .isEqualTo("REJECTED");
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Concurrency: Approve and Reject concurrently -> exactly 1 succeeds, request and mapping match atomically")
    void concurrentApproveAndReject_onlyOneSucceeds_andStateIsNotSplit() throws Exception {
        ManagedCategoryResponse global = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Sports", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Running Store", null, global.id(), null));

        UUID requestId = store.mapping().currentRequestId();
        CountDownLatch startSignal = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Throwable> approveOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.approveAdminCategoryMapping(admin(), requestId, "Approve");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            Future<Throwable> rejectOp = executor.submit(() -> {
                try {
                    startSignal.await(10, TimeUnit.SECONDS);
                    service.rejectAdminCategoryMapping(adminB(), requestId, "Reject");
                    return null;
                } catch (Throwable t) {
                    return t;
                }
            });

            startSignal.countDown();

            Throwable res1 = approveOp.get(10, TimeUnit.SECONDS);
            Throwable res2 = rejectOp.get(10, TimeUnit.SECONDS);

            assertThat(Stream.of(res1, res2).filter(Objects::isNull).count()).isEqualTo(1);

            Throwable failure = res1 != null ? res1 : res2;
            assertThat(failure).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failure).getErrorCode())
                    .isEqualTo(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT);

            // Verify mapping and request both match the winning decision - NOT split!
            String reqStatus = queryString("SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?", requestId);
            String mapStatus = queryString("SELECT status FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?", store.id());
            assertThat(reqStatus).isEqualTo(mapStatus);
            assertThat(reqStatus).isIn("APPROVED", "REJECTED");

            // Exactly 1 outbox event
            Long outboxCount = count("SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
            assertThat(outboxCount).isEqualTo(1L);
        } finally {
            executor.shutdownNow();
        }
    }

    // =========================================================================
    // Regression & Legacy Review Backward Compatibility
    // =========================================================================

    @Test
    @DisplayName("Regression: Legacy review endpoint reviewStoreCategoryMapping still functions and publishes outbox event")
    void legacyReviewApi_stillFunctionsAndPublishesEvent() {
        ManagedCategoryResponse global = service.createGlobalCategory(admin(), new CreateGlobalCategoryCommand("Automotive", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Tires Store", null, global.id(), null));

        StoreCategoryMappingResponse legacyResponse = service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store.id(), MappingReviewDecision.APPROVE, "Legacy approve"));

        assertThat(legacyResponse.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(legacyResponse.reviewReason()).isEqualTo("Legacy approve");

        Long outboxCount = count("SELECT COUNT(*) FROM catalog_svc.outbox_event WHERE aggregate_type = 'CATEGORY_MAPPING' AND event_type = 'catalog.category_mapping_reviewed.v1'");
        assertThat(outboxCount).isEqualTo(1L);
    }

    private String queryString(String sql, Object... params) {
        return jdbcTemplate.queryForObject(sql, String.class, params);
    }

    private UUID queryUuid(String sql, Object... params) {
        return jdbcTemplate.queryForObject(sql, UUID.class, params);
    }

    private Long count(String sql, Object... params) {
        return jdbcTemplate.queryForObject(sql, Long.class, params);
    }
}

package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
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
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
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
class AdminCategoryMappingIntegrationTest {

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

    @MockBean
    private SellerVerificationService sellerVerificationService;

    private final UUID adminId = UUID.randomUUID();
    private final UUID sellerId = UUID.randomUUID();

    private CategoryManagementActor admin() {
        return new CategoryManagementActor(adminId, CatalogActorRole.ADMIN, "admin-token");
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

    @Test
    void f33_adminListCategoryMappings_defaultPaginationAndSorting() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Root", null));

        ManagedCategoryResponse store1 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Cat 1", null, global.id(), null, "Req 1", "Desc 1"));
        ManagedCategoryResponse store2 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Cat 2", null, global.id(), null, "Req 2", "Desc 2"));

        Page<AdminCategoryMappingResponse> page = service.getAdminCategoryMappings(
                admin(), "ALL", PageRequest.of(0, 20));

        assertThat(page.getTotalElements()).isEqualTo(2);
        assertThat(page.getContent()).hasSize(2);
        // Ordered by requestedAt DESC
        assertThat(page.getContent().get(0).mappingRequestId()).isEqualTo(store2.mapping().currentRequestId());
        assertThat(page.getContent().get(1).mappingRequestId()).isEqualTo(store1.mapping().currentRequestId());
    }

    @Test
    void f33_adminListCategoryMappings_filtersByStatus() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Target", null));

        ManagedCategoryResponse store1 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store PENDING", null, global.id(), null, null, null));
        ManagedCategoryResponse store2 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store APPROVED", null, global.id(), null, null, null));
        ManagedCategoryResponse store3 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store REJECTED", null, global.id(), null, null, null));

        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store2.id(), MappingReviewDecision.APPROVE, null));
        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store3.id(), MappingReviewDecision.REJECT, "Reason 3"));

        // Filter PENDING
        Page<AdminCategoryMappingResponse> pendingPage = service.getAdminCategoryMappings(
                admin(), "PENDING", PageRequest.of(0, 10));
        assertThat(pendingPage.getTotalElements()).isEqualTo(1);
        assertThat(pendingPage.getContent().get(0).mappingRequestId()).isEqualTo(store1.mapping().currentRequestId());
        assertThat(pendingPage.getContent().get(0).status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);

        // Filter APPROVED
        Page<AdminCategoryMappingResponse> approvedPage = service.getAdminCategoryMappings(
                admin(), "APPROVED", PageRequest.of(0, 10));
        assertThat(approvedPage.getTotalElements()).isEqualTo(1);
        assertThat(approvedPage.getContent().get(0).mappingRequestId()).isEqualTo(store2.mapping().currentRequestId());
        assertThat(approvedPage.getContent().get(0).status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);

        // Filter REJECTED
        Page<AdminCategoryMappingResponse> rejectedPage = service.getAdminCategoryMappings(
                admin(), "REJECTED", PageRequest.of(0, 10));
        assertThat(rejectedPage.getTotalElements()).isEqualTo(1);
        assertThat(rejectedPage.getContent().get(0).mappingRequestId()).isEqualTo(store3.mapping().currentRequestId());
        assertThat(rejectedPage.getContent().get(0).status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(rejectedPage.getContent().get(0).reviewReason()).isEqualTo("Reason 3");

        // Filter ALL
        Page<AdminCategoryMappingResponse> allPage = service.getAdminCategoryMappings(
                admin(), "ALL", PageRequest.of(0, 10));
        assertThat(allPage.getTotalElements()).isEqualTo(3);
    }

    @Test
    void f33_adminListCategoryMappings_breadcrumbsAndDescription() {
        ManagedCategoryResponse root = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Electronics", null));
        ManagedCategoryResponse child = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Audio", root.id()));
        ManagedCategoryResponse leaf = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Headphones", child.id()));

        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Pro Audio", null, leaf.id(), null, "Req reason", "High-end sound gear"));

        Page<AdminCategoryMappingResponse> page = service.getAdminCategoryMappings(
                admin(), "ALL", PageRequest.of(0, 10));

        assertThat(page.getTotalElements()).isEqualTo(1);
        AdminCategoryMappingResponse item = page.getContent().get(0);
        assertThat(item.mappingRequestId()).isEqualTo(store.mapping().currentRequestId());
        assertThat(item.storeCategoryId()).isEqualTo(store.id());
        assertThat(item.name()).isEqualTo("Pro Audio");
        assertThat(item.description()).isEqualTo("High-end sound gear");
        assertThat(item.globalCategoryId()).isEqualTo(leaf.id());
        assertThat(item.globalCategoryName()).isEqualTo("Electronics > Audio > Headphones");
        assertThat(item.globalCategoryLevel()).isEqualTo(3);
        assertThat(item.sellerId()).isEqualTo(sellerId);
        assertThat(item.requestReason()).isEqualTo("Req reason");
    }

    @Test
    void f33_adminListCategoryMappings_historicalRequestsAfterResubmit() {
        ManagedCategoryResponse global1 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global 1", null));
        ManagedCategoryResponse global2 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global 2", null));

        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Cat", null, global1.id(), null, "Initial", "Store Desc"));

        UUID req1 = store.mapping().currentRequestId();

        // Reject request 1
        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store.id(), MappingReviewDecision.REJECT, "First rejection"));

        // Resubmit request 2
        var resubmitted = service.updateSellerCategory(
                seller(), store.id(), null, global2.id(), null, "Second attempt");
        UUID req2 = resubmitted.mappingRequestId();

        assertThat(req1).isNotEqualTo(req2);

        // Both requests exist in database
        Page<AdminCategoryMappingResponse> page = service.getAdminCategoryMappings(
                admin(), "ALL", PageRequest.of(0, 10));
        assertThat(page.getTotalElements()).isEqualTo(2);

        AdminCategoryMappingResponse item1 = page.getContent().stream()
                .filter(r -> r.mappingRequestId().equals(req1)).findFirst().orElseThrow();
        assertThat(item1.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(item1.globalCategoryId()).isEqualTo(global1.id());
        assertThat(item1.reviewReason()).isEqualTo("First rejection");

        AdminCategoryMappingResponse item2 = page.getContent().stream()
                .filter(r -> r.mappingRequestId().equals(req2)).findFirst().orElseThrow();
        assertThat(item2.status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(item2.globalCategoryId()).isEqualTo(global2.id());
        assertThat(item2.requestReason()).isEqualTo("Second attempt");
    }

    @Test
    void f33_adminListCategoryMappings_softDeletedStoreCategoryRemainsQueryable() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Cat", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store To Delete", null, global.id(), null, null, "To be deleted"));

        // Soft delete the store category
        service.deleteSellerCategory(seller(), store.id());

        // Admin mapping read still queries the historical request cleanly
        Page<AdminCategoryMappingResponse> page = service.getAdminCategoryMappings(
                admin(), "ALL", PageRequest.of(0, 10));

        assertThat(page.getTotalElements()).isEqualTo(1);
        AdminCategoryMappingResponse item = page.getContent().get(0);
        assertThat(item.mappingRequestId()).isEqualTo(store.mapping().currentRequestId());
        assertThat(item.name()).isEqualTo("Store To Delete");
        assertThat(item.description()).isEqualTo("To be deleted");
    }

    @Test
    void f34_adminGetCategoryMappingDetail_success() {
        ManagedCategoryResponse root = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Electronics", null));
        ManagedCategoryResponse leaf = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Monitors", root.id()));

        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("OLED Monitors", null, leaf.id(), null, "Store expansion", "Premium OLED gaming screens"));

        UUID reqId = store.mapping().currentRequestId();

        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store.id(), MappingReviewDecision.APPROVE, "Looks great"));

        AdminCategoryMappingResponse detail = service.getAdminCategoryMappingDetail(admin(), reqId);

        assertThat(detail.mappingRequestId()).isEqualTo(reqId);
        assertThat(detail.storeCategoryId()).isEqualTo(store.id());
        assertThat(detail.globalCategoryId()).isEqualTo(leaf.id());
        assertThat(detail.name()).isEqualTo("OLED Monitors");
        assertThat(detail.description()).isEqualTo("Premium OLED gaming screens");
        assertThat(detail.globalCategoryName()).isEqualTo("Electronics > Monitors");
        assertThat(detail.globalCategoryLevel()).isEqualTo(2);
        assertThat(detail.sellerId()).isEqualTo(sellerId);
        assertThat(detail.status()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(detail.requestReason()).isEqualTo("Store expansion");
        assertThat(detail.reviewedBy()).isEqualTo(adminId);
        assertThat(detail.reviewedAt()).isNotNull();
        assertThat(detail.reviewReason()).isEqualTo("Looks great");
    }

    @Test
    void f34_adminGetCategoryMappingDetail_historicalPreservedAfterSoftDelete() {
        ManagedCategoryResponse global = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Computers", null));
        ManagedCategoryResponse store = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Laptops Store", null, global.id(), null, "Sell laptops", "All kinds of laptops"));

        UUID reqId = store.mapping().currentRequestId();

        // Reject request
        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(store.id(), MappingReviewDecision.REJECT, "Needs more store proof"));

        // Soft delete the store category
        service.deleteSellerCategory(seller(), store.id());

        // Historical mapping detail still accessible
        AdminCategoryMappingResponse detail = service.getAdminCategoryMappingDetail(admin(), reqId);

        assertThat(detail.mappingRequestId()).isEqualTo(reqId);
        assertThat(detail.name()).isEqualTo("Laptops Store");
        assertThat(detail.description()).isEqualTo("All kinds of laptops");
        assertThat(detail.status()).isEqualTo(StoreCategoryGlobalMappingStatus.REJECTED);
        assertThat(detail.reviewReason()).isEqualTo("Needs more store proof");
        assertThat(detail.globalCategoryName()).isEqualTo("Computers");
    }

    @Test
    void f34_adminGetCategoryMappingDetail_notFoundThrows404() {
        UUID nonExistentId = UUID.randomUUID();
        assertThatThrownBy(() -> service.getAdminCategoryMappingDetail(admin(), nonExistentId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND);
    }
}

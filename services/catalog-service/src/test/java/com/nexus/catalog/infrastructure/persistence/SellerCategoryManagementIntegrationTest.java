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
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse;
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
class SellerCategoryManagementIntegrationTest {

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
    void clean() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.products RESTART IDENTITY CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.categories RESTART IDENTITY CASCADE");
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.outbox_event");
    }

    // F37: Seller creates store category with PENDING mapping and independent request UUID
    @Test
    void f37_sellerCreateStoreCategory_createsPendingMappingAndIndependentRequestId() {
        ManagedCategoryResponse globalCat = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Root", null));

        ManagedCategoryResponse storeCat = service.createStoreCategory(
                seller(),
                new CreateStoreCategoryCommand(
                        "Bespoke Keyboards",
                        null,
                        globalCat.id(),
                        null,
                        "New keyboard store",
                        "Custom mechanical keyboards and accessories"
                )
        );

        assertThat(storeCat.id()).isNotNull();
        assertThat(storeCat.name()).isEqualTo("Bespoke Keyboards");
        assertThat(storeCat.sellerId()).isEqualTo(sellerId);
        assertThat(storeCat.mapping()).isNotNull();
        assertThat(storeCat.mapping().status()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(storeCat.mapping().currentRequestId()).isNotNull();
        assertThat(storeCat.mapping().currentRequestId()).isNotEqualTo(storeCat.id());

        // Verify description persisted in categories table
        String categoryDesc = jdbcTemplate.queryForObject(
                "SELECT description FROM catalog_svc.categories WHERE id = ?",
                String.class, storeCat.id()
        );
        assertThat(categoryDesc).isEqualTo("Custom mechanical keyboards and accessories");

        // Verify category_mapping_requests row
        String requestStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?",
                String.class, storeCat.mapping().currentRequestId()
        );
        assertThat(requestStatus).isEqualTo("PENDING");

        String requestReason = jdbcTemplate.queryForObject(
                "SELECT request_reason FROM catalog_svc.category_mapping_requests WHERE id = ?",
                String.class, storeCat.mapping().currentRequestId()
        );
        assertThat(requestReason).isEqualTo("New keyboard store");
    }

    @Test
    void f37_sellerCreateStoreCategory_persistsNullDescriptionWhenOmitted() {
        ManagedCategoryResponse globalCat = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Root 2", null));

        ManagedCategoryResponse storeCat = service.createStoreCategory(
                seller(),
                new CreateStoreCategoryCommand("Store Without Desc", null, globalCat.id(), null, null)
        );

        String categoryDesc = jdbcTemplate.queryForObject(
                "SELECT description FROM catalog_svc.categories WHERE id = ?",
                String.class, storeCat.id()
        );
        assertThat(categoryDesc).isNull();
    }

    // F37: Max depth level 3 and reject level 4
    @Test
    void f37_sellerCreateStoreCategory_rejectsExceedingMaxDepth() {
        ManagedCategoryResponse globalCat = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Root", null));

        ManagedCategoryResponse storeL1 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("L1 Keyboards", null, globalCat.id(), null, null));
        ManagedCategoryResponse storeL2 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("L2 Switches", storeL1.id(), globalCat.id(), null, null));
        ManagedCategoryResponse storeL3 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("L3 Linear", storeL2.id(), globalCat.id(), null, null));

        assertThat(storeL3.level()).isEqualTo(3);

        // Attempting to create L4 must fail
        assertThatThrownBy(() -> service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("L4 Lubed", storeL3.id(), globalCat.id(), null, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
    }

    // F38: Seller list store categories with status filter, pagination, and productCount
    @Test
    void f38_sellerListCategories_filtersByMappingStatus_andComputesProductCount() {
        ManagedCategoryResponse globalCat = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Haute Horology", null));

        ManagedCategoryResponse storeCat1 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Cat 1", null, globalCat.id(), null, null));
        ManagedCategoryResponse storeCat2 = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Cat 2", null, globalCat.id(), null, null));

        // Admin approves storeCat1
        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(storeCat1.id(), MappingReviewDecision.APPROVE, "Taxonomy OK"));

        // Insert product associated with storeCat1
        UUID prodId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status)
                VALUES (?, ?, ?, 'Rolex Submariner', 'NEW', 15000000, 'ACTIVE')
                """, prodId, storeCat1.id(), sellerId);

        // Query status=ALL
        Page<SellerCategoryResponse> allResult = service.getSellerCategories(seller(), "ALL", PageRequest.of(0, 10));
        assertThat(allResult.getTotalElements()).isEqualTo(2);

        // Query status=APPROVED
        Page<SellerCategoryResponse> approvedResult = service.getSellerCategories(seller(), "APPROVED", PageRequest.of(0, 10));
        assertThat(approvedResult.getTotalElements()).isEqualTo(1);
        SellerCategoryResponse approvedCat = approvedResult.getContent().get(0);
        assertThat(approvedCat.storeCategoryId()).isEqualTo(storeCat1.id());
        assertThat(approvedCat.mappingStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.APPROVED);
        assertThat(approvedCat.globalCategoryName()).isEqualTo("Haute Horology");
        assertThat(approvedCat.productCount()).isEqualTo(1);

        // Query status=PENDING
        Page<SellerCategoryResponse> pendingResult = service.getSellerCategories(seller(), "PENDING", PageRequest.of(0, 10));
        assertThat(pendingResult.getTotalElements()).isEqualTo(1);
        assertThat(pendingResult.getContent().get(0).storeCategoryId()).isEqualTo(storeCat2.id());
        assertThat(pendingResult.getContent().get(0).productCount()).isEqualTo(0);
    }

    // F39: Seller Update Name & Resubmit rejected mapping
    @Test
    void f39_sellerUpdateNameAndResubmitMapping_success() {
        ManagedCategoryResponse global1 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Cat 1", null));
        ManagedCategoryResponse global2 = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Cat 2", null));

        ManagedCategoryResponse storeCat = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Old Name", null, global1.id(), null, null, "Initial Description"));

        // 1. Metadata update (Name only -> description preserved)
        SellerCategoryResponse updatedName = service.updateSellerCategory(
                seller(), storeCat.id(), "New Name", null, null, null);
        assertThat(updatedName.name()).isEqualTo("New Name");
        assertThat(updatedName.description()).isEqualTo("Initial Description");

        // 1b. Metadata update (Description only -> name preserved and no mapping resubmit)
        SellerCategoryResponse updatedDesc = service.updateSellerCategory(
                seller(), storeCat.id(), null, null, "Updated Description", null);
        assertThat(updatedDesc.name()).isEqualTo("New Name");
        assertThat(updatedDesc.description()).isEqualTo("Updated Description");
        assertThat(updatedDesc.mappingStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);

        String descInDb = jdbcTemplate.queryForObject(
                "SELECT description FROM catalog_svc.categories WHERE id = ?",
                String.class, storeCat.id()
        );
        assertThat(descInDb).isEqualTo("Updated Description");

        // 2. Reject mapping
        service.reviewStoreCategoryMapping(
                admin(), new ReviewStoreCategoryMappingCommand(storeCat.id(), MappingReviewDecision.REJECT, "Wrong branch"));

        // 3. Resubmit mapping to global2
        UUID oldRequestId = storeCat.mapping().currentRequestId();
        SellerCategoryResponse resubmitted = service.updateSellerCategory(
                seller(), storeCat.id(), null, global2.id(), null, "Resubmitting to global2");

        assertThat(resubmitted.mappingStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(resubmitted.globalCategoryId()).isEqualTo(global2.id());
        assertThat(resubmitted.mappingRequestId()).isNotEqualTo(oldRequestId);
        assertThat(resubmitted.description()).isEqualTo("Updated Description");

        // Verify old request remains REJECTED
        String oldReqStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?",
                String.class, oldRequestId
        );
        assertThat(oldReqStatus).isEqualTo("REJECTED");

        // Verify new request is PENDING
        String newReqStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.category_mapping_requests WHERE id = ?",
                String.class, resubmitted.mappingRequestId()
        );
        assertThat(newReqStatus).isEqualTo("PENDING");
    }

    // F40: Seller Delete category with guards and soft delete preserving history
    @Test
    void f40_sellerDeleteCategory_softDeletes_andPreservesHistory() {
        ManagedCategoryResponse globalCat = service.createGlobalCategory(
                admin(), new CreateGlobalCategoryCommand("Global Root", null));

        ManagedCategoryResponse storeParent = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Parent", null, globalCat.id(), null, null));
        ManagedCategoryResponse storeChild = service.createStoreCategory(
                seller(), new CreateStoreCategoryCommand("Store Child", storeParent.id(), globalCat.id(), null, null));

        // Guard 1: Deleting parent blocked when child exists
        assertThatThrownBy(() -> service.deleteSellerCategory(seller(), storeParent.id()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_DELETE_CONFLICT));

        // Delete child
        service.deleteSellerCategory(seller(), storeChild.id());

        // Verify child is soft deleted
        String childStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.categories WHERE id = ?",
                String.class, storeChild.id()
        );
        assertThat(childStatus).isEqualTo("INACTIVE");

        // Verify mapping and request history still exist in database
        Integer mappingCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.store_category_global_mappings WHERE store_category_id = ?",
                Integer.class, storeChild.id()
        );
        assertThat(mappingCount).isEqualTo(1);

        Integer requestCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM catalog_svc.category_mapping_requests WHERE store_category_id = ?",
                Integer.class, storeChild.id()
        );
        assertThat(requestCount).isEqualTo(1);
    }
}

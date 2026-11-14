package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional
class CategoryMappingRequestPersistenceIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
    }

    @Autowired
    private CategoryMappingRequestJpaRepository requestRepository;

    @Autowired
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    private UUID globalCategoryId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        CategoryJpaEntity global = categoryRepository.save(CategoryJpaEntity.builder()
                .name("Global Tech " + UUID.randomUUID())
                .level(1)
                .scope(CategoryScope.GLOBAL)
                .status("ACTIVE")
                .build());
        globalCategoryId = global.getId();
        sellerId = UUID.randomUUID();
    }

    @Test
    void savesAndRetrievesCategoryMappingRequestSuccessfully() {
        CategoryJpaEntity store = createStoreCategory("Store Audio");

        UUID requestId = UUID.randomUUID();
        CategoryMappingRequestJpaEntity request = CategoryMappingRequestJpaEntity.builder()
                .id(requestId)
                .storeCategoryId(store.getId())
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestReason("Initial seller mapping request")
                .build();

        CategoryMappingRequestJpaEntity saved = requestRepository.save(request);
        assertThat(saved.getId()).isEqualTo(requestId);
        assertThat(saved.getVersion()).isZero();
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.getUpdatedAt()).isNotNull();

        // Also save mapping so V6 deferred invariants pass at transaction end
        mappingRepository.save(StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(store.getId())
                .currentRequestId(requestId)
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build());

        Optional<CategoryMappingRequestJpaEntity> found = requestRepository.findById(requestId);
        assertThat(found).isPresent();
        assertThat(found.get().getStoreCategoryId()).isEqualTo(store.getId());
        assertThat(found.get().getGlobalCategoryId()).isEqualTo(globalCategoryId);
        assertThat(found.get().getStatus()).isEqualTo(StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(found.get().getRequestReason()).isEqualTo("Initial seller mapping request");
    }

    @Test
    void findsByStoreCategoryIdAndStatusAndExistence() {
        CategoryJpaEntity store = createStoreCategory("Store Keyboards");

        UUID req1 = UUID.randomUUID();
        requestRepository.save(CategoryMappingRequestJpaEntity.builder()
                .id(req1)
                .storeCategoryId(store.getId())
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build());

        mappingRepository.save(StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(store.getId())
                .currentRequestId(req1)
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build());

        assertThat(requestRepository.existsByStoreCategoryIdAndStatus(
                store.getId(), StoreCategoryGlobalMappingStatus.PENDING)).isTrue();
        assertThat(requestRepository.existsByStoreCategoryIdAndStatus(
                store.getId(), StoreCategoryGlobalMappingStatus.APPROVED)).isFalse();

        Optional<CategoryMappingRequestJpaEntity> pending = requestRepository.findByStoreCategoryIdAndStatus(
                store.getId(), StoreCategoryGlobalMappingStatus.PENDING);
        assertThat(pending).isPresent();
        assertThat(pending.get().getId()).isEqualTo(req1);

        assertThat(requestRepository.existsByGlobalCategoryId(globalCategoryId)).isTrue();
        assertThat(requestRepository.existsByStoreCategoryId(store.getId())).isTrue();
    }

    @Test
    void findsMappingByCurrentRequestId() {
        CategoryJpaEntity store = createStoreCategory("Store Mice");

        UUID reqId = UUID.randomUUID();
        requestRepository.save(CategoryMappingRequestJpaEntity.builder()
                .id(reqId)
                .storeCategoryId(store.getId())
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build());

        StoreCategoryGlobalMappingJpaEntity mapping = StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(store.getId())
                .currentRequestId(reqId)
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build();
        mappingRepository.save(mapping);

        Optional<StoreCategoryGlobalMappingJpaEntity> foundMapping =
                mappingRepository.findByCurrentRequestId(reqId);
        assertThat(foundMapping).isPresent();
        assertThat(foundMapping.get().getStoreCategoryId()).isEqualTo(store.getId());
        assertThat(foundMapping.get().getCurrentRequestId()).isEqualTo(reqId);
    }

    @Test
    void tracksHistoryInDescendingRequestedAtOrder() {
        CategoryJpaEntity store = createStoreCategory("Store Monitors");

        UUID req1 = UUID.randomUUID();
        requestRepository.save(CategoryMappingRequestJpaEntity.builder()
                .id(req1)
                .storeCategoryId(store.getId())
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.REJECTED)
                .requestedBy(sellerId)
                .requestedAt(Instant.now().minusSeconds(3600))
                .reviewedBy(UUID.randomUUID())
                .reviewedAt(Instant.now().minusSeconds(3500))
                .reviewReason("Wrong global category")
                .build());

        UUID req2 = UUID.randomUUID();
        requestRepository.save(CategoryMappingRequestJpaEntity.builder()
                .id(req2)
                .storeCategoryId(store.getId())
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .requestedAt(Instant.now())
                .requestReason("Resubmitted with proper details")
                .build());

        mappingRepository.save(StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(store.getId())
                .currentRequestId(req2)
                .globalCategoryId(globalCategoryId)
                .status(StoreCategoryGlobalMappingStatus.PENDING)
                .requestedBy(sellerId)
                .build());

        List<CategoryMappingRequestJpaEntity> history =
                requestRepository.findByStoreCategoryIdOrderByRequestedAtDesc(store.getId());
        assertThat(history).hasSize(2);
        assertThat(history.get(0).getId()).isEqualTo(req2);
        assertThat(history.get(1).getId()).isEqualTo(req1);
    }

    private CategoryJpaEntity createStoreCategory(String name) {
        return categoryRepository.save(CategoryJpaEntity.builder()
                .name(name + " " + UUID.randomUUID())
                .level(1)
                .scope(CategoryScope.STORE)
                .sellerId(sellerId)
                .status("ACTIVE")
                .build());
    }
}

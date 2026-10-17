package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.ProductModerationService;
import com.nexus.catalog.application.service.ProductModerationServiceImpl;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductHideAuditAction;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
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
@Import(ProductModerationServiceImpl.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class ProductModerationIntegrationTest {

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
    private ProductModerationService moderationService;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private ProductHideStateJpaRepository hideStateRepository;

    @Autowired
    private ProductHideAuditJpaRepository hideAuditRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void resetProducts() {
        jdbcTemplate.execute("TRUNCATE TABLE catalog_svc.products RESTART IDENTITY CASCADE");
    }

    @Test
    void adminHideAndUnhideOnlyChangeModerationStateAndAppendAudit() {
        ProductJpaEntity product = createProduct();
        ProductJpaEntity productInSameCategory = createProduct();
        UUID originalCategoryId = product.getCategoryId();
        membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.current(
                product.getId(), originalCategoryId, product.getSellerId()));
        CategoryManagementActor admin = actor(CatalogActorRole.ADMIN);

        var hidden = moderationService.hideProduct(admin, new ProductHideCommand(product.getId(), " policy breach "));

        assertThat(hidden.hidden()).isTrue();
        assertThat(hidden.hideReason()).isEqualTo("policy breach");
        ProductJpaEntity unchangedProduct = productRepository.findById(product.getId()).orElseThrow();
        assertThat(unchangedProduct.getStatus()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(unchangedProduct.getDeletedAt()).isNull();
        assertThat(membershipRepository.findByIdProductId(product.getId()))
                .extracting(link -> link.getId().getCategoryId())
                .containsExactly(originalCategoryId);
        assertThat(hideStateRepository.findById(productInSameCategory.getId())).isEmpty();
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(productInSameCategory.getId()))
                .isEmpty();
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId()))
                .extracting(audit -> audit.getEventType())
                .containsExactly(ProductHideAuditAction.HIDE);

        var unhidden = moderationService.unhideProduct(admin, new ProductHideCommand(product.getId(), "re-reviewed"));

        assertThat(unhidden.hidden()).isFalse();
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId()))
                .extracting(audit -> audit.getEventType())
                .containsExactly(ProductHideAuditAction.HIDE, ProductHideAuditAction.UNHIDE);
    }

    @Test
    void rejectsNonAdminBlankReasonAndDuplicateTransitionsWithoutExtraAudit() {
        ProductJpaEntity product = createProduct();
        ProductHideCommand hide = new ProductHideCommand(product.getId(), "moderation reason");

        assertThatThrownBy(() -> moderationService.hideProduct(actor(CatalogActorRole.SELLER), hide))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_MODERATION_ACCESS));
        assertThatThrownBy(() -> moderationService.hideProduct(actor(CatalogActorRole.BUYER), hide))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_MODERATION_ACCESS));
        assertThatThrownBy(() -> moderationService.hideProduct(null, hide))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_MODERATION_ACCESS));
        assertThatThrownBy(() -> moderationService.hideProduct(actor(CatalogActorRole.ADMIN),
                new ProductHideCommand(product.getId(), "   ")))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));

        moderationService.hideProduct(actor(CatalogActorRole.ADMIN), hide);
        assertThatThrownBy(() -> moderationService.hideProduct(actor(CatalogActorRole.ADMIN), hide))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_HIDE_CONFLICT));
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId())).hasSize(1);

        assertThatThrownBy(() -> moderationService.unhideProduct(actor(CatalogActorRole.ADMIN),
                new ProductHideCommand(product.getId(), "  ")))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId())).hasSize(1);

        moderationService.unhideProduct(actor(CatalogActorRole.ADMIN), new ProductHideCommand(product.getId(), "approved"));
        assertThatThrownBy(() -> moderationService.unhideProduct(actor(CatalogActorRole.ADMIN),
                new ProductHideCommand(product.getId(), "duplicate")))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_HIDE_CONFLICT));
        assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId())).hasSize(2);
    }

    @Test
    void concurrentHideRequestsProduceOneTransitionAndOneAuditRecord() throws Exception {
        ProductJpaEntity product = createProduct();
        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> first = executor.submit(hide(product.getId(), startTogether));
            Future<Throwable> second = executor.submit(hide(product.getId(), startTogether));
            startTogether.countDown();

            Throwable firstResult = first.get(10, TimeUnit.SECONDS);
            Throwable secondResult = second.get(10, TimeUnit.SECONDS);
            assertThat(Stream.of(firstResult, secondResult).filter(result -> result == null).count()).isEqualTo(1);
            Throwable conflict = firstResult == null ? secondResult : firstResult;
            assertThat(conflict).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) conflict).getErrorCode()).isEqualTo(CatalogErrorCode.PRODUCT_HIDE_CONFLICT);
            assertThat(hideStateRepository.findById(product.getId())).hasValueSatisfying(state ->
                    assertThat(state.isHidden()).isTrue());
            assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId())).hasSize(1);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void concurrentHideAndUnhideSerializeIntoACompleteLegalAuditHistory() throws Exception {
        ProductJpaEntity product = createProduct();
        moderationService.hideProduct(actor(CatalogActorRole.ADMIN),
                new ProductHideCommand(product.getId(), "initial hide"));
        CountDownLatch startTogether = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Throwable> unhide = executor.submit(change(product.getId(), "concurrent unhide", startTogether, false));
            Future<Throwable> hide = executor.submit(change(product.getId(), "concurrent hide", startTogether, true));
            startTogether.countDown();

            assertThat(unhide.get(10, TimeUnit.SECONDS)).isNull();
            Throwable hideResult = hide.get(10, TimeUnit.SECONDS);
            if (hideResult != null) {
                assertThat(hideResult).isInstanceOf(BusinessException.class);
                assertThat(((BusinessException) hideResult).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_HIDE_CONFLICT);
            }
            assertThat(hideAuditRepository.findByProductIdOrderByOccurredAtAscAuditIdAsc(product.getId()))
                    .extracting(audit -> audit.getEventType())
                    .containsSubsequence(ProductHideAuditAction.HIDE, ProductHideAuditAction.UNHIDE)
                    .doesNotContainSequence(ProductHideAuditAction.HIDE, ProductHideAuditAction.HIDE);
        } finally {
            executor.shutdownNow();
        }
    }

    private Callable<Throwable> hide(UUID productId, CountDownLatch startTogether) {
        return change(productId, "concurrent moderation", startTogether, true);
    }

    private Callable<Throwable> change(
            UUID productId,
            String reason,
            CountDownLatch startTogether,
            boolean hide
    ) {
        return () -> {
            try {
                if (!startTogether.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timed out waiting to start moderation transition");
                }
                if (hide) {
                    moderationService.hideProduct(actor(CatalogActorRole.ADMIN), new ProductHideCommand(productId, reason));
                } else {
                    moderationService.unhideProduct(actor(CatalogActorRole.ADMIN), new ProductHideCommand(productId, reason));
                }
                return null;
            } catch (Throwable throwable) {
                return throwable;
            }
        };
    }

    private ProductJpaEntity createProduct() {
        UUID categoryId = jdbcTemplate.queryForObject("""
                SELECT id FROM catalog_svc.categories
                WHERE deleted_at IS NULL
                ORDER BY id
                LIMIT 1
                """, UUID.class);
        return productRepository.saveAndFlush(ProductJpaEntity.builder()
                .categoryId(categoryId)
                .sellerId(UUID.randomUUID())
                .createdBy(UUID.randomUUID())
                .name("Moderated product " + UUID.randomUUID())
                .description("Moderation fixture")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("100000"))
                .currency(ProductCurrencyPolicy.VND)
                .status(ProductStatus.ACTIVE)
                .build());
    }

    private CategoryManagementActor actor(CatalogActorRole role) {
        return new CategoryManagementActor(UUID.randomUUID(), role, "trusted-test-jwt");
    }
}

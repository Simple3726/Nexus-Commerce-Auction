package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.application.service.BuyerFavoritePropertyService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.entity.ReFavoritePropertyJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ReFavoritePropertySpringDataRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class BuyerFavoritePropertyPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ReFavoritePropertySpringDataRepository favoriteRepository;

    @Autowired
    private BuyerFavoritePropertyService favoritePropertyService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private CatalogClientPort catalogClientPort;

    @BeforeEach
    void setUpCatalogMocks() {
        reset(catalogClientPort);

        when(catalogClientPort.getPropertyDetails("prop-101")).thenReturn(new CatalogPropertyDetails(
                "prop-101",
                "Căn hộ 2PN Vinhomes",
                new BigDecimal("4500000000"),
                "Q.9, TP.HCM",
                2,
                2,
                "68m2",
                "ACTIVE",
                true
        ));
        when(catalogClientPort.getPropertyDetails("prop-102")).thenReturn(new CatalogPropertyDetails(
                "prop-102",
                "Căn hộ 3PN Vinhomes Grand Park",
                new BigDecimal("6200000000"),
                "Q.9, TP.HCM",
                3,
                2,
                "85m2",
                "ACTIVE",
                true
        ));
        when(catalogClientPort.getPropertyDetails("prop-103")).thenReturn(new CatalogPropertyDetails(
                "prop-103",
                "Biệt thự Đơn Lập Manhattan",
                new BigDecimal("18500000000"),
                "TP. Thủ Đức, TP.HCM",
                4,
                4,
                "250m2",
                "ACTIVE",
                true
        ));
    }

    @Test
    @DisplayName("Flyway V6 schema verification: re_favorite_property exists without re_property table or production seed data")
    void v6Schema_onlyCreatesReFavoritePropertyTableWithoutRePropertyMaster() {
        Integer favTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'commerce_svc' AND table_name = 're_favorite_property'",
                Integer.class
        );
        Integer propTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'commerce_svc' AND table_name = 're_property'",
                Integer.class
        );

        assertThat(favTableCount).isEqualTo(1);
        assertThat(propTableCount).isZero();
        assertThat(favoriteRepository.count()).isZero();
    }

    @Test
    @DisplayName("End-to-end persistence: Buyer adds favorites, filters/sorts before pagination, and deletes even when Catalog is down")
    void fullFavoriteLifecycle_andDeleteIndependentOfCatalog() {
        UUID buyerId = UUID.randomUUID();

        // 1. Add 3 favorites
        favoritePropertyService.addFavorite(buyerId, AddFavoritePropertyRequest.builder().propertyId("prop-102").build());
        favoritePropertyService.addFavorite(buyerId, AddFavoritePropertyRequest.builder().propertyId("prop-101").build());
        favoritePropertyService.addFavorite(buyerId, AddFavoritePropertyRequest.builder().propertyId("prop-103").build());

        // 2. Search "Vinhomes" (matches prop-101 and prop-102), sort by price_asc, page=1, limit=1
        FavoritePropertyListResponse page1 = favoritePropertyService.getFavorites(
                buyerId, 1, 1, "price_asc", "Vinhomes"
        );
        assertThat(page1.getItems()).hasSize(1);
        assertThat(page1.getItems().get(0).getPropertyId()).isEqualTo("prop-101");
        assertThat(page1.getPagination().getTotal()).isEqualTo(2);

        // 3. Simulate Catalog Service outage -> DELETE still succeeds for saved favorite
        when(catalogClientPort.getPropertyDetails("prop-102"))
                .thenThrow(new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));

        RemoveFavoritePropertyResponse removeResponse = favoritePropertyService.removeFavorite(buyerId, "prop-102");
        assertThat(removeResponse.getRemovedPropertyId()).isEqualTo("prop-102");
        assertThat(favoriteRepository.findByBuyerIdAndPropertyId(buyerId, "prop-102")).isEmpty();
    }

    @Test
    @DisplayName("Database uniqueness: inserting duplicate (buyer_id, property_id) violates unique constraint uq_re_favorite_buyer_property")
    void uniqueConstraint_enforced() {
        UUID buyerId = UUID.randomUUID();

        ReFavoritePropertyJpaEntity fav1 = ReFavoritePropertyJpaEntity.builder()
                .favoriteId("test-fav-1")
                .buyerId(buyerId)
                .propertyId("prop-101")
                .createdAt(Instant.now())
                .build();
        favoriteRepository.saveAndFlush(fav1);

        ReFavoritePropertyJpaEntity fav2 = ReFavoritePropertyJpaEntity.builder()
                .favoriteId("test-fav-2")
                .buyerId(buyerId)
                .propertyId("prop-101")
                .createdAt(Instant.now())
                .build();

        assertThatThrownBy(() -> favoriteRepository.saveAndFlush(fav2))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("Buyer isolation: Buyer A cannot see or delete Buyer B's favorites")
    void buyerIsolation_enforced() {
        UUID buyerA = UUID.randomUUID();
        UUID buyerB = UUID.randomUUID();

        AddFavoritePropertyResponse added = favoritePropertyService.addFavorite(
                buyerA,
                AddFavoritePropertyRequest.builder().propertyId("prop-103").build()
        );
        assertThat(added.getPropertyId()).isEqualTo("prop-103");

        // Buyer B checks favorites -> empty
        FavoritePropertyListResponse listB = favoritePropertyService.getFavorites(buyerB, 1, 9, null, null);
        assertThat(listB.getItems()).isEmpty();

        // Buyer B tries to delete Buyer A's favorite -> 404 RE_FAVORITE_NOT_FOUND
        assertThatThrownBy(() -> favoritePropertyService.removeFavorite(buyerB, "prop-103"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_FAVORITE_NOT_FOUND);
                });
    }
}

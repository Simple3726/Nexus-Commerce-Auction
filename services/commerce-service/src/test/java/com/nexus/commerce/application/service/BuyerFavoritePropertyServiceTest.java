package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.entity.ReFavoritePropertyJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ReFavoritePropertySpringDataRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BuyerFavoritePropertyServiceTest {

    @Mock
    private ReFavoritePropertySpringDataRepository favoriteRepository;

    @Mock
    private CatalogClientPort catalogClientPort;

    @InjectMocks
    private BuyerFavoritePropertyServiceImpl service;

    private UUID buyerId1;
    private CatalogPropertyDetails property101;
    private CatalogPropertyDetails property102;
    private CatalogPropertyDetails property103;
    private ReFavoritePropertyJpaEntity fav501;
    private ReFavoritePropertyJpaEntity fav502;
    private ReFavoritePropertyJpaEntity fav503;

    @BeforeEach
    void setUp() {
        buyerId1 = UUID.fromString("11111111-1111-4111-8111-111111111111");

        property101 = new CatalogPropertyDetails(
                "prop-101",
                "Căn hộ 2PN Vinhomes",
                new BigDecimal("4500000000"),
                "Q.9, TP.HCM",
                2,
                2,
                "68m2",
                "ACTIVE",
                true
        );

        property102 = new CatalogPropertyDetails(
                "prop-102",
                "Căn hộ 3PN Vinhomes Grand Park",
                new BigDecimal("6200000000"),
                "Q.9, TP.HCM",
                3,
                2,
                "85m2",
                "ACTIVE",
                true
        );

        property103 = new CatalogPropertyDetails(
                "prop-103",
                "Biệt thự Đơn Lập Thảo Điền",
                new BigDecimal("18500000000"),
                "TP. Thủ Đức, TP.HCM",
                4,
                4,
                "250m2",
                "ACTIVE",
                true
        );

        fav501 = ReFavoritePropertyJpaEntity.builder()
                .favoriteId("fav-501")
                .buyerId(buyerId1)
                .propertyId("prop-101")
                .createdAt(Instant.parse("2026-11-01T08:00:00Z"))
                .build();

        fav502 = ReFavoritePropertyJpaEntity.builder()
                .favoriteId("fav-502")
                .buyerId(buyerId1)
                .propertyId("prop-102")
                .createdAt(Instant.parse("2026-11-02T08:00:00Z"))
                .build();

        fav503 = ReFavoritePropertyJpaEntity.builder()
                .favoriteId("fav-503")
                .buyerId(buyerId1)
                .propertyId("prop-103")
                .createdAt(Instant.parse("2026-11-03T08:00:00Z"))
                .build();
    }

    // =========================================================================
    // GET FAVORITES
    // =========================================================================

    @Test
    @DisplayName("getFavorites: successfully returns paginated list of buyer favorites enriched from Catalog")
    void getFavorites_success_defaultPaginationAndSort() {
        when(favoriteRepository.findByBuyerIdOrderByCreatedAtDesc(buyerId1))
                .thenReturn(List.of(fav501));
        when(catalogClientPort.getPropertyDetails("prop-101"))
                .thenReturn(property101);

        FavoritePropertyListResponse response = service.getFavorites(buyerId1, 1, 9, null, null);

        assertThat(response).isNotNull();
        assertThat(response.getItems()).hasSize(1);
        var item = response.getItems().get(0);
        assertThat(item.getPropertyId()).isEqualTo("prop-101");
        assertThat(item.getTitle()).isEqualTo("Căn hộ 2PN Vinhomes");
        assertThat(item.getPrice()).isEqualByComparingTo("4500000000");
        assertThat(item.getLocation()).isEqualTo("Q.9, TP.HCM");
        assertThat(item.getSpecs().getBeds()).isEqualTo(2);
        assertThat(item.getSpecs().getBaths()).isEqualTo(2);
        assertThat(item.getSpecs().getArea()).isEqualTo("68m2");
        assertThat(item.getSavedAt()).isEqualTo(Instant.parse("2026-11-01T08:00:00Z"));

        assertThat(response.getPagination().getPage()).isEqualTo(1);
        assertThat(response.getPagination().getLimit()).isEqualTo(9);
        assertThat(response.getPagination().getTotal()).isEqualTo(1);
    }

    @Test
    @DisplayName("getFavorites: filters, sorts, and calculates total across full matching set BEFORE pagination")
    void getFavorites_filterSortAndTotalBeforePagination() {
        when(favoriteRepository.findByBuyerIdOrderByCreatedAtDesc(buyerId1))
                .thenReturn(List.of(fav503, fav502, fav501));
        when(catalogClientPort.getPropertyDetails("prop-101")).thenReturn(property101);
        when(catalogClientPort.getPropertyDetails("prop-102")).thenReturn(property102);
        when(catalogClientPort.getPropertyDetails("prop-103")).thenReturn(property103);

        // Search "Vinhomes" matches prop-101 (4.5B) and prop-102 (6.2B), excludes prop-103.
        // Request page=2, limit=1 with sort="price_asc" -> total must be 2, and page 2 item must be prop-102.
        FavoritePropertyListResponse response = service.getFavorites(buyerId1, 2, 1, "price_asc", "  Vinhomes  ");

        assertThat(response.getPagination().getPage()).isEqualTo(2);
        assertThat(response.getPagination().getLimit()).isEqualTo(1);
        assertThat(response.getPagination().getTotal()).isEqualTo(2);
        assertThat(response.getItems()).hasSize(1);
        assertThat(response.getItems().get(0).getPropertyId()).isEqualTo("prop-102");
    }

    @Test
    @DisplayName("getFavorites: propagates CATALOG_SERVICE_UNAVAILABLE when Catalog is down")
    void getFavorites_catalogUnavailable_throws503() {
        when(favoriteRepository.findByBuyerIdOrderByCreatedAtDesc(buyerId1))
                .thenReturn(List.of(fav501));
        when(catalogClientPort.getPropertyDetails("prop-101"))
                .thenThrow(new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));

        assertThatThrownBy(() -> service.getFavorites(buyerId1, 1, 9, null, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
                });
    }

    @Test
    @DisplayName("getFavorites: throws Forbidden exception when buyerId is null")
    void getFavorites_nullBuyer_throwsForbidden() {
        assertThatThrownBy(() -> service.getFavorites(null, 1, 9, null, null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Authentication is required");
    }

    // =========================================================================
    // ADD FAVORITE
    // =========================================================================

    @Test
    @DisplayName("addFavorite: verifies property via Catalog and saves favorite record")
    void addFavorite_success() {
        when(catalogClientPort.getPropertyDetails("prop-102")).thenReturn(property102);
        when(favoriteRepository.existsByBuyerIdAndPropertyId(buyerId1, "prop-102")).thenReturn(false);
        when(favoriteRepository.saveAndFlush(any(ReFavoritePropertyJpaEntity.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        AddFavoritePropertyResponse response = service.addFavorite(buyerId1, request);

        assertThat(response).isNotNull();
        assertThat(response.getFavoriteId()).startsWith("fav-");
        assertThat(response.getPropertyId()).isEqualTo("prop-102");
        assertThat(response.getCreatedAt()).isNotNull();

        verify(favoriteRepository).saveAndFlush(any(ReFavoritePropertyJpaEntity.class));
    }

    @Test
    @DisplayName("addFavorite: throws RE_PROPERTY_NOT_FOUND when Catalog returns 404")
    void addFavorite_propertyNotFoundInCatalog_throwsException() {
        when(catalogClientPort.getPropertyDetails("prop-999"))
                .thenThrow(new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND));

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-999")
                .build();

        assertThatThrownBy(() -> service.addFavorite(buyerId1, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
                });

        verify(favoriteRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("addFavorite: throws CATALOG_SERVICE_UNAVAILABLE when Catalog service is unreachable")
    void addFavorite_catalogUnavailable_throwsException() {
        when(catalogClientPort.getPropertyDetails("prop-102"))
                .thenThrow(new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        assertThatThrownBy(() -> service.addFavorite(buyerId1, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
                });

        verify(favoriteRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("addFavorite: throws RE_PROPERTY_NOT_AVAILABLE when Catalog property status is INACTIVE or SOLD")
    void addFavorite_propertyNotAvailable_throwsException() {
        CatalogPropertyDetails inactiveProperty = new CatalogPropertyDetails(
                "prop-inactive",
                "Inactive Villa",
                new BigDecimal("10000000000"),
                "TP.HCM",
                4,
                3,
                "200m2",
                "INACTIVE",
                true
        );
        when(catalogClientPort.getPropertyDetails("prop-inactive")).thenReturn(inactiveProperty);

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-inactive")
                .build();

        assertThatThrownBy(() -> service.addFavorite(buyerId1, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_PROPERTY_NOT_AVAILABLE);
                });

        verify(favoriteRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("addFavorite: throws RE_FAVORITE_ALREADY_EXISTS when property is already in favorites")
    void addFavorite_alreadyExists_throwsException() {
        when(catalogClientPort.getPropertyDetails("prop-101")).thenReturn(property101);
        when(favoriteRepository.existsByBuyerIdAndPropertyId(buyerId1, "prop-101")).thenReturn(true);

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-101")
                .build();

        assertThatThrownBy(() -> service.addFavorite(buyerId1, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_FAVORITE_ALREADY_EXISTS);
                });

        verify(favoriteRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("addFavorite: concurrent duplicate insert caught by unique constraint is converted to RE_FAVORITE_ALREADY_EXISTS")
    void addFavorite_concurrentDuplicate_dataIntegrityViolation_handledGracefully() {
        when(catalogClientPort.getPropertyDetails("prop-102")).thenReturn(property102);
        when(favoriteRepository.existsByBuyerIdAndPropertyId(buyerId1, "prop-102")).thenReturn(false);
        when(favoriteRepository.saveAndFlush(any(ReFavoritePropertyJpaEntity.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint uq_re_favorite_buyer_property"));

        AddFavoritePropertyRequest request = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        assertThatThrownBy(() -> service.addFavorite(buyerId1, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_FAVORITE_ALREADY_EXISTS);
                });
    }

    // =========================================================================
    // REMOVE FAVORITE
    // =========================================================================

    @Test
    @DisplayName("removeFavorite: removes favorite owned by buyer without calling Catalog Service")
    void removeFavorite_success_doesNotDependOnCatalog() {
        when(favoriteRepository.findByBuyerIdAndPropertyId(buyerId1, "prop-101"))
                .thenReturn(Optional.of(fav501));

        RemoveFavoritePropertyResponse response = service.removeFavorite(buyerId1, "prop-101");

        assertThat(response).isNotNull();
        assertThat(response.getRemovedPropertyId()).isEqualTo("prop-101");
        verify(favoriteRepository).delete(fav501);
        verifyNoInteractions(catalogClientPort);
    }

    @Test
    @DisplayName("removeFavorite: throws RE_FAVORITE_NOT_FOUND when favorite does not exist for this buyer")
    void removeFavorite_notFound_throwsException() {
        when(favoriteRepository.findByBuyerIdAndPropertyId(buyerId1, "prop-999"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.removeFavorite(buyerId1, "prop-999"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(CommerceErrorCode.RE_FAVORITE_NOT_FOUND);
                });

        verify(favoriteRepository, never()).delete(any());
        verifyNoInteractions(catalogClientPort);
    }
}

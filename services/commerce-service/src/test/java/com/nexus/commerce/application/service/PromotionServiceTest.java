package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.commerce.infrastructure.persistence.OrderDiscountJpaRepository;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PromotionServiceTest {

    @Mock
    private CouponJpaRepository couponRepository;

    @Mock
    private OrderDiscountJpaRepository orderDiscountRepository;

    @Mock
    private CheckoutSpringDataRepository checkoutSpringDataRepository;

    @InjectMocks
    private PromotionServiceImpl promotionService;

    private CouponJpaEntity mockCoupon;
    private UUID couponId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        couponId = UUID.randomUUID();
        sellerId = UUID.randomUUID();

        mockCoupon = CouponJpaEntity.builder()
                .couponId(couponId)
                .code("SUMMER2026")
                .name("Summer Mega Sale")
                .description("Summer Mega Sale Campaign")
                .creatorRole("ADMIN")
                .sellerId(null)
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(20))
                .discountLabel("20% OFF")
                .minSpend(BigDecimal.valueOf(50000))
                .maxCap(BigDecimal.valueOf(100000))
                .usageLimit(1000)
                .usageLimitPerUser(1)
                .usedCount(150)
                .isPublic(true)
                .status("ACTIVE")
                .dateRange("Jun 01 - Jun 30")
                .scope("GLOBAL")
                .targetAudience("All Verified Customers")
                .categories("[\"All Global Categories\"]")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    void getAllPromotions_returnsNormalizedList() {
        when(couponRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(mockCoupon));

        List<PromotionResponse> result = promotionService.getAllPromotions();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getCode()).isEqualTo("SUMMER2026");
        assertThat(result.get(0).getDiscountValue()).isEqualByComparingTo(BigDecimal.valueOf(20));
        assertThat(result.get(0).getMinSpendValue()).isEqualByComparingTo(BigDecimal.valueOf(50000));
    }

    @Test
    void getPromotionById_found_returnsResponse() {
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));

        PromotionResponse result = promotionService.getPromotionById(couponId);

        assertThat(result.getId()).isEqualTo(couponId.toString());
        assertThat(result.getCode()).isEqualTo("SUMMER2026");
    }

    @Test
    void getPromotionById_notFound_throwsBusinessException() {
        when(couponRepository.findById(couponId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> promotionService.getPromotionById(couponId))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void createPromotion_success() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("WINTER30")
                .name("Winter Holiday Special")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(30))
                .limit(500)
                .build();

        when(couponRepository.existsByCodeIgnoreCase("WINTER30")).thenReturn(false);
        when(couponRepository.save(any(CouponJpaEntity.class))).thenAnswer(invocation -> {
            CouponJpaEntity entity = invocation.getArgument(0);
            entity.setCouponId(UUID.randomUUID());
            entity.setCreatedAt(Instant.now());
            entity.setUpdatedAt(Instant.now());
            return entity;
        });

        PromotionResponse result = promotionService.createPromotion(request);

        assertThat(result.getCode()).isEqualTo("WINTER30");
        assertThat(result.getName()).isEqualTo("Winter Holiday Special");
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void createPromotion_duplicateCode_throwsConflict() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("SUMMER2026")
                .name("Duplicate Campaign")
                .build();

        when(couponRepository.existsByCodeIgnoreCase("SUMMER2026")).thenReturn(true);

        assertThatThrownBy(() -> promotionService.createPromotion(request))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void updatePromotion_success() {
        UpdatePromotionRequest request = UpdatePromotionRequest.builder()
                .name("Summer Super Mega Sale")
                .status("SCHEDULED")
                .build();

        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));
        when(couponRepository.save(any(CouponJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PromotionResponse result = promotionService.updatePromotion(couponId, request);

        assertThat(result.getName()).isEqualTo("Summer Super Mega Sale");
        assertThat(result.getStatus()).isEqualTo("SCHEDULED");
    }

    @Test
    @DisplayName("Safe Delete: physically deletes when unused and not referenced")
    void deletePromotion_physicallyDeletesWhenUnusedAndUnreferenced() {
        mockCoupon.setUsedCount(0);
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));
        when(orderDiscountRepository.existsByCouponId(couponId)).thenReturn(false);
        when(checkoutSpringDataRepository.existsByCouponId(couponId)).thenReturn(false);

        promotionService.deletePromotion(couponId);

        verify(couponRepository).delete(mockCoupon);
        verify(couponRepository).flush();
    }

    @Test
    @DisplayName("Safe Delete: soft-deactivates when coupon was already used or referenced")
    void deletePromotion_softDeactivatesWhenReferenced() {
        mockCoupon.setUsedCount(10);
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));

        promotionService.deletePromotion(couponId);

        assertThat(mockCoupon.getStatus()).isEqualTo("INACTIVE");
        assertThat(mockCoupon.getIsPublic()).isFalse();
        verify(couponRepository).save(mockCoupon);
        verify(couponRepository, never()).delete(any());
    }

    @Test
    @DisplayName("Safe Delete: soft-deactivates when usedCount is 0 but referenced in order_discount")
    void deletePromotion_softDeactivatesWhenReferencedInOrders() {
        mockCoupon.setUsedCount(0);
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));
        when(orderDiscountRepository.existsByCouponId(couponId)).thenReturn(true);

        promotionService.deletePromotion(couponId);

        assertThat(mockCoupon.getStatus()).isEqualTo("INACTIVE");
        assertThat(mockCoupon.getIsPublic()).isFalse();
        verify(couponRepository).save(mockCoupon);
        verify(couponRepository, never()).delete(any());
    }

    @Test
    @DisplayName("Safe Delete: soft-deactivates when usedCount is 0 but referenced in checkout")
    void deletePromotion_softDeactivatesWhenReferencedInCheckouts() {
        mockCoupon.setUsedCount(0);
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));
        when(orderDiscountRepository.existsByCouponId(couponId)).thenReturn(false);
        when(checkoutSpringDataRepository.existsByCouponId(couponId)).thenReturn(true);

        promotionService.deletePromotion(couponId);

        assertThat(mockCoupon.getStatus()).isEqualTo("INACTIVE");
        assertThat(mockCoupon.getIsPublic()).isFalse();
        verify(couponRepository).save(mockCoupon);
        verify(couponRepository, never()).delete(any());
    }

    @Test
    @DisplayName("Total Usage Limit <= 0 throws COM_INVALID_REQUEST (400 Bad Request)")
    void createAdminPromotion_zeroLimit_throwsBadRequest() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("ADMINZERO")
                .name("Zero Limit Promo")
                .scope("GLOBAL")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(10))
                .limit(0)
                .build();

        assertThatThrownBy(() -> promotionService.createAdminPromotion(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Total usage limit must be at least 1");
    }

    @Test
    @DisplayName("Usage Limit Per User <= 0 throws COM_INVALID_REQUEST (400 Bad Request)")
    void createAdminPromotion_zeroLimitPerUser_throwsBadRequest() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("ADMINUSERZERO")
                .name("Zero User Limit Promo")
                .scope("GLOBAL")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(10))
                .limit(100)
                .usageLimitPerUser(0)
                .build();

        assertThatThrownBy(() -> promotionService.createAdminPromotion(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Usage limit per user must be at least 1");
    }

    @Test
    @DisplayName("Usage Limit null is allowed and signifies unlimited usage")
    void createAdminPromotion_nullLimit_allowsUnlimited() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("ADMINUNLIMITED")
                .name("Unlimited Campaign")
                .scope("GLOBAL")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(10))
                .limit(null)
                .build();

        when(couponRepository.existsByCodeIgnoreCase("ADMINUNLIMITED")).thenReturn(false);
        when(couponRepository.save(any(CouponJpaEntity.class))).thenAnswer(i -> {
            CouponJpaEntity e = i.getArgument(0);
            e.setCouponId(UUID.randomUUID());
            return e;
        });

        PromotionResponse response = promotionService.createAdminPromotion(request);

        assertThat(response.getLimit()).isNull();
        assertThat(response.getUsageLimitPerUser()).isEqualTo(1);
    }

    // =========================================================================
    // ADMIN GLOBAL PROMOTION TESTS
    // =========================================================================

    @Test
    void createAdminPromotion_validGlobalScope_success() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("ADMIN10")
                .name("Admin Global Sale")
                .scope("GLOBAL")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(10))
                .startDate("2026-06-01")
                .endDate("2026-06-30")
                .build();

        when(couponRepository.existsByCodeIgnoreCase("ADMIN10")).thenReturn(false);
        when(couponRepository.save(any(CouponJpaEntity.class))).thenAnswer(i -> {
            CouponJpaEntity e = i.getArgument(0);
            e.setCouponId(UUID.randomUUID());
            return e;
        });

        PromotionResponse response = promotionService.createAdminPromotion(request);

        assertThat(response.getCode()).isEqualTo("ADMIN10");
        assertThat(response.getCreatorRole()).isEqualTo("ADMIN");
        assertThat(response.getSellerId()).isNull();
        assertThat(response.getScope()).isEqualTo("GLOBAL");
    }

    @Test
    void createAdminPromotion_withSellerScope_throwsInvalidRequest() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("ADMIN_STORE")
                .name("Admin Invalid Store Scope")
                .scope("SHOP_ALL")
                .discountValue(BigDecimal.valueOf(10))
                .build();

        assertThatThrownBy(() -> promotionService.createAdminPromotion(request))
                .isInstanceOf(BusinessException.class);
    }

    // =========================================================================
    // SELLER STORE PROMOTION TESTS
    // =========================================================================

    @Test
    void createSellerPromotion_validShopAll_forcesSellerRoleAndId() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("SHOP20")
                .name("Shop All Items")
                .scope("SHOP_ALL")
                .discountType("FIXED_AMOUNT")
                .discountValue(BigDecimal.valueOf(20000))
                .limit(200)
                .build();

        when(couponRepository.existsByCodeIgnoreCase("SHOP20")).thenReturn(false);
        when(couponRepository.save(any(CouponJpaEntity.class))).thenAnswer(i -> {
            CouponJpaEntity e = i.getArgument(0);
            e.setCouponId(UUID.randomUUID());
            return e;
        });

        PromotionResponse response = promotionService.createSellerPromotion(sellerId, request);

        assertThat(response.getCode()).isEqualTo("SHOP20");
        assertThat(response.getCreatorRole()).isEqualTo("SELLER");
        assertThat(response.getSellerId()).isEqualTo(sellerId.toString());
        assertThat(response.getScope()).isEqualTo("SHOP_ALL");
    }

    @Test
    void createSellerPromotion_withGlobalScope_throwsInvalidRequest() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("SHOP_GLOBAL")
                .name("Shop Attempting Global")
                .scope("GLOBAL")
                .discountValue(BigDecimal.valueOf(10))
                .build();

        assertThatThrownBy(() -> promotionService.createSellerPromotion(sellerId, request))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void createSellerPromotion_shopProductWithoutTargets_throwsInvalidRequest() {
        CreatePromotionRequest request = CreatePromotionRequest.builder()
                .code("SHOP_PROD")
                .name("Shop Product Missing Targets")
                .scope("SHOP_PRODUCT")
                .discountValue(BigDecimal.valueOf(10))
                .build();

        assertThatThrownBy(() -> promotionService.createSellerPromotion(sellerId, request))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void getSellerPromotions_returnsOnlyOwnStorePromotions() {
        CouponJpaEntity storeCoupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("STORE1")
                .creatorRole("SELLER")
                .sellerId(sellerId)
                .scope("SHOP_ALL")
                .status("ACTIVE")
                .build();

        when(couponRepository.findByCreatorRoleAndSellerIdOrderByCreatedAtDesc("SELLER", sellerId))
                .thenReturn(List.of(storeCoupon));

        List<PromotionResponse> result = promotionService.getSellerPromotions(sellerId, null, null, null);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getCode()).isEqualTo("STORE1");
        assertThat(result.get(0).getSellerId()).isEqualTo(sellerId.toString());
    }

    @Test
    void getSellerPromotionById_otherSeller_throwsForbidden() {
        UUID otherSellerId = UUID.randomUUID();
        CouponJpaEntity otherStoreCoupon = CouponJpaEntity.builder()
                .couponId(couponId)
                .code("OTHER_STORE")
                .creatorRole("SELLER")
                .sellerId(otherSellerId)
                .build();

        when(couponRepository.findById(couponId)).thenReturn(Optional.of(otherStoreCoupon));

        assertThatThrownBy(() -> promotionService.getSellerPromotionById(sellerId, couponId))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void updateSellerPromotion_otherSeller_throwsForbidden() {
        UUID otherSellerId = UUID.randomUUID();
        CouponJpaEntity otherStoreCoupon = CouponJpaEntity.builder()
                .couponId(couponId)
                .code("OTHER_STORE")
                .creatorRole("SELLER")
                .sellerId(otherSellerId)
                .build();

        when(couponRepository.findById(couponId)).thenReturn(Optional.of(otherStoreCoupon));

        UpdatePromotionRequest request = UpdatePromotionRequest.builder().name("New Name").build();

        assertThatThrownBy(() -> promotionService.updateSellerPromotion(sellerId, couponId, request))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void deleteSellerPromotion_otherSeller_throwsForbidden() {
        UUID otherSellerId = UUID.randomUUID();
        CouponJpaEntity otherStoreCoupon = CouponJpaEntity.builder()
                .couponId(couponId)
                .code("OTHER_STORE")
                .creatorRole("SELLER")
                .sellerId(otherSellerId)
                .build();

        when(couponRepository.findById(couponId)).thenReturn(Optional.of(otherStoreCoupon));

        assertThatThrownBy(() -> promotionService.deleteSellerPromotion(sellerId, couponId))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void getAvailablePromotions_filtersExpiredFuturePausedAndPrivate() {
        Instant now = Instant.now();

        CouponJpaEntity valid = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("VALID")
                .status("ACTIVE")
                .isPublic(true)
                .startsAt(now.minus(1, ChronoUnit.DAYS))
                .endsAt(now.plus(1, ChronoUnit.DAYS))
                .usageLimit(100)
                .usedCount(10)
                .build();

        CouponJpaEntity future = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("FUTURE")
                .status("ACTIVE")
                .isPublic(true)
                .startsAt(now.plus(1, ChronoUnit.DAYS))
                .build();

        CouponJpaEntity expired = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("EXPIRED")
                .status("ACTIVE")
                .isPublic(true)
                .endsAt(now.minus(1, ChronoUnit.DAYS))
                .build();

        CouponJpaEntity depleted = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("DEPLETED")
                .status("ACTIVE")
                .isPublic(true)
                .usageLimit(50)
                .usedCount(50)
                .build();

        CouponJpaEntity privateCoupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("PRIVATE")
                .status("ACTIVE")
                .isPublic(false)
                .build();

        when(couponRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc("ACTIVE"))
                .thenReturn(List.of(valid, future, expired, depleted, privateCoupon));

        List<PromotionResponse> available = promotionService.getAvailablePromotions(null, null);

        assertThat(available).hasSize(1);
        assertThat(available.get(0).getCode()).isEqualTo("VALID");
    }

    @Test
    void getAvailablePromotions_filterByGlobalAndStoreScope() {
        CouponJpaEntity adminGlobal = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("GLOBAL10")
                .creatorRole("ADMIN")
                .scope("GLOBAL")
                .status("ACTIVE")
                .isPublic(true)
                .build();

        UUID sellerId = UUID.randomUUID();
        CouponJpaEntity sellerStore = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("STORE10")
                .creatorRole("SELLER")
                .sellerId(sellerId)
                .scope("SHOP_ALL")
                .status("ACTIVE")
                .isPublic(true)
                .build();

        when(couponRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc("ACTIVE"))
                .thenReturn(List.of(adminGlobal, sellerStore));

        List<PromotionResponse> globalOnly = promotionService.getAvailablePromotions(null, "GLOBAL");
        assertThat(globalOnly).hasSize(1);
        assertThat(globalOnly.get(0).getCode()).isEqualTo("GLOBAL10");

        List<PromotionResponse> storeOnly = promotionService.getAvailablePromotions(null, "STORE");
        assertThat(storeOnly).hasSize(1);
        assertThat(storeOnly.get(0).getCode()).isEqualTo("STORE10");
    }
}

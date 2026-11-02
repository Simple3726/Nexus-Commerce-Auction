package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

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
class PromotionServiceTest {

    @Mock
    private CouponJpaRepository couponRepository;

    @InjectMocks
    private PromotionServiceImpl promotionService;

    private CouponJpaEntity mockCoupon;
    private UUID couponId;

    @BeforeEach
    void setUp() {
        couponId = UUID.randomUUID();
        mockCoupon = CouponJpaEntity.builder()
                .couponId(couponId)
                .code("SUMMER2026")
                .name("Summer Mega Sale")
                .discountType("PERCENTAGE")
                .discountValue(BigDecimal.valueOf(20))
                .discountLabel("20% OFF")
                .minSpend(BigDecimal.valueOf(50))
                .maxCap(BigDecimal.valueOf(100))
                .usageLimit(1000)
                .usedCount(150)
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
        assertThat(result.get(0).getMinSpend()).isEqualTo("$50.00");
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
    void deletePromotion_setsStatusExpired() {
        when(couponRepository.findById(couponId)).thenReturn(Optional.of(mockCoupon));

        promotionService.deletePromotion(couponId);

        assertThat(mockCoupon.getStatus()).isEqualTo("EXPIRED");
        verify(couponRepository).save(mockCoupon);
    }
}

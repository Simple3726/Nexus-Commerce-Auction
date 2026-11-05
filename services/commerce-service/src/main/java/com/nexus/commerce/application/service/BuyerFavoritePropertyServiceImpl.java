package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyItemResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.PropertySpecsDto;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.entity.ReFavoritePropertyJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ReFavoritePropertySpringDataRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Slf4j
@Service
@RequiredArgsConstructor
public class BuyerFavoritePropertyServiceImpl implements BuyerFavoritePropertyService {

    private final ReFavoritePropertySpringDataRepository favoriteRepository;
    private final CatalogClientPort catalogClientPort;

    @Override
    @Transactional(readOnly = true)
    public FavoritePropertyListResponse getFavorites(UUID buyerId, int page, int limit, String sort, String search) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }

        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(limit, 100));
        String normalizedSearch = (search != null && !search.isBlank())
                ? search.trim().toLowerCase(Locale.ROOT)
                : null;

        List<ReFavoritePropertyJpaEntity> allFavorites = favoriteRepository.findByBuyerIdOrderByCreatedAtDesc(buyerId);
        List<FavoritePropertyItemResponse> enrichedItems = new ArrayList<>(allFavorites.size());

        for (ReFavoritePropertyJpaEntity fav : allFavorites) {
            try {
                CatalogPropertyDetails property = catalogClientPort.getPropertyDetails(fav.getPropertyId());
                if (property != null) {
                    enrichedItems.add(toItemResponse(fav, property));
                }
            } catch (BusinessException ex) {
                if (ex.getErrorCode() == CommerceErrorCode.RE_PROPERTY_NOT_FOUND) {
                    log.warn("Property {} saved in favorites for buyer {} no longer exists in Catalog; skipping.",
                            fav.getPropertyId(), buyerId);
                } else {
                    throw ex;
                }
            }
        }

        // 1. Filter across the full matching set BEFORE pagination
        List<FavoritePropertyItemResponse> filtered = enrichedItems.stream()
                .filter(item -> matchesSearch(item, normalizedSearch))
                .sorted(resolveComparator(sort))
                .toList();

        // 2. Compute total on the full filtered result set BEFORE slicing page
        long total = filtered.size();
        int fromIndex = Math.min(pageIndex * pageSize, filtered.size());
        int toIndex = Math.min(fromIndex + pageSize, filtered.size());
        List<FavoritePropertyItemResponse> pageItems = filtered.subList(fromIndex, toIndex);

        return FavoritePropertyListResponse.builder()
                .items(pageItems)
                .pagination(FavoritePropertyListResponse.PaginationDto.builder()
                        .page(Math.max(1, page))
                        .limit(pageSize)
                        .total(total)
                        .build())
                .build();
    }

    @Override
    @Transactional
    public AddFavoritePropertyResponse addFavorite(UUID buyerId, AddFavoritePropertyRequest request) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }
        if (request == null || request.getPropertyId() == null || request.getPropertyId().isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "propertyId is required");
        }

        String propertyId = request.getPropertyId().trim();

        // Verify property existence and eligibility via official Catalog Service
        CatalogPropertyDetails property = catalogClientPort.getPropertyDetails(propertyId);
        if (property == null) {
            throw new BusinessException(
                    CommerceErrorCode.RE_PROPERTY_NOT_FOUND,
                    "Real estate property not found in Catalog: " + propertyId
            );
        }

        if (Boolean.FALSE.equals(property.realEstateCategory())) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Product does not belong to Real Estate category: " + propertyId
            );
        }

        if (!property.isAvailable()) {
            throw new BusinessException(
                    CommerceErrorCode.RE_PROPERTY_NOT_AVAILABLE,
                    "Property is not available for favorites: " + propertyId
            );
        }

        if (favoriteRepository.existsByBuyerIdAndPropertyId(buyerId, propertyId)) {
            throw new BusinessException(
                    CommerceErrorCode.RE_FAVORITE_ALREADY_EXISTS,
                    "Property is already in favorites list: " + propertyId
            );
        }

        String favoriteId = generateFavoriteId();
        ReFavoritePropertyJpaEntity entity = ReFavoritePropertyJpaEntity.builder()
                .favoriteId(favoriteId)
                .buyerId(buyerId)
                .propertyId(propertyId)
                .createdAt(Instant.now())
                .build();

        try {
            ReFavoritePropertyJpaEntity saved = favoriteRepository.saveAndFlush(entity);
            log.info("Buyer {} added property {} to favorites with id {}", buyerId, propertyId, saved.getFavoriteId());
            return AddFavoritePropertyResponse.builder()
                    .favoriteId(saved.getFavoriteId())
                    .propertyId(saved.getPropertyId())
                    .createdAt(saved.getCreatedAt())
                    .build();
        } catch (DataIntegrityViolationException ex) {
            log.warn("Concurrent duplicate favorite for buyer {} and property {}: {}", buyerId, propertyId, ex.getMessage());
            throw new BusinessException(
                    CommerceErrorCode.RE_FAVORITE_ALREADY_EXISTS,
                    "Property is already in favorites list: " + propertyId
            );
        }
    }

    @Override
    @Transactional
    public RemoveFavoritePropertyResponse removeFavorite(UUID buyerId, String propertyId) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }
        if (propertyId == null || propertyId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "propertyId is required");
        }

        String cleanPropertyId = propertyId.trim();
        // Removing a saved favorite does NOT depend on Catalog Service availability
        ReFavoritePropertyJpaEntity favorite = favoriteRepository
                .findByBuyerIdAndPropertyId(buyerId, cleanPropertyId)
                .orElseThrow(() -> new BusinessException(
                        CommerceErrorCode.RE_FAVORITE_NOT_FOUND,
                        "Favorite property record not found for property: " + cleanPropertyId
                ));

        favoriteRepository.delete(favorite);
        log.info("Buyer {} removed property {} from favorites (favoriteId: {})", buyerId, cleanPropertyId, favorite.getFavoriteId());

        return RemoveFavoritePropertyResponse.builder()
                .removedPropertyId(cleanPropertyId)
                .build();
    }

    private boolean matchesSearch(FavoritePropertyItemResponse item, String normalizedSearch) {
        if (normalizedSearch == null || normalizedSearch.isEmpty()) {
            return true;
        }
        boolean titleMatch = item.getTitle() != null
                && item.getTitle().toLowerCase(Locale.ROOT).contains(normalizedSearch);
        boolean locationMatch = item.getLocation() != null
                && item.getLocation().toLowerCase(Locale.ROOT).contains(normalizedSearch);
        return titleMatch || locationMatch;
    }

    private Comparator<FavoritePropertyItemResponse> resolveComparator(String sort) {
        Comparator<FavoritePropertyItemResponse> bySavedDesc = Comparator.comparing(
                FavoritePropertyItemResponse::getSavedAt,
                Comparator.nullsLast(Comparator.reverseOrder())
        );

        if (sort == null || sort.isBlank()) {
            return bySavedDesc;
        }

        String s = sort.trim().toLowerCase(Locale.ROOT);
        return switch (s) {
            case "price_asc" -> Comparator.comparing(
                    FavoritePropertyItemResponse::getPrice,
                    Comparator.nullsLast(Comparator.naturalOrder())
            ).thenComparing(bySavedDesc);
            case "price_desc" -> Comparator.comparing(
                    FavoritePropertyItemResponse::getPrice,
                    Comparator.nullsLast(Comparator.reverseOrder())
            ).thenComparing(bySavedDesc);
            case "saved_asc", "oldest", "saved_at_asc" -> Comparator.comparing(
                    FavoritePropertyItemResponse::getSavedAt,
                    Comparator.nullsLast(Comparator.naturalOrder())
            );
            default -> bySavedDesc;
        };
    }

    private FavoritePropertyItemResponse toItemResponse(
            ReFavoritePropertyJpaEntity fav,
            CatalogPropertyDetails property
    ) {
        return FavoritePropertyItemResponse.builder()
                .propertyId(fav.getPropertyId())
                .title(property.title())
                .price(property.price())
                .location(property.location())
                .specs(PropertySpecsDto.builder()
                        .beds(property.beds())
                        .baths(property.baths())
                        .area(property.area())
                        .build())
                .savedAt(fav.getCreatedAt())
                .build();
    }

    private String generateFavoriteId() {
        String favId = "fav-" + ThreadLocalRandom.current().nextInt(500, 999);
        while (favoriteRepository.existsById(favId)) {
            favId = "fav-" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }
        return favId;
    }
}

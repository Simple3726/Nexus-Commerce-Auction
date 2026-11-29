package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AuctionRepository {

    Optional<Auction> findById(UUID id);

    default boolean existsBySlug(String slug) {
        return false;
    }

    default Optional<Auction> findBySlug(String slug) {
        return Optional.empty();
    }

    default Optional<UUID> findIdBySlug(String slug) {
        return Optional.empty();
    }

    Auction save(Auction a);

    default boolean existsOpenAuctionBySkuId(UUID skuId) {
        return false;
    }

    default boolean existsOpenAuctionByProductId(UUID productId) {
        return false;
    }

    default boolean existsAnyAuctionByProductId(UUID productId) {
        return false;
    }

    default long countAuctionsByProductId(UUID productId) {
        return 0L;
    }

    default long countOpenAuctionsByProductId(UUID productId) {
        return 0L;
    }

    default boolean existsAnyAuctionBySkuId(UUID skuId) {
        return false;
    }

    default long countAuctionsBySkuId(UUID skuId) {
        return 0L;
    }

    default long countOpenAuctionsBySkuId(UUID skuId) {
        return 0L;
    }

    default long countOpenAuctionsBySellerId(UUID sellerId) {
        return 0L;
    }

    default boolean isAllowedBidder(UUID auctionId, UUID userId) {
        return false;
    }

    default Set<UUID> findAllowedBidderIds(UUID auctionId) {
        return Set.of();
    }

    default void replaceAllowedBidders(UUID auctionId, Collection<UUID> userIds) {
    }

    default Page<Auction> findBySellerWithFilters(UUID sellerId, AuctionStatus status, String keyword, Pageable pageable) {
        return Page.empty();
    }

    default Page<Auction> findByAdminWithFilters(AuctionStatus status, UUID sellerId, VisibilityType visibility, String keyword, Pageable pageable) {
        return Page.empty();
    }

    default List<Object[]> getSellerStatsGroupedByStatus(UUID sellerId) {
        return List.of();
    }

    default List<Object[]> getAdminStatsGroupedByStatus(UUID sellerId, VisibilityType visibility, String keyword) {
        return List.of();
    }

    default Page<Auction> findDiscoveryAuctions(
            Collection<AuctionStatus> statuses,
            boolean filterByStatus,
            String keyword,
            UUID viewerId,
            boolean isAdmin,
            Pageable pageable
    ) {
        return Page.empty();
    }

    default List<Auction> findAllByIds(Collection<UUID> ids) {
        return List.of();
    }

    default List<Auction> findActiveWinningByBidderExcluding(UUID bidderId, UUID excludeAuctionId) {
        return List.of();
    }
}

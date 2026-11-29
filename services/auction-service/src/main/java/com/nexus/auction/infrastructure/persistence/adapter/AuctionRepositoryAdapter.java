package com.nexus.auction.infrastructure.persistence.adapter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionCertificate;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderEntity;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionAllowedBidderJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AuctionRepositoryAdapter implements AuctionRepository {

    private static final Logger log = LoggerFactory.getLogger(AuctionRepositoryAdapter.class);

    private static final List<AuctionStatus> OPEN_STATUSES =
            List.of(AuctionStatus.SCHEDULED, AuctionStatus.ACTIVE);

    private final AuctionJpaRepository jpa;
    private final AuctionAllowedBidderJpaRepository allowedBidderJpa;
    private final ObjectMapper objectMapper;

    public AuctionRepositoryAdapter(AuctionJpaRepository jpa) {
        this(jpa, null, new ObjectMapper());
    }

    @Autowired
    public AuctionRepositoryAdapter(
            AuctionJpaRepository jpa,
            AuctionAllowedBidderJpaRepository allowedBidderJpa
    ) {
        this(jpa, allowedBidderJpa, new ObjectMapper());
    }

    public AuctionRepositoryAdapter(
            AuctionJpaRepository jpa,
            AuctionAllowedBidderJpaRepository allowedBidderJpa,
            ObjectMapper objectMapper
    ) {
        this.jpa = jpa;
        this.allowedBidderJpa = allowedBidderJpa;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    @Override
    public Optional<Auction> findById(UUID id) {
        return jpa.findById(id).map(this::toDomain);
    }

    @Override
    public boolean existsBySlug(String slug) {
        if (slug == null || slug.isBlank()) {
            return false;
        }
        return jpa.existsBySlug(slug.trim());
    }

    @Override
    public Optional<Auction> findBySlug(String slug) {
        if (slug == null || slug.isBlank()) {
            return Optional.empty();
        }
        return jpa.findBySlug(slug.trim()).map(this::toDomain);
    }

    @Override
    public Optional<UUID> findIdBySlug(String slug) {
        if (slug == null || slug.isBlank()) {
            return Optional.empty();
        }
        return jpa.findIdBySlug(slug.trim());
    }

    @Override
    @Transactional
    public Auction save(Auction a) {
        AuctionEntity entity = toEntity(a);
        AuctionEntity saved = jpa.saveAndFlush(entity);

        if (allowedBidderJpa != null) {
            if (a.getVisibility() == VisibilityType.RESTRICTED) {
                replaceAllowedBidders(saved.getId(), a.getAllowedBidderIds());
            } else {
                allowedBidderJpa.deleteByAuctionId(saved.getId());
            }
        }
        return toDomain(saved, a.getAllowedBidderIds());
    }

    @Override
    public boolean existsOpenAuctionBySkuId(UUID skuId) {
        if (skuId == null) {
            return false;
        }
        return jpa.existsBySkuIdAndStatusIn(skuId, OPEN_STATUSES);
    }

    @Override
    public boolean existsOpenAuctionByProductId(UUID productId) {
        if (productId == null) {
            return false;
        }
        return jpa.existsByProductIdAndStatusIn(productId, OPEN_STATUSES);
    }

    @Override
    public boolean existsAnyAuctionByProductId(UUID productId) {
        if (productId == null) {
            return false;
        }
        return jpa.existsByProductId(productId);
    }

    @Override
    public long countAuctionsByProductId(UUID productId) {
        if (productId == null) {
            return 0L;
        }
        return jpa.countByProductId(productId);
    }

    @Override
    public long countOpenAuctionsByProductId(UUID productId) {
        if (productId == null) {
            return 0L;
        }
        return jpa.countByProductIdAndStatusIn(productId, OPEN_STATUSES);
    }

    @Override
    public boolean existsAnyAuctionBySkuId(UUID skuId) {
        if (skuId == null) {
            return false;
        }
        return jpa.existsBySkuId(skuId);
    }

    @Override
    public long countAuctionsBySkuId(UUID skuId) {
        if (skuId == null) {
            return 0L;
        }
        return jpa.countBySkuId(skuId);
    }

    @Override
    public long countOpenAuctionsBySkuId(UUID skuId) {
        if (skuId == null) {
            return 0L;
        }
        return jpa.countBySkuIdAndStatusIn(skuId, OPEN_STATUSES);
    }

    @Override
    public long countOpenAuctionsBySellerId(UUID sellerId) {
        if (sellerId == null) {
            return 0L;
        }
        return jpa.countBySellerIdAndStatusIn(sellerId, OPEN_STATUSES);
    }

    @Override
    public boolean isAllowedBidder(UUID auctionId, UUID userId) {
        if (allowedBidderJpa == null || auctionId == null || userId == null) {
            return false;
        }
        return allowedBidderJpa.existsByAuctionIdAndUserId(auctionId, userId);
    }

    @Override
    public Set<UUID> findAllowedBidderIds(UUID auctionId) {
        if (allowedBidderJpa == null || auctionId == null) {
            return Set.of();
        }
        List<AuctionAllowedBidderEntity> rows = allowedBidderJpa.findByAuctionId(auctionId);
        if (rows == null || rows.isEmpty()) {
            return Set.of();
        }
        return rows.stream()
                .map(AuctionAllowedBidderEntity::getUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    @Override
    @Transactional
    public void replaceAllowedBidders(UUID auctionId, Collection<UUID> userIds) {
        if (allowedBidderJpa == null || auctionId == null) {
            return;
        }
        allowedBidderJpa.deleteByAuctionId(auctionId);
        if (userIds != null && !userIds.isEmpty()) {
            Instant now = Instant.now();
            List<AuctionAllowedBidderEntity> entities = userIds.stream()
                    .distinct()
                    .map(uid -> new AuctionAllowedBidderEntity(auctionId, uid, now))
                    .toList();
            allowedBidderJpa.saveAll(entities);
        }
    }

    @Override
    public Page<Auction> findBySellerWithFilters(UUID sellerId, AuctionStatus status, String keyword, Pageable pageable) {
        if (sellerId == null) {
            return Page.empty(pageable);
        }
        String cleanKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;
        return jpa.findBySellerWithFilters(sellerId, status, cleanKeyword, pageable)
                .map(this::toDomain);
    }

    @Override
    public Page<Auction> findByAdminWithFilters(AuctionStatus status, UUID sellerId, VisibilityType visibility, String keyword, Pageable pageable) {
        String cleanKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;
        return jpa.findByAdminWithFilters(status, sellerId, visibility, cleanKeyword, pageable)
                .map(this::toDomain);
    }

    @Override
    public List<Object[]> getSellerStatsGroupedByStatus(UUID sellerId) {
        if (sellerId == null) {
            return List.of();
        }
        return jpa.getSellerStatsGroupedByStatus(sellerId);
    }

    @Override
    public List<Object[]> getAdminStatsGroupedByStatus(UUID sellerId, VisibilityType visibility, String keyword) {
        String cleanKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;
        return jpa.getAdminStatsGroupedByStatus(sellerId, visibility, cleanKeyword);
    }

    @Override
    public Page<Auction> findDiscoveryAuctions(
            Collection<AuctionStatus> statuses,
            boolean filterByStatus,
            String keyword,
            UUID viewerId,
            boolean isAdmin,
            Pageable pageable
    ) {
        Collection<AuctionStatus> queryStatuses = (statuses != null && !statuses.isEmpty())
                ? statuses
                : List.of(AuctionStatus.ACTIVE);

        if (viewerId == null && !isAdmin) {
            return jpa.findPublicDiscoveryAuctions(
                    queryStatuses,
                    filterByStatus,
                    keyword,
                    com.nexus.auction.domain.model.VisibilityType.PUBLIC,
                    pageable
            ).map(this::toDomain);
        }

        return jpa.findDiscoveryAuctions(
                queryStatuses,
                filterByStatus,
                keyword,
                viewerId,
                isAdmin,
                com.nexus.auction.domain.model.VisibilityType.PUBLIC,
                com.nexus.auction.domain.model.VisibilityType.RESTRICTED,
                pageable
        ).map(this::toDomain);
    }

    @Override
    public List<Auction> findAllByIds(Collection<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        return jpa.findAllById(ids).stream().map(this::toDomain).toList();
    }

    @Override
    public List<Auction> findActiveWinningByBidderExcluding(UUID bidderId, UUID excludeAuctionId) {
        if (bidderId == null) {
            return List.of();
        }
        UUID excludeId = excludeAuctionId != null ? excludeAuctionId : new UUID(0L, 0L);
        return jpa.findByStatusAndHighestBidderIdAndIdNot(AuctionStatus.ACTIVE, bidderId, excludeId)
                .stream()
                .map(this::toDomain)
                .toList();
    }

    public AuctionEntity toEntity(Auction a) {
        AuctionEntity entity = new AuctionEntity(
                a.getId(),
                a.getProductId(),
                a.getSkuId(),
                a.getSellerId(),
                a.getProductNameSnapshot(),
                a.getImageUrlSnapshot(),
                a.getStartingPrice(),
                a.getBidIncrement(),
                a.getVisibility(),
                a.getCurrentPrice(),
                a.getHighestBidderId(),
                a.getBidCount(),
                a.getStartTime(),
                a.getEndTime(),
                a.getOriginalEndTime(),
                a.getExtensionCount(),
                a.getMaxExtensions(),
                a.getStatus(),
                a.getCancelledAt(),
                a.getCancelledBy(),
                a.getCancelReason(),
                a.getCancelledByAdmin(),
                a.getWinnerId(),
                a.getFinalPrice(),
                a.getSettledAt(),
                a.getPaymentDeadlineAt(),
                a.getPaymentStatus(),
                a.getReservationId(),
                a.getVersion(),
                a.getCreatedAt(),
                a.getUpdatedAt(),
                a.getBuyNowPrice(),
                a.getReservePrice(),
                a.isDepositRequired(),
                a.getDepositAmount(),
                a.isEndedByBuyNow(),
                a.getFailReason()
        );
        AuctionCertificate cert = a.getCertificate();
        if (cert != null && !cert.isEmpty()) {
            entity.setCertificateCode(cert.certificateCode());
            entity.setCertificateInspector(cert.inspector());
            entity.setCertificateInspectionDate(cert.inspectionDate());
            entity.setCertificateStatusBadge(cert.statusBadge());
            entity.setCertificateSummary(cert.summary());
            entity.setCertificateFindings(serializeFindings(cert.findings()));
        } else {
            entity.setCertificateCode(null);
            entity.setCertificateInspector(null);
            entity.setCertificateInspectionDate(null);
            entity.setCertificateStatusBadge(null);
            entity.setCertificateSummary(null);
            entity.setCertificateFindings(null);
        }
        entity.setProductDescriptionSnapshot(a.getProductDescriptionSnapshot());
        entity.setProductConditionSnapshot(a.getProductConditionSnapshot());
        entity.setProductCategorySnapshot(a.getProductCategorySnapshot());
        entity.setSkuCodeSnapshot(a.getSkuCodeSnapshot());
        entity.setVariantNameSnapshot(a.getVariantNameSnapshot());
        entity.setImageUrlsSnapshot(serializeStringList(a.getImageUrlsSnapshot()));
        entity.setSellerNameSnapshot(a.getSellerNameSnapshot());
        entity.setSellerAvatarUrlSnapshot(a.getSellerAvatarUrlSnapshot());
        entity.setSellerStoreIdSnapshot(a.getSellerStoreIdSnapshot());
        entity.setSlug(a.getSlug());
        return entity;
    }

    public Auction toDomain(AuctionEntity e) {
        Set<UUID> allowedIds = (e.getVisibility() == VisibilityType.RESTRICTED)
                ? findAllowedBidderIds(e.getId())
                : Set.of();
        return toDomain(e, allowedIds);
    }

    private Auction toDomain(AuctionEntity e, Collection<UUID> allowedIds) {
        AuctionCertificate cert = null;
        if (e.getCertificateCode() != null || e.getCertificateInspector() != null
                || e.getCertificateInspectionDate() != null || e.getCertificateStatusBadge() != null
                || e.getCertificateSummary() != null || e.getCertificateFindings() != null) {
            cert = new AuctionCertificate(
                    e.getCertificateCode(),
                    e.getCertificateInspector(),
                    e.getCertificateInspectionDate(),
                    e.getCertificateStatusBadge(),
                    e.getCertificateSummary(),
                    deserializeFindings(e.getCertificateFindings())
            );
            if (cert.isEmpty()) {
                cert = null;
            }
        }
        Auction domain = new Auction(
                e.getId(),
                e.getProductId(),
                e.getSkuId(),
                e.getSellerId(),
                e.getProductNameSnapshot(),
                e.getImageUrlSnapshot(),
                e.getStartingPrice(),
                e.getBidIncrement(),
                e.getVisibility(),
                e.getCurrentPrice(),
                e.getHighestBidderId(),
                e.getBidCount(),
                e.getStartTime(),
                e.getEndTime(),
                e.getOriginalEndTime(),
                e.getExtensionCount(),
                e.getMaxExtensions(),
                e.getStatus(),
                e.getCancelledAt(),
                e.getCancelledBy(),
                e.getCancelReason(),
                e.getCancelledByAdmin(),
                e.getWinnerId(),
                e.getFinalPrice(),
                e.getSettledAt(),
                e.getPaymentDeadlineAt(),
                e.getPaymentStatus(),
                e.getReservationId(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt(),
                allowedIds,
                e.getBuyNowPrice(),
                e.getReservePrice(),
                e.isDepositRequired(),
                e.getDepositAmount(),
                e.isEndedByBuyNow(),
                e.getFailReason(),
                cert
        );
        domain.applyProductSellerSnapshot(
                e.getProductDescriptionSnapshot(),
                e.getProductConditionSnapshot(),
                e.getProductCategorySnapshot(),
                e.getSkuCodeSnapshot(),
                e.getVariantNameSnapshot(),
                deserializeStringList(e.getImageUrlsSnapshot()),
                e.getSellerNameSnapshot(),
                e.getSellerAvatarUrlSnapshot(),
                e.getSellerStoreIdSnapshot()
        );
        domain.setSlug(e.getSlug());
        return domain;
    }

    private String serializeStringList(List<String> values) {
        if (values == null || values.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(values);
        } catch (JsonProcessingException ex) {
            log.warn("Không thể serialize image_urls_snapshot sang JSON: {}", ex.getMessage());
            return null;
        }
    }

    private List<String> deserializeStringList(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (JsonProcessingException ex) {
            log.warn("Không thể deserialize image_urls_snapshot từ JSON: {}", ex.getMessage());
            return Collections.emptyList();
        }
    }

    private String serializeFindings(List<AuctionCertificate.FindingItem> findings) {
        if (findings == null || findings.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(findings);
        } catch (JsonProcessingException ex) {
            log.warn("Không thể serialize certificate findings sang JSON: {}", ex.getMessage());
            return null;
        }
    }

    private List<AuctionCertificate.FindingItem> deserializeFindings(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<AuctionCertificate.FindingItem>>() {});
        } catch (JsonProcessingException ex) {
            log.warn("Không thể deserialize certificate findings từ JSON: {}", ex.getMessage());
            return Collections.emptyList();
        }
    }
}

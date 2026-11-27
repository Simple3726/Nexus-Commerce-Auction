package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "user_interest_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserInterestProfileJpaEntity {

    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "top_domain", length = 50)
    private String topDomain;

    @Column(name = "top_domain_label", length = 150)
    private String topDomainLabel;

    @Column(name = "top_query_keyword", length = 150)
    private String topQueryKeyword;

    @Column(name = "domain_scores_json", nullable = false, columnDefinition = "TEXT")
    @Builder.Default
    private String domainScoresJson = "{}";

    @Column(name = "keyword_counts_json", nullable = false, columnDefinition = "TEXT")
    @Builder.Default
    private String keywordCountsJson = "{}";

    @Column(name = "preferred_brands_json", nullable = false, columnDefinition = "TEXT")
    @Builder.Default
    private String preferredBrandsJson = "[]";

    @Column(name = "last_max_price", precision = 15, scale = 2)
    private BigDecimal lastMaxPrice;

    @Column(name = "policy_accepted", nullable = false)
    @Builder.Default
    private boolean policyAccepted = false;

    @Column(name = "policy_version", length = 20)
    private String policyVersion;

    @Column(name = "policy_accepted_at")
    private Instant policyAcceptedAt;

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

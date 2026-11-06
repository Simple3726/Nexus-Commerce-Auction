package com.nexus.commerce.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "re_favorite_property",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_re_favorite_buyer_property", columnNames = {"buyer_id", "property_id"})
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReFavoritePropertyJpaEntity {

    @Id
    @Column(name = "favorite_id", length = 50, nullable = false)
    private String favoriteId;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "property_id", length = 50, nullable = false)
    private String propertyId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}

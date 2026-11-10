package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * Persistence entity for {@code category_attributes}. Used to validate and dynamically
 * register Product/Variant attribute definitions (scope, data type and allowed values).
 */
@Entity
@Table(name = "category_attributes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CategoryAttributeJpaEntity {

    public static final String SCOPE_PRODUCT = "PRODUCT";
    public static final String SCOPE_VARIANT = "VARIANT";

    public static final String TYPE_TEXT = "TEXT";
    public static final String TYPE_NUMBER = "NUMBER";
    public static final String TYPE_SELECT = "SELECT";

    @Id
    private UUID id;

    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    /** PRODUCT | VARIANT */
    @Column(nullable = false, length = 20)
    private String scope;

    /** TEXT | NUMBER | SELECT */
    @Column(name = "data_type", nullable = false, length = 20)
    private String dataType;

    /** Raw JSONB, usually a JSON array of strings, e.g. ["Black","Silver"]. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "allowed_values", columnDefinition = "jsonb")
    private String allowedValues;

    @Column(length = 20)
    private String unit;

    @Column(name = "is_required", nullable = false)
    private boolean required;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        if (this.updatedAt == null) {
            this.updatedAt = now;
        }
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }
}

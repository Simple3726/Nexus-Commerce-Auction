package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.infrastructure.persistence.VariantAttributeValueJpaEntity;

import java.util.UUID;

public record VariantAttributeResponse(
    UUID attributeId,
    String value
) {
    public static VariantAttributeResponse fromEntity(VariantAttributeValueJpaEntity entity) {
        return new VariantAttributeResponse(entity.getAttributeId(), entity.getValue());
    }
}


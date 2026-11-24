package com.nexus.user.domain.model.address;

public record AdminCatalogMetadata(
        String version,
        String administrativeModel,
        String effectiveFrom,
        int provinceCount,
        int wardCount,
        boolean spatialBoundaryAvailable,
        String sourceName,
        String checksum,
        String note
) {
    public AdminCatalogMetadata(
            String version,
            String administrativeModel,
            int provinceCount,
            boolean spatialBoundaryAvailable,
            String note
    ) {
        this(version, administrativeModel, null, provinceCount, 0, spatialBoundaryAvailable, null, null, note);
    }
}

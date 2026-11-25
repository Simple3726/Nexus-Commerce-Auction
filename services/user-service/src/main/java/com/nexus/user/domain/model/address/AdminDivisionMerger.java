package com.nexus.user.domain.model.address;

public record AdminDivisionMerger(
        String divisionType,
        String oldNexusCode,
        String oldOfficialCode,
        String oldName,
        String newNexusCode,
        String newOfficialCode,
        String newName,
        String legalBasis,
        String effectiveFrom,
        String notes
) {
}

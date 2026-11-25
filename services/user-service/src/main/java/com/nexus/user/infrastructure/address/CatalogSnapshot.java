package com.nexus.user.infrastructure.address;

import com.nexus.user.domain.model.address.*;

import java.util.*;

record CatalogSnapshot(
        AdminCatalogMetadata metadata,
        List<AdminProvince> provinces,
        Map<String, List<AdminWard>> wardsByProvinceCode,
        List<AdminDivisionMerger> mergers,
        boolean authoritative
) {
    CatalogSnapshot(
            AdminCatalogMetadata metadata,
            List<AdminProvince> provinces,
            Map<String, List<AdminWard>> wardsByProvinceCode,
            List<AdminDivisionMerger> mergers
    ) {
        this(metadata, provinces, wardsByProvinceCode, mergers, true);
    }

    CatalogSnapshot {
        provinces = provinces != null ? List.copyOf(provinces) : List.of();
        wardsByProvinceCode = wardsByProvinceCode != null ? Collections.unmodifiableMap(wardsByProvinceCode) : Map.of();
        mergers = mergers != null ? List.copyOf(mergers) : List.of();
    }

    List<AdminWard> listWardsByProvince(String provinceCodeOrName) {
        return findProvince(provinceCodeOrName)
                .map(p -> wardsByProvinceCode.getOrDefault(p.code(), List.of()))
                .orElse(List.of());
    }

    Optional<AdminProvince> findProvince(String codeOrName) {
        if (codeOrName == null || codeOrName.isBlank()) {
            return Optional.empty();
        }
        String raw = codeOrName.trim();
        String normTarget = AddressNormalizationUtils.normalizeAdminName(raw);

        for (AdminProvince province : provinces) {
            if (province.code().equalsIgnoreCase(raw)
                    || (province.officialCode() != null && province.officialCode().equalsIgnoreCase(raw))) {
                return Optional.of(province);
            }
            if (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(province.name()).equals(normTarget)) {
                return Optional.of(province);
            }
            if (!normTarget.isEmpty() && province.ghnProvinceName() != null
                    && AddressNormalizationUtils.normalizeAdminName(province.ghnProvinceName()).equals(normTarget)) {
                return Optional.of(province);
            }
            for (String alias : province.aliases()) {
                if (alias.equalsIgnoreCase(raw)
                        || (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(alias).equals(normTarget))) {
                    return Optional.of(province);
                }
            }
        }
        return Optional.empty();
    }

    Optional<AdminWard> findWard(String provinceCode, String wardCodeOrName) {
        if (provinceCode == null || provinceCode.isBlank() || wardCodeOrName == null || wardCodeOrName.isBlank()) {
            return Optional.empty();
        }
        List<AdminWard> wards = wardsByProvinceCode.getOrDefault(provinceCode, List.of());
        String raw = wardCodeOrName.trim();
        String normTarget = AddressNormalizationUtils.normalizeAdminName(raw);

        for (AdminWard ward : wards) {
            if (ward.code().equalsIgnoreCase(raw)
                    || (ward.officialCode() != null && ward.officialCode().equalsIgnoreCase(raw))) {
                return Optional.of(ward);
            }
            if (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(ward.name()).equals(normTarget)) {
                return Optional.of(ward);
            }
            if (!normTarget.isEmpty() && ward.ghnWardName() != null
                    && AddressNormalizationUtils.normalizeAdminName(ward.ghnWardName()).equals(normTarget)) {
                return Optional.of(ward);
            }
            for (String alias : ward.aliases()) {
                if (alias.equalsIgnoreCase(raw)
                        || (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(alias).equals(normTarget))) {
                    return Optional.of(ward);
                }
            }
        }
        return Optional.empty();
    }

    Optional<AdminDivisionMerger> findMerger(String divisionType, String legacyCodeOrName) {
        if (legacyCodeOrName == null || legacyCodeOrName.isBlank()) {
            return Optional.empty();
        }
        String raw = legacyCodeOrName.trim();
        String normTarget = AddressNormalizationUtils.normalizeAdminName(raw);
        for (AdminDivisionMerger merger : mergers) {
            if (divisionType != null && !divisionType.isBlank()
                    && !merger.divisionType().equalsIgnoreCase(divisionType.trim())) {
                continue;
            }
            if (merger.oldNexusCode().equalsIgnoreCase(raw)
                    || (merger.oldOfficialCode() != null && merger.oldOfficialCode().equalsIgnoreCase(raw))
                    || merger.oldName().equalsIgnoreCase(raw)
                    || (!normTarget.isEmpty() && AddressNormalizationUtils.normalizeAdminName(merger.oldName()).equals(normTarget))) {
                return Optional.of(merger);
            }
        }
        return Optional.empty();
    }
}

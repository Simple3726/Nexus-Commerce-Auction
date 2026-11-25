package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.util.*;

@Component("classpathAdministrativeDivisionCatalog")
public class VersionedAdministrativeDivisionCatalog implements AdministrativeDivisionCatalog {

    private static final String CATALOG_PATH = "address/vn-admin-divisions-v2.json";

    private final CatalogSnapshot snapshot;

    @Autowired
    public VersionedAdministrativeDivisionCatalog() {
        this(CATALOG_PATH);
    }

    public VersionedAdministrativeDivisionCatalog(String classpathResource) {
        try (InputStream is = new ClassPathResource(classpathResource).getInputStream()) {
            ObjectMapper mapper = new ObjectMapper();
            RawCatalog raw = mapper.readValue(is, RawCatalog.class);

            List<AdminProvince> loadedProvinces = new ArrayList<>();
            Map<String, List<AdminWard>> wardMap = new LinkedHashMap<>();
            int totalWards = 0;

            for (RawProvince p : raw.provinces()) {
                GhnMappingStatus pStatus = parseMappingStatus(p.ghnMappingStatus());
                String provOfficialCode = p.officialCode() != null ? p.officialCode() : stripPrefix(p.code());
                AdminProvince province = new AdminProvince(
                        p.code(),
                        provOfficialCode,
                        p.name(),
                        p.shortName() != null ? p.shortName() : p.name(),
                        p.divisionType(),
                        p.codename(),
                        p.ghnProvinceId(),
                        p.ghnProvinceName(),
                        pStatus,
                        p.aliases() != null ? List.copyOf(p.aliases()) : List.of()
                );
                loadedProvinces.add(province);

                List<AdminWard> wardList = new ArrayList<>();
                if (p.wards() != null) {
                    for (RawWard w : p.wards()) {
                        String wardOfficialCode = w.officialCode() != null ? w.officialCode() : stripWardPrefix(w.code());
                        wardList.add(new AdminWard(
                                w.code(),
                                wardOfficialCode,
                                p.code(),
                                w.name(),
                                w.shortName() != null ? w.shortName() : w.name(),
                                w.divisionType(),
                                w.codename(),
                                w.ghnWardId(),
                                w.ghnWardName(),
                                parseMappingStatus(w.ghnMappingStatus()),
                                w.aliases() != null ? List.copyOf(w.aliases()) : List.of()
                        ));
                    }
                }
                totalWards += wardList.size();
                wardMap.put(p.code(), List.copyOf(wardList));
            }

            List<AdminDivisionMerger> loadedMergers = new ArrayList<>();
            if (raw.mergers() != null) {
                for (RawMerger m : raw.mergers()) {
                    loadedMergers.add(new AdminDivisionMerger(
                            m.divisionType(),
                            m.oldNexusCode(),
                            m.oldOfficialCode(),
                            m.oldName(),
                            m.newNexusCode(),
                            m.newOfficialCode(),
                            m.newName(),
                            m.legalBasis(),
                            m.effectiveFrom(),
                            m.notes()
                    ));
                }
            }

            AdminCatalogMetadata metadata = new AdminCatalogMetadata(
                    raw.version(),
                    raw.administrativeModel(),
                    raw.effectiveFrom(),
                    loadedProvinces.size(),
                    raw.wardCount() > 0 ? raw.wardCount() : totalWards,
                    raw.spatialBoundaryAvailable(),
                    raw.sourceName(),
                    raw.checksum(),
                    raw.note()
            );
            this.snapshot = new CatalogSnapshot(metadata, loadedProvinces, wardMap, loadedMergers);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to load versioned Vietnam administrative catalog: " + classpathResource, ex);
        }
    }

    @Override
    public AdminCatalogMetadata metadata() {
        return snapshot.metadata();
    }

    @Override
    public List<AdminProvince> listProvinces() {
        return snapshot.provinces();
    }

    @Override
    public List<AdminWard> listWardsByProvince(String provinceCodeOrName) {
        return snapshot.listWardsByProvince(provinceCodeOrName);
    }

    @Override
    public Optional<AdminProvince> findProvince(String codeOrName) {
        return snapshot.findProvince(codeOrName);
    }

    @Override
    public Optional<AdminWard> findWard(String provinceCode, String wardCodeOrName) {
        return snapshot.findWard(provinceCode, wardCodeOrName);
    }

    @Override
    public List<AdminDivisionMerger> listMergers() {
        return snapshot.mergers();
    }

    @Override
    public Optional<AdminDivisionMerger> findMerger(String divisionType, String legacyCodeOrName) {
        return snapshot.findMerger(divisionType, legacyCodeOrName);
    }

    static GhnMappingStatus parseMappingStatus(String status) {
        if (status == null || status.isBlank()) {
            return GhnMappingStatus.UNMAPPED;
        }
        try {
            return GhnMappingStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return GhnMappingStatus.UNMAPPED;
        }
    }

    private static String stripPrefix(String code) {
        return (code != null && code.startsWith("VN-") && code.length() > 3) ? code.substring(3) : code;
    }

    private static String stripWardPrefix(String code) {
        if (code != null) {
            int dash = code.lastIndexOf('-');
            if (dash >= 0 && dash + 1 < code.length()) {
                return code.substring(dash + 1);
            }
        }
        return code;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record RawCatalog(
            String version,
            String administrativeModel,
            String effectiveFrom,
            int wardCount,
            boolean spatialBoundaryAvailable,
            String sourceName,
            String checksum,
            String note,
            List<RawProvince> provinces,
            List<RawMerger> mergers
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record RawProvince(
            String code,
            String officialCode,
            String name,
            String shortName,
            String divisionType,
            String codename,
            Long ghnProvinceId,
            String ghnProvinceName,
            String ghnMappingStatus,
            List<String> aliases,
            List<RawWard> wards
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record RawWard(
            String code,
            String officialCode,
            String name,
            String shortName,
            String divisionType,
            String codename,
            Long ghnWardId,
            String ghnWardName,
            String ghnMappingStatus,
            List<String> aliases
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record RawMerger(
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
    ) {}
}

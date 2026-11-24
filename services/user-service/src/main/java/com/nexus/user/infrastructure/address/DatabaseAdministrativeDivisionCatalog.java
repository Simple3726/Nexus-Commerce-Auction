package com.nexus.user.infrastructure.address;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.util.*;

@Slf4j
@Service
@Primary
public class DatabaseAdministrativeDivisionCatalog implements AdministrativeDivisionCatalog {

    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final AdministrativeDivisionCatalog fallbackCatalog;
    private final boolean allowClasspathFallback;
    private volatile CatalogSnapshot cachedSnapshot;

    public DatabaseAdministrativeDivisionCatalog(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Qualifier("classpathAdministrativeDivisionCatalog") AdministrativeDivisionCatalog fallbackCatalog
    ) {
        this(jdbcTemplate, objectMapper, fallbackCatalog, true);
    }

    @Autowired
    public DatabaseAdministrativeDivisionCatalog(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Qualifier("classpathAdministrativeDivisionCatalog") AdministrativeDivisionCatalog fallbackCatalog,
            @Value("${nexus.address.catalog.allow-classpath-fallback:true}") boolean allowClasspathFallback
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.fallbackCatalog = fallbackCatalog;
        this.allowClasspathFallback = allowClasspathFallback;
    }

    public void reload() {
        cachedSnapshot = null;
        getSnapshot();
    }

    @Override
    public boolean isAuthoritative() {
        return getSnapshot().authoritative();
    }

    @Override
    public AdminCatalogMetadata metadata() {
        return getSnapshot().metadata();
    }

    @Override
    public List<AdminProvince> listProvinces() {
        return getSnapshot().provinces();
    }

    @Override
    public List<AdminWard> listWardsByProvince(String provinceCodeOrName) {
        return getSnapshot().listWardsByProvince(provinceCodeOrName);
    }

    @Override
    public Optional<AdminProvince> findProvince(String codeOrName) {
        return getSnapshot().findProvince(codeOrName);
    }

    @Override
    public Optional<AdminWard> findWard(String provinceCode, String wardCodeOrName) {
        return getSnapshot().findWard(provinceCode, wardCodeOrName);
    }

    @Override
    public List<AdminDivisionMerger> listMergers() {
        return getSnapshot().mergers();
    }

    @Override
    public Optional<AdminDivisionMerger> findMerger(String divisionType, String legacyCodeOrName) {
        return getSnapshot().findMerger(divisionType, legacyCodeOrName);
    }

    private CatalogSnapshot getSnapshot() {
        CatalogSnapshot current = cachedSnapshot;
        if (current != null) {
            return current;
        }
        synchronized (this) {
            if (cachedSnapshot != null) {
                return cachedSnapshot;
            }
            CatalogSnapshot loaded = loadFromDatabaseOrFallback();
            cachedSnapshot = loaded;
            return loaded;
        }
    }

    private CatalogSnapshot loadFromDatabaseOrFallback() {
        final List<AdminCatalogMetadata> releases;
        try {
            releases = jdbcTemplate.query(
                    """
                    SELECT version, effective_from, source_name, checksum, province_count,
                           ward_count, spatial_boundary_available, note
                    FROM user_svc.admin_catalog_releases
                    WHERE is_active = TRUE
                    ORDER BY created_at DESC
                    """,
                    (rs, rowNum) -> {
                        Date effDate = rs.getDate("effective_from");
                        return new AdminCatalogMetadata(
                                rs.getString("version"),
                                "TWO_LEVEL",
                                effDate != null ? effDate.toLocalDate().toString() : null,
                                rs.getInt("province_count"),
                                rs.getInt("ward_count"),
                                rs.getBoolean("spatial_boundary_available"),
                                rs.getString("source_name"),
                                rs.getString("checksum"),
                                rs.getString("note")
                        );
                    }
            );
        } catch (DataAccessException ex) {
            if (!allowClasspathFallback) {
                throw new IllegalStateException("Authoritative PostgreSQL administrative catalog unavailable and fallback is disabled", ex);
            }
            log.warn("Could not query PostgreSQL administrative catalog ({}); returning non-authoritative degraded classpath fallback", ex.getMessage());
            return degradedFallback("PostgreSQL administrative catalog unavailable: " + ex.getMessage());
        }

        if (releases.size() > 1) {
            throw new IllegalStateException("Multiple active administrative catalog releases found (" + releases.size() + "); expected exactly 1");
        }
        if (releases.isEmpty()) {
            if (!allowClasspathFallback) {
                throw new IllegalStateException("No active administrative catalog release found in user_svc.admin_catalog_releases");
            }
            log.warn("No active release in user_svc.admin_catalog_releases; returning non-authoritative degraded classpath fallback");
            return degradedFallback("No active database administrative catalog release configured");
        }

        AdminCatalogMetadata meta = releases.get(0);
        String version = meta.version();

        String classpathVersion = fallbackCatalog.metadata() != null ? fallbackCatalog.metadata().version() : null;
        if (classpathVersion != null && !classpathVersion.equals(version)) {
            log.warn("Classpath fallback catalog version '{}' differs from active PostgreSQL catalog release '{}'; using PostgreSQL release as sole authority",
                    classpathVersion, version);
        }

        List<AdminProvince> provinces = jdbcTemplate.query(
                """
                SELECT p.nexus_code, p.official_code, p.name, p.short_name, p.division_type,
                       p.codename, p.aliases_json,
                       m.carrier_unit_id, m.carrier_unit_name, m.mapping_status
                FROM user_svc.admin_provinces p
                LEFT JOIN user_svc.admin_carrier_mappings m
                  ON m.release_version = p.release_version
                 AND m.carrier_code = 'GHN'
                 AND m.division_type = 'PROVINCE'
                 AND m.nexus_code = p.nexus_code
                WHERE p.release_version = ?
                ORDER BY p.official_code
                """,
                (rs, rowNum) -> new AdminProvince(
                        rs.getString("nexus_code"),
                        rs.getString("official_code"),
                        rs.getString("name"),
                        rs.getString("short_name"),
                        rs.getString("division_type"),
                        rs.getString("codename"),
                        rs.getObject("carrier_unit_id", Long.class),
                        rs.getString("carrier_unit_name"),
                        VersionedAdministrativeDivisionCatalog.parseMappingStatus(rs.getString("mapping_status")),
                        parseAliases(rs.getString("aliases_json"))
                ),
                version
        );

        Map<String, List<AdminWard>> wardsByProvince = new LinkedHashMap<>();
        for (AdminProvince province : provinces) {
            wardsByProvince.put(province.code(), new ArrayList<>());
        }

        List<AdminWard> wards = jdbcTemplate.query(
                """
                SELECT w.nexus_code, w.official_code, w.province_nexus_code, w.name, w.short_name,
                       w.division_type, w.codename, w.aliases_json,
                       m.carrier_unit_id, m.carrier_unit_name, m.mapping_status
                FROM user_svc.admin_wards w
                LEFT JOIN user_svc.admin_carrier_mappings m
                  ON m.release_version = w.release_version
                 AND m.carrier_code = 'GHN'
                 AND m.division_type = 'WARD'
                 AND m.nexus_code = w.nexus_code
                WHERE w.release_version = ?
                ORDER BY w.province_nexus_code, w.official_code
                """,
                (rs, rowNum) -> new AdminWard(
                        rs.getString("nexus_code"),
                        rs.getString("official_code"),
                        rs.getString("province_nexus_code"),
                        rs.getString("name"),
                        rs.getString("short_name"),
                        rs.getString("division_type"),
                        rs.getString("codename"),
                        rs.getObject("carrier_unit_id", Long.class),
                        rs.getString("carrier_unit_name"),
                        VersionedAdministrativeDivisionCatalog.parseMappingStatus(rs.getString("mapping_status")),
                        parseAliases(rs.getString("aliases_json"))
                ),
                version
        );

        for (AdminWard ward : wards) {
            List<AdminWard> bucket = wardsByProvince.get(ward.provinceCode());
            if (bucket == null) {
                throw new IllegalStateException("Broken administrative hierarchy: ward '" + ward.code()
                        + "' references missing province '" + ward.provinceCode() + "' in release '" + version + "'");
            }
            bucket.add(ward);
        }

        validateLoadedHierarchy(meta, provinces, wards, wardsByProvince);

        Map<String, List<AdminWard>> immutableWardMap = new LinkedHashMap<>();
        wardsByProvince.forEach((k, v) -> immutableWardMap.put(k, List.copyOf(v)));

        List<AdminDivisionMerger> mergers = jdbcTemplate.query(
                """
                SELECT division_type, old_nexus_code, old_official_code, old_name,
                       new_nexus_code, new_official_code, new_name,
                       legal_basis, effective_from, notes
                FROM user_svc.admin_division_mergers
                WHERE release_version = ?
                ORDER BY old_official_code, old_name
                """,
                (rs, rowNum) -> {
                    Date eff = rs.getDate("effective_from");
                    return new AdminDivisionMerger(
                            rs.getString("division_type"),
                            rs.getString("old_nexus_code"),
                            rs.getString("old_official_code"),
                            rs.getString("old_name"),
                            rs.getString("new_nexus_code"),
                            rs.getString("new_official_code"),
                            rs.getString("new_name"),
                            rs.getString("legal_basis"),
                            eff != null ? eff.toLocalDate().toString() : null,
                            rs.getString("notes")
                    );
                },
                version
        );

        AdminCatalogMetadata hydratedMeta = new AdminCatalogMetadata(
                meta.version(),
                meta.administrativeModel(),
                meta.effectiveFrom(),
                provinces.size(),
                wards.size(),
                meta.spatialBoundaryAvailable(),
                meta.sourceName(),
                meta.checksum(),
                meta.note()
        );

        log.info("Loaded authoritative 2-level Vietnam administrative catalog from PostgreSQL: release={}, provinces={}, wards={}, mergers={}",
                version, provinces.size(), wards.size(), mergers.size());
        return new CatalogSnapshot(hydratedMeta, provinces, immutableWardMap, mergers, true);
    }

    private static void validateLoadedHierarchy(
            AdminCatalogMetadata meta,
            List<AdminProvince> provinces,
            List<AdminWard> wards,
            Map<String, List<AdminWard>> wardsByProvince
    ) {
        if (provinces.isEmpty() || wards.isEmpty()) {
            throw new IllegalStateException("Broken administrative hierarchy: release '" + meta.version()
                    + "' contains empty provinces (" + provinces.size() + ") or wards (" + wards.size() + ")");
        }
        if (meta.provinceCount() > 0 && provinces.size() != meta.provinceCount()) {
            throw new IllegalStateException("Broken administrative hierarchy: release '" + meta.version()
                    + "' declared province_count=" + meta.provinceCount() + " but loaded " + provinces.size());
        }
        if (meta.wardCount() > 0 && wards.size() != meta.wardCount()) {
            throw new IllegalStateException("Broken administrative hierarchy: release '" + meta.version()
                    + "' declared ward_count=" + meta.wardCount() + " but loaded " + wards.size());
        }
        for (AdminProvince province : provinces) {
            List<AdminWard> children = wardsByProvince.get(province.code());
            if (children == null || children.isEmpty()) {
                throw new IllegalStateException("Broken administrative hierarchy: province '" + province.code()
                        + "' (" + province.name() + ") has 0 child wards in release '" + meta.version() + "'");
            }
        }
    }

    private CatalogSnapshot degradedFallback(String reason) {
        Map<String, List<AdminWard>> wardsByProv = new LinkedHashMap<>();
        for (AdminProvince p : fallbackCatalog.listProvinces()) {
            wardsByProv.put(p.code(), fallbackCatalog.listWardsByProvince(p.code()));
        }
        AdminCatalogMetadata baseMeta = fallbackCatalog.metadata();
        AdminCatalogMetadata degradedMeta = new AdminCatalogMetadata(
                baseMeta.version(),
                baseMeta.administrativeModel(),
                baseMeta.effectiveFrom(),
                baseMeta.provinceCount(),
                baseMeta.wardCount(),
                baseMeta.spatialBoundaryAvailable(),
                baseMeta.sourceName(),
                baseMeta.checksum(),
                "DEGRADED_NON_AUTHORITATIVE_FALLBACK (" + reason + ")"
        );
        return new CatalogSnapshot(
                degradedMeta,
                fallbackCatalog.listProvinces(),
                wardsByProv,
                fallbackCatalog.listMergers(),
                false
        );
    }

    private List<String> parseAliases(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return List.copyOf(objectMapper.readValue(json, STRING_LIST_TYPE));
        } catch (Exception ex) {
            return List.of();
        }
    }
}

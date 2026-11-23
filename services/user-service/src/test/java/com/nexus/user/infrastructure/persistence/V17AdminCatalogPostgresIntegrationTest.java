package com.nexus.user.infrastructure.persistence;

import com.nexus.user.domain.model.address.AdminDivisionMerger;
import com.nexus.user.domain.model.address.AdminProvince;
import com.nexus.user.domain.model.address.AdminWard;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.DatabaseAdministrativeDivisionCatalog;
import com.nexus.user.interfaces.rest.AdminDivisionController;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
class V17AdminCatalogPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AdministrativeDivisionCatalog divisionCatalog;

    @Autowired
    private AdminDivisionController adminDivisionController;

    @Test
    @DisplayName("Flyway V17 populates PostgreSQL user_svc admin catalog with 34 provinces, 3,321 wards, 36 mergers, and UNMAPPED GHN baseline")
    void flywayV17_populatesAuthoritativeCatalogInPostgres() {
        assertInstanceOf(DatabaseAdministrativeDivisionCatalog.class, divisionCatalog);

        Integer activeReleases = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_catalog_releases WHERE is_active = TRUE",
                Integer.class
        );
        Integer provinceCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_provinces WHERE release_version = 'vn-2level-2026.09'",
                Integer.class
        );
        Integer wardCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_wards WHERE release_version = 'vn-2level-2026.09'",
                Integer.class
        );
        Integer carrierUnmappedCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_carrier_mappings WHERE release_version = 'vn-2level-2026.09' AND carrier_code = 'GHN' AND mapping_status = 'UNMAPPED'",
                Integer.class
        );
        Integer mergerCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_svc.admin_division_mergers WHERE release_version = 'vn-2level-2026.09'",
                Integer.class
        );

        assertEquals(1, activeReleases);
        assertEquals(34, provinceCount);
        assertEquals(3321, wardCount);
        assertEquals(3355, carrierUnmappedCount);
        assertEquals(36, mergerCount);

        List<AdminProvince> provinces = divisionCatalog.listProvinces();
        assertEquals(34, provinces.size());
        assertEquals(168, divisionCatalog.listWardsByProvince("VN-79").size());
        assertEquals(126, divisionCatalog.listWardsByProvince("VN-01").size());

        AdminWard benThanh = divisionCatalog.findWard("VN-79", "Phường Bến Thành").orElseThrow();
        assertEquals("VN-79-26743", benThanh.code());
        assertEquals("26743", benThanh.officialCode());

        AdminDivisionMerger merger = divisionCatalog.findMerger("PROVINCE", "VN-74").orElseThrow();
        assertEquals("VN-79", merger.newNexusCode());
    }

    @Test
    @DisplayName("V17 enforces unique release/code constraints and valid parent province FK")
    void flywayV17_enforcesSchemaConstraints() {
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        "INSERT INTO user_svc.admin_wards (release_version, province_id, province_nexus_code, nexus_code, official_code, name, short_name, division_type, codename) " +
                                "VALUES ('vn-2level-2026.09', 1, 'VN-99', 'VN-99-99999', '99999', 'Invalid', 'Invalid', 'phường', 'invalid')"
                )
        );
    }

    @Test
    @DisplayName("AdminDivisionController serves live PostgreSQL catalog metadata, provinces, wards, and mergers")
    void controller_servesDatabaseBackedCatalog() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(adminDivisionController).build();

        mockMvc.perform(get("/api/v1/users/addresses/admin-divisions/metadata"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.version").value("vn-2level-2026.09"))
                .andExpect(jsonPath("$.data.provinceCount").value(34))
                .andExpect(jsonPath("$.data.wardCount").value(3321))
                .andExpect(jsonPath("$.data.rolloutMode").value("SHADOW"));

        mockMvc.perform(get("/api/v1/users/addresses/admin-divisions/provinces"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(34));

        mockMvc.perform(get("/api/v1/users/addresses/admin-divisions/wards").param("provinceCode", "VN-79"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(168));

        mockMvc.perform(get("/api/v1/users/addresses/admin-divisions/mergers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(36));
    }
}

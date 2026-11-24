package com.nexus.user.address;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.infrastructure.address.VersionedAdministrativeDivisionCatalog;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class VietnamAdminCatalogDataQualityTest {

    private final VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();

    @Test
    @DisplayName("Authoritative 2-level catalog contains exactly 34 provinces, 3,321 wards/communes/special zones, and valid SHA-256 digest")
    void catalog_completenessCountsAndChecksum_matchOfficialQĐ19And2026Decrees() throws Exception {
        AdminCatalogMetadata meta = catalog.metadata();
        assertEquals("vn-2level-2026.09", meta.version());
        assertEquals("TWO_LEVEL", meta.administrativeModel());
        assertEquals("2026-09-20", meta.effectiveFrom());
        assertFalse(meta.spatialBoundaryAvailable());
        assertNotNull(meta.checksum());
        assertTrue(meta.checksum().startsWith("sha256:"));

        List<AdminProvince> provinces = catalog.listProvinces();
        assertEquals(34, provinces.size());
        assertEquals(34, meta.provinceCount());
        assertEquals(3321, meta.wardCount());

        int totalWards = 0;
        int phuongCount = 0;
        int xaCount = 0;
        int dacKhuCount = 0;
        Set<String> seenProvinceNexusCodes = new HashSet<>();
        Set<String> seenProvinceOfficialCodes = new HashSet<>();
        Set<String> seenWardNexusCodes = new HashSet<>();
        Set<String> seenWardOfficialCodes = new HashSet<>();

        for (AdminProvince province : provinces) {
            assertTrue(seenProvinceNexusCodes.add(province.code()), "Duplicate province nexusCode: " + province.code());
            assertTrue(seenProvinceOfficialCodes.add(province.officialCode()), "Duplicate province officialCode: " + province.officialCode());
            assertNull(province.ghnProvinceId(), "No unverified synthetic GHN province ID allowed: " + province.code());
            assertEquals(GhnMappingStatus.UNMAPPED, province.ghnMappingStatus());

            List<AdminWard> wards = catalog.listWardsByProvince(province.code());
            assertFalse(wards.isEmpty(), "Province must not have 0 wards: " + province.code());

            for (AdminWard ward : wards) {
                assertEquals(province.code(), ward.provinceCode());
                assertTrue(seenWardNexusCodes.add(ward.code()), "Duplicate ward nexusCode: " + ward.code());
                assertTrue(seenWardOfficialCodes.add(ward.officialCode()), "Duplicate ward officialCode: " + ward.officialCode());
                switch (ward.divisionType()) {
                    case "phường" -> phuongCount++;
                    case "xã" -> xaCount++;
                    case "đặc khu" -> dacKhuCount++;
                    default -> fail("Unexpected 2-level divisionType: " + ward.divisionType());
                }
                assertNull(ward.ghnWardId(), "No unverified synthetic GHN ward ID allowed: " + ward.code());
                assertEquals(GhnMappingStatus.UNMAPPED, ward.ghnMappingStatus());
                totalWards++;
            }
        }

        assertEquals(3321, totalWards);
        assertEquals(709, phuongCount);
        assertEquals(2599, xaCount);
        assertEquals(13, dacKhuCount);

        // Verify recomputed SHA-256 digest matches JSON checksum field bit-for-bit
        try (InputStream is = new ClassPathResource("address/vn-admin-divisions-v2.json").getInputStream()) {
            JsonNode root = new ObjectMapper().readTree(is);
            Map<String, Object> canonical = new LinkedHashMap<>();
            canonical.put("version", root.get("version").asText());
            canonical.put("effectiveFrom", root.get("effectiveFrom").asText());
            List<Map<String, Object>> provPayload = new ArrayList<>();
            for (JsonNode p : root.get("provinces")) {
                Map<String, Object> pm = new LinkedHashMap<>();
                pm.put("code", p.get("code").asText());
                pm.put("officialCode", p.get("officialCode").asText());
                pm.put("name", p.get("name").asText());
                pm.put("divisionType", p.get("divisionType").asText());
                List<Map<String, Object>> wardPayload = new ArrayList<>();
                for (JsonNode w : p.get("wards")) {
                    Map<String, Object> wm = new LinkedHashMap<>();
                    wm.put("code", w.get("code").asText());
                    wm.put("officialCode", w.get("officialCode").asText());
                    wm.put("name", w.get("name").asText());
                    wm.put("divisionType", w.get("divisionType").asText());
                    wardPayload.add(wm);
                }
                pm.put("wards", wardPayload);
                provPayload.add(pm);
            }
            canonical.put("provinces", provPayload);
            String canonicalJson = new ObjectMapper().writeValueAsString(canonical);
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(canonicalJson.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder("sha256:");
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            assertEquals(meta.checksum(), hex.toString());
        }
    }

    @Test
    @DisplayName("Includes post-2025 and 2026 decrees (Quảng Ninh, Bắc Ninh, Đồng Nai, Đặc khu Phú Quốc, QĐ 19 HCMC wards)")
    void catalog_includes2025And2026LegalDivisionsAndSpecialZones() {
        assertEquals("Thành phố Quảng Ninh", catalog.findProvince("VN-22").map(AdminProvince::name).orElse(null));
        assertEquals("Thành phố Quảng Ninh", catalog.findProvince("Tỉnh Quảng Ninh").map(AdminProvince::name).orElse(null));
        assertEquals("Thành phố Bắc Ninh", catalog.findProvince("VN-24").map(AdminProvince::name).orElse(null));
        assertEquals("Thành phố Đồng Nai", catalog.findProvince("VN-75").map(AdminProvince::name).orElse(null));
        assertEquals("Thành phố Huế", catalog.findProvince("Tỉnh Thừa Thiên Huế").map(AdminProvince::name).orElse(null));

        assertEquals("Phường Bến Thành", catalog.findWard("VN-79", "VN-79-26743").map(AdminWard::name).orElse(null));
        assertEquals("Phường Sài Gòn", catalog.findWard("VN-79", "VN-79-26740").map(AdminWard::name).orElse(null));
        assertEquals("Đặc khu Phú Quốc", catalog.findWard("VN-91", "Phú Quốc").map(AdminWard::name).orElse(null));
        assertEquals("Phường Hiệp Hoà", catalog.findWard("VN-24", "VN-24-07840").map(AdminWard::name).orElse(null));
        assertEquals("Phường Trảng Bom", catalog.findWard("VN-75", "VN-75-26248").map(AdminWard::name).orElse(null));
    }

    @Test
    @DisplayName("Abolished pre-July-2025 provinces are rejected by active findProvince and all 36 NQ 202 mergers map cleanly")
    void catalog_separatesActiveDivisionsFromAll36HistoricalMergersWithoutSilentMutation() {
        assertTrue(catalog.findProvince("Tỉnh Bình Dương").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Bà Rịa - Vũng Tàu").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Bình Phước").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Quảng Nam").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Hải Dương").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Bắc Giang").isEmpty());
        assertTrue(catalog.findProvince("Tỉnh Bình Định").isEmpty());
        assertTrue(catalog.findProvince("VN-74").isEmpty());

        List<AdminDivisionMerger> mergers = catalog.listMergers();
        assertEquals(36, mergers.size());

        Set<String> activeCodes = new HashSet<>();
        catalog.listProvinces().forEach(p -> activeCodes.add(p.code()));

        Set<String> retiredPre2025CodesNotActive = new HashSet<>();
        for (AdminDivisionMerger m : mergers) {
            assertEquals("PROVINCE", m.divisionType());
            assertEquals("NQ 202/2025/QH15", m.legalBasis());
            assertEquals("2025-07-01", m.effectiveFrom());
            assertTrue(activeCodes.contains(m.newNexusCode()), "Target merger province missing from active catalog: " + m.newNexusCode());
            if (!activeCodes.contains(m.oldNexusCode())) {
                retiredPre2025CodesNotActive.add(m.oldNexusCode());
            }
        }
        // All 29 retired 63->34 official province codes must be covered
        assertEquals(29, retiredPre2025CodesNotActive.size());

        AdminDivisionMerger binhDuongMerger = catalog.findMerger("PROVINCE", "Tỉnh Bình Dương").orElseThrow();
        assertEquals("VN-74", binhDuongMerger.oldNexusCode());
        assertEquals("VN-79", binhDuongMerger.newNexusCode());
        assertEquals("Thành phố Hồ Chí Minh", binhDuongMerger.newName());
    }
}

package com.nexus.user.address;

import com.nexus.user.domain.model.address.AddressDetailPolicy;
import com.nexus.user.domain.model.address.AddressNormalizationUtils;
import com.nexus.user.domain.model.address.CanonicalAddressFingerprint;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class AddressDetailPolicyTest {

    @ParameterizedTest
    @ValueSource(strings = {
            "Tầng 5",
            "Tầng 3, Phòng 302",
            "Tầng trệt, Sảnh lễ tân",
            "Phòng Kỹ thuật",
            "Kho Đông Lạnh A",
            "Lầu 2",
            "Kho B",
            "Cổng B",
            "Block A, P.502",
            "Apartment 201",
            "Tower A",
            "Gate 1",
            "Warehouse A",
            "Gian hàng 15"
    })
    @DisplayName("Valid Vietnamese and international internal sub-premise qualifiers pass integrity check")
    void safeSubPremiseUnits_allowed(String detail) {
        AddressDetailPolicy.Assessment assessment = AddressDetailPolicy.assess(detail);
        assertEquals(AddressDetailPolicy.Classification.SAFE_INTERNAL_UNIT, assessment.classification(),
                () -> "Expected SAFE_INTERNAL_UNIT for: " + detail);
        assertTrue(assessment.isSafeOrEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "999 Đường Lê Lợi",
            "Hẻm 45/2 Quốc lộ 1A",
            "Phường Đa Kao, Quận 1",
            "P. Bến Thành",
            "Phòng 102, 456 Nguyễn Trãi",
            "KCN Tân Bình",
            "Gần Chợ Bến Thành",
            "Đối diện 88 Trần Hưng Đạo",
            "Tầng 1, Phòng 2, Lô 3",
            "45 Nguyễn Huệ",
            "Xã Tân Phú, Tỉnh Đồng Nai"
    })
    @DisplayName("Destination-smuggling addressDetail strings are rejected cleanly")
    void smuggledOrLocationOverrideDetails_rejected(String detail) {
        AddressDetailPolicy.Assessment assessment = AddressDetailPolicy.assess(detail);
        assertEquals(AddressDetailPolicy.Classification.LOCATION_CRITICAL_OR_SMUGGLING, assessment.classification(),
                () -> "Expected LOCATION_CRITICAL_OR_SMUGGLING for: " + detail);
        assertFalse(assessment.isSafeOrEmpty());
    }

    @Test
    @DisplayName("Oversized and control-character addressDetail values are rejected")
    void oversizedAndControlChars_rejected() {
        String longDetail = "Tầng " + "1".repeat(AddressDetailPolicy.MAX_DETAIL_LENGTH);
        assertFalse(AddressDetailPolicy.isSafeOrEmpty(longDetail));
        assertFalse(AddressDetailPolicy.isSafeOrEmpty("Tầng 5\n999 Đường Giả"));
    }

    @Test
    @DisplayName("Canonical fingerprint distinguishes Apartment/Tower/Gate/Warehouse/Country while equating safe formatting like '12 / 4' vs '12/4'")
    void canonicalFingerprint_bindsSubPremiseAndEquatesSafeFormatting() {
        String apt201 = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12 / 4 Đường Lê Lợi",
                "Apartment 201", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String apt201Formatted = CanonicalAddressFingerprint.compute(
                "Việt Nam", "vn-79", "vn-79-26743", "12/4 ĐƯỜNG LÊ LỢI",
                "  apartment   201 ", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "google_places", "place-123"
        );
        assertEquals(apt201, apt201Formatted);
        assertEquals("12/4 duong le loi", AddressNormalizationUtils.normalizeStreetText("12 / 4 Đường Lê Lợi"));
        assertEquals("12/4 duong le loi", AddressNormalizationUtils.normalizeStreetText("12/4  Đường  Lê Lợi"));

        // Sub-premise changes produce completely distinct fingerprints
        String apt902 = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Apartment 902", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String towerA = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Tower A", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String towerB = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Tower B", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String gate1 = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Gate 1", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String gate3 = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Gate 3", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String whA = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Warehouse A", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String whB = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Warehouse B", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String diffHouse = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "12/6 Đường Lê Lợi",
                "Apartment 201", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );
        String diffCountry = CanonicalAddressFingerprint.compute(
                "Singapore", "VN-79", "VN-79-26743", "12/4 Đường Lê Lợi",
                "Apartment 201", new BigDecimal("10.7725101"), new BigDecimal("106.6980201"),
                "GOOGLE_PLACES", "place-123"
        );

        assertNotEquals(apt201, apt902);
        assertNotEquals(towerA, towerB);
        assertNotEquals(gate1, gate3);
        assertNotEquals(whA, whB);
        assertNotEquals(apt201, diffHouse);
        assertNotEquals(apt201, diffCountry);

        assertEquals(AddressDetailPolicy.SemanticCategory.SAFE_FORMATTING,
                AddressDetailPolicy.classifyDetailChange("Apartment  201", "apartment 201"));
        assertEquals(AddressDetailPolicy.SemanticCategory.LOCATION_CRITICAL,
                AddressDetailPolicy.classifyDetailChange("Apartment 201", "Apartment 902"));
    }
}

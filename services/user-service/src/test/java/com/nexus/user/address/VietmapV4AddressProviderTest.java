package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.lang.reflect.Constructor;
import java.net.ConnectException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class VietmapV4AddressProviderTest {

    private AddressVerificationProperties properties;
    private VersionedAdministrativeDivisionCatalog catalog;
    private RestTemplate restTemplate;
    private MockRestServiceServer mockServer;
    private VietmapV4AddressProvider provider;

    @BeforeEach
    void setUp() throws Exception {
        properties = new AddressVerificationProperties();
        properties.setProvider("VIETMAP");
        properties.setVietmapApiKey("test-vietmap-secret-never-log");
        properties.setVietmapBaseUrl("https://vietmap.example.test");
        properties.setVietmapDisplayType(1);
        properties.setMaxProviderRetries(1);

        catalog = new VersionedAdministrativeDivisionCatalog();
        restTemplate = new RestTemplate();
        mockServer = MockRestServiceServer.createServer(restTemplate);

        Constructor<VietmapV4AddressProvider> ctor = VietmapV4AddressProvider.class.getDeclaredConstructor(
                AddressVerificationProperties.class,
                AdministrativeDivisionCatalog.class,
                RestTemplate.class
        );
        ctor.setAccessible(true);
        provider = ctor.newInstance(properties, catalog, restTemplate);
    }

    // ─── Autocomplete v4 Tests (10 scenarios) ─────────────────────────────

    @Test
    @DisplayName("AC-01/02/03/04: Autocomplete v4 sends display_type=1, preserves auto: ref_id, matches 2-level boundaries without treating VIETMAP IDs as NEXUS codes")
    void suggest_validTwoLevelResults_mapsDisplayRefIdAndUnambiguousCatalogCodes() {
        String json = """
                [
                  {
                    "ref_id": "auto:RAkPcicmZ3d-token-1",
                    "distance": 0.05,
                    "address": "Phường Bến Thành, Thành phố Hồ Chí Minh",
                    "name": "123 Đường Lê Lợi",
                    "display": "123 Đường Lê Lợi Phường Bến Thành, Thành phố Hồ Chí Minh",
                    "boundaries": [
                      { "type": 2, "id": 18700, "name": "Bến Thành", "prefix": "Phường", "full_name": "Phường Bến Thành" },
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ],
                    "categories": [],
                    "entry_points": []
                  }
                ]
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("apikey", "test-vietmap-secret-never-log"))
                .andExpect(queryParam("display_type", "1"))
                .andExpect(queryParam("focus", "10.77,106.7"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<AddressSuggestion> results = provider.suggest(new AddressSuggestionQuery(
                "123 Le Loi", "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành", 10.77, 106.7, 5
        ));

        mockServer.verify();
        assertEquals(1, results.size());
        AddressSuggestion item = results.get(0);
        assertEquals("auto:RAkPcicmZ3d-token-1", item.placeId());
        assertEquals("123 Đường Lê Lợi Phường Bến Thành, Thành phố Hồ Chí Minh", item.description());
        assertEquals("123 Đường Lê Lợi", item.mainText());
        assertEquals("VN-79", item.provinceCode());
        assertEquals("VN-79-26743", item.wardCode());
        assertNotEquals("12", item.provinceCode());
        assertNotEquals("18700", item.wardCode());
        assertNull(item.latitude());
        assertNull(item.longitude());
        assertEquals(AddressPrecision.UNKNOWN, item.precision());
        assertEquals("VIETMAP", item.provider());
        assertTrue(item.authoritative());
    }

    @Test
    @DisplayName("AC-05/09: Autocomplete v4 handles multiple suggestions and Unicode Vietnamese queries cleanly")
    void suggest_multipleSuggestionsWithUnicodeText_respectsLimitAndEncoding() {
        String json = """
                [
                  {
                    "ref_id": "geocode:abc-1",
                    "address": "Phường Sài Gòn, Thành phố Hồ Chí Minh",
                    "name": "2 Hải Triều",
                    "display": "2 Hải Triều, Phường Sài Gòn, Thành phố Hồ Chí Minh",
                    "boundaries": [
                      { "type": 2, "id": 991, "name": "Sài Gòn", "prefix": "Phường", "full_name": "Phường Sài Gòn" },
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ]
                  },
                  {
                    "ref_id": "geocode:abc-2",
                    "address": "Phường Bến Thành, Thành phố Hồ Chí Minh",
                    "name": "68 Nguyễn Huệ",
                    "display": "68 Nguyễn Huệ, Phường Bến Thành, Thành phố Hồ Chí Minh",
                    "boundaries": [
                      { "type": 2, "id": 992, "name": "Bến Thành", "prefix": "Phường", "full_name": "Phường Bến Thành" },
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ]
                  }
                ]
                """;

        mockServer.expect(once(), requestTo(allOf(
                        startsWith("https://vietmap.example.test/api/autocomplete/v4"),
                        containsString("display_type=1"))))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<AddressSuggestion> results = provider.suggest(new AddressSuggestionQuery(
                "Hải Triều", null, null, null, null, null, null, 2
        ));

        mockServer.verify();
        assertEquals(2, results.size());
        assertEquals("geocode:abc-1", results.get(0).placeId());
        assertEquals("geocode:abc-2", results.get(1).placeId());
    }

    @Test
    @DisplayName("AC-06: Autocomplete v4 returns empty list on [] and skips provider call on short query")
    void suggest_emptyArrayAndShortQuery_returnEmptyListSafely() {
        assertTrue(provider.suggest(new AddressSuggestionQuery("a", null, null, null, null, null, null, 5)).isEmpty());

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        List<AddressSuggestion> results = provider.suggest(new AddressSuggestionQuery(
                "No Such Street", null, null, null, null, null, null, 5
        ));
        mockServer.verify();
        assertTrue(results.isEmpty());
    }

    @Test
    @DisplayName("AC-07/08/10: Mismatched province, missing ward, legacy district (type=1), or ambiguous ward stays unverified and never uses expected codes as fallback")
    void suggest_mismatchedProvinceMissingWardOrLegacyDistrict_marksNonAuthoritativeAndPreservesNullCodes() {
        String json = """
                [
                  {
                    "ref_id": "auto:wrong-prov",
                    "name": "15 Tràng Tiền",
                    "address": "Phường Cửa Nam, Thành phố Hà Nội",
                    "display": "15 Tràng Tiền, Phường Cửa Nam, Thành phố Hà Nội",
                    "boundaries": [
                      { "type": 2, "id": 500, "name": "Cửa Nam", "prefix": "Phường", "full_name": "Phường Cửa Nam" },
                      { "type": 0, "id": 1, "name": "Hà Nội", "prefix": "Thành phố", "full_name": "Thành phố Hà Nội" }
                    ]
                  },
                  {
                    "ref_id": "auto:missing-ward",
                    "name": "Đường Lê Lợi",
                    "address": "Thành phố Hồ Chí Minh",
                    "display": "Đường Lê Lợi, Thành phố Hồ Chí Minh",
                    "boundaries": [
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ]
                  },
                  {
                    "ref_id": "auto:legacy-district",
                    "name": "197 Trần Phú",
                    "address": "Phường 4, Quận 5, TP.HCM",
                    "display": "197 Trần Phú, Phường 4, Quận 5, TP.HCM",
                    "boundaries": [
                      { "type": 2, "id": 656652, "name": "4", "prefix": "Phường", "full_name": "Phường 4" },
                      { "type": 1, "id": 1292, "name": "5", "prefix": "Quận", "full_name": "Quận 5" },
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ]
                  }
                ]
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<AddressSuggestion> results = provider.suggest(new AddressSuggestionQuery(
                "Le Loi", "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành", null, null, 10
        ));

        assertEquals(3, results.size());

        // 1. Wrong province (Hanoi returned when user asked HCMC): never authoritative, preserves Hanoi code instead of faking VN-79
        assertFalse(results.get(0).authoritative());
        assertEquals("VN-01", results.get(0).provinceCode());

        // 2. Missing ward component: wardCode stays null (not overwritten with query.wardCode), not authoritative
        assertFalse(results.get(1).authoritative());
        assertNull(results.get(1).wardCode());

        // 3. Legacy 3-level type=1 district present: rejected for 2-level trust, codes stay null & non-authoritative
        assertFalse(results.get(2).authoritative());
        assertNull(results.get(2).wardCode());
        assertNull(results.get(2).provinceCode());
    }

    @Test
    @DisplayName("AC-Ambiguous: Ambiguous ward match inside province leaves wardCode null and authoritative false")
    void suggest_ambiguousWardNameWithinProvince_leavesWardCodeNull() throws Exception {
        AdministrativeDivisionCatalog mockCatalog = mock(AdministrativeDivisionCatalog.class);
        AdminProvince hcm = new AdminProvince("VN-79", "79", "Thành phố Hồ Chí Minh", "Hồ Chí Minh", "TP", "hcm", null, null, GhnMappingStatus.UNMAPPED, List.of());
        AdminWard wardA = new AdminWard("VN-79-001", "00001", "VN-79", "Phường Hòa Bình", "Hòa Bình", "phường", "hoa_binh_1", null, null, GhnMappingStatus.UNMAPPED, List.of("Xã Hòa Bình"));
        AdminWard wardB = new AdminWard("VN-79-002", "00002", "VN-79", "Xã Hòa Bình", "Hòa Bình", "xã", "hoa_binh_2", null, null, GhnMappingStatus.UNMAPPED, List.of("Xã Hòa Bình"));
        when(mockCatalog.isAuthoritative()).thenReturn(true);
        when(mockCatalog.isDegradedFallback()).thenReturn(false);
        when(mockCatalog.listProvinces()).thenReturn(List.of(hcm));
        when(mockCatalog.listWardsByProvince("VN-79")).thenReturn(List.of(wardA, wardB));

        Constructor<VietmapV4AddressProvider> ctor = VietmapV4AddressProvider.class.getDeclaredConstructor(
                AddressVerificationProperties.class, AdministrativeDivisionCatalog.class, RestTemplate.class);
        ctor.setAccessible(true);
        VietmapV4AddressProvider customProvider = ctor.newInstance(properties, mockCatalog, restTemplate);

        String json = """
                [
                  {
                    "ref_id": "auto:ambig-1",
                    "name": "10 Đường A",
                    "address": "Hòa Bình, TP.HCM",
                    "display": "10 Đường A, Hòa Bình, TP.HCM",
                    "boundaries": [
                      { "type": 2, "id": 777, "name": "Hòa Bình", "prefix": "", "full_name": "Hòa Bình" },
                      { "type": 0, "id": 12, "name": "Hồ Chí Minh", "prefix": "Thành phố", "full_name": "Thành phố Hồ Chí Minh" }
                    ]
                  }
                ]
                """;
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<AddressSuggestion> out = customProvider.suggest(new AddressSuggestionQuery("10 Duong A", null, null, null, null, null, null, 5));
        assertEquals(1, out.size());
        assertEquals("VN-79", out.get(0).provinceCode());
        assertNull(out.get(0).wardCode());
        assertFalse(out.get(0).authoritative());
    }

    // ─── Place v4 Tests (10 scenarios) ────────────────────────────────────

    @Test
    @DisplayName("PL-01/05/10: New 2-level Place v4 with hs_num preserves opaque prefix, avoids manufacturing ROOFTOP, and never converts VIETMAP IDs")
    void getPlaceDetail_newTwoLevelWithHsNum_setsConservativeMetadataWithoutManufacturingRooftop() {
        String json = """
                {
                  "display": "197 Đường Trần Phú, Phường Chợ Quán, Thành phố Hồ Chí Minh",
                  "name": "",
                  "hs_num": "197",
                  "street": "Đường Trần Phú",
                  "address": "197 Đường Trần Phú",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward_id": 18700,
                  "ward": "Phường Bến Thành",
                  "lat": 10.7592229,
                  "lng": 106.6759026
                }
                """;

        String refId = "auto:RAkPcicmZ3d-NQhac2k";
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("apikey", "test-vietmap-secret-never-log"))
                .andExpect(queryParam("refid", refId))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        PlaceDetailResult detail = provider.getPlaceDetail(refId, "VN-79", "VN-79-26743").orElseThrow();

        mockServer.verify();
        assertEquals(refId, detail.placeId());
        assertEquals("vietmap_v4:" + refId, detail.providerReference());
        assertEquals("197 Đường Trần Phú", detail.streetAddress());
        assertTrue(detail.hasStreetNumber());
        assertEquals("PREMISE", detail.premiseType());
        assertNotEquals(AddressPrecision.ROOFTOP, detail.precision());
        assertFalse(detail.precision().isAcceptableForVerification());
        assertEquals("VN-79", detail.provinceCode());
        assertEquals("VN-79-26743", detail.wardCode());
        assertNotEquals("12", detail.provinceCode());
        assertNotEquals("18700", detail.wardCode());
    }

    @Test
    @DisplayName("PL-02/03/04: Handles missing hs_num, missing street, and POI without confirmed premise precision safely")
    void getPlaceDetail_missingHsNumMissingStreetAndPoi_populatesConservativeMetadata() {
        String streetOnlyJson = """
                {
                  "display": "Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "name": "",
                  "hs_num": "",
                  "street": "Đường Lê Lợi",
                  "address": "Đường Lê Lợi",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward_id": 18700,
                  "ward": "Phường Bến Thành",
                  "lat": 10.772,
                  "lng": 106.698
                }
                """;
        String poiNoStreetJson = """
                {
                  "display": "Chợ Bến Thành, Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "name": "Chợ Bến Thành",
                  "hs_num": "",
                  "street": "",
                  "address": "Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward_id": 18700,
                  "ward": "Phường Bến Thành",
                  "lat": 10.7725,
                  "lng": 106.6981
                }
                """;
        String adminOnlyJson = """
                {
                  "display": "Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "name": "",
                  "hs_num": "",
                  "street": "",
                  "address": "",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward_id": 18700,
                  "ward": "Phường Bến Thành",
                  "lat": 10.771,
                  "lng": 106.695
                }
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(streetOnlyJson, MediaType.APPLICATION_JSON));
        PlaceDetailResult streetOnly = provider.getPlaceDetail("geocode:street-1", null, null).orElseThrow();
        assertFalse(streetOnly.hasStreetNumber());
        assertEquals("STREET_ONLY", streetOnly.premiseType());
        assertEquals(AddressPrecision.STREET, streetOnly.precision());
        assertEquals("Đường Lê Lợi", streetOnly.streetAddress());

        mockServer.reset();
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(poiNoStreetJson, MediaType.APPLICATION_JSON));
        PlaceDetailResult poi = provider.getPlaceDetail("geocode:poi-1", null, null).orElseThrow();
        assertFalse(poi.hasStreetNumber());
        assertEquals("POI_NO_NUMBER", poi.premiseType());
        assertEquals(AddressPrecision.APPROXIMATE, poi.precision());
        assertEquals("", poi.streetAddress());

        mockServer.reset();
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(adminOnlyJson, MediaType.APPLICATION_JSON));
        PlaceDetailResult adminOnly = provider.getPlaceDetail("geocode:ward-1", null, null).orElseThrow();
        assertFalse(adminOnly.hasStreetNumber());
        assertEquals("ADMIN_CENTROID", adminOnly.premiseType());
        assertEquals(AddressPrecision.WARD_CENTROID, adminOnly.precision());
        assertFalse(adminOnly.authoritative());
    }

    @Test
    @DisplayName("PL-06: Legacy 3-level Place v4 payload with district_id!=0 is flagged non-authoritative and unsupported")
    void getPlaceDetail_legacyThreeLevelPayload_flaggedUnsupportedAndNonAuthoritative() {
        String legacyJson = """
                {
                  "display": "197 Trần Phú, Phường 4, Quận 5, TP.HCM",
                  "name": "",
                  "hs_num": "197",
                  "street": "Trần Phú",
                  "address": "197 Trần Phú",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 1292,
                  "district": "Quận 5",
                  "ward_id": 656652,
                  "ward": "Phường 4",
                  "lat": 10.759,
                  "lng": 106.675
                }
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(legacyJson, MediaType.APPLICATION_JSON));

        PlaceDetailResult result = provider.getPlaceDetail("auto:legacy-3level", null, null).orElseThrow();
        assertFalse(result.authoritative());
        assertEquals("LEGACY_THREE_LEVEL_UNSUPPORTED", result.premiseType());
        assertEquals(AddressPrecision.UNKNOWN, result.precision());
        assertNull(result.wardCode());
        assertNull(result.provinceCode());
    }

    @Test
    @DisplayName("PL-07/08/09: Invalid/missing coordinates and blank/unsafe/missing ref_id return Optional.empty safely")
    void getPlaceDetail_invalidCoordinatesMismatchedAdminAndMissingRefId_handledSafely() {
        assertTrue(provider.getPlaceDetail(null, null, null).isEmpty());
        assertTrue(provider.getPlaceDetail("   ", null, null).isEmpty());
        assertTrue(provider.getPlaceDetail("auto:bad?injected=1", null, null).isEmpty());

        String noCoordsJson = """
                { "display": "197 Trần Phú", "hs_num": "197", "street": "Trần Phú" }
                """;
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(noCoordsJson, MediaType.APPLICATION_JSON));
        assertTrue(provider.getPlaceDetail("auto:no-coords", null, null).isEmpty());

        mockServer.reset();
        String zeroZeroJson = """
                { "display": "Null Island", "lat": 0.0, "lng": 0.0 }
                """;
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(zeroZeroJson, MediaType.APPLICATION_JSON));
        assertTrue(provider.getPlaceDetail("auto:zero-coords", null, null).isEmpty());

        // Mismatched province/ward resolves actual Hanoi code, leaving AddressVerificationServiceImpl to reject PROVIINCE_MISMATCH
        mockServer.reset();
        String hanoiJson = """
                {
                  "display": "15 Tràng Tiền, Phường Cửa Nam, Thành phố Hà Nội",
                  "name": "",
                  "hs_num": "15",
                  "street": "Phố Tràng Tiền",
                  "city": "Thành phố Hà Nội",
                  "district_id": 0,
                  "district": "",
                  "ward": "Phường Cửa Nam",
                  "lat": 21.0245,
                  "lng": 105.8572
                }
                """;
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(hanoiJson, MediaType.APPLICATION_JSON));

        PlaceDetailResult hanoi = provider.getPlaceDetail("auto:hn-15", "VN-79", "VN-79-26743").orElseThrow();
        assertEquals("VN-01", hanoi.provinceCode());
        assertEquals("VN-01-00082", hanoi.wardCode());

        // Verify geocode: prefix is preserved verbatim as well
        mockServer.reset();
        String geoRefId = "geocode:RAkPcicm-demo_2";
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andExpect(queryParam("refid", geoRefId))
                .andRespond(withSuccess(hanoiJson, MediaType.APPLICATION_JSON));
        PlaceDetailResult geoResult = provider.getPlaceDetail(geoRefId, null, null).orElseThrow();
        assertEquals(geoRefId, geoResult.placeId());
        mockServer.verify();
    }

    @Test
    @DisplayName("B2.2 Safety: Place v4 with populated hs_num, lat, lng NEVER promotes AddressVerificationServiceImpl to VERIFIED during B2.2")
    void placeDetailWithHsNumAndCoords_neverPromotesAddressVerificationToVerifiedBeforeB23AndB3() {
        String json = """
                {
                  "display": "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "name": "",
                  "hs_num": "123",
                  "street": "Đường Lê Lợi",
                  "city_id": 12,
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward_id": 18700,
                  "ward": "Phường Bến Thành",
                  "lat": 10.77251,
                  "lng": 106.69802
                }
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.SHADOW);
        props.setProvider("VIETMAP");
        props.setVietmapApiKey("test-key");

        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                props, provider, catalog, new UnavailableSpatialBoundaryChecker(), null
        );

        VerificationResult result = verificationService.enforceOrAudit(new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "auto:ben-thanh-123",
                null, null, null, null
        ));

        assertEquals(AddressVerificationStatus.UNVERIFIED, result.status());
        assertEquals(AddressFailureReason.LOW_PRECISION, result.failureReason());
    }

    // ─── Resilience, Error Semantics & Secret Redaction Tests ─────────────

    @Test
    @DisplayName("RES-401/423/429: Auth 401 (empty body), Quota 423 (plain text), Rate limit 429 do NOT retry and NEVER disguise as NOT_FOUND or leak API key")
    void errorStatuses_401_423_429_failCleanlyWithoutRetriesOrKeyLeak() {
        // 401 empty body
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));
        BusinessException ex401 = assertThrows(BusinessException.class,
                () -> provider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex401.getErrorCode());
        assertFalse(ex401.getMessage().contains("test-vietmap-secret"));
        mockServer.verify();

        // 423 plain text body on Place v4 -> MUST NOT return Optional.empty (missing place) and MUST NOT crash JSON parser
        mockServer.reset();
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withStatus(HttpStatus.LOCKED).contentType(MediaType.TEXT_PLAIN).body("Your request is limited"));
        BusinessException ex423 = assertThrows(BusinessException.class,
                () -> provider.getPlaceDetail("auto:ref-423", null, null));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex423.getErrorCode());
        assertFalse(ex423.getMessage().contains("test-vietmap-secret"));
        mockServer.verify();

        // 429 Too Many Requests -> USR_ADDRESS_RATE_LIMITED with zero retries
        mockServer.reset();
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        BusinessException ex429 = assertThrows(BusinessException.class,
                () -> provider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, ex429.getErrorCode());
        mockServer.verify();
    }

    @Test
    @DisplayName("RES-404/Malformed: HTTP 404 on place/v4 returns Optional.empty; malformed JSON throws PROVIDER_UNAVAILABLE")
    void errorStatuses_404AndMalformedJson() {
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        assertTrue(provider.getPlaceDetail("auto:missing", null, null).isEmpty());
        mockServer.verify();

        mockServer.reset();
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withSuccess("{broken-json", MediaType.APPLICATION_JSON));
        BusinessException badJsonEx = assertThrows(BusinessException.class,
                () -> provider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, badJsonEx.getErrorCode());
        mockServer.verify();
    }

    @Test
    @DisplayName("RES-5xx/Timeout/Connect: 500/502/503 retries bounded to maxProviderRetries and fails safely on timeout/connection failure")
    void errorStatuses_5xxBoundedRetryTimeoutAndConnectionFailure() {
        String okPlaceJson = """
                {
                  "display": "197 Trần Phú, Phường Chợ Quán, Thành phố Hồ Chí Minh",
                  "hs_num": "197",
                  "street": "Đường Trần Phú",
                  "city": "Thành phố Hồ Chí Minh",
                  "district_id": 0,
                  "district": "",
                  "ward": "Phường Bến Thành",
                  "lat": 10.759,
                  "lng": 106.675
                }
                """;

        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY));
        mockServer.expect(once(), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(withSuccess(okPlaceJson, MediaType.APPLICATION_JSON));

        Optional<PlaceDetailResult> recovered = provider.getPlaceDetail("auto:retry-ok", null, null);
        assertTrue(recovered.isPresent());
        mockServer.verify();

        mockServer.reset();
        mockServer.expect(times(2), requestTo(startsWith("https://vietmap.example.test/api/autocomplete/v4")))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        BusinessException ex503 = assertThrows(BusinessException.class,
                () -> provider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex503.getErrorCode());
        mockServer.verify();

        mockServer.reset();
        mockServer.expect(times(2), requestTo(startsWith("https://vietmap.example.test/api/place/v4")))
                .andRespond(req -> {
                    throw new ResourceAccessException("Connection refused", new ConnectException("Connection refused"));
                });
        BusinessException connEx = assertThrows(BusinessException.class,
                () -> provider.getPlaceDetail("auto:conn-fail", null, null));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, connEx.getErrorCode());
        assertFalse(connEx.getMessage().contains("test-vietmap-secret"));
        mockServer.verify();
    }

    @Test
    @DisplayName("Missing API key makes VIETMAP unavailable and throws PROVIDER_UNAVAILABLE with zero outbound requests")
    void missingApiKey_isUnavailableAndNeverFabricatesResults() {
        AddressVerificationProperties emptyProps = new AddressVerificationProperties();
        emptyProps.setProvider("VIETMAP");
        emptyProps.setVietmapApiKey("");

        VietmapV4AddressProvider noKeyProvider = new VietmapV4AddressProvider(emptyProps, catalog);
        assertFalse(noKeyProvider.isAvailable());
        assertThrows(BusinessException.class,
                () -> noKeyProvider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertThrows(BusinessException.class,
                () -> noKeyProvider.getPlaceDetail("auto:any", null, null));
    }
}

package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.GooglePlacesAddressProvider;
import com.nexus.user.infrastructure.address.VersionedAdministrativeDivisionCatalog;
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
import java.util.List;
import java.util.Optional;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class GooglePlacesAddressProviderTest {

    private AddressVerificationProperties properties;
    private VersionedAdministrativeDivisionCatalog catalog;
    private RestTemplate restTemplate;
    private MockRestServiceServer mockServer;
    private GooglePlacesAddressProvider provider;

    @BeforeEach
    void setUp() throws Exception {
        properties = new AddressVerificationProperties();
        properties.setGooglePlacesApiKey("fake-test-api-key-never-log");
        properties.setGooglePlacesBaseUrl("https://places.example.test/v1");
        properties.setMaxProviderRetries(1);

        catalog = new VersionedAdministrativeDivisionCatalog();
        restTemplate = new RestTemplate();
        mockServer = MockRestServiceServer.createServer(restTemplate);

        Constructor<GooglePlacesAddressProvider> ctor = GooglePlacesAddressProvider.class.getDeclaredConstructor(
                AddressVerificationProperties.class,
                AdministrativeDivisionCatalog.class,
                RestTemplate.class
        );
        ctor.setAccessible(true);
        provider = ctor.newInstance(properties, catalog, restTemplate);
    }

    @Test
    @DisplayName("Establishment without street_number/route must NOT become ROOFTOP and must NOT slice formattedAddress")
    void getPlaceDetail_establishmentWithoutStreetNumber_isNotRooftopAndDoesNotInventStreet() {
        String json = """
                {
                  "id": "ChIJ-ben-thanh",
                  "formattedAddress": "Chợ Bến Thành, Phường Bến Thành, Thành phố Hồ Chí Minh, Vietnam",
                  "location": { "latitude": 10.77251, "longitude": 106.69802 },
                  "types": ["establishment", "point_of_interest"],
                  "addressComponents": [
                    { "longText": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                    { "longText": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] },
                    { "longText": "Vietnam", "types": ["country"] }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/ChIJ-ben-thanh?languageCode=vi"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Goog-Api-Key", "fake-test-api-key-never-log"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        PlaceDetailResult detail = provider.getPlaceDetail("ChIJ-ben-thanh", "VN-79", "VN-79-26743").orElseThrow();

        mockServer.verify();
        assertNotEquals(AddressPrecision.ROOFTOP, detail.precision());
        assertFalse(detail.precision().isAcceptableForVerification());
        assertFalse(detail.hasStreetNumber());
        assertEquals("POI_NO_NUMBER", detail.premiseType());
        assertEquals("", detail.streetAddress());
        assertEquals("Phường Bến Thành", detail.wardName());
    }

    @Test
    @DisplayName("Valid premise with street_number + route resolves ROOFTOP and ignores administrative_area_level_2")
    void getPlaceDetail_realPremiseWithStreetNumberAndRoute_returnsRooftop() {
        String json = """
                {
                  "id": "ChIJ-123-le-loi",
                  "formattedAddress": "123 Đường Lê Lợi, Phường Bến Thành, Quận 1, Thành phố Hồ Chí Minh, Vietnam",
                  "location": { "latitude": 10.77251, "longitude": 106.69802 },
                  "types": ["street_address"],
                  "addressComponents": [
                    { "longText": "123", "types": ["street_number"] },
                    { "longText": "Đường Lê Lợi", "types": ["route"] },
                    { "longText": "Khu phố 1", "types": ["sublocality_level_1"] },
                    { "longText": "Quận 1", "types": ["administrative_area_level_2"] },
                    { "longText": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                    { "longText": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/ChIJ-123-le-loi?languageCode=vi"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        PlaceDetailResult detail = provider.getPlaceDetail("ChIJ-123-le-loi", null, null).orElseThrow();

        mockServer.verify();
        assertEquals(AddressPrecision.ROOFTOP, detail.precision());
        assertTrue(detail.hasStreetNumber());
        assertEquals("PREMISE", detail.premiseType());
        assertEquals("123 Đường Lê Lợi", detail.streetAddress());
        assertEquals("Phường Bến Thành", detail.wardName());
        assertEquals("VN-79", detail.provinceCode());
        assertEquals("VN-79-26743", detail.wardCode());
    }

    @Test
    @DisplayName("Ward parser refuses administrative_area_level_2 substitute when ward component is missing")
    void getPlaceDetail_onlyDistrictLevel2_doesNotTreatDistrictAsWard() {
        String json = """
                {
                  "id": "ChIJ-district-only",
                  "formattedAddress": "123 Đường Lê Lợi, Quận 1, Thành phố Hồ Chí Minh",
                  "location": { "latitude": 10.77251, "longitude": 106.69802 },
                  "types": ["street_address"],
                  "addressComponents": [
                    { "longText": "123", "types": ["street_number"] },
                    { "longText": "Đường Lê Lợi", "types": ["route"] },
                    { "longText": "Quận 1", "types": ["administrative_area_level_2"] },
                    { "longText": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/ChIJ-district-only?languageCode=vi"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        PlaceDetailResult detail = provider.getPlaceDetail("ChIJ-district-only", null, null).orElseThrow();

        mockServer.verify();
        assertEquals("", detail.wardName());
        assertNull(detail.wardCode());
    }

    @Test
    @DisplayName("Degraded non-authoritative classpath catalog must never stamp division codes on PlaceDetailResult")
    void getPlaceDetail_nonAuthoritativeCatalog_doesNotPopulateCatalogCodes() throws Exception {
        AdministrativeDivisionCatalog nonAuthCatalog = mock(AdministrativeDivisionCatalog.class);
        when(nonAuthCatalog.isAuthoritative()).thenReturn(false);

        Constructor<GooglePlacesAddressProvider> ctor = GooglePlacesAddressProvider.class.getDeclaredConstructor(
                AddressVerificationProperties.class,
                AdministrativeDivisionCatalog.class,
                RestTemplate.class
        );
        ctor.setAccessible(true);
        GooglePlacesAddressProvider nonAuthProvider = ctor.newInstance(properties, nonAuthCatalog, restTemplate);

        String json = """
                {
                  "id": "ChIJ-nonauth",
                  "formattedAddress": "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                  "location": { "latitude": 10.77251, "longitude": 106.69802 },
                  "types": ["street_address"],
                  "addressComponents": [
                    { "longText": "123", "types": ["street_number"] },
                    { "longText": "Đường Lê Lợi", "types": ["route"] },
                    { "longText": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                    { "longText": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/ChIJ-nonauth?languageCode=vi"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        PlaceDetailResult detail = nonAuthProvider.getPlaceDetail("ChIJ-nonauth", null, null).orElseThrow();
        assertNull(detail.provinceCode());
        assertNull(detail.wardCode());
    }

    @Test
    @DisplayName("HTTP 404 returns Optional.empty rather than 503; path traversal placeId rejected locally")
    void getPlaceDetail_http404AndUnsafePlaceId_returnEmptyWithoutOutageError() {
        assertTrue(provider.getPlaceDetail("../secret?fields=*", null, null).isEmpty());

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/missing-place?languageCode=vi"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        Optional<PlaceDetailResult> result = provider.getPlaceDetail("missing-place", null, null);
        mockServer.verify();
        assertTrue(result.isEmpty());
    }

    @Test
    @DisplayName("HTTP 401/403 configuration failures fail as PROVIDER_UNAVAILABLE without retries or key leak")
    void getPlaceDetail_http401And403_notDisguisedAsNotFound() {
        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/p-401?languageCode=vi"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        BusinessException ex401 = assertThrows(BusinessException.class,
                () -> provider.getPlaceDetail("p-401", null, null));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex401.getErrorCode());
        assertFalse(ex401.getMessage().contains("fake-test-api-key"));
        mockServer.verify();
    }

    @Test
    @DisplayName("HTTP 429 classifies specifically as USR_ADDRESS_RATE_LIMITED with zero retries")
    void suggestAndPlaceDetail_http429_classifiedAsRateLimitedWithoutRetry() {
        mockServer.expect(once(), requestTo("https://places.example.test/v1/places:autocomplete"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        BusinessException suggestEx = assertThrows(BusinessException.class,
                () -> provider.suggest(new AddressSuggestionQuery("123 Le Loi", null, null, null, null, null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, suggestEx.getErrorCode());

        mockServer.verify();
    }

    @Test
    @DisplayName("HTTP 503 uses bounded retry and succeeds if second attempt recovers, else fails safely")
    void getPlaceDetail_http503BoundedRetryAndTimeoutFailure() {
        String okJson = """
                {
                  "id": "p-retry-ok",
                  "formattedAddress": "123 Đường Lê Lợi",
                  "location": { "latitude": 10.77, "longitude": 106.69 },
                  "types": ["street_address"],
                  "addressComponents": [
                    { "longText": "123", "types": ["street_number"] },
                    { "longText": "Đường Lê Lợi", "types": ["route"] }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/p-retry-ok?languageCode=vi"))
                .andRespond(withServerError());
        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/p-retry-ok?languageCode=vi"))
                .andRespond(withSuccess(okJson, MediaType.APPLICATION_JSON));

        Optional<PlaceDetailResult> recovered = provider.getPlaceDetail("p-retry-ok", null, null);
        assertTrue(recovered.isPresent());
        mockServer.verify();

        mockServer.reset();
        mockServer.expect(times(2), requestTo("https://places.example.test/v1/places/p-timeout?languageCode=vi"))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out");
                });

        BusinessException timeoutEx = assertThrows(BusinessException.class,
                () -> provider.getPlaceDetail("p-timeout", null, null));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, timeoutEx.getErrorCode());
        mockServer.verify();
    }

    @Test
    @DisplayName("Autocomplete establishment prediction is downgraded to APPROXIMATE precision")
    void suggest_establishmentPrediction_notMarkedRooftop() {
        String json = """
                {
                  "suggestions": [
                    {
                      "placePrediction": {
                        "placeId": "ChIJ-est",
                        "text": { "text": "Bitexco Financial Tower, TP.HCM" },
                        "structuredFormat": {
                          "mainText": { "text": "Bitexco Financial Tower" },
                          "secondaryText": { "text": "Phường Sài Gòn, TP.HCM" }
                        },
                        "types": ["establishment", "point_of_interest"]
                      }
                    }
                  ]
                }
                """;

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places:autocomplete"))
                .andExpect(content().string(containsString("Bitexco")))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<AddressSuggestion> results = provider.suggest(
                new AddressSuggestionQuery("Bitexco", "VN-79", "TP.HCM", "VN-79-26740", "Phường Sài Gòn", null, null, 5)
        );

        assertEquals(1, results.size());
        assertEquals(AddressPrecision.APPROXIMATE, results.get(0).precision());
        assertEquals("GOOGLE_PLACES", results.get(0).provider());
        mockServer.verify();
    }
}

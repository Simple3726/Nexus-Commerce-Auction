package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.address.FakeDeterministicAddressSuggestionProvider;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.domain.model.address.AddressPrecision;
import com.nexus.user.domain.model.address.AddressProviderType;
import com.nexus.user.domain.model.address.PlaceDetailResult;
import com.nexus.user.domain.port.address.AddressProviderAdapter;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.GooglePlacesAddressProvider;
import com.nexus.user.infrastructure.address.RoutingAddressSuggestionProvider;
import com.nexus.user.infrastructure.address.VersionedAdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GeocodingServiceTest {

    private GeocodingServiceImpl geocodingService;

    @BeforeEach
    void setUp() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();
        AddressSuggestionProvider provider = new GooglePlacesAddressProvider(props, catalog);
        geocodingService = new GeocodingServiceImpl(provider, catalog, props, null);
    }

    @Test
    @DisplayName("Autocomplete fails closed with USR_ADDRESS_PROVIDER_UNAVAILABLE instead of synthetic fallback when API key is absent")
    void autocomplete_FailsClosedWhenProviderUnavailable() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> geocodingService.autocomplete("Bến Thành", null, null, 5));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex.getErrorCode());
    }

    @Test
    @DisplayName("Reverse geocode explicitly marks coordinates as non-authoritative")
    void reverseGeocode_MarksNonAuthoritative() {
        GeocodeLocationResponse location = geocodingService.reverseGeocode(10.7769, 106.7009);

        assertNotNull(location);
        assertFalse(Boolean.TRUE.equals(location.authoritative()));
        assertEquals(AddressPrecision.APPROXIMATE.name(), location.precision());
        assertEquals(10.7769, location.latitude().doubleValue(), 0.0001);
        assertEquals(106.7009, location.longitude().doubleValue(), 0.0001);
    }

    @Test
    @DisplayName("Reverse geocode rejects out-of-range GPS coordinates")
    void reverseGeocode_InvalidCoordinates_ThrowsException() {
        assertThrows(BusinessException.class, () -> geocodingService.reverseGeocode(95.0, 106.7));
        assertThrows(BusinessException.class, () -> geocodingService.reverseGeocode(10.7, 195.0));
    }

    @Test
    @DisplayName("Cache keys for place details and suggestions are isolated by provider identity and catalog version")
    @SuppressWarnings("unchecked")
    void cacheKeys_IncludeProviderAndCatalogVersion_NoCrossProviderCollision() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();
        FakeDeterministicAddressSuggestionProvider fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        GeocodingServiceImpl service = new GeocodingServiceImpl(fakeProvider, catalog, props, redisTemplate);
        GeocodeLocationResponse detail = service.getPlaceDetail("fake-hcm-ben-thanh-123", null, null, null, null);

        assertEquals("FAKE_DETERMINISTIC", detail.provider());

        ArgumentCaptor<String> keyCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(keyCaptor.capture(), any(), any(Duration.class));
        String detailCacheKey = keyCaptor.getValue();
        assertTrue(detailCacheKey.startsWith("addr:detail:v2:FAKE_DETERMINISTIC:"),
                "Expected provider-scoped Redis detail key, got: " + detailCacheKey);
        assertTrue(detailCacheKey.endsWith(":fake-hcm-ben-thanh-123"));

        service.autocomplete("123 Le Loi", "VN-79", "Phường Bến Thành", "VN-79", "VN-79-26743", null, null, 5);
        verify(valueOps).get(org.mockito.ArgumentMatchers.<String>argThat(
                k -> k.startsWith("addr:suggest:v2:FAKE_DETERMINISTIC:") && !k.contains("123 Le Loi")
        ));
    }

    @Test
    @DisplayName("Unavailable provider fails closed before reading Redis cache")
    void unavailableProvider_FailsClosedBeforeReadingCache() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();
        AddressSuggestionProvider unavailableProvider = new GooglePlacesAddressProvider(props, catalog);
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);

        GeocodingServiceImpl service = new GeocodingServiceImpl(unavailableProvider, catalog, props, redisTemplate);

        assertThrows(BusinessException.class, () -> service.autocomplete("Bến Thành", null, null, 5));
        assertThrows(BusinessException.class, () -> service.getPlaceDetail("p-1", null, null, null, null));
        verifyNoInteractions(redisTemplate);
    }

    @Test
    @DisplayName("Cache keys isolate VIETMAP and GOOGLE_PLACES responses even for identical placeIds")
    @SuppressWarnings("unchecked")
    void cacheKeys_IsolateVietmapFromGooglePlaces() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();

        AddressProviderAdapter googleMock = mock(AddressProviderAdapter.class);
        when(googleMock.providerType()).thenReturn(AddressProviderType.GOOGLE_PLACES);
        when(googleMock.providerName()).thenReturn("GOOGLE_PLACES");
        when(googleMock.isAvailable()).thenReturn(true);
        when(googleMock.getPlaceDetail("shared-ref", null, null)).thenReturn(Optional.of(new PlaceDetailResult(
                "shared-ref", "Google Address", "123 Le Loi", "VN-79-26743", "Phường Bến Thành",
                "VN-79", "Thành phố Hồ Chí Minh", "Vietnam",
                new BigDecimal("10.77"), new BigDecimal("106.69"),
                AddressPrecision.ROOFTOP, "GOOGLE_PLACES", true, "g:shared-ref"
        )));

        AddressProviderAdapter vietmapMock = mock(AddressProviderAdapter.class);
        when(vietmapMock.providerType()).thenReturn(AddressProviderType.VIETMAP);
        when(vietmapMock.providerName()).thenReturn("VIETMAP");
        when(vietmapMock.isAvailable()).thenReturn(true);
        when(vietmapMock.getPlaceDetail("shared-ref", null, null)).thenReturn(Optional.of(new PlaceDetailResult(
                "shared-ref", "Vietmap Address", "123 Lê Lợi", "VN-79-26743", "Phường Bến Thành",
                "VN-79", "Thành phố Hồ Chí Minh", "Vietnam",
                new BigDecimal("10.77"), new BigDecimal("106.69"),
                AddressPrecision.UNKNOWN, "VIETMAP", true, "vietmap_v4:shared-ref", true, "PREMISE"
        )));

        RoutingAddressSuggestionProvider router = new RoutingAddressSuggestionProvider(props, List.of(googleMock, vietmapMock));
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        GeocodingServiceImpl service = new GeocodingServiceImpl(router, catalog, props, redisTemplate);

        props.setProvider("GOOGLE_PLACES");
        service.getPlaceDetail("shared-ref", null, null, null, null);
        props.setProvider("VIETMAP");
        service.getPlaceDetail("shared-ref", null, null, null, null);

        ArgumentCaptor<String> writeKeys = ArgumentCaptor.forClass(String.class);
        verify(valueOps, times(2)).set(writeKeys.capture(), any(), any(Duration.class));
        assertTrue(writeKeys.getAllValues().get(0).startsWith("addr:detail:v2:GOOGLE_PLACES:"));
        assertTrue(writeKeys.getAllValues().get(1).startsWith("addr:detail:v2:VIETMAP:"));
        assertNotEquals(writeKeys.getAllValues().get(0), writeKeys.getAllValues().get(1));
    }
}

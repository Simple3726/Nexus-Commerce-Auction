package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressProviderAdapter;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.GooglePlacesAddressProvider;
import com.nexus.user.infrastructure.address.RoutingAddressSuggestionProvider;
import com.nexus.user.infrastructure.address.VersionedAdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.VietmapV4AddressProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RoutingAddressSuggestionProviderTest {

    @Test
    void configuredGooglePlacesProvider_routesToGoogleAdapterOnlyWhenKeyConfigured() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setProvider("GOOGLE_PLACES");
        props.setGooglePlacesApiKey("test-key");

        GooglePlacesAddressProvider googleAdapter = new GooglePlacesAddressProvider(
                props, new VersionedAdministrativeDivisionCatalog()
        );
        RoutingAddressSuggestionProvider router = new RoutingAddressSuggestionProvider(props, List.of(googleAdapter));

        assertEquals("GOOGLE_PLACES", router.providerName());
        assertTrue(router.isAuthoritative());
        assertTrue(router.isAvailable());
    }

    @Test
    void unapprovedOrUnregisteredVietmapProvider_neverFallsBackToGoogleEvenWithGoogleKey() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setProvider("VIETMAP");
        props.setGooglePlacesApiKey("configured-google-key");

        GooglePlacesAddressProvider googleAdapter = new GooglePlacesAddressProvider(
                props, new VersionedAdministrativeDivisionCatalog()
        );
        RoutingAddressSuggestionProvider router = new RoutingAddressSuggestionProvider(props, List.of(googleAdapter));

        assertEquals("VIETMAP", router.providerName());
        assertFalse(router.isAvailable());
        assertFalse(router.isAuthoritative());

        BusinessException suggestEx = assertThrows(BusinessException.class,
                () -> router.suggest(new AddressSuggestionQuery("123 Le Loi", "VN-79", "TP.HCM", "VN-79-26743", "Phường Bến Thành", null, null, 5)));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, suggestEx.getErrorCode());

        BusinessException detailEx = assertThrows(BusinessException.class,
                () -> router.getPlaceDetail("place-1", "VN-79", "VN-79-26743"));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, detailEx.getErrorCode());
    }

    @Test
    void disabledOrInvalidProviderConfig_failsDeterministicallyWithoutSilentFallback() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setGooglePlacesApiKey("configured-google-key");

        AddressProviderAdapter mockGoogle = mock(AddressProviderAdapter.class);
        org.mockito.Mockito.when(mockGoogle.providerType()).thenReturn(AddressProviderType.GOOGLE_PLACES);

        props.setProvider("NONE");
        RoutingAddressSuggestionProvider disabledRouter = new RoutingAddressSuggestionProvider(props, List.of(mockGoogle));
        assertFalse(disabledRouter.isAvailable());
        assertFalse(disabledRouter.isAuthoritative());
        assertEquals("NONE", disabledRouter.providerName());
        assertThrows(BusinessException.class, () -> disabledRouter.getPlaceDetail("p1", null, null));

        props.setProvider("UNKNOWN_PROVIDER");
        assertFalse(disabledRouter.isAvailable());
        assertFalse(disabledRouter.isAuthoritative());
        assertEquals("UNCONFIGURED", disabledRouter.providerName());
        assertThrows(BusinessException.class, () -> disabledRouter.suggest(null));

        props.setProvider(" ");
        assertFalse(disabledRouter.isAvailable());
        assertEquals("UNCONFIGURED", disabledRouter.providerName());

        verify(mockGoogle, atLeastOnce()).providerType();
        verifyNoMoreInteractions(mockGoogle);
    }

    @Test
    void duplicateAdaptersForSameProviderType_rejectedAtStartup() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        GooglePlacesAddressProvider first = new GooglePlacesAddressProvider(
                props, new VersionedAdministrativeDivisionCatalog()
        );
        GooglePlacesAddressProvider second = new GooglePlacesAddressProvider(
                props, new VersionedAdministrativeDivisionCatalog()
        );

        assertThrows(IllegalStateException.class,
                () -> new RoutingAddressSuggestionProvider(props, List.of(first, second)));
    }

    @Test
    void explicitVietmapSelection_routesOnlyToVietmapAndFailsClosedWithoutFallbackWhenKeyMissing() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setProvider("VIETMAP");
        props.setGooglePlacesApiKey("google-key-should-never-be-used");
        props.setVietmapApiKey("");

        AddressProviderAdapter mockGoogle = mock(AddressProviderAdapter.class);
        when(mockGoogle.providerType()).thenReturn(AddressProviderType.GOOGLE_PLACES);
        when(mockGoogle.providerName()).thenReturn("GOOGLE_PLACES");
        when(mockGoogle.isAvailable()).thenReturn(true);

        VietmapV4AddressProvider vietmapAdapter = new VietmapV4AddressProvider(
                props, new VersionedAdministrativeDivisionCatalog()
        );
        RoutingAddressSuggestionProvider router = new RoutingAddressSuggestionProvider(
                props, List.of(mockGoogle, vietmapAdapter)
        );

        assertEquals("VIETMAP", router.providerName());
        assertFalse(router.isAvailable());
        assertThrows(BusinessException.class, () -> router.getPlaceDetail("auto:x", null, null));

        // Providing VIETMAP key makes VIETMAP available cleanly; Google remains uninvolved
        props.setVietmapApiKey("vietmap-key-configured");
        assertTrue(router.isAvailable());
        assertTrue(router.isAuthoritative());

        verify(mockGoogle, atLeastOnce()).providerType();
        verifyNoMoreInteractions(mockGoogle);
    }

    @Test
    void defaultProperties_stayGooglePlacesAndShadowMode() {
        AddressVerificationProperties defaults = new AddressVerificationProperties();
        assertEquals("GOOGLE_PLACES", defaults.getProvider());
        assertEquals(AddressVerificationMode.SHADOW, defaults.getMode());
    }
}

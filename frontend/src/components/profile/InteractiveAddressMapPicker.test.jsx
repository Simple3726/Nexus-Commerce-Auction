import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { InteractiveAddressMapPicker } from './InteractiveAddressMapPicker';
import * as userApi from '../../api/user';

describe('InteractiveAddressMapPicker Google Maps Terms compliance & provenance', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    delete window.google;
    delete window.__NEXUS_RUNTIME_CONFIG__;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.google;
    delete window.__NEXUS_RUNTIME_CONFIG__;
  });

  it('refuses ArcGIS/OSM fallback and shows error alert when Google key is missing during pinChallengeMode', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    const stateSpy = vi.fn();

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={true}
        locationProvenance="GOOGLE_PLACES"
        anchorCenter={{ lat: 10.789, lng: 106.678 }}
        maxDriftMeters={1500}
        latitude={10.789}
        longitude={106.678}
        onGoogleMapStateChange={stateSpy}
      />
    );

    const errorAlert = await screen.findByTestId('google-maps-unavailable-error');
    expect(errorAlert).toBeInTheDocument();
    expect(errorAlert).toHaveAttribute('role', 'alert');
    expect(screen.getByText(/VITE_GOOGLE_MAPS_API_KEY/i)).toBeInTheDocument();

    const canvas = screen.getByTestId('interactive-map-canvas');
    expect(canvas.querySelectorAll('img')).toHaveLength(0);
    expect(canvas).toHaveAttribute('data-provenance', 'GOOGLE_PLACES');

    await waitFor(() => {
      expect(stateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          required: true,
          ready: false,
          unavailable: true,
          provenance: 'GOOGLE_PLACES',
        })
      );
    });
  });

  it('blocks ArcGIS/OSM mixing whenever GOOGLE_PLACES provenance is supplied without Google key', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={false}
        locationProvenance="GOOGLE_PLACES"
        latitude={10.77251}
        longitude={106.69802}
      />
    );

    expect(screen.getByTestId('google-maps-unavailable-error')).toBeInTheDocument();
    expect(screen.getByTestId('interactive-map-canvas').querySelectorAll('img')).toHaveLength(0);
  });

  it('preserves independent ArcGIS/OSM tiles when location provenance is non-Google', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    const stateSpy = vi.fn();

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={false}
        locationProvenance="NONE"
        latitude={10.7769}
        longitude={106.7009}
        onGoogleMapStateChange={stateSpy}
      />
    );

    expect(screen.queryByTestId('google-maps-unavailable-error')).not.toBeInTheDocument();
    const tiles = screen.getByTestId('interactive-map-canvas').querySelectorAll('img');
    expect(tiles.length).toBeGreaterThan(0);
    expect(screen.getByTestId('map-provider-badge')).toHaveTextContent('ArcGIS / OSM Map');
    expect(stateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        required: false,
        unavailable: false,
        provenance: 'NONE',
      })
    );
  });

  it('initializes official Google Maps JS API without non-Google fallback tiles when browser key exists', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-browser-google-key');
    const mockMapInstance = { panTo: vi.fn(), addListener: vi.fn() };
    const mockMarkerInstance = { setPosition: vi.fn(), addListener: vi.fn() };
    const MapSpy = vi.fn().mockImplementation(function MockGoogleMap() {
      return mockMapInstance;
    });
    const MarkerSpy = vi.fn().mockImplementation(function MockGoogleMarker() {
      return mockMarkerInstance;
    });
    window.google = { maps: { Map: MapSpy, Marker: MarkerSpy } };
    const stateSpy = vi.fn();

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={true}
        locationProvenance="GOOGLE_PLACES"
        anchorCenter={{ lat: 10.789, lng: 106.678 }}
        maxDriftMeters={1500}
        latitude={10.789}
        longitude={106.678}
        onGoogleMapStateChange={stateSpy}
      />
    );

    await waitFor(() => {
      expect(MapSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('map-provider-badge')).toHaveTextContent('Google Maps');
      expect(stateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          required: true,
          ready: true,
          unavailable: false,
        })
      );
    });
    expect(screen.getByTestId('interactive-map-canvas').querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByTestId('google-maps-unavailable-error')).not.toBeInTheDocument();
  });

  it('initializes Google Maps JS API from Kubernetes runtime config when build-time Vite env is empty', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    window.__NEXUS_RUNTIME_CONFIG__ = {
      VITE_GOOGLE_MAPS_API_KEY: 'runtime-k8s-browser-maps-key',
    };
    const mockMapInstance = { panTo: vi.fn(), addListener: vi.fn() };
    const mockMarkerInstance = { setPosition: vi.fn(), addListener: vi.fn() };
    const MapSpy = vi.fn().mockImplementation(function MockRuntimeGoogleMap() {
      return mockMapInstance;
    });
    const MarkerSpy = vi.fn().mockImplementation(function MockRuntimeGoogleMarker() {
      return mockMarkerInstance;
    });
    window.google = { maps: { Map: MapSpy, Marker: MarkerSpy } };
    const stateSpy = vi.fn();

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={true}
        locationProvenance="GOOGLE_PLACES"
        anchorCenter={{ lat: 10.789, lng: 106.678 }}
        maxDriftMeters={1500}
        latitude={10.789}
        longitude={106.678}
        onGoogleMapStateChange={stateSpy}
      />
    );

    await waitFor(() => {
      expect(MapSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('map-provider-badge')).toHaveTextContent('Google Maps');
      expect(stateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          required: true,
          ready: true,
          unavailable: false,
        })
      );
    });
    expect(screen.queryByTestId('google-maps-unavailable-error')).not.toBeInTheDocument();
  });

  it('never renders ArcGIS/OSM tiles while Google Maps JS is still loading for Google provenance', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-pending-google-key');
    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={true}
        locationProvenance="GOOGLE_PLACES"
        anchorCenter={{ lat: 10.789, lng: 106.678 }}
        maxDriftMeters={1500}
        latitude={10.789}
        longitude={106.678}
      />
    );

    expect(screen.getByTestId('google-maps-loading-placeholder')).toBeInTheDocument();
    expect(screen.getByTestId('interactive-map-canvas').querySelectorAll('img')).toHaveLength(0);
    expect(screen.getByTestId('map-provider-badge')).toHaveTextContent('Google Maps');
  });

  it('falls back to Photon OSM autocomplete suggestions when backend geocoding provider is unavailable', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    const autocompleteSpy = vi
      .spyOn(userApi, 'autocompleteAddress')
      .mockRejectedValue(new Error('Address suggestion provider is not configured or unavailable'));
    const reverseSpy = vi.spyOn(userApi, 'reverseGeocode').mockRejectedValue(new Error('unavailable'));
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            geometry: { coordinates: [106.809883, 10.841127] },
            properties: {
              osm_type: 'W',
              osm_id: 123456,
              name: 'Đại học FPT TP.HCM',
              street: 'Đường D1',
              district: 'Long Thạnh Mỹ',
              city: 'Hồ Chí Minh',
            },
          },
        ],
      }),
    });
    const onLocationSelect = vi.fn();

    render(
      <InteractiveAddressMapPicker
        pinChallengeMode={false}
        locationProvenance="NONE"
        latitude={10.7769}
        longitude={106.7009}
        onLocationSelect={onLocationSelect}
      />
    );

    const searchInput = screen.getByLabelText('Tìm kiếm địa điểm trên bản đồ');
    fireEvent.change(searchInput, { target: { value: 'fpt' } });

    const optionBtn = await screen.findByText('Đại học FPT TP.HCM', {}, { timeout: 2000 });
    expect(optionBtn).toBeInTheDocument();
    expect(autocompleteSpy).toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('https://photon.komoot.io/api/'),
      expect.objectContaining({ method: 'GET' })
    );

    fireEvent.click(optionBtn);

    await waitFor(() => {
      expect(onLocationSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: 10.841127,
          longitude: 106.809883,
          province: 'Hồ Chí Minh',
          mapProvider: 'OSM',
        })
      );
    });

    autocompleteSpy.mockRestore();
    reverseSpy.mockRestore();
    fetchSpy.mockRestore();
  });
});

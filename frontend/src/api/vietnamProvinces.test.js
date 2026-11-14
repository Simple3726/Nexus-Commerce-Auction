import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  fetchProvinces,
  fetchWardsByProvince,
  clearProvincesCache,
  findProvince,
  formatAddressDisplay,
  FALLBACK_VIETNAM_PROVINCES,
  VIETNAM_PROVINCES_API_BASE,
} from './vietnamProvinces';

describe('Vietnam Provinces Open API v2 client', () => {
  beforeEach(() => {
    clearProvincesCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('fetchProvinces', () => {
    it('fetches provinces list from remote API successfully', async () => {
      const mockProvinces = [
        { code: 1, name: 'Thành phố Hà Nội', codename: 'ha_noi', division_type: 'thành phố trung ương' },
        { code: 79, name: 'Thành phố Hồ Chí Minh', codename: 'ho_chi_minh', division_type: 'thành phố trung ương' },
      ];

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockProvinces,
      });
      vi.stubGlobal('fetch', fetchMock);

      const provinces = await fetchProvinces();
      expect(fetchMock).toHaveBeenCalledWith(`${VIETNAM_PROVINCES_API_BASE}/p/`, expect.any(Object));
      expect(provinces).toEqual(mockProvinces);

      // Subsequent call uses cache
      const cached = await fetchProvinces();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(cached).toEqual(mockProvinces);
    });

    it('falls back to FALLBACK_VIETNAM_PROVINCES when remote fetch fails', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

      const provinces = await fetchProvinces();
      expect(provinces).toBeDefined();
      expect(provinces.length).toBe(FALLBACK_VIETNAM_PROVINCES.length);
      expect(provinces[0].name).toBe('Thành phố Hà Nội');
    });

    it('falls back to FALLBACK_VIETNAM_PROVINCES when response is not ok', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }));

      const provinces = await fetchProvinces();
      expect(provinces).toEqual(FALLBACK_VIETNAM_PROVINCES);
    });
  });

  describe('fetchWardsByProvince', () => {
    it('returns empty array when provinceCode is not provided', async () => {
      const wards = await fetchWardsByProvince(null);
      expect(wards).toEqual([]);
    });

    it('fetches wards for a given provinceCode', async () => {
      const mockWards = [
        { code: 1, name: 'Phường Phúc Xá', province_code: 1 },
        { code: 2, name: 'Phường Trúc Bạch', province_code: 1 },
      ];

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockWards,
      });
      vi.stubGlobal('fetch', fetchMock);

      const wards = await fetchWardsByProvince(1);
      expect(fetchMock).toHaveBeenCalledWith(
        `${VIETNAM_PROVINCES_API_BASE}/w/?province=1`,
        expect.any(Object)
      );
      expect(wards).toEqual(mockWards);

      // Check cache on repeat call
      const cached = await fetchWardsByProvince(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(cached).toEqual(mockWards);
    });

    it('handles response where wards are nested in .wards property', async () => {
      const mockWards = [{ code: 10, name: 'Phường Bến Nghé', province_code: 79 }];
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ code: 79, wards: mockWards }),
      }));

      const wards = await fetchWardsByProvince(79);
      expect(wards).toEqual(mockWards);
    });

    it('returns empty array gracefully on network error', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Timeout')));

      const wards = await fetchWardsByProvince(999);
      expect(wards).toEqual([]);
    });
  });

  describe('findProvince helper', () => {
    it('finds province by code or name match', () => {
      const list = [
        { code: 1, name: 'Thành phố Hà Nội', codename: 'ha_noi' },
        { code: 48, name: 'Thành phố Đà Nẵng', codename: 'da_nang' },
      ];

      expect(findProvince(list, 1)?.name).toBe('Thành phố Hà Nội');
      expect(findProvince(list, '48')?.name).toBe('Thành phố Đà Nẵng');
      expect(findProvince(list, 'Hà Nội')?.code).toBe(1);
      expect(findProvince(list, 'da_nang')?.code).toBe(48);
      expect(findProvince(list, 'NonExistent')).toBeNull();
    });
  });

  describe('formatAddressDisplay helper', () => {
    it('formats address parts into a readable string', () => {
      const formatted = formatAddressDisplay({
        addressLine: '123 Trang Tien',
        ward: 'Phuong Trang Tien',
        city: 'Thành phố Hà Nội',
        country: 'Vietnam',
      });
      expect(formatted).toBe('123 Trang Tien, Phuong Trang Tien, Thành phố Hà Nội');
    });

    it('includes non-Vietnam country if specified', () => {
      const formatted = formatAddressDisplay({
        addressLine: '456 Orchard Rd',
        city: 'Singapore',
        country: 'Singapore',
      });
      expect(formatted).toBe('456 Orchard Rd, Singapore, Singapore');
    });
  });
});

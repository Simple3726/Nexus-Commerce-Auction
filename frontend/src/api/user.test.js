import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getStoredAuthUser } from './user';

describe('user API profile persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = 'access_token=; path=/; max-age=0';
    document.cookie = 'refresh_token=; path=/; max-age=0';
    vi.restoreAllMocks();
  });

  describe('getStoredAuthUser', () => {
    it('returns null when no token and no localStorage item exists', () => {
      expect(getStoredAuthUser()).toBeNull();
    });

    it('returns user from localStorage when cookie is absent', () => {
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: 'usr-offline',
          name: 'Trần Văn B',
          email: 'tranvanb@example.com',
          role: 'SELLER',
          storeName: 'Trần Watch Boutique',
        })
      );

      const user = getStoredAuthUser();
      expect(user).not.toBeNull();
      expect(user.id).toBe('usr-offline');
      expect(user.name).toBe('Trần Văn B');
      expect(user.email).toBe('tranvanb@example.com');
      expect(user.role).toBe('SELLER');
      expect(user.storeName).toBe('Trần Watch Boutique');
    });

    it('safely decodes unpadded base64url token with UTF-8 characters', () => {
      const payloadObj = {
        sub: 'usr-jwt-123',
        name: 'Nguyễn Thị Hoa',
        email: 'hoa.nguyen@nexus.vn',
        role: 'SELLER',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      // Base64URL encoding with potential unpadded length and utf-8 chars
      const rawBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(payloadObj))));
      const encodedPayload = rawBase64
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      document.cookie = `access_token=header.${encodedPayload}.signature; path=/`;

      const user = getStoredAuthUser();
      expect(user).not.toBeNull();
      expect(user.id).toBe('usr-jwt-123');
      expect(user.name).toBe('Nguyễn Thị Hoa');
      expect(user.email).toBe('hoa.nguyen@nexus.vn');
      expect(user.role).toBe('SELLER');
    });

    it('purges stale generic "Thành viên" in localStorage in favor of real JWT name or email prefix', () => {
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: '18f6fc85-5060-4e71-bfec-7754443e1922',
          name: 'Thành viên',
          alias: 'Thành viên',
          email: 'sellermaivankhanh2005@gmail.com',
          role: 'SELLER',
        })
      );

      const payloadObj = {
        sub: '18f6fc85-5060-4e71-bfec-7754443e1922',
        fullName: 'Khánh Văn',
        email: 'sellermaivankhanh2005@gmail.com',
        role: 'SELLER',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      const rawBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(payloadObj))));
      const encodedPayload = rawBase64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      document.cookie = `access_token=header.${encodedPayload}.signature; path=/`;

      const user = getStoredAuthUser();
      expect(user).not.toBeNull();
      expect(user.name).toBe('Khánh Văn');
      expect(user.alias).toBe('Khánh Văn');
      const persisted = JSON.parse(localStorage.getItem('nexus_user'));
      expect(persisted.name).toBe('Khánh Văn');
    });
  });

  describe('shipping address persistence APIs', () => {
    it('calls POST /users/addresses with normalized coordinates and payload when adding address', async () => {
      const { addAddress } = await import('./user');
      const client = await import('./client');
      const mockSaved = {
        id: '11111111-1111-1111-1111-111111111111',
        label: 'Home (Hanoi)',
        recipient_name: 'Nguyen Van A',
        phone_number: '0987654321',
        province: 'Hà Nội',
        ward: 'Cửa Nam',
        street_address: '123 Tran Hung Dao',
        full_address: '123 Tran Hung Dao, Cửa Nam, Hà Nội',
        country: 'Vietnam',
        latitude: 21.028511,
        longitude: 105.854444,
        is_default: true,
      };

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockSaved);

      const result = await addAddress({
        label: 'Home (Hanoi)',
        recipientName: 'Nguyen Van A',
        phone: '0987 654 321',
        city: 'Hà Nội',
        ward: 'Cửa Nam',
        addressLine: '123 Tran Hung Dao',
        latitude: 21.028511,
        longitude: 105.854444,
        isDefault: true,
      });

      expect(requestSpy).toHaveBeenCalledWith('/users/addresses', expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('123 Tran Hung Dao'),
      }));
      expect(result.id).toBe('11111111-1111-1111-1111-111111111111');
      expect(result.recipientName).toBe('Nguyen Van A');
      expect(result.phone).toBe('0987654321');
      expect(result.latitude).toBe(21.028511);
      expect(result.longitude).toBe(105.854444);
    });

    it('calls PUT /users/addresses/:id when updating address', async () => {
      const { updateAddress } = await import('./user');
      const client = await import('./client');
      const mockUpdated = {
        id: '22222222-2222-2222-2222-222222222222',
        label: 'Office',
        recipient_name: 'Le Thi B',
        phone_number: '0912345678',
        province: 'Đà Nẵng',
        street_address: '456 Le Duan',
        full_address: '456 Le Duan, Đà Nẵng',
        is_default: false,
      };

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockUpdated);

      const result = await updateAddress('22222222-2222-2222-2222-222222222222', {
        label: 'Office',
        recipientName: 'Le Thi B',
        phone: '0912345678',
        city: 'Đà Nẵng',
        addressLine: '456 Le Duan',
      });

      expect(requestSpy).toHaveBeenCalledWith('/users/addresses/22222222-2222-2222-2222-222222222222', expect.objectContaining({
        method: 'PUT',
      }));
      expect(result.id).toBe('22222222-2222-2222-2222-222222222222');
      expect(result.city).toBe('Đà Nẵng');
    });

    it('calls PUT /users/addresses/:id/default when setting default address', async () => {
      const { setDefaultAddress } = await import('./user');
      const client = await import('./client');
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        id: '33333333-3333-3333-3333-333333333333',
        is_default: true,
      });

      await setDefaultAddress('33333333-3333-3333-3333-333333333333');

      expect(requestSpy).toHaveBeenCalledWith('/users/addresses/33333333-3333-3333-3333-333333333333/default', {
        method: 'PUT',
      });
    });

    it('calls DELETE /users/addresses/:id when deleting address', async () => {
      const { deleteAddress } = await import('./user');
      const client = await import('./client');
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true });

      await deleteAddress('44444444-4444-4444-4444-444444444444');

      expect(requestSpy).toHaveBeenCalledWith('/users/addresses/44444444-4444-4444-4444-444444444444', {
        method: 'DELETE',
      });
    });

    it('deduplicates concurrent in-flight calls and caches getAddresses to prevent request loops', async () => {
      const { getAddresses, invalidateAddressesCache } = await import('./user');
      const client = await import('./client');

      invalidateAddressesCache();

      const mockList = [
        {
          id: '55555555-5555-5555-5555-555555555555',
          label: 'Default Home',
          recipient_name: 'Nguyen Van C',
          phone_number: '0909090909',
          province: 'Hồ Chí Minh',
          ward: 'Bến Nghé',
          street_address: '1 Đồng Khởi',
          is_default: true,
        },
      ];

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockList);

      // Call getAddresses 3 times concurrently
      const [res1, res2, res3] = await Promise.all([
        getAddresses(),
        getAddresses(),
        getAddresses(),
      ]);

      // Exactly ONE network request should have been fired
      expect(requestSpy).toHaveBeenCalledTimes(1);
      expect(res1).toHaveLength(1);
      expect(res2).toHaveLength(1);
      expect(res3).toHaveLength(1);

      // Subsequent call within cache TTL should still not fire another network request
      const res4 = await getAddresses();
      expect(requestSpy).toHaveBeenCalledTimes(1);
      expect(res4).toHaveLength(1);

      // Forcing refresh or invalidating cache should trigger a new network call
      invalidateAddressesCache();
      const res5 = await getAddresses();
      expect(requestSpy).toHaveBeenCalledTimes(2);
      expect(res5).toHaveLength(1);
    });

    it('extracts and parses residence address from user profile when address book is empty', async () => {
      const { getProfileShippingAddresses, getProfileDefaultShippingAddress, getAddresses, invalidateAddressesCache } = await import('./user');
      const client = await import('./client');

      invalidateAddressesCache();
      localStorage.setItem(
        'nexus_user_profile',
        JSON.stringify({
          fullName: 'Nguyễn Văn A',
          phone: '0987654321',
          residences: '123 Đường Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh',
        })
      );

      const profileAddresses = getProfileShippingAddresses();
      expect(profileAddresses).toHaveLength(1);
      expect(profileAddresses[0]).toMatchObject({
        fullName: 'Nguyễn Văn A',
        phone: '0987654321',
        street: '123 Đường Nguyễn Trãi',
        ward: 'Phường 2',
        district: 'Quận 5',
        city: 'TP. Hồ Chí Minh',
        isDefault: true,
      });

      const defaultAddr = getProfileDefaultShippingAddress();
      expect(defaultAddr).not.toBeNull();
      expect(defaultAddr.street).toBe('123 Đường Nguyễn Trãi');

      // When remote backend returns empty [], getAddresses falls back to profile residence
      vi.spyOn(client, 'request').mockResolvedValue([]);
      const remoteFallback = await getAddresses(true);
      expect(remoteFallback).toHaveLength(1);
      expect(remoteFallback[0].street).toBe('123 Đường Nguyễn Trãi');
    });

    it('returns empty array when user profile has no residence or address data', async () => {
      const { getProfileShippingAddresses, getProfileDefaultShippingAddress } = await import('./user');
      localStorage.clear();
      expect(getProfileShippingAddresses()).toEqual([]);
      expect(getProfileDefaultShippingAddress()).toBeNull();
    });
  });

  describe('Admin User Activity Trail & Compliance Logs APIs', () => {
    it('normalizes UserActivityLogDto correctly', async () => {
      const { normalizeUserActivityItem } = await import('./user');
      expect(normalizeUserActivityItem(null)).toBeNull();

      const item = normalizeUserActivityItem({
        id: 'ACT-01',
        action: 'USER_LOGIN',
        subText: 'Login successful via OAuth2',
        telemetry: '14.241.112.89 • Chrome 130',
        environment: 'Windows 11',
        icon: 'login',
        iconPrimary: true,
      });

      expect(item.id).toBe('ACT-01');
      expect(item.action).toBe('USER_LOGIN');
      expect(item.subText).toBe('Login successful via OAuth2');
      expect(item.telemetry).toBe('14.241.112.89 • Chrome 130');
      expect(item.icon).toBe('login');
      expect(item.iconPrimary).toBe(true);
    });

    it('normalizes UserComplianceSummaryResponse correctly', async () => {
      const { normalizeUserComplianceSummary } = await import('./user');
      expect(normalizeUserComplianceSummary(null, 'user-123')).toBeNull();

      const empty = normalizeUserComplianceSummary({}, 'user-123');
      expect(empty.userId).toBe('user-123');
      expect(empty.kycDataIntegrity).toBeNull();
      expect(empty.multiAccountGraph).toBeNull();
      expect(empty.fraudAiAnomaly).toBeNull();
      expect(empty.standingBadge).toBeNull();
      expect(empty.trustScore).toBeNull();
      expect(empty.items).toEqual([]);

      const populated = normalizeUserComplianceSummary({
        userId: 'usr-999',
        kycDataIntegrity: '100% Match (CCCD Verified)',
        multiAccountGraph: 'Negative / Clean',
        fraudAiAnomaly: 'Low (05/100)',
        standingBadge: 'Active Good Standing',
        trustScore: 95,
        items: [
          {
            id: 'CMP-1',
            incident: 'AML Check',
            classification: 'TIER_1',
            timestamp: '2026-11-12 10:00 UTC',
            outcome: 'PASSED',
            auditor: 'SYS',
          },
        ],
      });

      expect(populated.kycDataIntegrity).toBe('100% Match (CCCD Verified)');
      expect(populated.trustScore).toBe(95);
      expect(populated.items).toHaveLength(1);
      expect(populated.items[0].incident).toBe('AML Check');
    });

    it('calls GET /admin/users/:id/activity-trail and returns normalized items', async () => {
      const { getAdminUserActivityTrail } = await import('./user');
      const client = await import('./client');

      const mockTrail = [
        {
          id: 'act-1',
          action: 'PASSWORD_RESET',
          subText: 'Reset via OTP',
          telemetry: '127.0.0.1',
          environment: 'Web',
          icon: 'lock_reset',
        },
      ];

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockTrail);
      const res = await getAdminUserActivityTrail('user-abc');

      expect(requestSpy).toHaveBeenCalledWith('/admin/users/user-abc/activity-trail', {
        method: 'GET',
      });
      expect(res).toHaveLength(1);
      expect(res[0].action).toBe('PASSWORD_RESET');
    });

    it('calls GET /admin/users/:id/compliance-logs and returns normalized summary', async () => {
      const { getAdminUserComplianceLogs } = await import('./user');
      const client = await import('./client');

      const mockCompliance = {
        userId: 'user-abc',
        kycDataIntegrity: '100% Match',
        multiAccountGraph: 'Negative / Clean',
        fraudAiAnomaly: 'Very Low (01/100)',
        standingBadge: 'No Active Sanctions',
        trustScore: 100,
        items: [],
      };

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ data: mockCompliance });
      const res = await getAdminUserComplianceLogs('user-abc');

      expect(requestSpy).toHaveBeenCalledWith('/admin/users/user-abc/compliance-logs', {
        method: 'GET',
      });
      expect(res.kycDataIntegrity).toBe('100% Match');
      expect(res.fraudAiAnomaly).toBe('Very Low (01/100)');
    });
  });

  describe('P0-2 Address Verification Token & Purpose Propagation', () => {
    it('serializes verification_token on addAddress and updateAddress without fabricating tokens on GET responses', async () => {
      const { addAddress, updateAddress, getAddresses, invalidateAddressesCache } = await import('./user');
      const client = await import('./client');

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValueOnce({
        id: 'addr-created-1',
        verification_status: 'VERIFIED',
      });

      await addAddress({
        label: 'Home',
        recipientName: 'Nguyen Van A',
        phone: '0901234567',
        addressLine: '123 Lê Lợi',
        addressDetail: 'Tầng 2',
        ward: 'Phường Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        providerPlaceId: 'vietmap-123',
        mapProvider: 'VIETMAP',
        verificationToken: 'hmac-tok-create',
      });

      const createCallOpts = requestSpy.mock.calls[0][1];
      expect(JSON.parse(createCallOpts.body)).toMatchObject({
        provider_place_id: 'vietmap-123',
        verification_token: 'hmac-tok-create',
        address_detail: 'Tầng 2',
      });

      requestSpy.mockResolvedValueOnce({ id: 'addr-created-1', verification_status: 'VERIFIED' });
      await updateAddress('addr-created-1', {
        label: 'Home',
        recipientName: 'Nguyen Van A',
        phone: '0901234567',
        addressLine: '123 Lê Lợi',
        ward: 'Phường Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        verificationToken: 'hmac-tok-update',
      });
      const updateCallOpts = requestSpy.mock.calls[1][1];
      expect(JSON.parse(updateCallOpts.body).verification_token).toBe('hmac-tok-update');

      invalidateAddressesCache();
      requestSpy.mockResolvedValueOnce([
        {
          id: 'addr-created-1',
          street_address: '123 Lê Lợi',
          ward: 'Phường Bến Thành',
          province: 'Thành phố Hồ Chí Minh',
          verification_status: 'VERIFIED',
        },
      ]);
      const fetched = await getAddresses(true);
      expect(fetched[0].verificationToken).toBeUndefined();
    });

    it('sends purpose and addressDetail in getPlaceDetail query params', async () => {
      const { getPlaceDetail } = await import('./user');
      const client = await import('./client');

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValueOnce({
        data: { placeId: 'p-1', verificationToken: 'hmac-detail-tok' },
      });

      const detail = await getPlaceDetail('p-1', {
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        purpose: 'STORE_REGISTRATION',
        addressDetail: 'Kho B2',
      });

      expect(requestSpy).toHaveBeenCalledWith(
        expect.stringContaining('/users/geocoding/place-detail?'),
        { method: 'GET' }
      );
      const url = requestSpy.mock.calls[0][0];
      expect(url).toContain('placeId=p-1');
      expect(url).toContain('provinceCode=VN-79');
      expect(url).toContain('wardCode=VN-79-26743');
      expect(url).toContain('purpose=STORE_REGISTRATION');
      expect(url).toContain('addressDetail=Kho+B2');
      expect(detail.verificationToken).toBe('hmac-detail-tok');
    });

    it('forwards verificationToken in submitStoreRegistration and resubmitStoreRegistration payloads', async () => {
      const { submitStoreRegistration, resubmitStoreRegistration } = await import('./storeRegistration');
      const client = await import('./client');

      const requestSpy = vi
        .spyOn(client, 'request')
        .mockResolvedValueOnce({ id: 'sr-1', status: 'PENDING_REVIEW' })
        .mockResolvedValueOnce({ id: 'sr-1', status: 'PENDING_REVIEW' });

      await submitStoreRegistration({
        storeName: 'Nexus Store',
        storePhone: '0901234567',
        storeEmail: 'store@nexus.vn',
        city: 'Thành phố Hồ Chí Minh',
        provinceCode: 'VN-79',
        ward: 'Phường Bến Thành',
        wardCode: 'VN-79-26743',
        pickupAddress: '2 Hải Triều',
        pickupAddressDetail: 'Kho A',
        providerPlaceId: 'vm-2',
        verificationToken: 'hmac-store-tok-submit',
      });
      expect(JSON.parse(requestSpy.mock.calls[0][1].body).verificationToken).toBe('hmac-store-tok-submit');

      await resubmitStoreRegistration({
        storeName: 'Nexus Store',
        storePhone: '0901234567',
        storeEmail: 'store@nexus.vn',
        city: 'Thành phố Hồ Chí Minh',
        provinceCode: 'VN-79',
        ward: 'Phường Bến Thành',
        wardCode: 'VN-79-26743',
        pickupAddress: '2 Hải Triều',
        pickupAddressDetail: 'Kho A',
        providerPlaceId: 'vm-2',
        verificationToken: 'hmac-store-tok-resubmit',
      });
      expect(JSON.parse(requestSpy.mock.calls[1][1].body).verificationToken).toBe('hmac-store-tok-resubmit');
    });

    it('calls verifyManualAddress and forwards pin_confirmation_token and sessionToken', async () => {
      const { verifyManualAddress, addAddress, getPlaceDetail, autocompleteAddress } = await import('./user');
      const client = await import('./client');

      const requestSpy = vi
        .spyOn(client, 'request')
        .mockResolvedValueOnce({
          data: {
            verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
            pinConfirmationToken: 'pct-tok-1',
            suggestedLatitude: 10.779,
            suggestedLongitude: 106.69,
            maxPinDriftMeters: 1500,
          },
        })
        .mockResolvedValueOnce({ id: 'addr-pin-1', verification_status: 'PIN_CONFIRMED' })
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce({ data: { placeId: 'p-sess', verificationToken: 'avt-1' } });

      const manualRes = await verifyManualAddress({
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        streetAddress: '123/45 Hẻm 12 Lê Văn Sỹ',
        purpose: 'USER_ADDRESS',
      });
      expect(requestSpy.mock.calls[0][0]).toBe('/users/geocoding/verify-manual');
      expect(manualRes.pinConfirmationToken).toBe('pct-tok-1');

      await addAddress({
        label: 'Alley',
        recipientName: 'Mai',
        phone: '0901234567',
        addressLine: '123/45 Hẻm 12 Lê Văn Sỹ',
        ward: 'Phường Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        latitude: 10.7791,
        longitude: 106.6901,
        pinConfirmationToken: 'pct-tok-1',
      });
      const addBody = JSON.parse(requestSpy.mock.calls[1][1].body);
      expect(addBody.pin_confirmation_token).toBe('pct-tok-1');

      await autocompleteAddress('123 Hem Test Session', {
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        sessionToken: '11111111-2222-4333-8444-555555555555',
      });
      expect(requestSpy.mock.calls[2][0]).toContain('sessionToken=11111111-2222-4333-8444-555555555555');

      await getPlaceDetail('p-sess', {
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        sessionToken: '11111111-2222-4333-8444-555555555555',
      });
      expect(requestSpy.mock.calls[3][0]).toContain('sessionToken=11111111-2222-4333-8444-555555555555');
    });

    it('falls back to OpenStreetMap Nominatim in reverseGeocode when backend and ArcGIS fail or return token error', async () => {
      const { reverseGeocode } = await import('./user');
      const client = await import('./client');
      vi.spyOn(client, 'request').mockRejectedValue(new Error('USR_ADDRESS_PROVIDER_UNAVAILABLE'));
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        const href = String(url);
        if (href.includes('geocode.arcgis.com')) {
          return {
            ok: true,
            json: async () => ({ error: { code: 499, message: 'Token Required' } }),
          };
        }
        if (href.includes('nominatim.openstreetmap.org/reverse')) {
          return {
            ok: true,
            json: async () => ({
              place_id: 98765,
              name: 'Đại học FPT',
              display_name: 'Đại học FPT, Đường D1, Long Thạnh Mỹ, Hồ Chí Minh, Việt Nam',
              address: {
                road: 'Đường D1',
                suburb: 'Phường Long Thạnh Mỹ',
                city: 'Thành phố Hồ Chí Minh',
                country: 'Việt Nam',
              },
            }),
          };
        }
        return { ok: false, json: async () => ({}) };
      });

      const resolved = await reverseGeocode(10.8412, 106.8099);

      expect(resolved).toMatchObject({
        provider: 'OSM',
        streetAddress: 'Đại học FPT, Đường D1',
        ward: 'Phường Long Thạnh Mỹ',
        province: 'Thành phố Hồ Chí Minh',
      });
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('nominatim.openstreetmap.org/reverse'),
        expect.objectContaining({ method: 'GET' })
      );
    });
  });
});

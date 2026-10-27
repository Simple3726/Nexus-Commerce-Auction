import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getUserProfile, updateUserProfile, getStoredAuthUser } from './user';
import * as clientModule from './client';

describe('user API profile persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = 'access_token=; path=/; max-age=0';
    document.cookie = 'refresh_token=; path=/; max-age=0';
    vi.restoreAllMocks();
  });

  it('persists display name, phone, residences, and bio in localStorage upon update', async () => {
    vi.spyOn(clientModule, 'request').mockResolvedValue({
      id: 'usr-1',
      full_name: 'Alexander Vance',
      email: 'alex@example.com',
      gender: 'Male',
      address: 'Hanoi, Vietnam',
      dob: '2005-02-08',
    });

    const updatePayload = {
      fullName: 'Alexander Vance',
      alias: 'SuperTrader99',
      phone: '0988776655',
      residences: 'Saigon, Vietnam',
      bio: 'Rare timepiece investor',
      dob: '2005-02-08',
      gender: 'Male',
      email: 'alex@example.com',
    };

    const res = await updateUserProfile(updatePayload);
    expect(res.success).toBe(true);

    // Verify localStorage has the saved profile
    const saved = JSON.parse(localStorage.getItem('nexus_user_profile'));
    expect(saved.alias).toBe('SuperTrader99');
    expect(saved.phone).toBe('0988776655');
    expect(saved.residences).toBe('Saigon, Vietnam');
    expect(saved.bio).toBe('Rare timepiece investor');

    // Now simulate page reload by calling getUserProfile()
    const getRes = await getUserProfile();
    expect(getRes.success).toBe(true);
    expect(getRes.data.alias).toBe('SuperTrader99');
    expect(getRes.data.phone).toBe('0988776655');
    expect(getRes.data.residences).toBe('Saigon, Vietnam');
    expect(getRes.data.bio).toBe('Rare timepiece investor');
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
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getUserProfile, updateUserProfile } from './user';
import * as clientModule from './client';

describe('user API profile persistence', () => {
  beforeEach(() => {
    localStorage.clear();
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
});

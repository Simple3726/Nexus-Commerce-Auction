import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UserProfilePage } from './UserProfilePage';

vi.mock('../../api/user', async () => {
  const { mockUserProfile } = await import('../../data/mockUserProfile');
  return {
    DEFAULT_USER_AVATAR:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
    getUserProfile: vi.fn().mockResolvedValue({
      success: true,
      data: mockUserProfile,
    }),
    updateUserProfile: vi.fn().mockResolvedValue({
      success: true,
      data: mockUserProfile,
    }),
    changePassword: vi.fn().mockResolvedValue({ success: true }),
    revokeSession: vi.fn().mockResolvedValue({ success: true }),
    addAddress: vi.fn().mockResolvedValue({ success: true }),
    deleteAddress: vi.fn().mockResolvedValue({ success: true }),
    setDefaultAddress: vi.fn().mockResolvedValue({ success: true }),
    getStoredAuthUser: vi.fn().mockReturnValue(null),
  };
});

describe('UserProfilePage', () => {
  it('renders collector profile and trust score correctly', async () => {
    render(<UserProfilePage />);

    // Wait for mock data to load
    await waitFor(() => {
      expect(screen.getAllByText('Alexander Vance').length).toBeGreaterThan(0);
    });

    // Check trust score and badge
    expect(screen.getByText('98')).toBeInTheDocument();
    expect(screen.getByText('Diamond Verified')).toBeInTheDocument();
    expect(screen.getByText('Zero-Fault Escrow Standing')).toBeInTheDocument();
  }, 15000);

  it('switches between profile tabs seamlessly', async () => {
    render(<UserProfilePage />);

    await waitFor(() => {
      expect(screen.getAllByText('Alexander Vance').length).toBeGreaterThan(0);
    });

    // Tab 1: Personal Information is default active
    expect(screen.getByText('Primary Identity & Legal Profile')).toBeInTheDocument();

    // Click Tab 2: Security & Sessions
    const securityTabBtn = screen.getByRole('button', { name: /Security & Sessions/i });
    fireEvent.click(securityTabBtn);
    expect(screen.getByText('Authentication & Password')).toBeInTheDocument();
    expect(screen.getByText('Two-Factor Authentication (2FA)')).toBeInTheDocument();

    // Click Tab 3: Reputation History
    const repTabBtn = screen.getByRole('button', { name: /Reputation History/i });
    fireEvent.click(repTabBtn);
    expect(screen.getByText('Reputation & Consensus Ledger')).toBeInTheDocument();
    expect(screen.getByText('Audit Ledger & Compliance History')).toBeInTheDocument();

    // Click Tab 4: Saved Addresses
    const addrTabBtn = screen.getByRole('button', { name: /Saved Addresses/i });
    fireEvent.click(addrTabBtn);
    expect(screen.getByText('Saved Shipping Addresses')).toBeInTheDocument();
    expect(screen.getByText('Primary Armored Residence (Hanoi)')).toBeInTheDocument();
  }, 15000);
});

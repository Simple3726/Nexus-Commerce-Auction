import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivateSalesPage } from './PrivateSalesPage';

describe('PrivateSalesPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders the luxury VIP hero banner with discretion guarantees', () => {
    render(<PrivateSalesPage />);

    expect(
      screen.getByText(/NEXUS PRIVATE TREATY • STRICT CONFIDENTIALITY/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Off-Market Masterpieces/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Total Anonymity')).toBeInTheDocument();
    expect(screen.getByText('Multi-Sig Escrow')).toBeInTheDocument();
    expect(screen.getByText('In-Vault Inspection')).toBeInTheDocument();
  });

  it('renders curated private treaty trophy assets', () => {
    render(<PrivateSalesPage />);

    expect(screen.getByText('Trophy Assets Available via Private Treaty')).toBeInTheDocument();
    expect(screen.getByText('Thao Dien Riverside Luxury Villa Compound')).toBeInTheDocument();
    expect(
      screen.getByText('Patek Philippe Grand Complications 5270P Perpetual Chrono')
    ).toBeInTheDocument();
    expect(screen.getByText('$3,500,000.00 USD')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Inquire Privately/i }).length).toBe(6);
  });

  it('opens general concierge modal when clicking header inquiry button', () => {
    render(<PrivateSalesPage />);

    const generalBtn = screen.getByRole('button', {
      name: /Inquire with a Private Client Specialist/i,
    });
    fireEvent.click(generalBtn);

    expect(screen.getByText('Nexus Private Client Concierge')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. Alexander Vance')).toBeInTheDocument();
    expect(screen.getByText('Confidential Private Treaty Inquiry')).toBeInTheDocument();
  });

  it('opens lot-specific concierge modal with pre-filled target lot details', () => {
    render(<PrivateSalesPage />);

    const inquireButtons = screen.getAllByRole('button', { name: /Inquire Privately/i });
    fireEvent.click(inquireButtons[0]);

    expect(screen.getByText('Nexus Private Client Concierge')).toBeInTheDocument();
    expect(screen.getByText('Lot Under Inquiry')).toBeInTheDocument();
    expect(
      screen.getAllByText('Thao Dien Riverside Luxury Villa Compound').length
    ).toBeGreaterThanOrEqual(2);
  });

  it('allows filling confidential form and renders submission confirmation with reference ID', async () => {
    render(<PrivateSalesPage />);

    const generalBtn = screen.getByRole('button', {
      name: /Inquire with a Private Client Specialist/i,
    });
    fireEvent.click(generalBtn);

    const nameInput = screen.getByPlaceholderText('e.g. Alexander Vance');
    const emailInput = screen.getByPlaceholderText('client@familyoffice.com');
    const phoneInput = screen.getByPlaceholderText('+84 90 123 4567');

    fireEvent.change(nameInput, { target: { value: 'Lord Sterling' } });
    fireEvent.change(emailInput, { target: { value: 'sterling@vault.ch' } });
    fireEvent.change(phoneInput, { target: { value: '+41 22 555 0199' } });

    const submitBtn = screen.getByRole('button', {
      name: /Submit Confidential Inquiry/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(
      () => {
        expect(screen.getByText('Discreet Inquiry Registered')).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    expect(screen.getByText(/PRV-INQ-/)).toBeInTheDocument();
  });
});

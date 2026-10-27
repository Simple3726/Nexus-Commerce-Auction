import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HomePage } from './HomePage';
import { getCartItems } from '../../utils/cart';

describe('HomePage Landing Page Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders the luxury editorial hero banner with trust telemetry', () => {
    render(<HomePage />);

    expect(screen.getByText(/Nexus Escrow Verified/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Where Rare Finds Meet/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Explore Live Auctions')).toBeInTheDocument();
    expect(screen.getByText('Direct Buy Catalog')).toBeInTheDocument();
    expect(screen.getByText('$48.5M+')).toBeInTheDocument();
  });

  it('renders featured live auctions with active countdown timers', () => {
    render(<HomePage />);

    expect(screen.getByText('Featured Live Auctions')).toBeInTheDocument();
    expect(screen.getByText(/Leica M3 Rangefinder/i)).toBeInTheDocument();
    expect(screen.getByText(/Aether Chrono-01 Tourbillon/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Place Bid/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders curated direct buy items and supports quick add to cart', () => {
    render(<HomePage />);

    expect(screen.getByText('Trending Direct Buy Lots')).toBeInTheDocument();
    expect(screen.getByText('Studio Reference Planar Headphones')).toBeInTheDocument();

    const addButtons = screen.getAllByRole('button', { name: /Add to Cart/i });
    expect(addButtons.length).toBeGreaterThanOrEqual(1);

    // Click quick add to cart on first product
    fireEvent.click(addButtons[0]);

    const cart = getCartItems();
    expect(cart.length).toBe(1);
    expect(cart[0].name).toBe('Studio Reference Planar Headphones');
  });

  it('renders collector privilege vouchers with copy code interaction', () => {
    render(<HomePage />);

    expect(screen.getByText(/Exclusive Escrow Credits/i)).toBeInTheDocument();
    expect(screen.getByText('NEXUSVIP')).toBeInTheDocument();
    expect(screen.getByText('FIRSTBID10')).toBeInTheDocument();

    const copyButtons = screen.getAllByRole('button', { name: /Copy Code/i });
    expect(copyButtons.length).toBe(2);

    fireEvent.click(copyButtons[0]);
    expect(screen.getByText('Copied!')).toBeInTheDocument();
  });

  it('renders the 4 pillars of the Nexus Escrow protocol', () => {
    render(<HomePage />);

    expect(screen.getByText('Smart Escrow Vault')).toBeInTheDocument();
    expect(screen.getByText('Certified Authenticity')).toBeInTheDocument();
    expect(screen.getByText('Armored White-Glove Transit')).toBeInTheDocument();
    expect(screen.getByText('7-Day Inspection Window')).toBeInTheDocument();
  });

  it('renders curated collector departments and consignment callout', () => {
    render(<HomePage />);

    expect(screen.getByText('Explore by Collector Category')).toBeInTheDocument();
    expect(screen.getAllByText('Haute Horology').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Luxury Real Estate').length).toBeGreaterThanOrEqual(1);

    expect(
      screen.getByRole('heading', {
        name: /Consign Your Collector Assets/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('List / Consign an Item')).toBeInTheDocument();
  });
});

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SellerOrdersPage } from './SellerOrdersPage';

describe('SellerOrdersPage', () => {
  it('renders order management hub title and metric statistics', () => {
    render(<SellerOrdersPage />);

    expect(screen.getByText('Order Management')).toBeInTheDocument();
    expect(screen.getByText('Total Orders')).toBeInTheDocument();
    expect(screen.getAllByText('Pending Action').length).toBeGreaterThan(0);
    expect(screen.getByText('Order Revenue')).toBeInTheDocument();
  });

  it('renders orders table with order items and buyer information', () => {
    render(<SellerOrdersPage />);

    // Check presence of specific mock orders
    expect(screen.getByText('#NX-10492')).toBeInTheDocument();
    expect(screen.getByText('Michael Torres')).toBeInTheDocument();
    expect(screen.getByText('#NX-10488')).toBeInTheDocument();
    expect(screen.getByText('Sarah Jenkins')).toBeInTheDocument();
  });

  it('filters orders by clicking status tabs', () => {
    render(<SellerOrdersPage />);

    // Click on "Pending Action" tab
    const pendingTab = screen.getByRole('button', { name: /Pending Action/i });
    fireEvent.click(pendingTab);

    // #NX-10492 is PENDING, should be visible
    expect(screen.getByText('#NX-10492')).toBeInTheDocument();

    // Click on "Delivered" tab
    const deliveredTab = screen.getByRole('button', { name: /Delivered/i });
    fireEvent.click(deliveredTab);

    // #NX-10466 is DELIVERED, should be visible
    expect(screen.getByText('#NX-10466')).toBeInTheDocument();
  });

  it('filters orders using the search input', () => {
    render(<SellerOrdersPage />);

    const searchInput = screen.getByPlaceholderText(
      /Search by Order ID/i
    );

    // Search for "Canon"
    fireEvent.change(searchInput, { target: { value: 'Canon' } });

    expect(screen.getByText('#NX-10488')).toBeInTheDocument();
    expect(screen.queryByText('#NX-10492')).not.toBeInTheDocument();
  });

  it('opens and closes the slide-over detail drawer', () => {
    render(<SellerOrdersPage />);

    // Click detail button on the first order
    const detailButtons = screen.getAllByText(/Details >/i);
    fireEvent.click(detailButtons[0]);

    // Drawer should show details
    expect(screen.getByText('Customer Information')).toBeInTheDocument();
    expect(screen.getByText('Payment Details')).toBeInTheDocument();

    // Click close button
    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);
  });
});

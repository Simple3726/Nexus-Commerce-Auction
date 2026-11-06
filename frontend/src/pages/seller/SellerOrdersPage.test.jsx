import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SellerOrdersPage } from './SellerOrdersPage';

describe('SellerOrdersPage', () => {
  it('renders order management hub title and metric statistics', () => {
    render(<SellerOrdersPage />);

    expect(screen.getByText('Quản lý đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Tổng đơn hàng')).toBeInTheDocument();
    expect(screen.getAllByText('Chờ xác nhận').length).toBeGreaterThan(0);
    expect(screen.getByText('Doanh thu')).toBeInTheDocument();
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

    // Click on "Chờ xác nhận" tab
    const pendingTab = screen.getByRole('button', { name: /Chờ xác nhận/i });
    fireEvent.click(pendingTab);

    // #NX-10492 is PAID/pending confirmation, should be visible
    expect(screen.getByText('#NX-10492')).toBeInTheDocument();

    // Click on "Đã giao" tab
    const deliveredTab = screen.getByRole('button', { name: /Đã giao/i });
    fireEvent.click(deliveredTab);

    // #NX-10466 is DELIVERED, should be visible
    expect(screen.getByText('#NX-10466')).toBeInTheDocument();
  });

  it('filters orders using the search input', () => {
    render(<SellerOrdersPage />);

    const searchInput = screen.getByPlaceholderText(
      /Tìm theo mã đơn/i
    );

    // Search for "Canon"
    fireEvent.change(searchInput, { target: { value: 'Canon' } });

    expect(screen.getByText('#NX-10488')).toBeInTheDocument();
    expect(screen.queryByText('#NX-10492')).not.toBeInTheDocument();
  });

  it('opens and closes the slide-over detail drawer', () => {
    render(<SellerOrdersPage />);

    // Click detail button on the first order
    const detailButtons = screen.getAllByText(/Chi tiết >/i);
    fireEvent.click(detailButtons[0]);

    // Drawer should show details
    expect(screen.getByText('Thông tin khách hàng')).toBeInTheDocument();
    expect(screen.getByText('Chi tiết thanh toán')).toBeInTheDocument();

    // Click close button
    const closeBtn = screen.getByRole('button', { name: /Đóng/i });
    fireEvent.click(closeBtn);
  });
});

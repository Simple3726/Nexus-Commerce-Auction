import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ProductShippingAndPromotions } from './ProductShippingAndPromotions';

describe('ProductShippingAndPromotions', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('renders shipping information card and other offers card with brand styling', () => {
    render(<ProductShippingAndPromotions />);

    // Shipping Info Card
    expect(screen.getByText('Thông tin vận chuyển')).toBeInTheDocument();
    expect(screen.getByText(/Giao đến/i)).toBeInTheDocument();
    expect(screen.getByText(/Q. Hải Châu, P. Hải Châu I, Đà Nẵng/i)).toBeInTheDocument();
    expect(screen.getByText('Đổi')).toBeInTheDocument();
    expect(screen.getByText(/Miễn phí/i)).toBeInTheDocument();
    expect(screen.getByText('FREESHIP XTRA')).toBeInTheDocument();

    // Other Offers Card
    expect(screen.getByText('Ưu đãi khác')).toBeInTheDocument();
    expect(screen.getByText('10 Mã Giảm Giá')).toBeInTheDocument();
    expect(screen.getByText('Giảm 30K')).toBeInTheDocument();
    expect(screen.getByText('Giảm 25K')).toBeInTheDocument();
  });

  it('opens shipping address modal on clicking Đổi and updates the selected address', () => {
    render(<ProductShippingAndPromotions />);

    const changeBtn = screen.getByText('Đổi');
    fireEvent.click(changeBtn);

    // Modal is opened
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ giao hàng')).toBeInTheDocument();

    // Select custom location option
    const customRadio = screen.getByLabelText(/Chọn khu vực giao hàng khác/i);
    fireEvent.click(customRadio);

    // Click confirm CTA
    const confirmBtn = screen.getByRole('button', { name: /GIAO ĐẾN ĐỊA CHỈ NÀY/i });
    fireEvent.click(confirmBtn);

    // Modal closed and address updated
    expect(screen.queryByText('Địa chỉ giao hàng')).not.toBeInTheDocument();
    expect(screen.getByText(/Phường Hải Châu I, Q. Hải Châu, Đà Nẵng/i)).toBeInTheDocument();
  });

  it('opens voucher list modal, allows saving a voucher, and viewing terms modal', () => {
    render(<ProductShippingAndPromotions />);

    // Click on offers card to open voucher modal
    const offersCard = screen.getByText('Ưu đãi khác');
    fireEvent.click(offersCard);

    // Voucher Modal appears
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Mã Giảm Giá')).toBeInTheDocument();

    // Check voucher items exist
    expect(screen.getByText('Cho đơn hàng từ 699K')).toBeInTheDocument();
    expect(screen.getByText('SAIGIO')).toBeInTheDocument();

    // Click "Lưu" on the first voucher
    const saveButtons = screen.getAllByRole('button', { name: 'Lưu' });
    fireEvent.click(saveButtons[0]);

    // Button updates to "Đã lưu"
    expect(screen.getByRole('button', { name: 'Đã lưu' })).toBeInTheDocument();

    // Click Info icon to view conditions modal
    const infoButtons = screen.getAllByTitle('Xem điều kiện');
    fireEvent.click(infoButtons[0]);

    // Terms modal appears
    expect(screen.getByText('Điều kiện áp dụng')).toBeInTheDocument();
    expect(screen.getByText('NOV2026NEW06')).toBeInTheDocument();
    expect(
      screen.getByText(/Không áp dụng cho các sản phẩm trong danh mục/i)
    ).toBeInTheDocument();

    // Close terms modal by clicking "Đã hiểu"
    const understoodBtn = screen.getByRole('button', { name: /Đã hiểu/i });
    fireEvent.click(understoodBtn);
    expect(screen.queryByText('Điều kiện áp dụng')).not.toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductShippingAndPromotions, CustomSelectDropdown } from './ProductShippingAndPromotions';
import * as userApi from '../../api/user';
import * as shippingApi from '../../api/shipping';

describe('ProductShippingAndPromotions', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();

    vi.spyOn(userApi, 'getStoredAuthUser').mockReturnValue({
      id: 'usr-khanh',
      name: 'Mai Văn Khánh',
      email: 'khanh.van@nexus.com',
    });

    vi.spyOn(shippingApi, 'getShippingProvinces').mockResolvedValue(
      shippingApi.FALLBACK_GHN_PROVINCES
    );
    vi.spyOn(shippingApi, 'getShippingWards').mockImplementation(async (provId) => {
      return shippingApi.FALLBACK_GHN_WARDS[provId] || [];
    });

    vi.spyOn(userApi, 'getUserProfile').mockResolvedValue({
      success: true,
      data: {
        fullName: 'Mai Văn Khánh',
        addresses: [
          {
            id: 'addr-khanh-home',
            title: 'Nhà riêng',
            street: '123 Nguyễn Trãi',
            ward: 'Phường 2',
            district: 'Quận 5',
            city: 'TP. Hồ Chí Minh',
            isDefault: true,
          },
        ],
      },
    });
  });

  it('renders shipping information with user db default address and freeship details', async () => {
    render(<ProductShippingAndPromotions />);

    expect(screen.getByText('Thông tin vận chuyển')).toBeInTheDocument();
    expect(screen.getByText(/Giao đến/i)).toBeInTheDocument();

    // Loaded from user db / khanh profile
    expect(
      screen.getByText(/123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh/i)
    ).toBeInTheDocument();

    expect(screen.getByText('Thay đổi')).toBeInTheDocument();
    expect(screen.getByText('Miễn phí')).toBeInTheDocument();
    expect(screen.getByText(/Kho Trung Tâm Nexus/i)).toBeInTheDocument();
    expect(screen.getByText('FREESHIP XTRA')).toBeInTheDocument();

    // Other Offers Card
    expect(screen.getByText('Ưu đãi đặc biệt')).toBeInTheDocument();
    expect(screen.getByText('10 mã giảm giá có sẵn')).toBeInTheDocument();
    expect(screen.getByText('GIẢM 30K')).toBeInTheDocument();
  });

  it('opens shipping modal without login button, shows db address, and selects custom region using redesigned dropdowns', async () => {
    render(<ProductShippingAndPromotions />);

    const changeBtn = screen.getByText('Thay đổi');
    fireEvent.click(changeBtn);

    // Modal is opened
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ nhận hàng')).toBeInTheDocument();

    // Verify login button and "HOẶC" divider are removed
    expect(
      screen.queryByText('Đăng nhập để chọn địa chỉ giao hàng')
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/hoặc/i)).not.toBeInTheDocument();

    // Displays user's default DB address option
    expect(
      screen.getAllByText(/123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh/i).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Địa chỉ giao hàng mặc định/i)).toBeInTheDocument();

    // Select custom location option (2-level GHN administrative model: Province / City + Ward)
    const customRadio = screen.getByLabelText(/Chọn khu vực giao hàng khác/i);
    fireEvent.click(customRadio);

    expect(screen.getByText('Tỉnh / Thành phố')).toBeInTheDocument();
    expect(screen.queryByText('Quận / Huyện')).not.toBeInTheDocument();
    expect(screen.getByText('Phường / Xã')).toBeInTheDocument();

    // Open Tỉnh/Thành phố custom dropdown (defaults to GHN 'Hồ Chí Minh')
    const provinceBtn = screen.getByRole('button', { name: /Hồ Chí Minh/i });
    fireEvent.click(provinceBtn);

    // Choose Hà Nội from custom popover
    const hanoiOption = screen.getByRole('option', { name: 'Hà Nội' });
    fireEvent.click(hanoiOption);

    // Confirm CTA
    const confirmBtn = screen.getByRole('button', { name: /GIAO ĐẾN ĐỊA CHỈ NÀY/i });
    fireEvent.click(confirmBtn);

    // Modal closes and shipping address updates with 2-level GHN Ward + Province
    expect(screen.queryByText('Địa chỉ nhận hàng')).not.toBeInTheDocument();
    expect(screen.getByText(/Phường Kim Liên, Hà Nội/i)).toBeInTheDocument();
  });

  it('opens voucher list modal, saves voucher, and opens voucher conditions details', () => {
    render(<ProductShippingAndPromotions />);

    const offersCard = screen.getByText('Ưu đãi đặc biệt');
    fireEvent.click(offersCard);

    expect(screen.getByText('Mã giảm giá & Khuyến mãi')).toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', { name: 'Lưu mã' });
    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole('button', { name: 'Đã lưu' })).toBeInTheDocument();

    const infoButtons = screen.getAllByTitle('Xem điều kiện áp dụng');
    fireEvent.click(infoButtons[0]);

    expect(screen.getByText('Điều kiện & Điều khoản')).toBeInTheDocument();
    expect(screen.getAllByText('NOV2026NEW06').length).toBeGreaterThanOrEqual(1);

    const understoodBtn = screen.getByRole('button', { name: /Đã hiểu/i });
    fireEvent.click(understoodBtn);
    expect(screen.queryByText('Điều kiện & Điều khoản')).not.toBeInTheDocument();
  });

  it('opens Freeship Xtra promotion details popover and ensures additional services card is removed', () => {
    render(<ProductShippingAndPromotions />);

    // Dịch vụ bổ sung card (removed)
    expect(screen.queryByText('Dịch vụ bổ sung')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ưu đãi đến 600k với thẻ NexusCard/i)).not.toBeInTheDocument();

    // Click Freeship info button
    const freeshipInfoBtn = screen.getByTitle('Xem chi tiết ưu đãi vận chuyển');
    fireEvent.click(freeshipInfoBtn);

    // Freeship promotion popover/modal appears
    expect(screen.getByText('Khuyến mãi vận chuyển')).toBeInTheDocument();
    expect(screen.getByText('Sản phẩm thông thường')).toBeInTheDocument();
    expect(screen.getByText(/Giảm 100% tối đa 10k cho đơn từ 45k/i)).toBeInTheDocument();
    expect(screen.getByText(/Giảm 100% tối đa 70k cho đơn từ 200k/i)).toBeInTheDocument();

    // Close on clicking Đã hiểu
    const closeBtn = screen.getByRole('button', { name: /Đã hiểu/i });
    fireEvent.click(closeBtn);
    expect(screen.queryByText('Khuyến mãi vận chuyển')).not.toBeInTheDocument();
  });

  it('flips dropdown upwards when space below is insufficient (dropup placement)', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      bottom: 800,
      top: 500,
      left: 100,
      right: 300,
      width: 200,
      height: 40,
    });
    window.innerHeight = 850;

    render(
      <CustomSelectDropdown
        label="Tỉnh / Thành phố"
        value="Đà Nẵng"
        options={['Đà Nẵng', 'Hà Nội', 'TP. Hồ Chí Minh']}
        onChange={() => {}}
      />
    );

    const triggerBtn = screen.getByRole('button', { name: /Đà Nẵng/i });
    fireEvent.click(triggerBtn);

    const listbox = screen.getByRole('listbox');
    expect(listbox).toHaveAttribute('data-placement', 'top');
    expect(listbox.className).toContain('bottom-full');
  });
});

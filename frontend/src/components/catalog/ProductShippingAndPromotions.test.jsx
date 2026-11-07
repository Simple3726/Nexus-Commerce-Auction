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

    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByText(/Ship to/i)).toBeInTheDocument();

    // Loaded from user db / khanh profile
    expect(
      screen.getByText(/123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh/i)
    ).toBeInTheDocument();

    expect(screen.getByText('Change')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText(/Kho Trung Tâm Nexus/i)).toBeInTheDocument();
    expect(screen.getByText('FREESHIP XTRA')).toBeInTheDocument();

    // Other Offers Card
    expect(screen.getByText('Special Offers')).toBeInTheDocument();
    expect(screen.getByText('10 Vouchers Available')).toBeInTheDocument();
    expect(screen.getByText('30K OFF')).toBeInTheDocument();
  });

  it('opens shipping modal without login button, shows db address, and selects custom region using redesigned dropdowns', async () => {
    render(<ProductShippingAndPromotions />);

    const changeBtn = screen.getByText('Change');
    fireEvent.click(changeBtn);

    // Modal is opened
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Shipping Address')).toBeInTheDocument();

    // Verify login button and "HOẶC" divider are removed
    expect(
      screen.queryByText('Đăng nhập để chọn địa chỉ giao hàng')
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/hoặc/i)).not.toBeInTheDocument();

    // Displays user's default DB address option
    expect(
      screen.getAllByText(/123 Nguyễn Trãi, Phường 2, Quận 5, TP. Hồ Chí Minh/i).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Default delivery address/i)).toBeInTheDocument();

    // Select custom location option (2-level GHN administrative model: Province / City + Ward)
    const customRadio = screen.getByLabelText(/Select another delivery area/i);
    fireEvent.click(customRadio);

    expect(screen.getByText('Province / City')).toBeInTheDocument();
    expect(screen.queryByText('District')).not.toBeInTheDocument();
    expect(screen.getByText('Ward')).toBeInTheDocument();

    // Open Tỉnh/Thành phố custom dropdown (defaults to GHN 'Hồ Chí Minh')
    const provinceBtn = screen.getByRole('button', { name: /Hồ Chí Minh/i });
    fireEvent.click(provinceBtn);

    // Choose Hà Nội from custom popover
    const hanoiOption = screen.getByRole('option', { name: 'Hà Nội' });
    fireEvent.click(hanoiOption);

    // Confirm CTA
    const confirmBtn = screen.getByRole('button', { name: /DELIVER TO THIS ADDRESS/i });
    fireEvent.click(confirmBtn);

    // Modal closes and shipping address updates with 2-level GHN Ward + Province
    expect(screen.queryByText('Shipping Address')).not.toBeInTheDocument();
    expect(screen.getByText(/Phường Kim Liên, Hà Nội/i)).toBeInTheDocument();
  });

  it('opens voucher list modal, saves voucher, and opens voucher conditions details', () => {
    render(<ProductShippingAndPromotions />);

    const offersCard = screen.getByText('Special Offers');
    fireEvent.click(offersCard);

    expect(screen.getByText('Discount Vouchers')).toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole('button', { name: 'Saved' })).toBeInTheDocument();

    const infoButtons = screen.getAllByTitle('View conditions');
    fireEvent.click(infoButtons[0]);

    expect(screen.getByText('Terms & Conditions')).toBeInTheDocument();
    expect(screen.getAllByText('NOV2026NEW06').length).toBeGreaterThanOrEqual(1);

    const understoodBtn = screen.getByRole('button', { name: /Got it/i });
    fireEvent.click(understoodBtn);
    expect(screen.queryByText('Terms & Conditions')).not.toBeInTheDocument();
  });

  it('opens Freeship Xtra promotion details popover and ensures additional services card is removed', () => {
    render(<ProductShippingAndPromotions />);

    // Dịch vụ bổ sung card (removed)
    expect(screen.queryByText('Dịch vụ bổ sung')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ưu đãi đến 600k với thẻ NexusCard/i)).not.toBeInTheDocument();

    // Click Freeship info button
    const freeshipInfoBtn = screen.getByTitle('View shipping promotion details');
    fireEvent.click(freeshipInfoBtn);

    // Freeship promotion popover/modal appears
    expect(screen.getByText('Shipping Promotions')).toBeInTheDocument();
    expect(screen.getByText('Standard Products')).toBeInTheDocument();
    expect(screen.getByText(/100% OFF up to 10k for orders from 45k/i)).toBeInTheDocument();
    expect(screen.getByText(/100% OFF up to 70k for orders from 200k/i)).toBeInTheDocument();

    // Close on clicking Đã hiểu
    const closeBtn = screen.getByRole('button', { name: /Got it/i });
    fireEvent.click(closeBtn);
    expect(screen.queryByText('Shipping Promotions')).not.toBeInTheDocument();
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
        label="Province / City"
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

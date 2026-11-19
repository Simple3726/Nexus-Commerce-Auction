import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import * as userApi from '../../api/user';

vi.mock('../../api/user', () => ({
  addAddress: vi.fn(),
  updateAddress: vi.fn(),
  autocompleteAddress: vi.fn().mockResolvedValue([]),
  extractSuggestedAddressLabel: vi.fn().mockReturnValue(null),
  getPlaceDetail: vi.fn().mockResolvedValue(null),
  reverseGeocode: vi.fn().mockResolvedValue(null),
  isPickupAddress: vi.fn((addr) => Boolean(addr?.tag?.toLowerCase()?.includes('kho') || addr?.label?.toLowerCase()?.includes('kho'))),
}));

describe('CheckoutAddAddressModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with title, interactive map, and address fields when open', () => {
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        defaultRecipient="Mai Văn Khánh"
        defaultPhone="0912345678"
      />
    );

    expect(screen.getByText('Thêm địa chỉ giao hàng mới')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Mai Văn Khánh')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0912345678')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Số nhà, tòa nhà, tên đường/i)).toBeInTheDocument();
  });

  it('validates required fields when submitting empty form', async () => {
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    expect(screen.getByText(/Vui lòng hoàn tất thông tin:/i)).toBeInTheDocument();
    expect(userApi.addAddress).not.toHaveBeenCalled();
  });

  it('submits valid address, calls addAddress API, and triggers onAddressAdded', async () => {
    const mockCreated = {
      id: '55555555-5555-5555-5555-555555555555',
      label: 'Văn phòng',
      recipientName: 'Mai Văn Khánh',
      phone: '0912345678',
      province: 'Thành phố Hồ Chí Minh',
      streetAddress: 'Tòa nhà Bitexco, 2 Hải Triều',
      fullAddress: 'Tòa nhà Bitexco, 2 Hải Triều, Thành phố Hồ Chí Minh',
      isDefault: true,
    };
    userApi.addAddress.mockResolvedValueOnce(mockCreated);

    const onAddressAdded = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={onClose}
        onAddressAdded={onAddressAdded}
      />
    );

    const manualBtn = screen.getByRole('button', { name: /Nhập tự do/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/VD: Nhà riêng \(Hà Nội\)/i), { target: { value: 'Văn phòng' } });
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Số nhà, tòa nhà, tên đường/i), {
      target: { value: 'Tòa nhà Bitexco, 2 Hải Triều' },
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Thành phố Hồ Chí Minh/i), {
      target: { value: 'Thành phố Hồ Chí Minh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Văn phòng',
          recipientName: 'Mai Văn Khánh',
          phone: '0912345678',
          addressLine: 'Tòa nhà Bitexco, 2 Hải Triều',
          city: 'Thành phố Hồ Chí Minh',
        })
      );
      expect(onAddressAdded).toHaveBeenCalledWith(mockCreated);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('displays error banner if addAddress API call fails', async () => {
    userApi.addAddress.mockRejectedValueOnce(new Error('Đã đạt giới hạn số lượng địa chỉ đã lưu'));

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    const manualBtn = screen.getByRole('button', { name: /Nhập tự do/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Số nhà, tòa nhà, tên đường/i), {
      target: { value: 'Tòa nhà Bitexco, 2 Hải Triều' },
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Thành phố Hồ Chí Minh/i), {
      target: { value: 'Thành phố Hồ Chí Minh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Đã đạt giới hạn số lượng địa chỉ đã lưu/i)).toBeInTheDocument();
    });
  });

  it('renders in edit mode and calls updateAddress on submit', async () => {
    const addressToEdit = {
      id: 'addr-existing-1',
      tag: 'Nhà riêng',
      label: 'Nhà riêng',
      fullName: 'Nguyễn Văn A',
      recipientName: 'Nguyễn Văn A',
      phone: '0901234567',
      street: '123 Lê Lợi',
      addressLine: '123 Lê Lợi',
      ward: 'Phường Bến Nghé',
      city: 'Thành phố Hồ Chí Minh',
      isDefault: true,
    };

    const mockUpdated = { ...addressToEdit, recipientName: 'Nguyễn Văn B' };
    userApi.updateAddress.mockResolvedValueOnce(mockUpdated);

    const onAddressUpdated = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={onClose}
        addressToEdit={addressToEdit}
        onAddressUpdated={onAddressUpdated}
      />
    );

    expect(screen.getByText('Chỉnh sửa địa chỉ giao hàng')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0901234567')).toBeInTheDocument();

    const nameInput = screen.getByDisplayValue('Nguyễn Văn A');
    fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn B' } });

    const saveBtn = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.updateAddress).toHaveBeenCalledWith(
        'addr-existing-1',
        expect.objectContaining({
          recipientName: 'Nguyễn Văn B',
        })
      );
      expect(onAddressUpdated).toHaveBeenCalledWith(mockUpdated);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('allows toggling address purpose between delivery address and shop warehouse address', async () => {
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    const deliveryBtn = screen.getByRole('button', { name: /Địa chỉ nhận hàng/i });
    const warehouseBtn = screen.getByRole('button', { name: /Kho hàng của Shop/i });

    expect(deliveryBtn).toBeInTheDocument();
    expect(warehouseBtn).toBeInTheDocument();

    // Clicking "Kho hàng của Shop" changes label default to warehouse
    fireEvent.click(warehouseBtn);
    expect(screen.getByDisplayValue('Kho hàng / Địa chỉ lấy hàng')).toBeInTheDocument();

    // Clicking "Địa chỉ nhận hàng" changes label default back to home
    fireEvent.click(deliveryBtn);
    expect(screen.getByDisplayValue('Nhà riêng')).toBeInTheDocument();
  });

  it('hides address purpose selector and always saves as SHIPPING when shippingOnly={true} or mode="checkout"', async () => {
    const mockCreated = {
      id: 'shipping-addr-id',
      label: 'Nhà riêng',
      recipientName: 'Lê Nguyên Ngọc',
      phone: '0916671227',
      province: 'Thành phố Hồ Chí Minh',
      streetAddress: '277 Xô Viết Nghệ Tĩnh',
      fullAddress: '277 Xô Viết Nghệ Tĩnh, Thành phố Hồ Chí Minh',
      isDefault: true,
      addressType: 'SHIPPING',
    };
    userApi.addAddress.mockResolvedValueOnce(mockCreated);

    const onAddressAdded = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={onClose}
        onAddressAdded={onAddressAdded}
        shippingOnly={true}
        mode="checkout"
      />
    );

    // Purpose selector should be hidden
    expect(screen.queryByText('Mục đích sử dụng địa chỉ')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kho hàng của Shop/i })).not.toBeInTheDocument();

    // Modal title indicates delivery address
    expect(screen.getByText('Thêm địa chỉ nhận hàng mới')).toBeInTheDocument();

    const manualBtn = screen.getByRole('button', { name: /Nhập tự do/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Lê Nguyên Ngọc' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0916671227' } });
    fireEvent.change(screen.getByPlaceholderText(/Số nhà, tòa nhà, tên đường/i), {
      target: { value: '277 Xô Viết Nghệ Tĩnh' },
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Thành phố Hồ Chí Minh/i), {
      target: { value: 'Thành phố Hồ Chí Minh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          addressType: 'SHIPPING',
          recipientName: 'Lê Nguyên Ngọc',
          phone: '0916671227',
        })
      );
      expect(onAddressAdded).toHaveBeenCalledWith(mockCreated);
      expect(onClose).toHaveBeenCalled();
    });
  });
});

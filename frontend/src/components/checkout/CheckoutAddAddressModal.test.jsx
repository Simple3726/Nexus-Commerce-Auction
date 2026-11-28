import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import * as userApi from '../../api/user';
import * as administrativeCatalog from '../../api/administrativeCatalog';

vi.mock('../../api/user', () => ({
  addAddress: vi.fn(),
  updateAddress: vi.fn(),
  autocompleteAddress: vi.fn().mockResolvedValue([]),
  extractSuggestedAddressLabel: vi.fn().mockReturnValue(null),
  getPlaceDetail: vi.fn().mockResolvedValue(null),
  verifyManualAddress: vi.fn().mockResolvedValue(null),
  reverseGeocode: vi.fn().mockResolvedValue(null),
  isPickupAddress: vi.fn((addr) =>
    Boolean(addr?.tag?.toLowerCase()?.includes('kho') || addr?.label?.toLowerCase()?.includes('kho'))
  ),
}));

const MOCK_PROVINCES = [
  { code: 'VN-79', officialCode: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: 'VN-01', officialCode: '01', name: 'Thành phố Hà Nội' },
];

const MOCK_WARDS_BY_PROVINCE = {
  'VN-79': [
    { code: 'VN-79-26743', officialCode: '26743', provinceCode: 'VN-79', name: 'Phường Bến Thành' },
    { code: 'VN-79-26740', officialCode: '26740', provinceCode: 'VN-79', name: 'Phường Sài Gòn' },
  ],
  'VN-01': [
    { code: 'VN-01-00082', officialCode: '00082', provinceCode: 'VN-01', name: 'Phường Cửa Nam' },
  ],
};

async function selectProvinceAndWard(provinceCode = 'VN-79', wardName = 'Phường Bến Thành') {
  const provOption = await screen.findByRole('option', {
    name: provinceCode === 'VN-79' ? 'Thành phố Hồ Chí Minh' : 'Thành phố Hà Nội',
  });
  expect(provOption).toBeInTheDocument();

  const provinceSelect = document.getElementById('checkout-address-province-select');
  fireEvent.change(provinceSelect, { target: { value: provinceCode } });

  const wardOption = await screen.findByRole('option', { name: wardName });
  expect(wardOption).toBeInTheDocument();

  const wardSelect = document.getElementById('checkout-address-ward-select');
  fireEvent.change(wardSelect, { target: { value: wardName } });
}

describe('CheckoutAddAddressModal Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.spyOn(administrativeCatalog, 'fetchAdminProvinces').mockResolvedValue(MOCK_PROVINCES);
    vi.spyOn(administrativeCatalog, 'fetchAdminWards').mockImplementation(
      async (provCode) => MOCK_WARDS_BY_PROVINCE[provCode] || []
    );
  });

  it('renders modal with title, 2-level catalog selects, autocomplete input, and prohibits free-text toggle', async () => {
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
    expect(screen.queryByRole('button', { name: /Nhập tự do/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhập thủ công/i })).not.toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/Vui lòng chọn Tỉnh\/Thành phố và Phường\/Xã ở trên trước/i)
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(administrativeCatalog.fetchAdminProvinces).toHaveBeenCalled();
    });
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

  it('submits valid address with 2-level catalog and suggestion selection, calls addAddress API, and triggers onAddressAdded', async () => {
    userApi.autocompleteAddress.mockResolvedValueOnce([
      {
        placeId: 'place-hcm-bitexco-2',
        mainText: '2 Hải Triều',
        secondaryText: 'Phường Sài Gòn, Thành phố Hồ Chí Minh',
        streetAddress: '2 Hải Triều',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Sài Gòn',
        latitude: 10.771663,
        longitude: 106.704356,
        provider: 'GOOGLE_PLACES',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);

    const mockCreated = {
      id: '55555555-5555-5555-5555-555555555555',
      label: 'Văn phòng',
      recipientName: 'Mai Văn Khánh',
      phone: '0912345678',
      province: 'Thành phố Hồ Chí Minh',
      provinceCode: 'VN-79',
      ward: 'Phường Sài Gòn',
      wardCode: 'VN-79-26740',
      streetAddress: '2 Hải Triều',
      fullAddress: '2 Hải Triều, Phường Sài Gòn, Thành phố Hồ Chí Minh',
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

    await selectProvinceAndWard('VN-79', 'Phường Sài Gòn');

    fireEvent.change(screen.getByPlaceholderText(/VD: Nhà riêng \(Hà Nội\)/i), { target: { value: 'Văn phòng' } });
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '2 Hải Triều' } });
    fireEvent.mouseDown(await screen.findByText('2 Hải Triều'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Văn phòng',
          recipientName: 'Mai Văn Khánh',
          phone: '0912345678',
          addressLine: '2 Hải Triều',
          city: 'Thành phố Hồ Chí Minh',
          provinceCode: 'VN-79',
          ward: 'Phường Sài Gòn',
          wardCode: 'VN-79-26740',
          providerPlaceId: 'place-hcm-bitexco-2',
          verificationStatus: 'UNVERIFIED',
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

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');

    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i), {
      target: { value: '123 Đường Lê Lợi' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Đã đạt giới hạn số lượng địa chỉ đã lưu/i)).toBeInTheDocument();
    });
  });

  it('never allows manual street typing to masquerade as VERIFIED and renders server ENFORCE rejection', async () => {
    userApi.autocompleteAddress.mockResolvedValueOnce([
      {
        placeId: 'place-hcm-123-le-loi',
        mainText: '123 Đường Lê Lợi',
        secondaryText: 'Phường Bến Thành, Thành phố Hồ Chí Minh',
        streetAddress: '123 Đường Lê Lợi',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Bến Thành',
        latitude: 10.77251,
        longitude: 106.69802,
        provider: 'GOOGLE_PLACES',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);

    const enforceError = new Error('Address suggestion is required');
    enforceError.code = 'USR_ADDRESS_SUGGESTION_REQUIRED';
    userApi.addAddress.mockRejectedValueOnce(enforceError);

    const onAddressAdded = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={onClose}
        onAddressAdded={onAddressAdded}
      />
    );

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');

    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Nguyễn An' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '123 Lê Lợi' } });
    fireEvent.mouseDown(await screen.findByText('123 Đường Lê Lợi'));

    // Manually editing street text clears placeId/coords and resets verificationStatus to UNVERIFIED
    fireEvent.change(streetInput, { target: { value: '999 Đường Tự Nhập' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          addressLine: '999 Đường Tự Nhập',
          providerPlaceId: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        })
      );
      expect(
        screen.getAllByText(/chọn một địa chỉ gợi ý từ danh sách/i).length
      ).toBeGreaterThanOrEqual(1);
    });
    expect(onAddressAdded).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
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
      ward: 'Phường Bến Thành',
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

    fireEvent.click(warehouseBtn);
    expect(screen.getByDisplayValue('Kho hàng / Địa chỉ lấy hàng')).toBeInTheDocument();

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
      provinceCode: 'VN-79',
      ward: 'Phường Bến Thành',
      wardCode: 'VN-79-26743',
      streetAddress: '277 Xô Viết Nghệ Tĩnh',
      fullAddress: '277 Xô Viết Nghệ Tĩnh, Phường Bến Thành, Thành phố Hồ Chí Minh',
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

    expect(screen.queryByText('Mục đích sử dụng địa chỉ')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kho hàng của Shop/i })).not.toBeInTheDocument();
    expect(screen.getByText('Thêm địa chỉ nhận hàng mới')).toBeInTheDocument();

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');

    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Lê Nguyên Ngọc' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0916671227' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i), {
      target: { value: '277 Xô Viết Nghệ Tĩnh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          addressType: 'SHIPPING',
          recipientName: 'Lê Nguyên Ngọc',
          phone: '0916671227',
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26743',
          verificationStatus: 'UNVERIFIED',
        })
      );
      expect(onAddressAdded).toHaveBeenCalledWith(mockCreated);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('supports closed -> open -> close -> reopen and switching addressToEdit without ReferenceError while keeping provinceCode/wardCode synced', async () => {
    const firstEdit = {
      id: 'addr-1',
      tag: 'Nhà 1',
      recipientName: 'Người 1',
      phone: '0901111111',
      street: '10 Lê Lợi',
      ward: 'Phường Bến Thành',
      city: 'Thành phố Hồ Chí Minh',
    };
    const secondEdit = {
      id: 'addr-2',
      tag: 'Nhà 2',
      recipientName: 'Người 2',
      phone: '0902222222',
      street: '15 Tràng Tiền',
      ward: 'Phường Cửa Nam',
      city: 'Thành phố Hà Nội',
    };

    const { rerender } = render(
      <CheckoutAddAddressModal
        isOpen={false}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        onAddressUpdated={vi.fn()}
      />
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open in create mode (triggers prevSyncState isOpen false -> true branch)
    rerender(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        onAddressUpdated={vi.fn()}
      />
    );
    expect(await screen.findByText('Thêm địa chỉ giao hàng mới')).toBeInTheDocument();

    // Close then reopen in edit mode
    rerender(
      <CheckoutAddAddressModal
        isOpen={false}
        addressToEdit={firstEdit}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        onAddressUpdated={vi.fn()}
      />
    );
    rerender(
      <CheckoutAddAddressModal
        isOpen={true}
        addressToEdit={firstEdit}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        onAddressUpdated={vi.fn()}
      />
    );

    expect(await screen.findByDisplayValue('Người 1')).toBeInTheDocument();
    await waitFor(() => {
      expect(administrativeCatalog.fetchAdminWards).toHaveBeenCalledWith('VN-79');
    });

    // Switch addressToEdit while mounted open
    rerender(
      <CheckoutAddAddressModal
        isOpen={true}
        addressToEdit={secondEdit}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        onAddressUpdated={vi.fn()}
      />
    );

    expect(await screen.findByDisplayValue('Người 2')).toBeInTheDocument();
    await waitFor(() => {
      expect(administrativeCatalog.fetchAdminWards).toHaveBeenCalledWith('VN-01');
    });
  });

  it('invalidates stale providerPlaceId, coordinates and evidence when map pin is moved via reverse geocode or province changes', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-browser-maps-key');
    window.google = {
      maps: {
        Map: vi.fn().mockImplementation(function MockMap() {
          return { panTo: vi.fn(), addListener: vi.fn() };
        }),
        Marker: vi.fn().mockImplementation(function MockMarker() {
          return { setPosition: vi.fn(), addListener: vi.fn() };
        }),
      },
    };
    try {
      userApi.autocompleteAddress.mockResolvedValueOnce([
        {
          placeId: 'place-hcm-bitexco-2',
          mainText: '2 Hải Triều',
          secondaryText: 'Phường Sài Gòn, Thành phố Hồ Chí Minh',
          streetAddress: '2 Hải Triều',
          province: 'Thành phố Hồ Chí Minh',
          ward: 'Phường Sài Gòn',
          latitude: 10.771663,
          longitude: 106.704356,
          provider: 'GOOGLE_PLACES',
          precision: 'ROOFTOP',
          authoritative: true,
          verificationToken: 'signed-token-initial',
        },
      ]);
      userApi.reverseGeocode.mockResolvedValueOnce({
        placeId: 'reverse-synthetic-id',
        streetAddress: '88 Đồng Khởi',
        ward: 'Phường Bến Thành',
        province: 'Thành phố Hồ Chí Minh',
        provider: 'REVERSE_COORDINATES_UNVERIFIED',
        authoritative: false,
      });

      userApi.addAddress.mockResolvedValueOnce({ id: 'created-after-map-pin' });

      render(
        <CheckoutAddAddressModal
          isOpen={true}
          onClose={vi.fn()}
          onAddressAdded={vi.fn()}
        />
      );

      await selectProvinceAndWard('VN-79', 'Phường Sài Gòn');
      fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Trần Bình' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

      const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
      fireEvent.change(streetInput, { target: { value: '2 Hải Triều' } });
      fireEvent.mouseDown(await screen.findByText('2 Hải Triều'));
      expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

      // Trigger real map picker reverse-geocode button -> must clear stale providerPlaceId/token and stay UNVERIFIED
      fireEvent.click(screen.getByRole('button', { name: /Chọn vị trí này/i }));

      await waitFor(() => {
        expect(userApi.reverseGeocode).toHaveBeenCalled();
        expect(screen.queryByText(/Đã chọn gợi ý/i)).not.toBeInTheDocument();
      });

      // fullAddress preview must be read-only canonical preview
      const previewInput = screen.getByLabelText('Xem trước địa chỉ đầy đủ');
      expect(previewInput).toHaveAttribute('readonly');

      fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

      await waitFor(() => {
        expect(userApi.addAddress).toHaveBeenCalledWith(
          expect.objectContaining({
            provinceCode: 'VN-79',
            wardCode: 'VN-79-26743',
            providerPlaceId: null,
            verificationToken: null,
            verificationStatus: 'UNVERIFIED',
            fullAddress: '88 Đồng Khởi, Phường Bến Thành, Thành phố Hồ Chí Minh',
          })
        );
      });
    } finally {
      vi.unstubAllEnvs();
      delete window.google;
    }
  });

  it('clears ward, providerPlaceId and coordinates when changing province after suggestion selection', async () => {
    userApi.autocompleteAddress.mockResolvedValueOnce([
      {
        placeId: 'place-hcm-clear-1',
        mainText: '123 Đường Lê Lợi',
        secondaryText: 'Phường Bến Thành, Thành phố Hồ Chí Minh',
        streetAddress: '123 Đường Lê Lợi',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Bến Thành',
        latitude: 10.77251,
        longitude: 106.69802,
        provider: 'GOOGLE_PLACES',
        precision: 'ROOFTOP',
        authoritative: true,
        verificationToken: 'token-to-clear',
      },
    ]);
    userApi.addAddress.mockResolvedValueOnce({ id: 'created-2' });

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Phạm Lan' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '123 Lê Lợi' } });
    fireEvent.mouseDown(await screen.findByText('123 Đường Lê Lợi'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    // Switch province to Hanoi -> invalidates ward, placeId, coords and token
    await selectProvinceAndWard('VN-01', 'Phường Cửa Nam');
    expect(screen.queryByText(/Đã chọn gợi ý/i)).not.toBeInTheDocument();

    fireEvent.change(streetInput, { target: { value: '15 Phố Tràng Tiền' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          provinceCode: 'VN-01',
          wardCode: 'VN-01-00082',
          providerPlaceId: null,
          verificationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        })
      );
    });
  });

  it('propagates USER_ADDRESS verificationToken, clears stale token when addressDetail edits without losing non-location deliveryNotes', async () => {
    userApi.autocompleteAddress.mockResolvedValueOnce([
      {
        placeId: 'place-hcm-tok-1',
        mainText: '123 Đường Lê Lợi',
        secondaryText: 'Phường Bến Thành, Thành phố Hồ Chí Minh',
        streetAddress: '123 Đường Lê Lợi',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Bến Thành',
        latitude: 10.77251,
        longitude: 106.69802,
        provider: 'VIETMAP',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);
    // 1st call mints token-initial; after addressDetail edit, 2nd call simulates SHADOW/no-token response to prove stale token-initial is NEVER reused
    userApi.getPlaceDetail
      .mockResolvedValueOnce({
        placeId: 'place-hcm-tok-1',
        streetAddress: '123 Đường Lê Lợi',
        latitude: 10.77251,
        longitude: 106.69802,
        provider: 'VIETMAP',
        verificationToken: 'hmac-user-token-initial',
      })
      .mockResolvedValueOnce(null);
    userApi.addAddress.mockResolvedValueOnce({ id: 'created-token-invalidation' });

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Lê Minh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '123 Lê Lợi' } });
    fireEvent.mouseDown(await screen.findByText('123 Đường Lê Lợi'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    expect(userApi.getPlaceDetail).toHaveBeenCalledWith(
      'place-hcm-tok-1',
      expect.objectContaining({
        provinceCode: 'VN-79',
        wardCode: 'VN-79-26743',
        purpose: 'USER_ADDRESS',
        addressDetail: '',
        sessionToken: expect.any(String),
      })
    );

    // Editing non-location deliveryNotes preserves token; then editing addressDetail MUST clear stale hmac-user-token-initial
    fireEvent.change(screen.getByPlaceholderText(/Mã cổng, giao trong giờ hành chính/i), { target: { value: 'Giao giờ hành chính' } });
    fireEvent.change(screen.getByPlaceholderText(/Tòa A, Tầng 5/i), { target: { value: 'Tầng 5, Phòng 502' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          providerPlaceId: 'place-hcm-tok-1',
          addressDetail: 'Tầng 5, Phòng 502',
          deliveryNotes: 'Giao giờ hành chính',
          verificationToken: null,
        })
      );
    });
  });

  it('submits valid verificationToken when deliveryNotes changes without editing location fields', async () => {
    userApi.autocompleteAddress.mockResolvedValueOnce([
      {
        placeId: 'place-hcm-tok-2',
        mainText: '2 Hải Triều',
        secondaryText: 'Phường Sài Gòn, Thành phố Hồ Chí Minh',
        streetAddress: '2 Hải Triều',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Sài Gòn',
        latitude: 10.771663,
        longitude: 106.704356,
        provider: 'VIETMAP',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);
    userApi.getPlaceDetail.mockResolvedValueOnce({
      placeId: 'place-hcm-tok-2',
      streetAddress: '2 Hải Triều',
      latitude: 10.771663,
      longitude: 106.704356,
      provider: 'VIETMAP',
      verificationToken: 'hmac-user-token-valid',
    });
    userApi.addAddress.mockResolvedValueOnce({ id: 'created-valid-token' });

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    await selectProvinceAndWard('VN-79', 'Phường Sài Gòn');
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Lê An' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i), {
      target: { value: '2 Hải Triều' },
    });
    fireEvent.mouseDown(await screen.findByText('2 Hải Triều'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Mã cổng, giao trong giờ hành chính/i), { target: { value: 'Gọi trước khi giao' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          providerPlaceId: 'place-hcm-tok-2',
          deliveryNotes: 'Gọi trước khi giao',
          verificationToken: 'hmac-user-token-valid',
        })
      );
    });
  });

  it('opens interactive map pin confirmation when manual address returns NEEDS_PIN_CONFIRMATION and submits PCT without overwriting typed address', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-browser-maps-key');
    window.google = {
      maps: {
        Map: vi.fn().mockImplementation(function MockMap() {
          return { panTo: vi.fn(), addListener: vi.fn() };
        }),
        Marker: vi.fn().mockImplementation(function MockMarker() {
          return { setPosition: vi.fn(), addListener: vi.fn() };
        }),
      },
    };
    try {
      userApi.verifyManualAddress.mockResolvedValueOnce({
        verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
        pinConfirmationToken: 'pct-checkout-modal-tok',
        suggestedLatitude: 10.789,
        suggestedLongitude: 106.678,
        maxPinDriftMeters: 1500,
        provider: 'GOOGLE_PLACES',
        reasonCode: 'STREET_LEVEL_MATCH',
      });
      userApi.addAddress.mockResolvedValueOnce({
        id: 'addr-pin-confirmed-1',
        verificationStatus: 'PIN_CONFIRMED',
      });

      const onAddressAdded = vi.fn();
      render(
        <CheckoutAddAddressModal
          isOpen={true}
          onClose={vi.fn()}
          onAddressAdded={onAddressAdded}
        />
      );

      await selectProvinceAndWard('VN-79', 'Phường Bến Thành');
      fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Trần Bình' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0909888777' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
        target: { value: '123/45 Hẻm 12 Lê Văn Sỹ' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

      expect(await screen.findByTestId('checkout-pin-challenge-panel')).toBeInTheDocument();
      expect(screen.getByTestId('pin-drift-banner')).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i })).toBeEnabled();
      });
      expect(userApi.addAddress).not.toHaveBeenCalled();

      const confirmBtn = screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(userApi.addAddress).toHaveBeenCalledWith(
          expect.objectContaining({
            addressLine: '123/45 Hẻm 12 Lê Văn Sỹ',
            provinceCode: 'VN-79',
            wardCode: 'VN-79-26743',
            pinConfirmationToken: 'pct-checkout-modal-tok',
            latitude: 10.789,
            longitude: 106.678,
          })
        );
      });
    } finally {
      vi.unstubAllEnvs();
      delete window.google;
    }
  });

  it('refuses to issue false PIN_CONFIRMED submit and hides ArcGIS/OSM tiles when VITE_GOOGLE_MAPS_API_KEY is missing', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    userApi.verifyManualAddress.mockResolvedValueOnce({
      verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
      pinConfirmationToken: 'pct-checkout-nokey-tok',
      suggestedLatitude: 10.789,
      suggestedLongitude: 106.678,
      maxPinDriftMeters: 1500,
      provider: 'GOOGLE_PLACES',
      reasonCode: 'STREET_LEVEL_MATCH',
    });

    try {
      render(
        <CheckoutAddAddressModal
          isOpen={true}
          onClose={vi.fn()}
          onAddressAdded={vi.fn()}
        />
      );

      await selectProvinceAndWard('VN-79', 'Phường Bến Thành');
      fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Trần Bình' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0909888777' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
        target: { value: '123/45 Hẻm 12 Lê Văn Sỹ' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

      const challengePanel = await screen.findByTestId('checkout-pin-challenge-panel');
      expect(await screen.findByTestId('google-maps-unavailable-error')).toBeInTheDocument();
      expect(challengePanel.querySelectorAll('img')).toHaveLength(0);
      expect(screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i })).toBeDisabled();
      expect(userApi.addAddress).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows manual address save fallthrough when verifyManualAddress fails with USR_ADDRESS_PROVIDER_UNAVAILABLE', async () => {
    userApi.verifyManualAddress.mockRejectedValueOnce({
      code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
      message: 'Address verification provider or administrative catalog is unavailable',
    });
    userApi.addAddress.mockResolvedValueOnce({
      id: 'addr-shadow-manual-1',
      verificationStatus: 'UNVERIFIED',
    });

    const onAddressAdded = vi.fn();
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={onAddressAdded}
      />
    );

    await selectProvinceAndWard('VN-79', 'Phường Bến Thành');
    fireEvent.change(screen.getByPlaceholderText(/Họ và tên đầy đủ/i), { target: { value: 'Trần Bình' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0909888777' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
      target: { value: 'Đường D2B' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu & Sử dụng địa chỉ này/i }));

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          addressLine: 'Đường D2B',
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26743',
          providerPlaceId: null,
        })
      );
      expect(onAddressAdded).toHaveBeenCalled();
    });
  });
});

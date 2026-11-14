import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfileAddressesTab } from './ProfileAddressesTab';
import * as vietnamProvincesApi from '../../api/vietnamProvinces';
import * as userApi from '../../api/user';

describe('ProfileAddressesTab Component', () => {
  const sampleProfile = {
    addresses: [
      {
        id: 'addr-1',
        label: 'Nhà riêng (Hà Nội)',
        recipientName: 'Nguyễn Minh Quân',
        phone: '0987654321',
        addressLine: '123 Trần Hưng Đạo',
        ward: 'Phường Cửa Nam',
        city: 'Thành phố Hà Nội',
        country: 'Việt Nam',
        isDefault: true,
      },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders existing addresses list in Vietnamese', () => {
    render(<ProfileAddressesTab profile={sampleProfile} />);

    expect(screen.getByText('Nhà riêng (Hà Nội)')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ chính')).toBeInTheDocument();
  });

  it('validates address modal fields when empty and prevents submit', () => {
    const handleAddAddress = vi.fn();
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    expect(screen.getByText('Thêm địa chỉ giao hàng mới')).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Lưu địa chỉ/i });
    fireEvent.click(saveBtn);

    expect(screen.getByText(/Vui lòng nhập tên gợi nhớ địa chỉ/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập họ tên người nhận/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập số điện thoại người nhận/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập địa chỉ cụ thể/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng chọn Tỉnh \/ Thành phố/i)).toBeInTheDocument();
    expect(handleAddAddress).not.toHaveBeenCalled();
  });

  it('submits valid shipping address successfully using Vietnam Provinces dropdown', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Văn phòng' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyễn Minh Quân' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Số nhà, tòa nhà/i), { target: { value: '456 Lê Duẩn' } });

    const provinceSelect = screen.getByLabelText(/Tỉnh \/ Thành phố/i);
    fireEvent.change(provinceSelect, { target: { value: '48' } });

    const saveBtn = screen.getByRole('button', { name: /Lưu địa chỉ/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Văn phòng',
          recipientName: 'Nguyễn Minh Quân',
          phone: '0912345678',
          addressLine: '456 Lê Duẩn',
          city: 'Thành phố Đà Nẵng',
        })
      );
    });
  });

  it('submits valid shipping address via manual entry mode', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    const manualBtn = screen.getByRole('button', { name: /Nhập thủ công/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Chi nhánh' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyễn Minh Quân' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Số nhà, tòa nhà/i), { target: { value: '789 Nguyễn Huệ' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập Tỉnh \/ Thành phố/i), { target: { value: 'TP. Hồ Chí Minh' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập Phường \/ Xã/i), { target: { value: 'Xã Tân Triều' } });

    const saveBtn = screen.getByRole('button', { name: /Lưu địa chỉ/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Chi nhánh',
          recipientName: 'Nguyễn Minh Quân',
          phone: '0912345678',
          addressLine: '789 Nguyễn Huệ',
          city: 'TP. Hồ Chí Minh',
          ward: 'Xã Tân Triều',
        })
      );
    });
  });

  it('loads wards dynamically when a province is chosen', async () => {
    const mockWards = [
      { code: 101, name: 'Phường Hải Châu 1', province_code: 48 },
      { code: 102, name: 'Phường Thạch Thang', province_code: 48 },
    ];
    vi.spyOn(vietnamProvincesApi, 'fetchWardsByProvince').mockResolvedValue(mockWards);

    render(<ProfileAddressesTab profile={sampleProfile} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    const provinceSelect = screen.getByLabelText(/Tỉnh \/ Thành phố/i);
    fireEvent.change(provinceSelect, { target: { value: '48' } });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Hải Châu 1' })).toBeInTheDocument();
    });

    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    fireEvent.change(wardSelect, { target: { value: 'Phường Hải Châu 1' } });

    expect(wardSelect.value).toBe('Phường Hải Châu 1');
  });

  it('loads and selects a Commune (Xã) dynamically from dropdown', async () => {
    const mockWards = [
      { code: 1, name: 'Phường Phúc Xá', division_type: 'phường', province_code: 1 },
      { code: 101, name: 'Xã Bát Tràng', division_type: 'xã', province_code: 1 },
    ];
    vi.spyOn(vietnamProvincesApi, 'fetchWardsByProvince').mockResolvedValue(mockWards);

    render(<ProfileAddressesTab profile={sampleProfile} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    const provinceSelect = screen.getByLabelText(/Tỉnh \/ Thành phố/i);
    fireEvent.change(provinceSelect, { target: { value: '1' } });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Xã Bát Tràng' })).toBeInTheDocument();
    });

    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    fireEvent.change(wardSelect, { target: { value: 'Xã Bát Tràng' } });

    expect(wardSelect.value).toBe('Xã Bát Tràng');
  });

  it('renders Interactive Map Picker with Coordinate Preview and auto-fills address on location select', async () => {
    vi.spyOn(userApi, 'reverseGeocode').mockResolvedValue({
      placeId: 'geo:10.7769000,106.7009000',
      formattedAddress: '123 Lê Lợi, Phường Bến Nghé, Thành phố Hồ Chí Minh',
      placeName: 'Nhà hát Thành phố',
      suggestedLabel: 'Nhà hát Thành phố',
      streetAddress: '123 Lê Lợi',
      ward: 'Phường Bến Nghé',
      province: 'Thành phố Hồ Chí Minh',
      country: 'Vietnam',
      latitude: 10.7769,
      longitude: 106.7009,
      provider: 'ARCGIS',
    });
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    expect(screen.getByTestId('interactive-map-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('coordinate-preview')).toHaveTextContent('10.776900, 106.700900');

    const pickLocationBtn = screen.getByRole('button', { name: /Chọn vị trí này/i });
    fireEvent.click(pickLocationBtn);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Số nhà, tòa nhà/i).value).not.toBe('');
    });

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), {
      target: { value: 'Nhà riêng TP.HCM' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), {
      target: { value: 'Nguyễn Văn A' },
    });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), {
      target: { value: '0987654321' },
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu địa chỉ/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Nhà riêng TP.HCM',
          latitude: 10.7769,
          longitude: 106.7009,
        })
      );
    });
  });

  it('auto-fills Address Label when searching a company/POI and saves exact Xem trước địa chỉ đầy đủ', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'photon:10.83478,106.808059',
        description:
          'FPT Software Ho Chi Minh - F-Town 3, Đường D2, Khu Công nghệ cao, Thành phố Hồ Chí Minh',
        mainText: 'FPT Software Ho Chi Minh - F-Town 3 (Đường D2)',
        secondaryText: 'Khu Công nghệ cao, Thành phố Hồ Chí Minh',
        placeName: 'FPT Software Ho Chi Minh - F-Town 3',
        suggestedLabel: 'FPT Software Ho Chi Minh - F-Town 3',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Tăng Nhơn Phú',
        streetAddress: 'FPT Software Ho Chi Minh - F-Town 3, Đường D2',
        latitude: 10.83478,
        longitude: 106.808059,
        provider: 'ARCGIS',
      },
    ]);

    const handleAddAddress = vi.fn().mockImplementation(async (addr) => ({
      success: true,
      data: addr,
    }));

    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));

    const searchInput = screen.getByLabelText(/Tìm kiếm địa điểm trên bản đồ/i);
    fireEvent.change(searchInput, { target: { value: 'FPT Software' } });

    const suggestionBtn = await screen.findByText(/FPT Software Ho Chi Minh - F-Town 3 \(Đường D2\)/i);
    fireEvent.click(suggestionBtn);

    const labelInput = screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i);
    await waitFor(() => {
      expect(labelInput.value).toBe('FPT Software Ho Chi Minh - F-Town 3');
    });

    const previewInput = screen.getByLabelText(/Xem trước địa chỉ đầy đủ/i);
    expect(previewInput.value).toContain('FPT Software Ho Chi Minh - F-Town 3, Đường D2');
    expect(previewInput.value).toContain('Thành phố Hồ Chí Minh');

    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), {
      target: { value: 'Nhà Sưu Tầm' },
    });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), {
      target: { value: '0987654321' },
    });

    const expectedFullAddress = previewInput.value;
    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'FPT Software Ho Chi Minh - F-Town 3',
          fullAddress: expectedFullAddress,
          city: 'Thành phố Hồ Chí Minh',
        })
      );
    });

    expect(await screen.findByText(expectedFullAddress)).toBeInTheDocument();
  });

  it('triggers immediate search when clicking the magnifying glass search button', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'loc-1',
        description: 'Đại học FPT, Khu Công nghệ cao, Thành phố Hồ Chí Minh',
        mainText: 'Đại học FPT TP.HCM',
        secondaryText: 'Khu Công nghệ cao, Thành phố Hồ Chí Minh',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Long Thạnh Mỹ',
        streetAddress: 'Đại học FPT, Đường D1',
        latitude: 10.844985,
        longitude: 106.81866,
      },
    ]);

    render(<ProfileAddressesTab profile={sampleProfile} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));

    const searchInput = screen.getByLabelText(/Tìm kiếm địa điểm trên bản đồ/i);
    fireEvent.change(searchInput, { target: { value: 'Đại học FPT' } });

    const searchIconBtn = screen.getByRole('button', { name: 'Tìm kiếm' });
    fireEvent.click(searchIconBtn);

    await waitFor(() => {
      const previewInput = screen.getByLabelText(/Xem trước địa chỉ đầy đủ/i);
      expect(previewInput.value).toContain('Đại học FPT');
    });
  });
});

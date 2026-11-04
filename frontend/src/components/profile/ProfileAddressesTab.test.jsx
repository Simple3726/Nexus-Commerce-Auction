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
        label: 'Home (Hanoi)',
        recipientName: 'Alexander Vance',
        phone: '0987654321',
        addressLine: '123 Tran Hung Dao',
        ward: 'Cua Nam',
        city: 'Hanoi',
        country: 'Vietnam',
        isDefault: true,
      },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders existing addresses list', () => {
    render(<ProfileAddressesTab profile={sampleProfile} />);

    expect(screen.getByText('Home (Hanoi)')).toBeInTheDocument();
    expect(screen.getByText('Alexander Vance')).toBeInTheDocument();
    expect(screen.getByText('Primary Address')).toBeInTheDocument();
  });

  it('validates address modal fields when empty and prevents submit', () => {
    const handleAddAddress = vi.fn();
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    // Open Modal
    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    expect(screen.getByText('Add New Shipping Address')).toBeInTheDocument();

    // Click submit with empty form
    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    expect(screen.getByText(/Address label is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Recipient name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Primary phone number is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Street address is required/i)).toBeInTheDocument();
    expect(screen.getByText(/City \/ Province is required/i)).toBeInTheDocument();
    expect(handleAddAddress).not.toHaveBeenCalled();
  });

  it('submits valid shipping address successfully using Vietnam Provinces dropdown', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i), { target: { value: 'Office' } });
    fireEvent.change(screen.getByPlaceholderText(/Full name/i), { target: { value: 'Alex Vance' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/House \/ building number/i), { target: { value: '456 Le Duan St' } });

    // Select province from dropdown (code 48 is Da Nang)
    const provinceSelect = screen.getByLabelText(/City \/ Province/i);
    fireEvent.change(provinceSelect, { target: { value: '48' } });

    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Office',
          recipientName: 'Alex Vance',
          phone: '0912345678',
          addressLine: '456 Le Duan St',
          city: 'Thành phố Đà Nẵng',
        })
      );
    });
  });

  it('submits valid shipping address via manual entry mode', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    // Switch to manual mode
    const manualBtn = screen.getByRole('button', { name: /Enter manually/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i), { target: { value: 'Branch' } });
    fireEvent.change(screen.getByPlaceholderText(/Full name/i), { target: { value: 'Alex Vance' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/House \/ building number/i), { target: { value: '789 Nguyen Hue' } });
    fireEvent.change(screen.getByPlaceholderText(/City \/ Province/i), { target: { value: 'Ho Chi Minh' } });
    fireEvent.change(screen.getByPlaceholderText(/Ward \/ District|Phường \/ Xã/i), { target: { value: 'Xã Tân Triều' } });

    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Branch',
          recipientName: 'Alex Vance',
          phone: '0912345678',
          addressLine: '789 Nguyen Hue',
          city: 'Ho Chi Minh',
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

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    const provinceSelect = screen.getByLabelText(/City \/ Province/i);
    fireEvent.change(provinceSelect, { target: { value: '48' } });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Hải Châu 1' })).toBeInTheDocument();
    });

    const wardSelect = screen.getByLabelText(/Ward \/ District|Phường \/ Xã/i);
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

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    const provinceSelect = screen.getByLabelText(/City \/ Province/i);
    fireEvent.change(provinceSelect, { target: { value: '1' } });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Xã Bát Tràng' })).toBeInTheDocument();
    });

    const wardSelect = screen.getByLabelText(/Ward \/ District|Phường \/ Xã/i);
    fireEvent.change(wardSelect, { target: { value: 'Xã Bát Tràng' } });

    expect(wardSelect.value).toBe('Xã Bát Tràng');
  });

  it('renders Interactive Map Picker with Coordinate Preview and auto-fills address on location select', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    // Interactive map canvas and coordinate preview should be rendered
    expect(screen.getByTestId('interactive-map-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('coordinate-preview')).toHaveTextContent('10.776900, 106.700900');

    // Click "Chọn vị trí này" button to trigger reverse geocoding and populate form
    const pickLocationBtn = screen.getByRole('button', { name: /Chọn vị trí này/i });
    fireEvent.click(pickLocationBtn);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/House \/ building number/i).value).not.toBe('');
    });

    // Fill label, recipient, phone and save
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i), {
      target: { value: 'Home HCMC' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Full name/i), {
      target: { value: 'Nguyen Van A' },
    });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), {
      target: { value: '0987654321' },
    });

    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Home HCMC',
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

    fireEvent.click(screen.getByRole('button', { name: /Add New Address/i }));

    // Search company name in map autocomplete
    const searchInput = screen.getByLabelText(/Tìm kiếm địa điểm trên bản đồ/i);
    fireEvent.change(searchInput, { target: { value: 'FPT Software' } });

    const suggestionBtn = await screen.findByText(/FPT Software Ho Chi Minh - F-Town 3 \(Đường D2\)/i);
    fireEvent.click(suggestionBtn);

    // Address Label should be auto-filled with the company name
    const labelInput = screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i);
    await waitFor(() => {
      expect(labelInput.value).toBe('FPT Software Ho Chi Minh - F-Town 3');
    });

    // Preview full address box should reflect full address and allow saving verbatim
    const previewInput = screen.getByLabelText(/Xem trước địa chỉ đầy đủ/i);
    expect(previewInput.value).toContain('FPT Software Ho Chi Minh - F-Town 3, Đường D2');
    expect(previewInput.value).toContain('Thành phố Hồ Chí Minh');

    fireEvent.change(screen.getByPlaceholderText(/Full name/i), {
      target: { value: 'Collector' },
    });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), {
      target: { value: '0987654321' },
    });

    const expectedFullAddress = previewInput.value;
    fireEvent.click(screen.getByRole('button', { name: /Save Address/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'FPT Software Ho Chi Minh - F-Town 3',
          fullAddress: expectedFullAddress,
          city: 'Thành phố Hồ Chí Minh',
        })
      );
    });

    // Saved card renders exact fullAddress from preview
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

    fireEvent.click(screen.getByRole('button', { name: /Add New Address/i }));

    const searchInput = screen.getByLabelText(/Tìm kiếm địa điểm trên bản đồ/i);
    fireEvent.change(searchInput, { target: { value: 'Đại học FPT' } });

    // Click the magnifying glass button
    const searchIconBtn = screen.getByRole('button', { name: 'Tìm kiếm' });
    fireEvent.click(searchIconBtn);

    await waitFor(() => {
      const previewInput = screen.getByLabelText(/Xem trước địa chỉ đầy đủ/i);
      expect(previewInput.value).toContain('Đại học FPT');
    });
  });
});

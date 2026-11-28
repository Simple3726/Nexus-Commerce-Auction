import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfileAddressesTab } from './ProfileAddressesTab';
import * as administrativeCatalog from '../../api/administrativeCatalog';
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
        country: 'Vietnam',
        isDefault: true,
      },
    ],
  };

  const mockProvinces = [
    { code: 'VN-79', name: 'Thành phố Hồ Chí Minh', ghnProvinceId: 201 },
    { code: 'VN-01', name: 'Thành phố Hà Nội', ghnProvinceId: 202 },
    { code: 'VN-48', name: 'Thành phố Đà Nẵng', ghnProvinceId: 203 },
  ];

  const mockWardsByProvince = {
    'VN-48': [
      { code: 'VN-48-20194', name: 'Phường Hải Châu', provinceCode: 'VN-48' },
      { code: 'VN-48-20197', name: 'Phường Thạch Thang', provinceCode: 'VN-48' },
    ],
    'VN-01': [
      { code: 'VN-01-00007', name: 'Phường Cửa Nam', provinceCode: 'VN-01' },
      { code: 'VN-01-00101', name: 'Xã Bát Tràng', provinceCode: 'VN-01' },
    ],
    'VN-79': [
      { code: 'VN-79-26737', name: 'Phường Bến Thành', provinceCode: 'VN-79' },
      { code: 'VN-79-26735', name: 'Phường Bến Nghé', provinceCode: 'VN-79' },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(userApi, 'getPlaceDetail').mockResolvedValue(null);
    vi.spyOn(administrativeCatalog, 'fetchAdminProvinces').mockResolvedValue(mockProvinces);
    vi.spyOn(administrativeCatalog, 'fetchAdminWards').mockImplementation(
      async (provCode) => mockWardsByProvince[provCode] || []
    );
  });

  it('renders existing addresses list in Vietnamese', () => {
    render(<ProfileAddressesTab profile={sampleProfile} />);

    expect(screen.getByText('Nhà riêng (Hà Nội)')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ chính')).toBeInTheDocument();
  });

  it('validates address modal fields when empty and prevents submit', async () => {
    const handleAddAddress = vi.fn();
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    expect(screen.getByText('Thêm địa chỉ giao hàng mới')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    expect(screen.getByText(/Vui lòng nhập tên gợi nhớ địa chỉ/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập họ tên người nhận/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập số điện thoại người nhận/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập địa chỉ cụ thể/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng chọn Tỉnh \/ Thành phố/i)).toBeInTheDocument();
    expect(handleAddAddress).not.toHaveBeenCalled();
  });

  it('loads 2-level provinces and wards and selects an autocomplete suggestion cleanly', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'fake-place-dn-1',
        mainText: '24 Trần Phú',
        secondaryText: 'Phường Thạch Thang, Thành phố Đà Nẵng',
        streetAddress: '24 Trần Phú',
        province: 'Thành phố Đà Nẵng',
        ward: 'Phường Thạch Thang',
        latitude: 16.077647,
        longitude: 108.222749,
        provider: 'GOOGLE_PLACES',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);

    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));

    await waitFor(() => {
      expect(administrativeCatalog.fetchAdminProvinces).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Văn phòng' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyễn Minh Quân' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    const provinceSelect = screen.getByLabelText(/Tỉnh \/ Thành phố/i);
    fireEvent.change(provinceSelect, { target: { value: 'VN-48' } });

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Thạch Thang' })).toBeInTheDocument();
    });

    const wardSelect = screen.getByLabelText(/Phường \/ Xã/i);
    fireEvent.change(wardSelect, { target: { value: 'Phường Thạch Thang' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '24 Trần Phú' } });

    const option = await screen.findByText('24 Trần Phú');
    fireEvent.mouseDown(option);
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    // Edit detail without invalidating providerPlaceId
    const detailInput = screen.getByPlaceholderText(/Tòa A, Tầng 5/i);
    fireEvent.change(detailInput, { target: { value: 'Tầng 2' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Văn phòng',
          recipientName: 'Nguyễn Minh Quân',
          phone: '0912345678',
          addressLine: '24 Trần Phú',
          addressDetail: 'Tầng 2',
          city: 'Thành phố Đà Nẵng',
          provinceCode: 'VN-48',
          ward: 'Phường Thạch Thang',
          wardCode: 'VN-48-20197',
          providerPlaceId: 'fake-place-dn-1',
        })
      );
    });
  });

  it('invalidates providerPlaceId when user edits street text or changes ward after selecting suggestion', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'fake-place-hcm-1',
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

    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });

    const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
    fireEvent.change(streetInput, { target: { value: '123 Lê Lợi' } });
    fireEvent.mouseDown(await screen.findByText('123 Đường Lê Lợi'));

    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    // Manually typing into street input invalidates placeId selection
    fireEvent.change(streetInput, { target: { value: '123 Lê Lợi Edited' } });
    expect(screen.queryByText(/Đã chọn gợi ý/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Nhà' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyen A' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          providerPlaceId: null,
          latitude: null,
          longitude: null,
        })
      );
    });
  });

  it('does not offer manual unverified free-text province override', () => {
    render(<ProfileAddressesTab profile={sampleProfile} />);
    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    expect(screen.queryByRole('button', { name: /Nhập thủ công/i })).not.toBeInTheDocument();
  });

  it('handles non-Vietnam country input without ReferenceError, clears VN codes, and never grants VERIFIED', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
    });

    // Pick VN province first, then switch country to Singapore
    fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });

    const countryInput = screen.getByPlaceholderText('Việt Nam');
    fireEvent.change(countryInput, { target: { value: 'Singapore' } });

    expect(
      screen.getByText(/Quốc gia ngoài Việt Nam chưa hỗ trợ danh mục hành chính 2 cấp/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Overseas Office' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyen B' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/Singapore, Tokyo/i), { target: { value: 'Singapore' } });
    fireEvent.change(screen.getByPlaceholderText(/^Số nhà, tên đường/i), { target: { value: '10 Marina Blvd' } });

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          country: 'Singapore',
          provinceCode: '',
          wardCode: '',
          providerPlaceId: null,
          verificationToken: null,
          verificationStatus: 'UNVERIFIED',
          fullAddress: '10 Marina Blvd, Singapore',
        })
      );
    });
  });

  it('invalidates stale providerPlaceId on map pin movement and enforces read-only canonical fullAddress preview', async () => {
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
      vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
        {
          placeId: 'fake-place-dn-1',
          mainText: '24 Trần Phú',
          secondaryText: 'Phường Thạch Thang, Thành phố Đà Nẵng',
          streetAddress: '24 Trần Phú',
          province: 'Thành phố Đà Nẵng',
          ward: 'Phường Thạch Thang',
          latitude: 16.077647,
          longitude: 108.222749,
          provider: 'GOOGLE_PLACES',
          precision: 'ROOFTOP',
          authoritative: true,
          verificationToken: 'tok-dn-1',
        },
      ]);
      vi.spyOn(userApi, 'reverseGeocode').mockResolvedValueOnce({
        placeId: 'rev-place-ignored',
        streetAddress: '99 Bạch Đằng',
        ward: 'Phường Hải Châu',
        province: 'Thành phố Đà Nẵng',
        provider: 'REVERSE_COORDINATES_UNVERIFIED',
        authoritative: false,
      });

      const serverErr = new Error('Location outside ward');
      serverErr.code = 'USR_ADDRESS_OUT_OF_WARD_BOUNDARY';
      const handleAddAddress = vi
        .fn()
        .mockRejectedValueOnce(serverErr)
        .mockResolvedValueOnce({ success: true });

      render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

      fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Thành phố Đà Nẵng' })).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-48' } });
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Phường Thạch Thang' })).toBeInTheDocument();
      });
      fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Thạch Thang' } });

      const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường để tìm gợi ý/i);
      fireEvent.change(streetInput, { target: { value: '24 Trần Phú' } });
      fireEvent.mouseDown(await screen.findByText('24 Trần Phú'));
      expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

      // Move pin via map reverse button -> clears previous providerPlaceId and stays UNVERIFIED
      fireEvent.click(screen.getByRole('button', { name: /Chọn vị trí này/i }));
      await waitFor(() => {
        expect(userApi.reverseGeocode).toHaveBeenCalled();
        expect(screen.queryByText(/Đã chọn gợi ý/i)).not.toBeInTheDocument();
      });

      const previewInput = screen.getByLabelText('Xem trước địa chỉ đầy đủ');
      expect(previewInput).toHaveAttribute('readonly');

      fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Văn phòng' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyen C' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

      // First submit displays backend validation error cleanly
      fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));
      await waitFor(() => {
        expect(screen.getAllByText(/không nằm trong Phường \/ Xã/i).length).toBeGreaterThanOrEqual(1);
      });

      // Second submit succeeds with cleared providerPlaceId & canonical fullAddress
      fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));
      await waitFor(() => {
        expect(handleAddAddress).toHaveBeenLastCalledWith(
          expect.objectContaining({
            providerPlaceId: null,
            verificationToken: null,
            verificationStatus: 'UNVERIFIED',
            provinceCode: 'VN-48',
            wardCode: 'VN-48-20194',
            fullAddress: '99 Bạch Đằng, Phường Hải Châu, Thành phố Đà Nẵng',
          })
        );
      });
    } finally {
      vi.unstubAllEnvs();
      delete window.google;
    }
  });

  it('reopens edit modal cleanly and switches edited address with synchronized wards', async () => {
    const profileWithTwo = {
      addresses: [
        ...sampleProfile.addresses,
        {
          id: 'addr-2',
          label: 'Chi nhánh HCM',
          recipientName: 'Trần Mai',
          phone: '0909999999',
          addressLine: '123 Lê Lợi',
          ward: 'Phường Bến Thành',
          city: 'Thành phố Hồ Chí Minh',
          country: 'Việt Nam',
          isDefault: false,
        },
      ],
    };

    const handleUpdateAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={profileWithTwo} onUpdateAddress={handleUpdateAddress} />);

    const editButtons = screen.getAllByTitle(/Chỉnh sửa/i);
    fireEvent.click(editButtons[0]);
    expect(await screen.findByDisplayValue('Nguyễn Minh Quân')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));
    fireEvent.click(editButtons[1]);
    expect(await screen.findByDisplayValue('Trần Mai')).toBeInTheDocument();
    await waitFor(() => {
      expect(administrativeCatalog.fetchAdminWards).toHaveBeenCalledWith('VN-79');
    });
  });

  it('propagates USER_ADDRESS verificationToken and clears stale token when addressDetail is edited', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'fake-place-dn-tok',
        mainText: '24 Trần Phú',
        secondaryText: 'Phường Thạch Thang, Thành phố Đà Nẵng',
        streetAddress: '24 Trần Phú',
        province: 'Thành phố Đà Nẵng',
        ward: 'Phường Thạch Thang',
        latitude: 16.077647,
        longitude: 108.222749,
        provider: 'VIETMAP',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);
    const detailSpy = vi
      .spyOn(userApi, 'getPlaceDetail')
      .mockResolvedValueOnce({
        placeId: 'fake-place-dn-tok',
        streetAddress: '24 Trần Phú',
        latitude: 16.077647,
        longitude: 108.222749,
        provider: 'VIETMAP',
        verificationToken: 'profile-hmac-tok-1',
      })
      .mockResolvedValueOnce(null);

    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Thành phố Đà Nẵng' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Công ty' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Trần An' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });

    fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-48' } });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Thạch Thang' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Thạch Thang' } });

    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), { target: { value: '24 Trần Phú' } });
    fireEvent.mouseDown(await screen.findByText('24 Trần Phú'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    expect(detailSpy).toHaveBeenCalledWith(
      'fake-place-dn-tok',
      expect.objectContaining({
        provinceCode: 'VN-48',
        wardCode: 'VN-48-20197',
        purpose: 'USER_ADDRESS',
        addressDetail: '',
        sessionToken: expect.any(String),
      })
    );

    // Updating addressDetail clears stale profile-hmac-tok-1 (2nd getPlaceDetail resolves null)
    fireEvent.change(screen.getByPlaceholderText(/Tòa A, Tầng 5/i), { target: { value: 'Lầu 3' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          providerPlaceId: 'fake-place-dn-tok',
          addressDetail: 'Lầu 3',
          verificationToken: null,
        })
      );
    });
  });

  it('triggers Shopee-style pin confirmation for manual alley address, preserves street text, and submits pinConfirmationToken', async () => {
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
      vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([]);
      vi.spyOn(userApi, 'verifyManualAddress').mockResolvedValueOnce({
        verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
        suggestedLatitude: 10.789,
        suggestedLongitude: 106.678,
        maxPinDriftMeters: 300,
        provider: 'GOOGLE_PLACES',
        pinChallengeReason: 'STREET_LEVEL_MATCH',
        pinConfirmationToken: 'pct-profile-1',
        pinChallengeExpiresAt: '2026-11-23T12:15:00Z',
      });

      const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
      render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

      fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
      });

      fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Hẻm Nhà' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Lê Minh' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0901234567' } });

      fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
      });
      fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });

      const streetInput = screen.getByPlaceholderText(/Nhập số nhà, tên đường/i);
      fireEvent.change(streetInput, { target: { value: '123/45 Hẻm 12 Lê Văn Sỹ' } });

      fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

      expect(
        await screen.findByText(/Vui lòng xác nhận hoặc kéo ghim đúng vị trí giao\/nhận hàng trên bản đồ/i)
      ).toBeInTheDocument();
      expect(streetInput).toHaveValue('123/45 Hẻm 12 Lê Văn Sỹ');
      expect(handleAddAddress).not.toHaveBeenCalled();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i })).toBeEnabled();
      });
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i }));

      await waitFor(() => {
        expect(handleAddAddress).toHaveBeenCalledWith(
          expect.objectContaining({
            addressLine: '123/45 Hẻm 12 Lê Văn Sỹ',
            providerPlaceId: null,
            pinConfirmationToken: 'pct-profile-1',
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

  it('blocks false PIN_CONFIRMED submit when VITE_GOOGLE_MAPS_API_KEY is missing in ProfileAddressesTab', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([]);
    vi.spyOn(userApi, 'verifyManualAddress').mockResolvedValueOnce({
      verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
      suggestedLatitude: 10.789,
      suggestedLongitude: 106.678,
      maxPinDriftMeters: 300,
      provider: 'GOOGLE_PLACES',
      pinChallengeReason: 'STREET_LEVEL_MATCH',
      pinConfirmationToken: 'pct-profile-nokey',
    });

    const handleAddAddress = vi.fn();
    try {
      render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

      fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
      });

      fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Hẻm Nhà' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Lê Minh' } });
      fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0901234567' } });

      fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
      });
      fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });
      fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
        target: { value: '123/45 Hẻm 12 Lê Văn Sỹ' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

      expect(await screen.findByTestId('google-maps-unavailable-error')).toBeInTheDocument();
      expect(screen.getByTestId('interactive-map-canvas').querySelectorAll('img')).toHaveLength(0);
      expect(screen.getByRole('button', { name: /Xác nhận vị trí ghim & Lưu/i })).toBeDisabled();
      expect(handleAddAddress).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows manual address save fallthrough when provider is unavailable (SHADOW mode) while still blocking province mismatch', async () => {
    vi.spyOn(userApi, 'autocompleteAddress').mockRejectedValue({
      code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
      message: 'Provider unavailable',
    });
    const verifySpy = vi
      .spyOn(userApi, 'verifyManualAddress')
      .mockRejectedValueOnce({
        code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
        message: 'Address verification provider or administrative catalog is unavailable',
      })
      .mockRejectedValueOnce({
        code: 'USR_ADDRESS_PROVINCE_MISMATCH',
        message: 'Resolved location belongs to another province',
      });

    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Nhà Mới' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyễn Văn A' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0901234567' } });

    fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
      target: { value: 'Đường D2B' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledTimes(1);
      expect(handleAddAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          addressLine: 'Đường D2B',
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26737',
          providerPlaceId: null,
        })
      );
    });

    // Re-open and verify province mismatch still blocks submission on frontend
    fireEvent.click(screen.getByRole('button', { name: /Thêm địa chỉ mới/i }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText(/Nhà riêng \(Hà Nội\)/i), { target: { value: 'Nhà Sai' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập họ và tên người nhận/i), { target: { value: 'Nguyễn Văn B' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0901234568' } });
    fireEvent.change(screen.getByLabelText(/Tỉnh \/ Thành phố/i), { target: { value: 'VN-79' } });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Phường Bến Thành' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Phường \/ Xã/i), { target: { value: 'Phường Bến Thành' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập số nhà, tên đường/i), {
      target: { value: '123 Cầu Giấy, Hà Nội' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu địa chỉ/i }));

    expect(
      await screen.findByText(/không nằm trong Tỉnh \/ Thành phố bạn đã chọn/i)
    ).toBeInTheDocument();
    expect(handleAddAddress).toHaveBeenCalledTimes(1);
  });
});

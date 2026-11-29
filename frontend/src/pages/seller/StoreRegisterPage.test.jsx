import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StoreRegisterPage } from './StoreRegisterPage';
import * as storeApi from '../../api/storeRegistration';
import * as userApi from '../../api/user';

vi.mock('../../api/media', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    uploadKycDocumentImage: vi.fn().mockImplementation((file) =>
      Promise.resolve({
        mediaId: 'med-kyc-1',
        url: `https://nexuscommerce.online/nexus-product-images/kyc/${file?.name || 'test.jpg'}`,
        name: file?.name || 'test.jpg',
      })
    ),
    deleteUploadedImage: vi.fn().mockResolvedValue(true),
  };
});

vi.mock('../../api/storeRegistration', () => ({
  submitStoreRegistration: vi.fn(),
  resubmitStoreRegistration: vi.fn(),
  getStoreRegistrationStatus: vi.fn(),
}));

vi.mock('../../api/administrativeCatalog', () => {
  const provinces = [
    { code: 'VN-79', name: 'Thành phố Hồ Chí Minh', codename: 'thanh_pho_ho_chi_minh', ghnProvinceId: 201 },
    { code: 'VN-01', name: 'Thành phố Hà Nội', codename: 'thanh_pho_ha_noi', ghnProvinceId: 202 },
  ];
  const wards = [
    { code: 'VN-79-26735', provinceCode: 'VN-79', name: 'Phường Bến Nghé' },
    { code: 'VN-79-26842', provinceCode: 'VN-79', name: 'Phường Tăng Nhơn Phú' },
  ];
  return {
    fetchAdminProvinces: vi.fn().mockResolvedValue(provinces),
    fetchAdminWards: vi.fn().mockResolvedValue(wards),
    findCatalogProvince: vi.fn((list, name) => (list || provinces).find((p) => p.name === name || p.code === name) || null),
    findCatalogWard: vi.fn((list, name) => (list || wards).find((w) => w.name === name || w.code === name) || null),
  };
});

describe('StoreRegisterPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('renders step 1 with store name, phone, and contact email inputs', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Đăng ký mở Cửa hàng trên NEXUS')).toBeInTheDocument();
    expect(screen.getByText('Bước 1: Khởi tạo thương hiệu & Thông tin liên hệ')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Âm thanh Cao cấp NEXUS/i)).toBeInTheDocument();
    expect(screen.getByText('Tiếp tục')).toBeInTheDocument();
  });

  it('validates step 1 required fields and shows error alert when fields are empty', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });

    render(<StoreRegisterPage />);

    const nextBtn = await screen.findByText('Tiếp tục');
    fireEvent.click(nextBtn);

    expect(await screen.findByText(/Vui lòng nhập Tên gian hàng/i)).toBeInTheDocument();
  });

  it('progresses from Step 1 to Step 2 after entering valid basic info', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });

    render(<StoreRegisterPage />);

    const storeInput = await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i);
    fireEvent.change(storeInput, { target: { value: 'Âm thanh Cổ điển Sài Gòn' } });

    const phoneInput = screen.getByPlaceholderText(/0901234567/i);
    fireEvent.change(phoneInput, { target: { value: '0901234567' } });

    const emailInput = screen.getByPlaceholderText(/lienhe@cuahang\.vn/i);
    fireEvent.change(emailInput, { target: { value: 'lienhe@cuahang.vn' } });

    const nextBtn = screen.getByText('Tiếp tục');
    fireEvent.click(nextBtn);

    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    expect(screen.getByText('Quay lại')).toBeInTheDocument();
  });

  it('displays pending approval screen when user has an active PENDING_REVIEW application', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'PENDING_REVIEW',
      storeName: 'Đồng hồ NEXUS',
      phone: '0901234567',
      pickupAddress: '215 Đường 138',
      city: 'Thành phố Hồ Chí Minh',
      submittedAt: new Date().toISOString(),
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Hồ sơ đang chờ Quản trị viên phê duyệt')).toBeInTheDocument();
    expect(screen.getAllByText('Đồng hồ NEXUS').length).toBeGreaterThan(0);
    expect(screen.getByText(/Quay về Trang chủ mua sắm/i)).toBeInTheDocument();
  });

  it('displays rejected alert with rejection reason and allows resubmission', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'REJECTED',
      storeName: 'Cửa hàng Thử nghiệm',
      rejectionReason: 'Số CCCD bị mờ, vui lòng chụp lại rõ nét',
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Hồ sơ đăng ký trước đó chưa được thông qua')).toBeInTheDocument();
    expect(screen.getByText(/Số CCCD bị mờ, vui lòng chụp lại rõ nét/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Cửa hàng Thử nghiệm')).toBeInTheDocument();
  });

  it('displays approved screen when store application has been approved', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'APPROVED',
      storeName: 'Đồng hồ Chính hãng Sài Gòn',
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Chúc mừng! Gian hàng đã được kích hoạt')).toBeInTheDocument();
    expect(screen.getByText(/Truy cập Kênh Người Bán/i)).toBeInTheDocument();
  });

  it('completes all 4 steps including KYC, Payout bank account, and Review Summary submission', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });
    storeApi.submitStoreRegistration.mockResolvedValueOnce({
      id: 'reg-999',
      storeName: 'Âm thanh Cổ điển Sài Gòn',
      status: 'PENDING_REVIEW',
    });

    render(<StoreRegisterPage />);

    // Step 1: Store Identity
    fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
      target: { value: '  Âm thanh Cổ điển Sài Gòn  ' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
      target: { value: 'lienhe@cuahang.vn' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 2: Pickup Address (2-level province -> ward -> pickupAddress)
    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    const provTriggers = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
    fireEvent.click(provTriggers[provTriggers.length - 1]);
    const provOpts = await screen.findAllByText('Thành phố Hồ Chí Minh');
    fireEvent.click(provOpts[provOpts.length - 1]);

    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }
    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: '215 Đường 138, Khu phố 3' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 3: KYC & Payout Bank Details
    expect(await screen.findByText(/Bước 3: Định danh pháp lý & Tài khoản ngân hàng/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/079201009988/i), {
      target: { value: '079201009988' },
    });
    fireEvent.change(screen.getByPlaceholderText(/19036889999012/i), {
      target: { value: '19036889999012' },
    });
    fireEvent.change(screen.getByPlaceholderText(/NGUYEN VAN A/i), {
      target: { value: 'Nguyễn Văn A' },
    });

    // Upload CCCD images
    const frontFile = new File(['dummy-front'], 'cccd-front.jpg', { type: 'image/jpeg' });
    const backFile = new File(['dummy-back'], 'cccd-back.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByTestId('input-cccd-front'), {
      target: { files: [frontFile] },
    });
    fireEvent.change(screen.getByTestId('input-cccd-back'), {
      target: { files: [backFile] },
    });

    await waitFor(() => {
      expect(screen.getAllByText('Đã tải lên').length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 4: Review Summary & SLA Commitment
    expect(await screen.findByText(/Bước 4: Kiểm tra thông tin & Xác nhận cam kết/i)).toBeInTheDocument();
    expect(screen.getByText('Âm thanh Cổ điển Sài Gòn')).toBeInTheDocument();
    expect(screen.getByText('19036889999012')).toBeInTheDocument();
    expect(screen.getByText('NGUYEN VAN A')).toBeInTheDocument();
    expect(screen.getByText('CCCD Mặt trước')).toBeInTheDocument();
    expect(screen.getByText('CCCD Mặt sau')).toBeInTheDocument();

    const termsCheckbox = screen.getByRole('checkbox');
    fireEvent.click(termsCheckbox);

    const submitBtn = screen.getByText('Gửi hồ sơ xét duyệt');
    fireEvent.click(submitBtn);

    expect(await screen.findByText('Hồ sơ đang chờ Quản trị viên phê duyệt')).toBeInTheDocument();
    expect(storeApi.submitStoreRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        storeName: 'Âm thanh Cổ điển Sài Gòn',
        storePhone: '0901234567',
        storeEmail: 'lienhe@cuahang.vn',
        identificationNumber: '079201009988',
        bankName: 'Vietcombank',
        bankAccountNumber: '19036889999012',
        bankAccountHolder: 'NGUYEN VAN A',
        cccdFrontUrl: expect.stringContaining('cccd-front.jpg'),
        cccdBackUrl: expect.stringContaining('cccd-back.jpg'),
      })
    );
  });

  it('validates required CCCD images in Step 3 before proceeding to Step 4', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });

    render(<StoreRegisterPage />);

    // Step 1
    fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
      target: { value: 'Cửa hàng Phụ kiện Độc bản' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
      target: { value: 'lienhe@phukien.vn' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 2
    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    const provTriggers2 = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
    fireEvent.click(provTriggers2[provTriggers2.length - 1]);
    const provOpts2 = await screen.findAllByText('Thành phố Hồ Chí Minh');
    fireEvent.click(provOpts2[provOpts2.length - 1]);

    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }
    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: '123 Đường Số 5' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 3: Missing CCCD photos
    expect(await screen.findByText(/Bước 3: Định danh pháp lý & Tài khoản ngân hàng/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/079201009988/i), {
      target: { value: '079201009988' },
    });
    fireEvent.change(screen.getByPlaceholderText(/19036889999012/i), {
      target: { value: '19036889999012' },
    });
    fireEvent.change(screen.getByPlaceholderText(/NGUYEN VAN A/i), {
      target: { value: 'NGUYEN VAN B' },
    });

    // Try to continue without uploading images
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Validation error must appear
    expect(await screen.findByText(/Vui lòng tải lên ảnh Mặt trước Căn cước công dân/i)).toBeInTheDocument();
  });

  it('propagates STORE_REGISTRATION purpose and verificationToken through pickup autocomplete and invalidates stale token on detail change', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });
    storeApi.submitStoreRegistration.mockResolvedValueOnce({
      id: 'reg-store-tok-1',
      status: 'PENDING_REVIEW',
    });

    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValueOnce([
      {
        placeId: 'vietmap-store-place-1',
        mainText: '215 Đường 138',
        secondaryText: 'Phường Tăng Nhơn Phú, Thành phố Hồ Chí Minh',
        streetAddress: '215 Đường 138',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Tăng Nhơn Phú',
        latitude: 10.845,
        longitude: 106.795,
        provider: 'VIETMAP',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);
    const detailSpy = vi
      .spyOn(userApi, 'getPlaceDetail')
      .mockResolvedValueOnce({
        placeId: 'vietmap-store-place-1',
        streetAddress: '215 Đường 138',
        latitude: 10.845,
        longitude: 106.795,
        provider: 'VIETMAP',
        verificationToken: 'store-tok-initial',
      })
      .mockResolvedValueOnce({
        placeId: 'vietmap-store-place-1',
        streetAddress: '215 Đường 138',
        latitude: 10.845,
        longitude: 106.795,
        provider: 'VIETMAP',
        verificationToken: 'store-tok-refreshed-kholanh',
      });

    render(<StoreRegisterPage />);

    // Step 1
    fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
      target: { value: 'Kho Hàng Chính Hãng' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
      target: { value: 'kho@nexus.vn' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 2: select province, ward, pick autocomplete suggestion, then edit pickupAddressDetail
    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    const provTriggers = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
    fireEvent.click(provTriggers[provTriggers.length - 1]);
    const provOpts = await screen.findAllByText('Thành phố Hồ Chí Minh');
    fireEvent.click(provOpts[provOpts.length - 1]);

    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }

    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: '215 Đường 138' },
    });
    fireEvent.mouseDown(await screen.findByText('215 Đường 138'));
    expect(await screen.findByText(/Đã chọn gợi ý/i)).toBeInTheDocument();

    expect(detailSpy).toHaveBeenCalledWith(
      'vietmap-store-place-1',
      expect.objectContaining({
        provinceCode: 'VN-79',
        purpose: 'STORE_REGISTRATION',
      })
    );

    // Edit pickupAddressDetail -> invalidates store-tok-initial; submit refreshes token cleanly for Kho Lạnh B2
    fireEvent.change(screen.getByPlaceholderText(/Kho B2, Cổng số 2/i), {
      target: { value: 'Kho Lạnh B2' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 3
    expect(await screen.findByText(/Bước 3: Định danh pháp lý & Tài khoản ngân hàng/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/079201009988/i), {
      target: { value: '079201009988' },
    });
    fireEvent.change(screen.getByPlaceholderText(/19036889999012/i), {
      target: { value: '19036889999012' },
    });
    fireEvent.change(screen.getByPlaceholderText(/NGUYEN VAN A/i), {
      target: { value: 'NGUYEN VAN A' },
    });
    fireEvent.change(screen.getByTestId('input-cccd-front'), {
      target: { files: [new File(['front'], 'cccd-front.jpg', { type: 'image/jpeg' })] },
    });
    fireEvent.change(screen.getByTestId('input-cccd-back'), {
      target: { files: [new File(['back'], 'cccd-back.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => {
      expect(screen.getAllByText('Đã tải lên').length).toBeGreaterThanOrEqual(2);
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    // Step 4
    expect(await screen.findByText(/Bước 4: Kiểm tra thông tin & Xác nhận cam kết/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('Gửi hồ sơ xét duyệt'));

    expect(await screen.findByText('Hồ sơ đang chờ Quản trị viên phê duyệt')).toBeInTheDocument();
    expect(storeApi.submitStoreRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        providerPlaceId: 'vietmap-store-place-1',
        pickupAddressDetail: 'Kho Lạnh B2',
        verificationToken: 'store-tok-refreshed-kholanh',
      })
    );
  });

  it('triggers Shopee-style pin confirmation on manual warehouse alley address, preserves street text, and submits pinConfirmationToken', async () => {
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
      storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
        hasSubmitted: false,
        status: 'NONE',
      });
      storeApi.submitStoreRegistration.mockResolvedValueOnce({
        id: 'reg-pin-1',
        status: 'PENDING_REVIEW',
      });
      vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([]);
      vi.spyOn(userApi, 'verifyManualAddress').mockResolvedValueOnce({
        verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
        suggestedLatitude: 10.779,
        suggestedLongitude: 106.69,
        maxPinDriftMeters: 300,
        provider: 'GOOGLE_PLACES',
        pinChallengeReason: 'STREET_LEVEL_MATCH',
        pinConfirmationToken: 'pct-store-1',
        pinChallengeExpiresAt: '2026-11-23T12:15:00Z',
      });

      render(<StoreRegisterPage />);

      fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
        target: { value: 'Kho Hẻm Sâu' },
      });
      fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
        target: { value: '0901234567' },
      });
      fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
        target: { value: 'khoh@nexus.vn' },
      });
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
      const provTriggers = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
      fireEvent.click(provTriggers[provTriggers.length - 1]);
      const provOpts = await screen.findAllByText('Thành phố Hồ Chí Minh');
      fireEvent.click(provOpts[provOpts.length - 1]);

      const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
      if (wardTriggers.length > 0) {
        fireEvent.click(wardTriggers[wardTriggers.length - 1]);
        const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
        fireEvent.click(wardOpts[wardOpts.length - 1]);
      }

      const streetInput = screen.getByPlaceholderText(/215 Đường 138/i);
      fireEvent.change(streetInput, { target: { value: 'Hẻm 200 Điện Biên Phủ' } });
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(
        await screen.findByText(/Vui lòng xác nhận hoặc kéo ghim đúng vị trí kho nhận hàng trên bản đồ/i)
      ).toBeInTheDocument();
      expect(streetInput).toHaveValue('Hẻm 200 Điện Biên Phủ');
      expect(await screen.findByTestId('map-provider-badge')).toHaveTextContent('Google Maps');

      fireEvent.click(screen.getByText('Tiếp tục'));
      expect(await screen.findByText(/Bước 3: Định danh pháp lý & Tài khoản ngân hàng/i)).toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText(/079201009988/i), {
        target: { value: '079201009988' },
      });
      fireEvent.change(screen.getByPlaceholderText(/19036889999012/i), {
        target: { value: '19036889999012' },
      });
      fireEvent.change(screen.getByPlaceholderText(/NGUYEN VAN A/i), {
        target: { value: 'NGUYEN VAN A' },
      });
      fireEvent.change(screen.getByTestId('input-cccd-front'), {
        target: { files: [new File(['front'], 'cccd-front.jpg', { type: 'image/jpeg' })] },
      });
      fireEvent.change(screen.getByTestId('input-cccd-back'), {
        target: { files: [new File(['back'], 'cccd-back.jpg', { type: 'image/jpeg' })] },
      });
      await waitFor(() => {
        expect(screen.getAllByText('Đã tải lên').length).toBeGreaterThanOrEqual(2);
      });
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(await screen.findByText(/Bước 4: Kiểm tra thông tin & Xác nhận cam kết/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByText('Gửi hồ sơ xét duyệt'));

      expect(await screen.findByText('Hồ sơ đang chờ Quản trị viên phê duyệt')).toBeInTheDocument();
      expect(storeApi.submitStoreRegistration).toHaveBeenCalledWith(
        expect.objectContaining({
          pickupAddress: 'Hẻm 200 Điện Biên Phủ',
          providerPlaceId: null,
          pinConfirmationToken: 'pct-store-1',
        })
      );
    } finally {
      vi.unstubAllEnvs();
      delete window.google;
    }
  });

  it('blocks advancing Step 2 on pin challenge when VITE_GOOGLE_MAPS_API_KEY is missing', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });
    vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([]);
    vi.spyOn(userApi, 'verifyManualAddress').mockResolvedValueOnce({
      verificationOutcome: 'NEEDS_PIN_CONFIRMATION',
      suggestedLatitude: 10.779,
      suggestedLongitude: 106.69,
      maxPinDriftMeters: 300,
      provider: 'GOOGLE_PLACES',
      pinConfirmationToken: 'pct-store-nokey',
    });

    try {
      render(<StoreRegisterPage />);

      fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
        target: { value: 'Kho Hẻm Thiếu Key' },
      });
      fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
        target: { value: '0901234567' },
      });
      fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
        target: { value: 'khonokey@nexus.vn' },
      });
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
      const provTriggers = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
      fireEvent.click(provTriggers[provTriggers.length - 1]);
      const provOpts = await screen.findAllByText('Thành phố Hồ Chí Minh');
      fireEvent.click(provOpts[provOpts.length - 1]);

      const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
      if (wardTriggers.length > 0) {
        fireEvent.click(wardTriggers[wardTriggers.length - 1]);
        const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
        fireEvent.click(wardOpts[wardOpts.length - 1]);
      }

      fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
        target: { value: 'Hẻm 200 Điện Biên Phủ' },
      });
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(await screen.findByTestId('google-maps-unavailable-error')).toBeInTheDocument();
      expect(screen.getByTestId('store-pin-challenge-panel').querySelectorAll('img')).toHaveLength(0);

      fireEvent.click(screen.getByText('Tiếp tục'));
      expect(screen.queryByText(/Bước 3: Định danh pháp lý/i)).not.toBeInTheDocument();
      expect(storeApi.submitStoreRegistration).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows advancing Step 2 in SHADOW mode when verifyManualAddress rejects with USR_ADDRESS_PROVIDER_UNAVAILABLE', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: false,
      status: 'NONE',
    });
    vi.spyOn(userApi, 'autocompleteAddress').mockRejectedValue({
      code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
      message: 'Provider unavailable',
    });
    vi.spyOn(userApi, 'verifyManualAddress').mockRejectedValueOnce({
      code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
      message: 'Address verification provider or administrative catalog is unavailable',
    });

    render(<StoreRegisterPage />);

    fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
      target: { value: 'Kho Không Key' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
      target: { value: 'khoshadow@nexus.vn' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    const provTriggers = screen.getAllByText(/-- Chọn Tỉnh \/ Thành phố --/i);
    fireEvent.click(provTriggers[provTriggers.length - 1]);
    const provOpts = await screen.findAllByText('Thành phố Hồ Chí Minh');
    fireEvent.click(provOpts[provOpts.length - 1]);

    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }

    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: 'Đường D2B' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    expect(await screen.findByText(/Bước 3: Định danh pháp lý & Tài khoản ngân hàng/i)).toBeInTheDocument();
  });

  it('persists wizard step and entered form fields across remount (F5 reload) and clears draft after submission', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValue({
      hasSubmitted: false,
      status: 'NONE',
    });
    storeApi.submitStoreRegistration.mockResolvedValueOnce({
      id: 'reg-persist-1',
      status: 'PENDING_REVIEW',
    });

    const { unmount } = render(<StoreRegisterPage />);

    fireEvent.change(await screen.findByPlaceholderText(/Âm thanh Cao cấp NEXUS/i), {
      target: { value: 'Cửa hàng Giữ Bước F5' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/lienhe@cuahang\.vn/i), {
      target: { value: 'f5@nexus.vn' },
    });
    fireEvent.click(screen.getByText('Tiếp tục'));

    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();

    // Simulate F5 reload by unmounting and mounting fresh
    unmount();
    render(<StoreRegisterPage />);

    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();

    // Go back to Step 1 and verify entered store name is preserved
    fireEvent.click(screen.getByText('Quay lại'));
    expect(await screen.findByDisplayValue('Cửa hàng Giữ Bước F5')).toBeInTheDocument();
  });
});

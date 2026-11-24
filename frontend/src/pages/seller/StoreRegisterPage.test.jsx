import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StoreRegisterPage } from './StoreRegisterPage';
import * as storeApi from '../../api/storeRegistration';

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

vi.mock('../../api/vietnamProvinces', () => ({
  FALLBACK_VIETNAM_PROVINCES: [
    { code: 79, name: 'Thành phố Hồ Chí Minh', codename: 'tp_hcm' },
    { code: 1, name: 'Thành phố Hà Nội', codename: 'tp_ha_noi' },
  ],
  fetchProvinces: vi.fn().mockResolvedValue([
    { code: 79, name: 'Thành phố Hồ Chí Minh', codename: 'tp_hcm' },
    { code: 1, name: 'Thành phố Hà Nội', codename: 'tp_ha_noi' },
  ]),
  fetchWardsByProvince: vi.fn().mockResolvedValue([
    { code: 1001, name: 'Phường Bến Nghé' },
    { code: 1002, name: 'Phường Tăng Nhơn Phú' },
  ]),
  findProvince: vi.fn((list, name) => list.find((p) => p.name === name) || list[0]),
}));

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

    // Step 2: Pickup Address
    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: '215 Đường 138, Khu phố 3' },
    });
    // Select ward if ward dropdown is populated
    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }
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
    fireEvent.change(screen.getByPlaceholderText(/215 Đường 138/i), {
      target: { value: '123 Đường Số 5' },
    });
    const wardTriggers = screen.queryAllByText(/-- Chọn Phường \/ Xã --/i);
    if (wardTriggers.length > 0) {
      fireEvent.click(wardTriggers[wardTriggers.length - 1]);
      const wardOpts = await screen.findAllByText('Phường Tăng Nhơn Phú');
      fireEvent.click(wardOpts[wardOpts.length - 1]);
    }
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
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StoreRegisterPage } from './StoreRegisterPage';
import * as storeApi from '../../api/storeRegistration';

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
    expect(screen.getByPlaceholderText(/NEXUS High-End Audio/i)).toBeInTheDocument();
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

    const storeInput = await screen.findByPlaceholderText(/NEXUS High-End Audio/i);
    fireEvent.change(storeInput, { target: { value: 'Vintage Audio Vault' } });

    const nextBtn = screen.getByText('Tiếp tục');
    fireEvent.click(nextBtn);

    expect(await screen.findByText(/Bước 2: Địa chỉ kho & Điểm nhận bàn giao/i)).toBeInTheDocument();
    expect(screen.getByText('Quay lại')).toBeInTheDocument();
  });

  it('displays pending approval screen when user has an active PENDING_REVIEW application', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'PENDING_REVIEW',
      storeName: 'NEXUS Timepieces',
      phone: '0916671227',
      pickupAddress: '215 Đường 138',
      city: 'Thành phố Hồ Chí Minh',
      submittedAt: new Date().toISOString(),
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Hồ sơ đang chờ Admin phê duyệt')).toBeInTheDocument();
    expect(screen.getAllByText('NEXUS Timepieces').length).toBeGreaterThan(0);
    expect(screen.getByText(/Quay về Trang chủ mua sắm/i)).toBeInTheDocument();
  });

  it('displays rejected alert with rejection reason and allows resubmission', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'REJECTED',
      storeName: 'Fake Shop',
      rejectionReason: 'Số CCCD bị mờ, vui lòng chụp lại rõ nét',
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Hồ sơ đăng ký trước đó chưa được thông qua')).toBeInTheDocument();
    expect(screen.getByText(/Số CCCD bị mờ, vui lòng chụp lại rõ nét/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Fake Shop')).toBeInTheDocument();
  });

  it('displays approved screen when store application has been approved', async () => {
    storeApi.getStoreRegistrationStatus.mockResolvedValueOnce({
      hasSubmitted: true,
      status: 'APPROVED',
      storeName: 'Official Watch Boutique',
    });

    render(<StoreRegisterPage />);

    expect(await screen.findByText('Chúc mừng! Gian hàng đã được kích hoạt')).toBeInTheDocument();
    expect(screen.getByText(/Truy cập Kênh Người Bán/i)).toBeInTheDocument();
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminStoreApprovalsPage from './AdminStoreApprovalsPage';
import * as storeApi from '../../api/storeRegistration';

vi.mock('../../api/storeRegistration', () => ({
  adminListStoreRegistrations: vi.fn(),
  adminGetStoreRegistrationDetail: vi.fn(),
  adminApproveStoreRegistration: vi.fn(),
  adminRejectStoreRegistration: vi.fn(),
}));

describe('AdminStoreApprovalsPage Component', () => {
  const mockItems = [
    {
      id: 'reg-1',
      userId: 'user-1',
      applicantName: 'Lê Nguyên Ngọc',
      applicantEmail: 'ngoc@nexus.io',
      applicantPhone: '0916671227',
      storeName: 'NEXUS Mechanical Watch',
      businessType: 'INDIVIDUAL',
      identificationNumber: '001092003847',
      city: 'Thành phố Hồ Chí Minh',
      status: 'PENDING_REVIEW',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'reg-2',
      userId: 'user-2',
      applicantName: 'Trần Văn B',
      applicantEmail: 'b@nexus.io',
      applicantPhone: '0912345678',
      storeName: 'Audio Vintage Pro',
      businessType: 'ENTERPRISE',
      identificationNumber: '0312984728',
      city: 'Thành phố Hà Nội',
      status: 'APPROVED',
      createdAt: new Date().toISOString(),
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    storeApi.adminListStoreRegistrations.mockResolvedValue({
      items: mockItems,
      totalItems: 2,
      totalPages: 1,
      currentPage: 1,
      pendingCount: 1,
      approvedCount: 1,
      rejectedCount: 0,
    });
  });

  it('renders page title, metric cards, and registrations table', async () => {
    render(<AdminStoreApprovalsPage />);

    expect(await screen.findByText('Quản lý Xét duyệt Mở Gian Hàng')).toBeInTheDocument();
    expect(screen.getByText('Chờ xét duyệt')).toBeInTheDocument();
    expect(screen.getByText('NEXUS Mechanical Watch')).toBeInTheDocument();
    expect(screen.getByText('Audio Vintage Pro')).toBeInTheDocument();
  });

  it('filters by status when clicking status tabs', async () => {
    render(<AdminStoreApprovalsPage />);

    const pendingTab = await screen.findByText(/Chờ duyệt \(1\)/i);
    fireEvent.click(pendingTab);

    await waitFor(() => {
      expect(storeApi.adminListStoreRegistrations).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PENDING_REVIEW' })
      );
    });
  });

  it('opens detail drawer when clicking on an application row', async () => {
    storeApi.adminGetStoreRegistrationDetail.mockResolvedValueOnce({
      ...mockItems[0],
      phone: '0916671227',
      email: 'ngoc@nexus.io',
      pickupAddress: '215 Đường 138, Tăng Nhơn Phú',
      description: 'Chuyên đồng hồ cơ Thụy Sỹ',
    });

    render(<AdminStoreApprovalsPage />);

    const row = await screen.findByText('NEXUS Mechanical Watch');
    fireEvent.click(row);

    expect(await screen.findByText('Hồ sơ Thẩm định Gian hàng (KYC)')).toBeInTheDocument();
    expect(screen.getByText('215 Đường 138, Tăng Nhơn Phú')).toBeInTheDocument();
    expect(screen.getByText('Chuyên đồng hồ cơ Thụy Sỹ')).toBeInTheDocument();
  });

  it('renders warning instead of broken <img> when legacy registration contains blob: localhost URLs', async () => {
    storeApi.adminGetStoreRegistrationDetail.mockResolvedValueOnce({
      ...mockItems[0],
      storeName: 'Simple Store',
      phone: '0916671227',
      email: 'simple@nexus.io',
      pickupAddress: '123 Lê Lợi',
      cccdFrontUrl: 'blob:http://localhost:5173/d0626fc2-06b1-4e57-8e18-ad9fa084412e',
      cccdBackUrl: 'blob:http://localhost:5173/278e5d27-a8e6-48a6-b54b-24390c276351',
    });

    const { container } = render(<AdminStoreApprovalsPage />);

    const row = await screen.findByText('NEXUS Mechanical Watch');
    fireEvent.click(row);

    expect(await screen.findByTestId('invalid-kyc-doc-cccdFront')).toBeInTheDocument();
    expect(screen.getByTestId('invalid-kyc-doc-cccdBack')).toBeInTheDocument();
    expect(container.querySelector('img[src^="blob:"]')).toBeNull();
  });

  it('opens approve confirm modal and approves application successfully', async () => {
    storeApi.adminApproveStoreRegistration.mockResolvedValueOnce({
      id: 'reg-1',
      status: 'APPROVED',
      message: 'Approved',
    });

    render(<AdminStoreApprovalsPage />);

    const approveBtn = await screen.findByTitle('Phê duyệt mở shop');
    fireEvent.click(approveBtn);

    expect(await screen.findByText('Xác nhận phê duyệt gian hàng?')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận duyệt/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(storeApi.adminApproveStoreRegistration).toHaveBeenCalledWith('reg-1');
    });
  });

  it('opens reject modal, enters reason, and rejects application', async () => {
    storeApi.adminRejectStoreRegistration.mockResolvedValueOnce({
      id: 'reg-1',
      status: 'REJECTED',
      message: 'Rejected',
    });

    render(<AdminStoreApprovalsPage />);

    const rejectBtn = await screen.findByTitle('Từ chối hồ sơ');
    fireEvent.click(rejectBtn);

    expect(await screen.findByText('Từ chối hồ sơ mở gian hàng')).toBeInTheDocument();

    const reasonInput = screen.getByPlaceholderText(/Số CCCD không rõ nét/i);
    fireEvent.change(reasonInput, { target: { value: 'CCCD quá mờ' } });

    const confirmRejectBtn = screen.getByRole('button', { name: /Xác nhận từ chối/i });
    fireEvent.click(confirmRejectBtn);

    await waitFor(() => {
      expect(storeApi.adminRejectStoreRegistration).toHaveBeenCalledWith('reg-1', 'CCCD quá mờ');
    });
  });
});

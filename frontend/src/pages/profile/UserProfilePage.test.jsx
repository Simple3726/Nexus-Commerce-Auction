import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UserProfilePage } from './UserProfilePage';

const { testUserProfile } = vi.hoisted(() => ({
  testUserProfile: {
    id: 'usr-01',
    fullName: 'Nguyễn Minh Quân',
    alias: 'Nguyễn Minh Quân',
    email: 'minhquan@nexus.vn',
    phone: '0987654321',
    dob: '1992-08-15',
    gender: 'Male',
    residences: 'Quận Hoàn Kiếm, Hà Nội',
    bio: 'Nhà sưu tầm đồng hồ cơ khí và tác phẩm nghệ thuật đương đại.',
    idCardNumber: '001092******',
    isKycVerified: true,
    isOnline: true,
    joinedDate: '03/2024',
    role: 'BUYER',
    tierBadge: 'Nhà sưu tầm đã xác thực',
    tier: 'Thành viên Hạng Kim Cương',
    vaultKeyStatus: 'Đã xác thực khóa bảo mật',
    is2faEnabled: true,
    reputation: {
      trustScore: 98,
      maxScore: 100,
      tierName: 'Hạng Kim Cương',
      totalTransactions: 42,
      successRate: 100,
      disputesCount: 0,
      auctionsWon: 15,
      auditLedger: [
        {
          id: 'rep-1',
          type: 'positive',
          action: 'Hoàn tất tất toán ký quỹ đúng hạn',
          date: '15/10/2026',
          description: 'Xác nhận bàn giao vật phẩm đấu giá Lô #4092 không phát sinh tranh chấp.',
          pointsChange: '+2',
          resultingScore: 98,
        },
      ],
    },
    activeSessions: [
      {
        id: 'sess-1',
        device: 'MacBook Pro M3',
        browser: 'Chrome 130 trên macOS',
        ipAddress: '113.190.23.45',
        lastActive: 'Đang hoạt động',
        isCurrent: true,
      },
    ],
    addresses: [
      {
        id: 'addr-1',
        label: 'Biệt thự Tây Hồ (Hà Nội)',
        recipientName: 'Nguyễn Minh Quân',
        phone: '0987654321',
        addressLine: '88 Xuân Diệu',
        ward: 'Phường Quảng An',
        city: 'Thành phố Hà Nội',
        country: 'Việt Nam',
        isDefault: true,
      },
    ],
  },
}));

vi.mock('../../api/user', () => ({
  DEFAULT_USER_AVATAR:
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
  getDefaultAvatar: (name = 'User') => `data:image/svg+xml;utf8,<svg>${name}</svg>`,
  isLegacyDefaultAvatar: (url) => typeof url === 'string' && url.includes('photo-1507003211169-0a1dd7228f2d'),
  getValidAvatar: (avatar, name = 'User') => {
    if (avatar && typeof avatar === 'string' && !avatar.includes('photo-1507003211169-0a1dd7228f2d')) return avatar;
    return `data:image/svg+xml;utf8,<svg>${name}</svg>`;
  },
  isPickupAddress: (addr) => {
    if (!addr) return false;
    if (addr.addressType === 'PICKUP') return true;
    const label = String(addr.label || addr.tag || '').toLowerCase();
    return (
      label.includes('kho') ||
      label.includes('lấy hàng') ||
      label.includes('lay hang') ||
      label.includes('pickup') ||
      label.includes('warehouse')
    );
  },
  getUserProfile: vi.fn().mockResolvedValue({
    success: true,
    data: testUserProfile,
  }),
  updateUserProfile: vi.fn().mockResolvedValue({
    success: true,
    data: testUserProfile,
  }),
  changePassword: vi.fn().mockResolvedValue({ success: true }),
  revokeSession: vi.fn().mockResolvedValue({ success: true }),
  addAddress: vi.fn().mockResolvedValue({ success: true }),
  updateAddress: vi.fn().mockResolvedValue({ success: true }),
  deleteAddress: vi.fn().mockResolvedValue({ success: true }),
  setDefaultAddress: vi.fn().mockResolvedValue({ success: true }),
  persistAddressesToLocalProfile: vi.fn(),
  getStoredAuthUser: vi.fn().mockReturnValue(null),
}));

vi.mock('../../api/orders', () => ({
  ORDER_STATUS_LABELS_VI: {
    PAID: 'Đã thanh toán',
    DELIVERED: 'Đã giao hàng',
  },
  fetchOrders: vi.fn().mockResolvedValue([]),
}));

describe('UserProfilePage', () => {
  it('renders collector profile and trust score in Vietnamese', async () => {
    render(<UserProfilePage />);

    await waitFor(() => {
      expect(screen.getAllByText('Nguyễn Minh Quân').length).toBeGreaterThan(0);
    });

    expect(screen.getByText('98')).toBeInTheDocument();
    expect(screen.getByText('Hạng Kim Cương')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ ký quỹ không vi phạm')).toBeInTheDocument();
  }, 15000);

  it('switches between profile tabs seamlessly in Vietnamese', async () => {
    render(<UserProfilePage />);

    await waitFor(() => {
      expect(screen.getAllByText('Nguyễn Minh Quân').length).toBeGreaterThan(0);
    });

    // Tab 1: Thông tin cá nhân
    expect(screen.getByText('Thông tin định danh & Hồ sơ pháp lý')).toBeInTheDocument();

    // Tab 2: Bảo mật & Phiên đăng nhập
    const securityTabBtn = screen.getByRole('button', { name: /Bảo mật & Phiên đăng nhập/i });
    fireEvent.click(securityTabBtn);
    expect(await screen.findByText('Xác thực & Mật khẩu')).toBeInTheDocument();
    expect(screen.getByText('Xác thực hai lớp (2FA)')).toBeInTheDocument();

    // Tab 3: Lịch sử uy tín
    const repTabBtn = screen.getByRole('button', { name: /Lịch sử uy tín/i });
    fireEvent.click(repTabBtn);
    expect(await screen.findByText('Hồ sơ uy tín & Sổ cái đồng thuận')).toBeInTheDocument();
    expect(screen.getByText('Nhật ký kiểm toán & Lịch sử tuân thủ')).toBeInTheDocument();

    // Tab 4: Sổ địa chỉ
    const addrTabBtn = screen.getByRole('button', { name: /Sổ địa chỉ/i });
    fireEvent.click(addrTabBtn);
    expect(await screen.findByText('Địa chỉ giao hàng đã lưu')).toBeInTheDocument();
    expect(screen.getByText('Biệt thự Tây Hồ (Hà Nội)')).toBeInTheDocument();

    // Tab 5: Đơn hàng của tôi
    const ordersTabBtn = screen.getByRole('button', { name: /Đơn hàng của tôi/i });
    fireEvent.click(ordersTabBtn);
    expect(
      screen.getByPlaceholderText('Tìm kiếm theo mã đơn, mã lô hoặc tên sản phẩm...')
    ).toBeInTheDocument();
    expect(screen.getByText('Trạng thái:')).toBeInTheDocument();
    expect(screen.getByText('Thời gian:')).toBeInTheDocument();
    expect(screen.getByText('Sắp xếp:')).toBeInTheDocument();

    // Ensure hardcoded Scope and Timeframe chips are absent by default
    expect(screen.queryByText(/Scope:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Auctions & Store Purchases/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Bộ lọc đang áp dụng:')).not.toBeInTheDocument();
  }, 15000);

  it('displays seller hub callout instead of register callout when user has an active store', async () => {
    const { getUserProfile } = await import('../../api/user');
    vi.mocked(getUserProfile).mockResolvedValueOnce({
      success: true,
      data: {
        ...testUserProfile,
        storeName: 'Âm thanh Sài Gòn Vintage',
        role: 'SELLER',
      },
    });

    render(<UserProfilePage />);

    await waitFor(() => {
      expect(screen.getAllByText(/Gian hàng: Âm thanh Sài Gòn Vintage/i).length).toBeGreaterThanOrEqual(2);
    });

    expect(screen.getByText('Vào Kênh Người Bán')).toBeInTheDocument();
    expect(screen.queryByText('Đăng ký mở shop ngay')).not.toBeInTheDocument();
  });
});

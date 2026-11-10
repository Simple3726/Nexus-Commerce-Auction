import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SellerStorePage } from './SellerStorePage';

describe('SellerStorePage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('renders store header banner with 8 metrics, avatar, and actions (Image 1)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    // Store Name & Badge
    expect(screen.getAllByText('DoDo Gear').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Yêu Thích').length).toBeGreaterThan(0);
    expect(screen.getByText(/Online 1 phút trước/i)).toBeInTheDocument();

    // 8 Metrics
    expect(screen.getByText(/Sản Phẩm:/i)).toBeInTheDocument();
    expect(screen.getByText(/Đang Theo:/i)).toBeInTheDocument();
    expect(screen.getByText(/Tỉ Lệ Phản Hồi Chat:/i)).toBeInTheDocument();
    expect(screen.getByText(/Địa Chỉ:/i)).toBeInTheDocument();
    expect(screen.getByText(/Người Theo Dõi:/i)).toBeInTheDocument();
    expect(screen.getByText(/Đánh Giá:/i)).toBeInTheDocument();
    expect(screen.getByText(/Tham Gia:/i)).toBeInTheDocument();
    expect(screen.getByText(/Công Ty\/HKD:/i)).toBeInTheDocument();

    // Metric Values
    expect(screen.getByText('46,5k')).toBeInTheDocument();
    expect(screen.getByText(/5 Năm Trước/i)).toBeInTheDocument();
  });

  it('handles follow and chat interactions on StoreHeaderCard', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    const followBtn = screen.getByRole('button', { name: /Theo Dõi/i });
    expect(followBtn).toBeInTheDocument();

    // Click Theo Dõi
    fireEvent.click(followBtn);
    expect(screen.getByRole('button', { name: /Đang Theo Dõi/i })).toBeInTheDocument();
    expect(screen.getByText('46,6k')).toBeInTheDocument();

    // Click Chat
    const chatBtn = screen.getByRole('button', { name: /Chat/i });
    fireEvent.click(chatBtn);
    expect(screen.getByText(/Đang kết nối trò chuyện với DoDo Gear/i)).toBeInTheDocument();
  });

  it('renders Store Vouchers section with quota badges and Save actions (Image 1)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    expect(screen.getByText('VOUCHER')).toBeInTheDocument();
    expect(screen.getByText('x10')).toBeInTheDocument();
    expect(screen.getByText('x3')).toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', { name: /^Lưu$/i });
    expect(saveButtons.length).toBeGreaterThan(0);

    // Click Save on first voucher
    fireEvent.click(saveButtons[0]);
    expect(screen.getAllByRole('button', { name: /Đã Lưu/i }).length).toBeGreaterThan(0);
    expect(screen.getByText(/Đã lưu mã voucher/i)).toBeInTheDocument();
  });

  it('renders Best Sellers "GỢI Ý CHO BẠN" with top sales products and "Xem Tất Cả >" (Image 2)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    expect(screen.getByText('GỢI Ý CHO BẠN')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem Tất Cả/i })).toBeInTheDocument();
    expect(screen.getByText(/Switch MMD Princess/i)).toBeInTheDocument();
    expect(screen.getByText(/Switch Outemu Silent/i)).toBeInTheDocument();
    expect(screen.getByText('700k+ đã bán')).toBeInTheDocument();
  });

  it('renders New Arrivals "HÀNG MỚI VỀ" section (Image 3)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    expect(screen.getByText('HÀNG MỚI VỀ')).toBeInTheDocument();
    expect(screen.getByText(/Switch TTC Silent Bluish White/i)).toBeInTheDocument();
    expect(screen.getByText(/Switch TTC Frozen Silent V2/i)).toBeInTheDocument();
    expect(screen.getAllByText('Hàng mới về').length).toBeGreaterThan(0);
  });

  it('renders Out of Stock "HẾT HÀNG" with "Bán hết" circular overlay (Image 5)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    expect(screen.getByText('HẾT HÀNG')).toBeInTheDocument();
    expect(screen.getByText(/MonsGeek MG75/i)).toBeInTheDocument();
    expect(screen.getByText(/GMK67 LED RGB/i)).toBeInTheDocument();

    // All out of stock cards have "Bán hết" overlay
    const soldOutOverlays = screen.getAllByText('Bán hết');
    expect(soldOutOverlays.length).toBeGreaterThan(0);
  });

  it('switches to "TẤT CẢ SẢN PHẨM" view with category hierarchy and sorting toolbar (Image 4)', () => {
    render(<SellerStorePage sellerId="seller-dodo-gear-001" />);

    // Click on "TẤT CẢ SẢN PHẨM" tab
    const allProductsTab = screen.getByRole('button', { name: /TẤT CẢ SẢN PHẨM/i });
    fireEvent.click(allProductsTab);

    // Sidebar: Danh Mục
    expect(screen.getByText('Danh Mục')).toBeInTheDocument();
    expect(screen.getAllByText('Sản Phẩm').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kit Bàn Phím').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Keycap').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mod and Lube').length).toBeGreaterThan(0);

    // Toolbar: Sắp xếp theo
    expect(screen.getByText('Sắp xếp theo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phổ Biến' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mới Nhất' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bán Chạy' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Sắp xếp theo giá/i)).toBeInTheDocument();

    // Click on a category in sidebar (e.g. Kit Bàn Phím)
    const kitCatButtons = screen.getAllByRole('button', { name: /Kit Bàn Phím/i });
    fireEvent.click(kitCatButtons[kitCatButtons.length - 1]);

    // Grid should show kit products
    expect(screen.getByText(/MonsGeek MG75/i)).toBeInTheDocument();
  });
});

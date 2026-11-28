import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivateSalesPage } from './PrivateSalesPage';
import * as catalogApi from '../../api/catalog';

describe('PrivateSalesPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();

    vi.spyOn(catalogApi, 'getProducts').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'prv-1',
            name: 'Thao Dien Riverside Luxury Villa Compound',
            display_price: 85000000000,
            currency: 'VND',
            category: { name: 'Bất động sản hạng sang' },
            description: 'Đã kiểm định pháp lý độc lập',
            long_description: 'Biệt thự ven sông diện tích lớn với bến du thuyền riêng.',
            warehouse: 'Quận 2, TP. Hồ Chí Minh',
          },
          {
            id: 'prv-2',
            name: 'Patek Philippe Grand Complications 5270P Perpetual Chrono',
            display_price: 5200000000,
            currency: 'VND',
            category: { name: 'Đồng hồ chế tác cao cấp' },
            description: 'Nguyên hộp sổ thẻ chính hãng',
            long_description: 'Vỏ bạch kim 950 đính kim cương nguyên bản.',
            warehouse: 'Geneva Vault',
          },
        ],
      },
    });
  });

  it('renders the luxury VIP hero banner with discretion guarantees', () => {
    render(<PrivateSalesPage />);

    expect(
      screen.getByText(/GIAO DỊCH KÍN NEXUS • BẢO MẬT TUYỆT ĐỐI/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Kiệt Tác Ngoài Thị Trường/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('Bảo mật danh tính')).toBeInTheDocument();
    expect(screen.getByText('Ký quỹ đa chữ ký')).toBeInTheDocument();
    expect(screen.getByText('Đồng kiểm tại kho')).toBeInTheDocument();
  });

  it('renders curated private treaty trophy assets', async () => {
    render(<PrivateSalesPage />);

    expect(screen.getByText('Tài Sản Quý Hiếm Thuộc Giao Dịch Kín')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Thao Dien Riverside Luxury Villa Compound')).toBeInTheDocument();
      expect(
        screen.getByText('Patek Philippe Grand Complications 5270P Perpetual Chrono')
      ).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /Liên hệ bảo mật/i }).length).toBe(2);
    });
  });

  it('opens general concierge modal when clicking header inquiry button', () => {
    render(<PrivateSalesPage />);

    const generalBtn = screen.getByRole('button', {
      name: /Liên hệ Chuyên viên Tư vấn Riêng/i,
    });
    fireEvent.click(generalBtn);

    expect(screen.getByText('Dịch Vụ Tư Vấn Khách Hàng Cao Cấp NEXUS')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByText(/YÊU CẦU TƯ VẤN GIAO DỊCH KÍN/i)).toBeInTheDocument();
  });

  it('opens lot-specific concierge modal with pre-filled target lot details', async () => {
    render(<PrivateSalesPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Liên hệ bảo mật/i }).length).toBe(2);
    });

    const inquireButtons = screen.getAllByRole('button', { name: /Liên hệ bảo mật/i });
    fireEvent.click(inquireButtons[0]);

    expect(screen.getByText('Dịch Vụ Tư Vấn Khách Hàng Cao Cấp NEXUS')).toBeInTheDocument();
    expect(screen.getByText('Vật phẩm quan tâm')).toBeInTheDocument();
    expect(
      screen.getAllByText('Thao Dien Riverside Luxury Villa Compound').length
    ).toBeGreaterThanOrEqual(2);
  });

  it('allows filling confidential form and renders submission confirmation with reference ID', async () => {
    render(<PrivateSalesPage />);

    const generalBtn = screen.getByRole('button', {
      name: /Liên hệ Chuyên viên Tư vấn Riêng/i,
    });
    fireEvent.click(generalBtn);

    const nameInput = screen.getByPlaceholderText('Ví dụ: Nguyễn Văn A');
    const emailInput = screen.getByPlaceholderText('client@familyoffice.com');
    const phoneInput = screen.getByPlaceholderText('090 123 4567');

    fireEvent.change(nameInput, { target: { value: 'Nguyễn Hoàng Nam' } });
    fireEvent.change(emailInput, { target: { value: 'nam.nguyen@familyoffice.vn' } });
    fireEvent.change(phoneInput, { target: { value: '0909888999' } });

    const submitBtn = screen.getByRole('button', {
      name: /Gửi yêu cầu bảo mật/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(
      () => {
        expect(screen.getByText('Yêu Cầu Giao Dịch Đã Được Ghi Nhận')).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    expect(screen.getByText(/PRV-INQ-/)).toBeInTheDocument();
  });

  it('requests PRIVATE_SALES domain filter (never unfiltered limit=6) and falls back only to Real Estate assets', async () => {
    const getProductsSpy = vi
      .spyOn(catalogApi, 'getProducts')
      .mockResolvedValueOnce({ success: true, data: { items: [] } })
      .mockResolvedValueOnce({
        success: true,
        data: {
          items: [
            {
              id: 're-1',
              name: 'Penthouse Thủ Thiêm River View',
              display_price: 42000000000,
              currency: 'VND',
              category: { name: 'Penthouse & Duplex' },
              description: 'Sổ hồng riêng',
            },
            {
              id: 're-2',
              name: 'Biệt thự ven sông Thảo Điền',
              display_price: 85000000000,
              currency: 'VND',
              category: { name: 'Biệt thự ven sông' },
              description: 'Pháp lý hoàn chỉnh',
            },
          ],
        },
      });

    render(<PrivateSalesPage />);

    await waitFor(() => {
      expect(screen.getByText('Penthouse Thủ Thiêm River View')).toBeInTheDocument();
      expect(screen.getByText('Biệt thự ven sông Thảo Điền')).toBeInTheDocument();
    });

    expect(getProductsSpy).toHaveBeenNthCalledWith(1, {
      domainType: 'PRIVATE_SALES',
      limit: 3,
    });
    expect(getProductsSpy).toHaveBeenNthCalledWith(2, {
      categoryId: '70000000-0000-0000-0000-000000000001',
      limit: 3,
    });
    expect(getProductsSpy).not.toHaveBeenCalledWith({ limit: 6 });
  });
});

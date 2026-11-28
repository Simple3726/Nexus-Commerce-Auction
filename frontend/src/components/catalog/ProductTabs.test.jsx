import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductTabs } from './ProductTabs';

describe('ProductTabs Component', () => {
  const sampleProduct = {
    id: '18f6fc85-5060-4e71-bfec-7754443e1922',
    name: 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm',
    condition: 'NEW',
    category: { name: 'Bàn phím cơ & Phụ kiện Store' },
    address: 'Quận 1, TP. Hồ Chí Minh',
    sku: 'NX-30000001',
    currency: 'VND',
    review_count: 0,
  };

  it('renders specs without Mã SKU, Hình thức niêm yết, Đơn vị tiền tệ, or Giao hàng & Vận chuyển, and shows Địa chỉ sản phẩm', () => {
    render(<ProductTabs product={sampleProduct} />);

    expect(screen.getByText('Tình trạng')).toBeInTheDocument();
    expect(screen.getByText('Mới 100%')).toBeInTheDocument();
    expect(screen.getByText('Danh mục')).toBeInTheDocument();
    expect(screen.getByText('Bàn phím cơ & Phụ kiện Store')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Quận 1, TP. Hồ Chí Minh')).toBeInTheDocument();
    expect(screen.getByText('Cam kết nguồn gốc')).toBeInTheDocument();

    expect(screen.queryByText('Mã SKU')).not.toBeInTheDocument();
    expect(screen.queryByText('Hình thức niêm yết')).not.toBeInTheDocument();
    expect(screen.queryByText('Mua ngay (Giá cố định)')).not.toBeInTheDocument();
    expect(screen.queryByText('Đơn vị tiền tệ')).not.toBeInTheDocument();
    expect(screen.queryByText('Giao hàng & Vận chuyển')).not.toBeInTheDocument();
    expect(screen.queryByText('Giao hàng bảo hiểm hỏa tốc (24-48h)')).not.toBeInTheDocument();
  });

  it('keeps consistent tab button dimensions and border styling when switching tabs', () => {
    render(<ProductTabs product={sampleProduct} />);

    const specsTab = screen.getByRole('button', { name: 'Thông số kỹ thuật' });
    const descTab = screen.getByRole('button', { name: 'Mô tả & Chi tiết' });
    const reviewsTab = screen.getByRole('button', { name: /Đánh giá từ người mua/i });

    [specsTab, descTab, reviewsTab].forEach((tab) => {
      expect(tab.className).toContain('h-11');
      expect(tab.className).toContain('font-semibold');
      expect(tab.className).toContain('border-b-2');
      expect(tab.className).toContain('-mb-px');
    });

    expect(specsTab.className).toContain('border-[#E46E2E]');
    expect(descTab.className).toContain('border-transparent');

    fireEvent.click(descTab);

    expect(specsTab.className).toContain('border-transparent');
    expect(descTab.className).toContain('border-[#E46E2E]');
    expect(descTab.className).toContain('h-11');
    expect(descTab.className).toContain('font-semibold');
  });

  it('renders rich HTML product description cleanly without raw tags or unsafe scripts', () => {
    render(
      <ProductTabs
        product={{
          ...sampleProduct,
          description:
            'AULA HERO75HE<div><br></div><div><b>84 phím</b> Rapid Trigger</div><script>alert(1)</script>',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mô tả & Chi tiết' }));

    const htmlContainer = screen.getByTestId('product-description-html');
    expect(htmlContainer).toHaveTextContent('AULA HERO75HE');
    expect(htmlContainer).toHaveTextContent('84 phím Rapid Trigger');
    expect(htmlContainer.innerHTML).not.toContain('&lt;div&gt;');
    expect(htmlContainer.innerHTML).not.toContain('<script');
  });
});


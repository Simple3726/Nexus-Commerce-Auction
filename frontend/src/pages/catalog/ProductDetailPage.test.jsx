import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ProductDetailPage, ProductDetailContent } from './ProductDetailPage'

describe('ProductDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('renders standard product detail page for normal catalog items', () => {
    render(<ProductDetailPage productId="7f000001-926d-1bf9-8192-6da5e82b0001" />)

    expect(
      screen.getAllByText('Vintage Chrono Mechanical Watch 1970s').length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('Haute Horology & Timepieces').length
    ).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Dial & Bezel Finish/i)).toBeInTheDocument()
  })

  it('renders specialized Real Estate (Nhà Tốt / Chợ Tốt) detail view when viewing property item', async () => {
    render(<ProductDetailPage productId="prod_real_estate_01" />)

    // Header and property title
    expect(
      (await screen.findAllByText(/Penthouse Duplex Landmark 81 Panoramic 360° River View/i)).length
    ).toBeGreaterThanOrEqual(1)

    // Chợ Tốt badges & specs
    expect(screen.getByText('Verified Legal Listing')).toBeInTheDocument()
    expect(screen.getByText('Property Specifications')).toBeInTheDocument()
    expect(screen.getByText('185 m²')).toBeInTheDocument()
    expect(screen.getAllByText('67.5M VND/m²').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('3 Bedrooms')).toBeInTheDocument()
    expect(screen.getByText('3 Bathrooms')).toBeInTheDocument()
    expect(screen.getByText('Southeast')).toBeInTheDocument()
    expect(screen.getByText('Individual Pink Book (Completed)')).toBeInTheDocument()

    // Broker card & Action buttons
    expect(screen.getByText('Nguyen Hoang Nam')).toBeInTheDocument()
    expect(screen.getByText(/Show phone 0909 888 \*\*\*/i)).toBeInTheDocument()
    expect(screen.getByText('Chat with Seller')).toBeInTheDocument()
    expect(screen.getByText('Schedule a Viewing')).toBeInTheDocument()

    // Test phone reveal toggle
    const phoneBtn = screen.getByText(/Show phone 0909 888 \*\*\*/i)
    fireEvent.click(phoneBtn)
    expect(screen.getByText('0909 888 777')).toBeInTheDocument()

    // Test open appointment modal
    const scheduleBtn = screen.getByText('Schedule a Viewing')
    fireEvent.click(scheduleBtn)
    expect(screen.getByText('Confirm Schedule')).toBeInTheDocument()
  })

  it('renders specialized Jobs (Việc Làm Tốt / Chợ Tốt) detail view when viewing recruitment item', async () => {
    render(<ProductDetailPage productId="prod_job_01" />)

    // Job title and company name
    expect(
      (await screen.findAllByText('Senior Frontend Engineer (React/TypeScript & Next.js)')).length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('NEXUS ENTERPRISE GROUP JSC').length
    ).toBeGreaterThanOrEqual(1)

    // Salary Banner (Chợ Tốt signature)
    expect(
      screen.getByText('25,000,000 - 40,000,000 VND / month')
    ).toBeInTheDocument()

    // 3 Summary Pills
    expect(screen.getByText('Salary Period')).toBeInTheDocument()
    expect(screen.getByText('Minimum Education')).toBeInTheDocument()
    expect(screen.getByText('Experience')).toBeInTheDocument()
    expect(screen.getByText('3 - 5 years experience')).toBeInTheDocument()

    // Actions: "APPLY NOW" & "Show phone"
    const applyBtns = screen.getAllByText('APPLY NOW')
    expect(applyBtns.length).toBeGreaterThan(0)
    expect(screen.getByText(/Show phone 0988 776 \*\*\*/i)).toBeInTheDocument()

    // Test opening Apply Modal
    fireEvent.click(applyBtns[0])
    expect(screen.getByText('Submit Job Application')).toBeInTheDocument()
    expect(screen.getByText('Confirm Application')).toBeInTheDocument()
  })

  it('renders tailored Job description and pure NEXUS warning banner for Real Estate Consultant job', async () => {
    render(<ProductDetailPage productId="prod_job_02" />)

    // Job title & Company
    expect(
      (await screen.findAllByText(/Senior Real Estate Investment Consultant/i)).length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('NEXUS REAL ESTATE CORP').length
    ).toBeGreaterThanOrEqual(1)

    // Salary range
    expect(
      screen.getByText('15,000,000 - 50,000,000 VND / month')
    ).toBeInTheDocument()

    // Real estate consultant specific JD (Not Frontend!)
    expect(
      screen.getByText(/Identify, expand, and cultivate prospective client networks/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Provide in-depth real estate market consultations/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Excellent communication, negotiation, and persuasion skills/i)
    ).toBeInTheDocument()

    // Frontend keywords should NOT be in this job
    expect(screen.queryByText(/React, TypeScript, Next\.js/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Macbook Pro M3 Max/i)).not.toBeInTheDocument()

    // Warning banner should say NEXUS only (no Chợ Tốt)
    expect(
      screen.getByText('NEXUS Job Safety Advisory')
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Cảnh báo an toàn/i)
    ).not.toBeInTheDocument()
  })

  it('renders dynamic variant selection for multi-variant product and updates active image', () => {
    const multiVariantProduct = {
      id: 'prod-variants-detail',
      name: 'Sony WH-1000XM5 Premium Headphones',
      display_price: 8000000,
      currency: 'VND',
      thumbnail: 'https://example.com/silver.jpg',
      sku: 'SONY-XM5',
      category: { id: 'cat-audio', name: 'High-End Audio' },
      images: [
        { url: 'https://example.com/silver.jpg', alt: 'Sony WH-1000XM5 Studio View' },
      ],
      variants: [
        {
          id: 'var-xm5-silver',
          sku: 'SONY-XM5-SLV',
          variantName: 'Silver Edition',
          price: 8000000,
          status: 'ACTIVE',
          attributes: [{ name: 'Màu sắc', value: 'Bạc Ánh Kim' }],
          images: ['https://example.com/silver.jpg'],
        },
        {
          id: 'var-xm5-black',
          sku: 'SONY-XM5-BLK',
          variantName: 'Black Edition',
          price: 8500000,
          status: 'ACTIVE',
          attributes: [{ name: 'Màu sắc', value: 'Đen Nhám' }],
          images: ['https://example.com/black.jpg'],
        },
      ],
    }

    render(<ProductDetailContent product={multiVariantProduct} />)

    expect(screen.getAllByText('Sony WH-1000XM5 Premium Headphones').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('button', { name: 'Bạc Ánh Kim' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đen Nhám' })).toBeInTheDocument()

    // Select Black Edition
    fireEvent.click(screen.getByRole('button', { name: 'Đen Nhám' }))

    // Price updates to 8,500,000 đ
    expect(screen.getAllByText(/8[.,]500[.,]000/i).length).toBeGreaterThanOrEqual(1)

    // Hero image switches to black variant
    const heroImages = screen.getAllByRole('img', { name: /Sony WH-1000XM5 Studio View/i })
    expect(heroImages[0]).toHaveAttribute('src', 'https://example.com/black.jpg')
  })

  it('renders ProductStoreBanner with seller name and official badges above ProductTabs', async () => {
    const productWithSeller = {
      id: 'prod-candle-test',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      display_price: 250000,
      seller_name: "Kiehl's",
      category: { name: 'Store Category' },
      specs: [{ label: 'Condition', value: 'Brand New' }],
    }

    render(<ProductDetailContent product={productWithSeller} />)

    // Store banner with seller name (lazy-loaded)
    expect(await screen.findByText("Kiehl's")).toBeInTheDocument()
    expect(screen.queryByText('LazMall')).not.toBeInTheDocument()
    expect(screen.queryByText(/Gian hàng chính hãng/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Chat ngay với Kiehl/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Xem shop Kiehl/i })).toBeInTheDocument()

    // Followed by Specifications tab (Image 2) and Related Products section
    expect((await screen.findAllByText(/Thông số kỹ thuật|Specifications/i)).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Thông số kỹ thuật: Nến Thơm Organic Tinh Dầu Bưởi|Nến Thơm Organic Tinh Dầu Bưởi Specifications/i)).toBeInTheDocument()
    expect(await screen.findByText('Sản phẩm liên quan')).toBeInTheDocument()
  })
  it('renders dedicated Seller Console UI/UX when user is in Seller mode and only switches to Buyer UI via avatar menu', async () => {
    window.localStorage.setItem(
      'nexus_user',
      JSON.stringify({
        id: 'seller-01',
        name: 'Khánh Vân',
        email: 'sellermaivankhanh2005@gmail.com',
        role: 'SELLER',
        storeName: 'Seller Partner',
      })
    )

    const sampleProduct = {
      id: 'prod-keychron',
      name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
      sku: 'KC-Q1P-BLK',
      display_price: 4500000,
      original_price: 5200000,
      status: 'ACTIVE',
      condition: 'NEW',
      category: { name: 'Thiết bị Điện tử & Công nghệ' },
      variants: [
        {
          id: 'v1',
          sku: 'KC-Q1P-BLK',
          variantName: 'Bản Carbon Black - Red Switch',
          price: 4500000,
          initialStock: 10,
          status: 'ACTIVE',
        },
      ],
    }

    render(<ProductDetailContent product={sampleProduct} />)

    // Renders Seller Console Header & Seller Product Detail layout
    expect(await screen.findByText(/Trung tâm Đối tác|Partner Console/i)).toBeInTheDocument()
    expect(screen.getByText(/Chế độ xem Người bán|Seller View Mode/i)).toBeInTheDocument()
    expect(screen.getByText(/Bảng phân loại & Giá sản phẩm|Product Variants & Pricing Matrix/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Chỉnh sửa sản phẩm|Edit Product/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Quay lại danh sách sản phẩm|Back to Products/i })).toBeInTheDocument()

    // Does NOT render Buyer shipping or Buyer store banner
    expect(screen.queryByText('Thông tin vận chuyển')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thêm vào giỏ hàng|Add to Cart/i })).not.toBeInTheDocument()
  })
})

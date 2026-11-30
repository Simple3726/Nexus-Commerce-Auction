import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SellerProductDetailView } from './SellerProductDetailView'

vi.mock('../../layout/SellerHeader', () => ({
  default: () => <div data-testid="seller-header" />,
}))

vi.mock('../../layout/SellerFooter', () => ({
  default: () => <div data-testid="seller-footer" />,
}))

vi.mock('../../catalog/ProductBuyerReviews', () => ({
  ProductBuyerReviews: () => <div data-testid="product-buyer-reviews" />,
}))

vi.mock('../../../api/seller/products', () => ({
  getFulfillmentInventory: vi.fn().mockResolvedValue(null),
  getStoredSellerProducts: vi.fn().mockReturnValue([]),
  getProductPricingCache: vi.fn().mockReturnValue(null),
  getVariantAttributesCache: vi.fn().mockReturnValue({}),
  extractVariantImagesFromProductImages: vi.fn().mockReturnValue({
    stockMap: {},
    variantAttrsMap: {},
    pricingMeta: {},
  }),
}))

describe('SellerProductDetailView description rendering', () => {
  const baseProduct = {
    id: '1e25b353-4cd9-4eb1-b714-3fa3f39f8e05',
    name: 'Bàn phím cơ AULA HERO75HE',
    sku: 'AULA-HERO75HE-BLACK',
    status: 'ACTIVE',
    condition: 'NEW',
    category: 'Bàn phím cơ & Phụ kiện',
    displayPrice: 1234000,
    stock: 20,
    variants: [],
    images: [],
  }

  it('renders rich HTML description cleanly without raw div/br tags or scripts', () => {
    render(
      <SellerProductDetailView
        product={{
          ...baseProduct,
          description:
            'Bàn Phím cơ<div>AULA</div><div><br></div><div><b>84 phím</b><br>Rapid Trigger</div><script>alert(1)</script>',
        }}
      />
    )

    const htmlContainer = screen.getByTestId('seller-product-description-html')
    expect(htmlContainer).toHaveTextContent('Bàn Phím cơ')
    expect(htmlContainer).toHaveTextContent('AULA')
    expect(htmlContainer).toHaveTextContent('84 phímRapid Trigger')
    expect(htmlContainer.innerHTML).not.toContain('&lt;div&gt;')
    expect(htmlContainer.innerHTML).not.toContain('&lt;br&gt;')
    expect(htmlContainer.innerHTML).not.toContain('<script')
  })

  it('falls back to default description when HTML only contains empty br/div tags', () => {
    render(
      <SellerProductDetailView
        product={{
          ...baseProduct,
          description: '<div><br></div>',
        }}
      />
    )

    expect(screen.queryByTestId('seller-product-description-html')).not.toBeInTheDocument()
    expect(screen.getByText(/Chỉnh sửa sản phẩm/i, { selector: 'div' })).toBeInTheDocument()
    expect(screen.queryByText(/<br>/i)).not.toBeInTheDocument()
  })

  it('renders plain text description as text when no HTML tags are present', () => {
    render(
      <SellerProductDetailView
        product={{
          ...baseProduct,
          description: 'Bàn phím cơ AULA\nHỗ trợ Rapid Trigger',
        }}
      />
    )

    expect(screen.queryByTestId('seller-product-description-html')).not.toBeInTheDocument()
    expect(screen.getByText(/Hỗ trợ Rapid Trigger/)).toBeInTheDocument()
  })
})

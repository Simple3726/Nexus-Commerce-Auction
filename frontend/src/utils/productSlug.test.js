import { describe, it, expect } from 'vitest';
import {
  toSlug,
  toProductPath,
  toSellerEditProductPath,
  toCategorySlug,
  toCategoryPath,
  extractProductId,
  resolveCategoryFilter,
  toAuctionPath,
  saveAuctionSlugMapping,
  getAuctionSlugMapping,
} from './productSlug';

describe('productSlug utilities', () => {
  describe('toSlug', () => {
    it('converts Vietnamese text with diacritics to clean SEO slug', () => {
      const name = 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm';
      expect(toSlug(name)).toBe('ban-phim-co-keychron-q1-pro-wireless-cnc-nhom');
    });

    it('handles special characters and multiple spaces', () => {
      const name = 'Đồng hồ Rolex Submariner (Date) 41mm - Thép 904L & Vàng 18k!';
      expect(toSlug(name)).toBe('dong-ho-rolex-submariner-date-41mm-thep-904l-vang-18k');
    });

    it('returns empty string on empty input', () => {
      expect(toSlug('')).toBe('');
      expect(toSlug(null)).toBe('');
    });
  });

  describe('toProductPath', () => {
    it('generates clean pure SEO path with product name only (no trailing uuid)', () => {
      const name = 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm';
      const id = '30000001-0000-4000-8000-000000000001';
      expect(toProductPath(name, id)).toBe(
        '/products/ban-phim-co-keychron-q1-pro-wireless-cnc-nhom'
      );
    });

    it('supports object argument { name, id } and caches slug to id mapping', () => {
      const product = {
        id: '30000001-0000-4000-8000-000000000001',
        name: 'Chuột không dây Logitech G Pro X Superlight 2',
      };
      expect(toProductPath(product)).toBe(
        '/products/chuot-khong-day-logitech-g-pro-x-superlight-2'
      );
      expect(extractProductId('chuot-khong-day-logitech-g-pro-x-superlight-2')).toBe(
        '30000001-0000-4000-8000-000000000001'
      );
    });

    it('falls back to /products/:id when name is not provided', () => {
      expect(toProductPath(null, 'prod-123')).toBe('/products/prod-123');
    });
  });

  describe('toSellerEditProductPath', () => {
    it('generates clean SEO seller edit path with product name only (no UUID)', () => {
      const name = 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm';
      const id = '30000001-0000-4000-8000-000000000001';
      expect(toSellerEditProductPath(name, id)).toBe(
        '/seller/product/edit/ban-phim-co-keychron-q1-pro-wireless-cnc-nhom'
      );
      expect(extractProductId('ban-phim-co-keychron-q1-pro-wireless-cnc-nhom')).toBe(id);
    });

    it('supports object argument { name, id } and omits UUID from URL', () => {
      const product = {
        id: '30000001-0000-4000-8000-000000000002',
        name: 'Tai nghe Sony WH-1000XM5',
      };
      const path = toSellerEditProductPath(product);
      expect(path).toBe('/seller/product/edit/tai-nghe-sony-wh-1000xm5');
      expect(path).not.toContain(product.id);
    });
  });

  describe('extractProductId', () => {
    it('extracts ID from SEO slug format with delimiter "--"', () => {
      const param = 'ban-phim-co-keychron-q1-pro-wireless-cnc-nhom--30000001-0000-4000-8000-000000000001';
      expect(extractProductId(param)).toBe('30000001-0000-4000-8000-000000000001');
    });

    it('extracts UUID when ending with UUID directly', () => {
      const param = 'ban-phim-co-keychron-q1-pro-wireless-30000001-0000-4000-8000-000000000001';
      expect(extractProductId(param)).toBe('30000001-0000-4000-8000-000000000001');
    });

    it('extracts raw UUID without any slug', () => {
      const param = '30000001-0000-4000-8000-000000000001';
      expect(extractProductId(param)).toBe('30000001-0000-4000-8000-000000000001');
    });

    it('extracts mock product IDs', () => {
      expect(extractProductId('ban-phim--prod-keyboard')).toBe('prod-keyboard');
      expect(extractProductId('prod-keyboard')).toBe('prod-keyboard');
      expect(extractProductId('bds-biet-thu-thao-dien')).toBe('bds-biet-thu-thao-dien');
    });
  });

  describe('toCategorySlug and toCategoryPath', () => {
    it('generates clean SEO category slug stripping store suffixes', () => {
      expect(toCategorySlug('Điện tử & Công nghệ')).toBe('dien-tu-cong-nghe');
      expect(toCategorySlug('Bàn phím cơ & Phụ kiện Store')).toBe('ban-phim-co-phu-kien');
      expect(toCategorySlug('Đồng hồ cao cấp Official')).toBe('dong-ho-cao-cap');
    });

    it('generates clean SEO category URL', () => {
      expect(toCategoryPath('Điện tử & Công nghệ')).toBe('/danh-muc/dien-tu-cong-nghe');
      expect(toCategoryPath('Bàn phím cơ & Phụ kiện Store')).toBe('/danh-muc/ban-phim-co-phu-kien');
      expect(toCategoryPath({ id: '123', name: 'Áo sơ mi & Áo polo', slug: 'ao-so-mi-ao-polo' }))
        .toBe('/danh-muc/ao-so-mi-ao-polo');
    });
  });

  describe('resolveCategoryFilter', () => {
    const categoriesList = [
      { id: 'all', name: 'Tất cả danh mục' },
      { id: '00000000-0000-0000-0000-000000000001', name: 'Đồng hồ cao cấp' },
      { id: '00000000-0000-0000-0000-000000000002', name: 'Thiết bị Âm thanh & Phòng thu' },
      { id: '00000000-0000-0000-0000-000000000003', name: 'Bàn phím cơ & Phụ kiện' },
      { id: '151dd1f5-ed4c-4043-9aac-95ca45084276', name: 'Điện tử & Công nghệ' },
    ];

    it('matches directly by SEO category slug', () => {
      expect(
        resolveCategoryFilter('dien-tu-cong-nghe', '', categoriesList)
      ).toBe('151dd1f5-ed4c-4043-9aac-95ca45084276');

      expect(
        resolveCategoryFilter('ban-phim-co-phu-kien', '', categoriesList)
      ).toBe('00000000-0000-0000-0000-000000000003');
    });

    it('matches directly by global category ID', () => {
      expect(
        resolveCategoryFilter('00000000-0000-0000-0000-000000000003', '', categoriesList)
      ).toBe('00000000-0000-0000-0000-000000000003');
    });

    it('smartly resolves Store Category name with "Store" suffix to Global Category ID', () => {
      expect(
        resolveCategoryFilter(
          '70000001-5060-4e71-bfec-7754443e0001',
          'Bàn phím cơ & Phụ kiện Store',
          categoriesList
        )
      ).toBe('00000000-0000-0000-0000-000000000003');
    });

    it('matches by exact category name', () => {
      expect(
        resolveCategoryFilter('', 'Đồng hồ cao cấp', categoriesList)
      ).toBe('00000000-0000-0000-0000-000000000001');
    });

    it('returns "all" when param is all', () => {
      expect(resolveCategoryFilter('all', '', categoriesList)).toBe('all');
    });
  });

  describe('toAuctionPath and auction slug mapping', () => {
    it('uses authoritative backend slug when present and caches slug -> id mapping', () => {
      const lot = {
        id: 'a2120000-0000-4000-8000-000000000005',
        slug: 'dong-ho-christopher-ward-c60-trident-pro-300',
      };
      expect(toAuctionPath(lot)).toBe('/auctions/dong-ho-christopher-ward-c60-trident-pro-300');
      expect(getAuctionSlugMapping('dong-ho-christopher-ward-c60-trident-pro-300')).toBe(
        'a2120000-0000-4000-8000-000000000005'
      );
    });

    it('supports auctionSlug / auction_slug aliases and falls back to id when slug is missing', () => {
      expect(
        toAuctionPath({
          auctionId: 'auc-2',
          auction_slug: 'rolex-submariner-vintage',
        })
      ).toBe('/auctions/rolex-submariner-vintage');
      expect(toAuctionPath({ id: 'auc-no-slug' })).toBe('/auctions/auc-no-slug');
      expect(toAuctionPath('auc-direct', 'omega-speedmaster')).toBe('/auctions/omega-speedmaster');
      saveAuctionSlugMapping('Manual-Slug', 'id-manual');
      expect(getAuctionSlugMapping('manual-slug')).toBe('id-manual');
    });
  });
});

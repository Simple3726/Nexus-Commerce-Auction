import { describe, it, expect } from 'vitest';
import {
  buildStoreCategoryHierarchy,
  isInvalidCategoryName,
} from './storeCategoryHierarchy';

describe('buildStoreCategoryHierarchy Utility', () => {
  it('detects invalid and corrupted category names', () => {
    expect(isInvalidCategoryName('Thi?t b? ?i?n t? & Cng ngh?')).toBe(true);
    expect(isInvalidCategoryName('??')).toBe(true);
    expect(isInvalidCategoryName('Test Category AI')).toBe(true);
    expect(isInvalidCategoryName('')).toBe(true);
    expect(isInvalidCategoryName(null)).toBe(true);
    expect(isInvalidCategoryName('Bespoke Keyboards & Peripherals')).toBe(false);
    expect(isInvalidCategoryName('Bàn phím cơ')).toBe(false);
  });

  it('returns single "all" item with count 0 when items array is empty', () => {
    const result = buildStoreCategoryHierarchy([], [], []);
    expect(result).toEqual([{ id: 'all', name: 'Sản Phẩm', count: 0 }]);
  });

  it('strictly excludes categories with 0 products and corrupted categories', () => {
    const items = [
      {
        id: 'p1',
        name: 'Bàn phím cơ Keychron Q1',
        category: { id: 'cat-kb', name: 'Bespoke Keyboards & Peripherals' },
      },
    ];

    const rawTaxonomy = [
      { id: 'cat-kb', name: 'Bespoke Keyboards & Peripherals', count: 0 },
      { id: 'cat-watch', name: 'Haute Horology & Timepieces', count: 0 },
      { id: 'cat-audio', name: 'Precision Audio & Studio Gear', count: 0 },
      { id: 'cat-corrupt', name: 'Thi?t b? ?i?n t? & Cng ngh?', count: 0 },
      { id: 'cat-ai', name: 'Test Category AI', count: 0 },
      { id: 'cat-elec1', name: 'Electronic', count: 0 },
      { id: 'cat-elec2', name: 'Electronic', count: 0 },
    ];

    const result = buildStoreCategoryHierarchy(items, rawTaxonomy, []);

    // Should only contain "all" and "Bespoke Keyboards & Peripherals"
    expect(result.map((c) => c.name)).toEqual([
      'Sản Phẩm',
      'Bespoke Keyboards & Peripherals',
    ]);
    expect(result[1].count).toBe(1);
    // Haute Horology, Audio, Corrupt, AI, Electronic must not appear
    expect(result.find((c) => c.name === 'Haute Horology & Timepieces')).toBeUndefined();
    expect(result.find((c) => c.name === 'Precision Audio & Studio Gear')).toBeUndefined();
    expect(result.find((c) => c.name.includes('?'))).toBeUndefined();
  });

  it('builds parent - child hierarchy when items belong to taxonomy subcategories', () => {
    const rawTaxonomy = [
      { id: 'root-1', name: 'Bespoke Keyboards & Peripherals', parentId: null, level: 1 },
      { id: 'sub-1', name: 'Bàn phím cơ Custom', parentId: 'root-1', level: 2 },
      { id: 'sub-2', name: 'Keycaps & Switches', parentId: 'root-1', level: 2 },
      { id: 'sub-empty', name: 'Chuột không dây', parentId: 'root-1', level: 2 },
    ];

    const items = [
      { id: 'p1', name: 'Keychron Q1', category: { id: 'sub-1', name: 'Bàn phím cơ Custom' } },
      { id: 'p2', name: 'Zoom65', category: { id: 'sub-1', name: 'Bàn phím cơ Custom' } },
      { id: 'p3', name: 'GMK Keycaps', category: { id: 'sub-2', name: 'Keycaps & Switches' } },
    ];

    const result = buildStoreCategoryHierarchy(items, rawTaxonomy, []);

    expect(result.length).toBe(2); // 'all' + 'Bespoke Keyboards & Peripherals'
    const parent = result[1];
    expect(parent.name).toBe('Bespoke Keyboards & Peripherals');
    expect(parent.count).toBe(3); // sum of sub-1 (2) + sub-2 (1)

    // Children under parent
    expect(parent.children.length).toBe(2);
    expect(parent.children[0].name).toBe('Bàn phím cơ Custom');
    expect(parent.children[0].count).toBe(2);
    expect(parent.children[1].name).toBe('Keycaps & Switches');
    expect(parent.children[1].count).toBe(1);

    // sub-empty has 0 products, so it must NOT be in children
    expect(parent.children.find((c) => c.id === 'sub-empty')).toBeUndefined();
  });

  it('detects subcategories from product types when only a broad parent category is provided', () => {
    const items = [
      { id: 'p1', name: 'Bàn phím cơ Keychron Q1 Pro', category: { id: 'cat-main', name: 'Keyboards & Peripherals' } },
      { id: 'p2', name: 'Bàn phím cơ AKKO MOD007', category: { id: 'cat-main', name: 'Keyboards & Peripherals' } },
      { id: 'p3', name: 'Chuột không dây Razer Viper', category: { id: 'cat-main', name: 'Keyboards & Peripherals' } },
      { id: 'p4', name: 'Bộ Keycap GMK Botanical', category: { id: 'cat-main', name: 'Keyboards & Peripherals' } },
      { id: 'p5', name: 'Switch TTC Silent Bluish White', category: { id: 'cat-main', name: 'Keyboards & Peripherals' } },
    ];

    const result = buildStoreCategoryHierarchy(items, [], []);
    const parent = result[1];
    expect(parent.name).toBe('Keyboards & Peripherals');
    expect(parent.count).toBe(5);

    // Subcategories should be derived for Bàn phím cơ, Chuột, Keycap, Switch
    expect(parent.children.length).toBeGreaterThanOrEqual(3);
    const subNames = parent.children.map((c) => c.name);
    expect(subNames).toContain('Bàn phím cơ');
    expect(subNames).toContain('Keycap');
    expect(subNames).toContain('Switch');
    expect(subNames).toContain('Chuột & Lót Chuột');
  });

  it('preserves flat categories when items belong to independent active categories (test compatibility)', () => {
    const items = [
      { id: 'p1', name: 'Switch MMD Princess', category: { id: 'cat-switch', name: 'Switch' } },
      { id: 'p2', name: 'Switch TTC Silent', category: { id: 'cat-switch', name: 'Switch' } },
      { id: 'p3', name: 'Kit MonsGeek', category: { id: 'cat-kit', name: 'Kit Bàn Phím' } },
    ];

    const result = buildStoreCategoryHierarchy(items, [], []);
    expect(result.length).toBe(3); // 'all' + 'Switch' (2) + 'Kit Bàn Phím' (1)
    expect(result[0].id).toBe('all');
    expect(result[0].count).toBe(3);
    expect(result[1].name).toBe('Switch');
    expect(result[1].count).toBe(2);
    expect(result[2].name).toBe('Kit Bàn Phím');
    expect(result[2].count).toBe(1);
  });
});

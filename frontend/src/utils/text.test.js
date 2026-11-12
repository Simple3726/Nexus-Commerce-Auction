import { describe, it, expect } from 'vitest';
import { preventWidow } from './text';

describe('text utility - preventWidow', () => {
  it('returns empty string or non-string inputs safely', () => {
    expect(preventWidow('')).toBe('');
    expect(preventWidow(null)).toBeNull();
    expect(preventWidow(undefined)).toBeUndefined();
    expect(preventWidow('SingleWord')).toBe('SingleWord');
  });

  it('replaces the last space with non-breaking space for normal multi-word titles', () => {
    const title = 'Đồng hồ cơ Thụy Sỹ tự động';
    const result = preventWidow(title);
    expect(result).toBe('Đồng hồ cơ Thụy Sỹ tự\u00A0động');
  });

  it('binds short second-to-last words together to prevent isolated word drops', () => {
    const title = 'Bàn phím cơ Keychron Q1 Pro Wireless CNC Nhôm';
    const result = preventWidow(title);
    // 'CNC' is <= 4 chars, so 'Wireless', 'CNC\u00A0Nhôm' are bound
    expect(result).toBe('Bàn phím cơ Keychron Q1 Pro Wireless CNC\u00A0Nhôm');
  });

  it('handles titles ending with short models like iPhone 15 Pro Max', () => {
    const title = 'Điện thoại Apple iPhone 15 Pro Max';
    const result = preventWidow(title);
    expect(result).toBe('Điện thoại Apple iPhone 15 Pro\u00A0Max');
  });
});


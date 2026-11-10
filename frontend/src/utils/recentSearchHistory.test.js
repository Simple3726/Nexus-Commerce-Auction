import { describe, it, expect, beforeEach } from 'vitest';
import {
  getRecentSearches,
  saveRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
  getRecentViews,
  saveRecentView,
  removeRecentView,
  clearRecentViews,
} from './recentSearchHistory';

describe('recentSearchHistory', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe('Recent Searches', () => {
    it('saves keyword only when hasResults is true', () => {
      saveRecentSearch('seiko vintage', false);
      expect(getRecentSearches()).toEqual([]);

      saveRecentSearch('seiko vintage', true);
      expect(getRecentSearches()).toEqual(['seiko vintage']);
    });

    it('deduplicates and brings re-searched keyword to the front', () => {
      saveRecentSearch('seiko', true);
      saveRecentSearch('rolex', true);
      saveRecentSearch('omega', true);
      expect(getRecentSearches()).toEqual(['omega', 'rolex', 'seiko']);

      // Search 'seiko' again
      saveRecentSearch('seiko', true);
      expect(getRecentSearches()).toEqual(['seiko', 'omega', 'rolex']);
    });

    it('removes a specific keyword and clears all', () => {
      saveRecentSearch('seiko', true);
      saveRecentSearch('rolex', true);
      removeRecentSearch('seiko');
      expect(getRecentSearches()).toEqual(['rolex']);

      clearRecentSearches();
      expect(getRecentSearches()).toEqual([]);
    });

    it('limits searches to maximum 10 items', () => {
      for (let i = 1; i <= 15; i++) {
        saveRecentSearch(`watch ${i}`, true);
      }
      const searches = getRecentSearches();
      expect(searches.length).toBe(10);
      expect(searches[0]).toBe('watch 15');
    });
  });

  describe('Recent Views', () => {
    it('saves and deduplicates viewed products to front', () => {
      const p1 = { id: 'p1', name: 'Product 1', displayPrice: 100000 };
      const p2 = { id: 'p2', name: 'Product 2', displayPrice: 200000 };

      saveRecentView(p1);
      saveRecentView(p2);
      expect(getRecentViews().map((p) => p.id)).toEqual(['p2', 'p1']);

      // View p1 again
      saveRecentView(p1);
      expect(getRecentViews().map((p) => p.id)).toEqual(['p1', 'p2']);
    });

    it('removes single view and clears all', () => {
      saveRecentView({ id: 'p1', name: 'Product 1' });
      saveRecentView({ id: 'p2', name: 'Product 2' });

      removeRecentView('p1');
      expect(getRecentViews().map((p) => p.id)).toEqual(['p2']);

      clearRecentViews();
      expect(getRecentViews()).toEqual([]);
    });
  });
});

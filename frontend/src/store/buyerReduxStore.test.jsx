import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  store,
  createBuyerStore,
  resetReduxStore,
  isCacheFresh,
  setUserProfile,
  selectUserProfile,
  mergeCartStockMap,
  selectCartStockMap,
  upsertProducts,
  upsertSingleProduct,
  setProductExtras,
  selectProductByIdOrSlug,
  selectProductExtrasById,
  setOrdersForTab,
  selectCachedOrdersForTab,
  selectOrderById,
  setAuctionDiscoveryCache,
  selectAuctionById,
  setBuyerWalletCache,
  setBuyerWalletTransactionsCache,
  setBuyerPayoutsCache,
  selectCachedBuyerWallet,
  selectCachedWalletTransactions,
  selectCachedWalletPayouts,
  setProvincesCache,
  selectCachedProvinces,
  buildShippingQuoteCacheKey,
  setShippingQuotesCache,
  selectCachedShippingQuotes,
  setSavedAddressesCache,
  selectCachedSavedAddresses,
} from './index';

describe('Buyer Redux Store & Normalized Entity Cache', () => {
  beforeEach(() => {
    window.__ENABLE_REDUX_CACHE_IN_TEST__ = true;
  });

  afterEach(() => {
    delete window.__ENABLE_REDUX_CACHE_IN_TEST__;
  });

  it('normalizes products by both id and slug for 0ms instant ProductDetailPage lookup', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      upsertProducts([
        {
          id: 'prod-101',
          slug: 'rolex-cosmograph-daytona',
          title: 'Rolex Cosmograph Daytona',
          display_price: 450000000,
        },
      ])
    );

    const byId = selectProductByIdOrSlug(testStore.getState(), 'prod-101');
    const bySlug = selectProductByIdOrSlug(testStore.getState(), 'rolex-cosmograph-daytona');

    expect(byId?.title).toBe('Rolex Cosmograph Daytona');
    expect(bySlug?.id).toBe('prod-101');
    expect(bySlug?.display_price).toBe(450000000);

    // Progressive detail merge preserves existing fields while adding full detail fields
    testStore.dispatch(
      upsertSingleProduct({
        id: 'prod-101',
        slug: 'rolex-cosmograph-daytona',
        description: 'Chi tiết đầy đủ',
        variants: [{ sku: 'RLX-01', stock: 3 }],
      })
    );
    const merged = selectProductByIdOrSlug(testStore.getState(), 'rolex-cosmograph-daytona');
    expect(merged?.title).toBe('Rolex Cosmograph Daytona');
    expect(merged?.description).toBe('Chi tiết đầy đủ');
    expect(merged?.variants).toHaveLength(1);
  });

  it('caches product extras (reviews, questions, related products) by productId', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      setProductExtras({
        productId: 'prod-101',
        reviews: [{ id: 'r1', rating: 5 }],
        reviewSummary: { averageRating: 5, totalReviews: 1 },
        questions: [{ id: 'q1', content: 'Hàng chính hãng?' }],
      })
    );

    const extras = selectProductExtrasById(testStore.getState(), 'prod-101');
    expect(extras?.reviews).toHaveLength(1);
    expect(extras?.reviewSummary?.averageRating).toBe(5);
    expect(extras?.questions).toHaveLength(1);
    expect(isCacheFresh(extras?.loadedAt, 60000)).toBe(true);
  });

  it('derives filtered order tabs directly from normalized ALL tab cache without extra API calls', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      setOrdersForTab({
        tab: 'ALL',
        items: [
          { id: 'ord-1', orderNumber: 'NX-001', status: 'PENDING_PAYMENT' },
          { id: 'ord-2', orderNumber: 'NX-002', status: 'SHIPPED' },
          { id: 'ord-3', orderNumber: 'NX-003', status: 'DELIVERED' },
        ],
      })
    );

    // Instant OrderDetailPage lookup by ID
    expect(selectOrderById(testStore.getState(), 'ord-2')?.orderNumber).toBe('NX-002');

    // Instant client-side status tab derivation from 'ALL' cache
    const shippedTab = selectCachedOrdersForTab(testStore.getState(), 'SHIPPED');
    expect(shippedTab.hasCached).toBe(true);
    expect(shippedTab.items).toHaveLength(1);
    expect(shippedTab.items[0].id).toBe('ord-2');
  });

  it('caches cart stock map so +/- quantity changes do not re-fetch product inventory', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      mergeCartStockMap({
        'prod-101::DEFAULT': 8,
        'prod-202::SKU-XL': 0,
      })
    );

    const stockMap = selectCartStockMap(testStore.getState());
    expect(stockMap['prod-101::DEFAULT']).toBe(8);
    expect(stockMap['prod-202::SKU-XL']).toBe(0);
  });

  it('normalizes auction discovery list into auctionsById for instant LiveAuctionRoomPage hydration', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      setAuctionDiscoveryCache([
        {
          id: 'auc-88',
          title: 'Patek Philippe Nautilus 5711',
          currentBid: 2500000000,
          status: 'ACTIVE',
        },
      ])
    );

    const cachedAuction = selectAuctionById(testStore.getState(), 'auc-88');
    expect(cachedAuction?.title).toBe('Patek Philippe Nautilus 5711');
    expect(cachedAuction?.currentBid).toBe(2500000000);
  });

  it('caches user profile, buyer wallet, and GHN shipping provinces across buyer pages', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(setUserProfile({ id: 'u-1', fullName: 'Khánh Văn' }));
    testStore.dispatch(setBuyerWalletCache({ availableBalance: 15000000 }));
    testStore.dispatch(setProvincesCache([{ id: 201, name: 'Hồ Chí Minh' }]));

    expect(selectUserProfile(testStore.getState())?.fullName).toBe('Khánh Văn');
    expect(selectCachedBuyerWallet(testStore.getState())?.data?.availableBalance).toBe(15000000);
    expect(selectCachedProvinces(testStore.getState())?.items).toHaveLength(1);
  });

  it('caches saved shipping addresses and GHN shipping quotes by address + parcel metrics key', () => {
    const testStore = createBuyerStore();
    const addr = {
      id: 'addr-1',
      street: '123 Lê Lợi',
      ward: 'Phường Bến Nghé',
      district: 'Quận 1',
      city: 'Thành phố Hồ Chí Minh',
      isDefault: true,
    };
    const metrics = {
      totalWeightGrams: 500,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
    };

    testStore.dispatch(setSavedAddressesCache([addr]));
    expect(selectCachedSavedAddresses(testStore.getState())?.items).toHaveLength(1);

    const quoteKey = buildShippingQuoteCacheKey(addr, metrics);
    expect(quoteKey).toBeTruthy();

    testStore.dispatch(
      setShippingQuotesCache({
        quoteKey,
        checkoutId: 'chk-123',
        options: [{ id: 'ghn_standard', quoteId: 'QUOTE-1', price: 25000, isDefault: true }],
      })
    );

    const cachedQuote = selectCachedShippingQuotes(testStore.getState(), quoteKey);
    expect(cachedQuote?.checkoutId).toBe('chk-123');
    expect(cachedQuote?.options?.[0]?.price).toBe(25000);
  });

  it('isolates cached buyer wallet, transactions, and payouts by userId', () => {
    const testStore = createBuyerStore();
    testStore.dispatch(
      setBuyerWalletCache({
        data: { id: 'w-a', userId: 'user-a', balance: 0, availableBalance: 0, holdBalance: 0 },
        userId: 'user-a',
      })
    );
    testStore.dispatch(
      setBuyerWalletTransactionsCache({
        items: [{ id: 'tx-a', amount: 10000 }],
        userId: 'user-a',
      })
    );
    testStore.dispatch(
      setBuyerPayoutsCache({
        items: [{ id: 'po-a', amount: 50000 }],
        userId: 'user-a',
      })
    );

    expect(selectCachedBuyerWallet(testStore.getState(), 'user-a')?.data?.id).toBe('w-a');
    expect(selectCachedWalletTransactions(testStore.getState(), 'user-a')?.items).toHaveLength(1);
    expect(selectCachedWalletPayouts(testStore.getState(), 'user-a')?.items).toHaveLength(1);

    expect(selectCachedBuyerWallet(testStore.getState(), 'user-b')).toBeNull();
    expect(selectCachedWalletTransactions(testStore.getState(), 'user-b')).toBeNull();
    expect(selectCachedWalletPayouts(testStore.getState(), 'user-b')).toBeNull();
  });

  it('resetReduxStore clears cached wallet, transactions, payouts, orders, and user profile', () => {
    store.dispatch(setUserProfile({ id: 'user-a', fullName: 'User A' }));
    store.dispatch(
      setBuyerWalletCache({
        data: { id: 'w-a', userId: 'user-a', balance: 0, availableBalance: 0 },
        userId: 'user-a',
      })
    );
    store.dispatch(setBuyerWalletTransactionsCache({ items: [{ id: 'tx-1' }], userId: 'user-a' }));
    store.dispatch(setBuyerPayoutsCache({ items: [{ id: 'po-1' }], userId: 'user-a' }));
    store.dispatch(setOrdersForTab({ tab: 'ALL', items: [{ id: 'ord-1', status: 'PAID' }] }));

    resetReduxStore();

    expect(selectUserProfile(store.getState())).toBeNull();
    expect(selectCachedBuyerWallet(store.getState())).toBeNull();
    expect(selectCachedWalletTransactions(store.getState())).toBeNull();
    expect(selectCachedWalletPayouts(store.getState())).toBeNull();
    expect(selectCachedOrdersForTab(store.getState(), 'ALL')).toBeNull();
  });
});


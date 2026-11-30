import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { LazySection } from '../../components/common/LazySection';
import { getAuctionDiscoveryList, getMyBids } from '../../api/auction';
import { getAccessToken, getRefreshToken } from '../../api/client';
import { toAuctionPath } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  AUCTION_TTL_MS,
  setAuctionDiscoveryCache,
  selectMyBidsCache,
  setMyBidsCacheEntry,
} from '../../store';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  PaginationBar,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../components/ui';

const CatalogFooter = lazy(() =>
  import('../../components/layout/CatalogFooter').then((mod) => ({
    default: mod.CatalogFooter,
  })),
);
const PersonalBidsHistoryPanel = lazy(
  () => import('../../components/orders/history/PersonalBidsHistoryPanel'),
);

const NIMBUS_FONT_STYLE = {
  fontFamily: "'Nimbus Sans', 'NimbusSans', 'Nimbus Sans L', sans-serif",
};

const FALLBACK_AUCTION_IMAGE =
  'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=800&q=80';

const PRICE_RANGE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả mức giá' },
  { value: 'UNDER_50M', label: 'Dưới 50 triệu đ' },
  { value: '50M_TO_200M', label: '50tr - 200 triệu đ' },
  { value: 'OVER_200M', label: 'Trên 200 triệu đ' },
];

const SORT_OPTIONS = [
  { value: 'ENDING_SOON', label: 'Sắp kết thúc' },
  { value: 'PRICE_ASC', label: 'Giá: Thấp đến Cao' },
  { value: 'PRICE_DESC', label: 'Giá: Cao đến Thấp' },
  { value: 'MOST_BIDS', label: 'Nhiều lượt đặt giá nhất' },
];

function formatVND(amount) {
  const num = Number(amount || 0);
  return `${new Intl.NumberFormat('vi-VN').format(num)} đ`;
}

function getCountdownLabel(auction, status) {
  if (status === 'ENDED' || status === 'SETTLED') return 'Đã kết thúc';

  const rawSeconds =
    status === 'UPCOMING'
      ? (auction?.startsInSeconds ?? auction?.starts_in_seconds)
      : (auction?.endsInSeconds ?? auction?.ends_in_seconds);
  const secondsLeft = rawSeconds !== undefined && rawSeconds !== null ? Number(rawSeconds) : NaN;
  if (!Number.isNaN(secondsLeft)) {
    if (secondsLeft <= 0) return status === 'UPCOMING' ? 'Sắp mở' : 'Đã kết thúc';
    const days = Math.floor(secondsLeft / 86400);
    const hours = Math.floor((secondsLeft % 86400) / 3600);
    const mins = Math.floor((secondsLeft % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${Math.max(1, mins)}m`;
  }

  const endTimeStr =
    status === 'UPCOMING'
      ? (auction?.startTime ?? auction?.start_time ?? auction?.endTime ?? auction?.end_time)
      : (auction?.endTime ?? auction?.end_time ?? auction?.startTime ?? auction?.start_time);
  if (!endTimeStr) return 'Đang cập nhật';
  const target = new Date(endTimeStr).getTime();
  if (Number.isNaN(target)) return 'Đang cập nhật';

  const diff = target - Date.now();
  if (diff <= 0) return status === 'UPCOMING' ? 'Sắp mở' : 'Đã kết thúc';

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / 1000 / 60) % 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

function getNormalizedStatus(auction) {
  const raw = (auction?.status || '').toUpperCase();
  if (
    raw === 'ENDED' ||
    raw === 'SETTLED' ||
    raw === 'COMPLETED' ||
    raw === 'UNPAID' ||
    raw === 'FAILED' ||
    raw === 'CANCELLED'
  ) {
    return 'ENDED';
  }

  const now = Date.now();
  const endStr = auction?.endTime ?? auction?.end_time;
  const endTs = endStr ? new Date(endStr).getTime() : NaN;
  const rawEndsIn = auction?.endsInSeconds ?? auction?.ends_in_seconds;
  const endsInSec = rawEndsIn !== undefined && rawEndsIn !== null ? Number(rawEndsIn) : NaN;
  if (
    (!Number.isNaN(endsInSec) && endsInSec <= 0) ||
    (!Number.isNaN(endTs) && endTs <= now)
  ) {
    return 'ENDED';
  }

  if (raw === 'SCHEDULED' || raw === 'UPCOMING') {
    const startStr = auction?.startTime ?? auction?.start_time;
    const startTs = startStr ? new Date(startStr).getTime() : NaN;
    const rawStartsIn = auction?.startsInSeconds ?? auction?.starts_in_seconds;
    const startsInSec = rawStartsIn !== undefined && rawStartsIn !== null ? Number(rawStartsIn) : NaN;
    if (
      (!Number.isNaN(startsInSec) && startsInSec <= 0) ||
      (!Number.isNaN(startTs) && startTs <= now)
    ) {
      return 'LIVE';
    }
    return 'UPCOMING';
  }

  return 'LIVE';
}

function getPrimaryImage(auction) {
  if (auction?.image) return auction.image;
  if (auction?.imageUrl) return auction.imageUrl;
  if (auction?.image_url) return auction.image_url;
  if (auction?.thumbnailUrl) return auction.thumbnailUrl;
  if (auction?.thumbnail_url) return auction.thumbnail_url;
  if (Array.isArray(auction?.images) && auction.images.length > 0) return auction.images[0];
  return FALLBACK_AUCTION_IMAGE;
}

function getAuctionPrice(auction) {
  return Number(
    auction?.currentBid ??
      auction?.currentPrice ??
      auction?.current_price ??
      auction?.startingPrice ??
      auction?.starting_price ??
      0
  );
}

function DiscoveryLoadingGrid() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tải danh sách phiên đấu giá"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
    >
      {[1, 2, 3, 4, 5, 6].map((idx) => (
        <Card
          key={idx}
          className="rounded-2xl border-[#EAEAEA] bg-white overflow-hidden animate-pulse motion-reduce:animate-none"
        >
          <div className="aspect-[16/10] bg-[#e9e8e2]" />
          <CardContent className="p-4 space-y-3">
            <div className="h-3 w-24 bg-[#e9e8e2] rounded-full" />
            <div className="h-6 w-3/4 bg-[#e9e8e2] rounded-full" />
            <div className="pt-4 border-t border-[#EAEAEA] flex justify-between">
              <div className="h-5 w-28 bg-[#e9e8e2] rounded-full" />
              <div className="h-8 w-24 bg-[#e9e8e2] rounded-xl" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function PersonalBidsFallback() {
  return (
    <Card
      role="status"
      aria-live="polite"
      aria-label="Đang tải lịch sử đặt giá cá nhân"
      className="rounded-2xl border-[#EAEAEA] bg-white p-8 animate-pulse motion-reduce:animate-none"
    >
      <div className="space-y-4">
        <div className="h-6 w-48 bg-[#e9e8e2] rounded-full" />
        <div className="h-4 w-72 bg-[#e9e8e2] rounded-full" />
        <div className="h-24 w-full bg-[#f4f3ee] rounded-2xl" />
        <div className="h-24 w-full bg-[#f4f3ee] rounded-2xl" />
      </div>
    </Card>
  );
}

export function AuctionDiscoveryPage() {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const navigate = useCallback((path) => {
    if (typeof window.nexusNavigate === 'function') {
      window.nexusNavigate(path);
    } else {
      window.location.href = path;
    }
  }, []);

  const initialAuctionList = useMemo(() => {
    if (isTestEnvironment()) return [];
    const state = reduxStore?.getState()?.auction;
    const ids = state?.discoveryList?.ids || [];
    const byId = state?.auctionsById || {};
    return ids.map((id) => byId[id]).filter(Boolean);
  }, [reduxStore]);

  const [auctions, setAuctions] = useState(() => initialAuctionList);
  const [isLoading, setIsLoading] = useState(() => initialAuctionList.length === 0);

  const [activeTab, setActiveTab] = useState('LIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả danh mục');
  const [priceRange, setPriceRange] = useState('ALL');
  const [sortBy, setSortBy] = useState('ENDING_SOON');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);
  const gridTopRef = useRef(null);

  // Personal Bid History ("Lịch sử đặt giá cá nhân") state
  const [myBids, setMyBids] = useState([]);
  const [bidsLoading, setBidsLoading] = useState(false);
  const [bidsError, setBidsError] = useState('');
  const [bidStatusTab, setBidStatusTab] = useState('ALL');
  const [bidPage, setBidPage] = useState(0);
  const [bidPageSize, setBidPageSize] = useState(10);
  const [bidTotalPages, setBidTotalPages] = useState(1);
  const [bidTotalElements, setBidTotalElements] = useState(0);

  const hasAuthSession = useCallback(() => {
    return Boolean(
      getAccessToken() ||
        getRefreshToken() ||
        (typeof window !== 'undefined' &&
          (window.sessionStorage?.getItem('nexus_user') ||
            window.localStorage?.getItem('nexus_user')))
    );
  }, []);

  const isAuthenticated = hasAuthSession();

  useEffect(() => {
    let active = true;
    const state = reduxStore?.getState()?.auction;
    const cachedIds = state?.discoveryList?.ids || [];
    const byId = state?.auctionsById || {};
    const cachedItems = cachedIds.map((id) => byId[id]).filter(Boolean);

    async function loadAuctions(showSpinner = false) {
      if (showSpinner) {
        setIsLoading(true);
      }
      const data = await getAuctionDiscoveryList();
      if (active) {
        const list = Array.isArray(data) ? data : [];
        setAuctions(list);
        setIsLoading(false);
        dispatch(setAuctionDiscoveryCache(list));
      }
    }

    // Stale-while-revalidate: always fetch latest statuses & bids on mount
    loadAuctions(cachedItems.length === 0);

    if (isTestEnvironment()) {
      return () => {
        active = false;
      };
    }

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadAuctions(false);
      }
    }, 10000);

    const handleRefreshOnFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadAuctions(false);
      }
    };
    window.addEventListener('focus', handleRefreshOnFocus);
    document.addEventListener('visibilitychange', handleRefreshOnFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleRefreshOnFocus);
      document.removeEventListener('visibilitychange', handleRefreshOnFocus);
    };
  }, [dispatch, reduxStore]);

  const loadPersonalBids = useCallback(
    async (page = bidPage, statusTab = bidStatusTab, size = bidPageSize) => {
      if (!hasAuthSession()) {
        setMyBids([]);
        setBidsError('');
        setBidsLoading(false);
        return;
      }

      setBidsLoading(true);
      setBidsError('');
      try {
        const res = await getMyBids({
          status: statusTab === 'ALL' ? undefined : statusTab,
          page,
          size,
        });
        const items = Array.isArray(res?.items) ? res.items : [];
        const totalPages = Math.max(1, Number(res?.totalPages || 1));
        const totalElements =
          res?.totalElements !== undefined && res?.totalElements !== null
            ? Number(res.totalElements)
            : items.length;
        setMyBids(items);
        setBidTotalPages(totalPages);
        setBidTotalElements(totalElements);
        dispatch(
          setMyBidsCacheEntry({
            key: `${statusTab}:${page}:${size}`,
            items,
            totalPages,
            totalElements,
          })
        );
      } catch (err) {
        if (err?.status === 401) {
          setBidsError('Vui lòng đăng nhập để xem lịch sử đặt giá cá nhân.');
        } else if (err?.status === 403) {
          setBidsError('Tài khoản hiện tại không có quyền xem lịch sử đặt giá cá nhân.');
        } else {
          setBidsError(err?.message || 'Không thể tải lịch sử đặt giá cá nhân.');
        }
        setMyBids([]);
      } finally {
        setBidsLoading(false);
      }
    },
    [bidPage, bidStatusTab, bidPageSize, hasAuthSession, dispatch],
  );

  useEffect(() => {
    if (activeTab !== 'MY_BIDS') return undefined;
    let active = true;
    const bidCacheKey = `${bidStatusTab}:${bidPage}:${bidPageSize}`;
    const cachedBids = selectMyBidsCache(reduxStore?.getState(), bidCacheKey);

    async function fetchPersonalBids() {
      if (cachedBids?.items) {
        await Promise.resolve();
        if (!active) return;
        setMyBids(cachedBids.items);
        setBidTotalPages(Math.max(1, Number(cachedBids.totalPages || 1)));
        setBidTotalElements(
          cachedBids.totalElements !== undefined
            ? Number(cachedBids.totalElements)
            : cachedBids.items.length
        );
        setBidsLoading(false);
        setBidsError('');
        if (isCacheFresh(cachedBids.loadedAt, AUCTION_TTL_MS)) {
          return;
        }
      }

      if (!hasAuthSession()) {
        if (active) {
          setMyBids([]);
          setBidsError('');
          setBidsLoading(false);
        }
        return;
      }

      if (!cachedBids?.items) {
        setBidsLoading(true);
      }
      setBidsError('');
      try {
        const res = await getMyBids({
          status: bidStatusTab === 'ALL' ? undefined : bidStatusTab,
          page: bidPage,
          size: bidPageSize,
        });
        if (active) {
          const items = Array.isArray(res?.items) ? res.items : [];
          const totalPages = Math.max(1, Number(res?.totalPages || 1));
          const totalElements =
            res?.totalElements !== undefined && res?.totalElements !== null
              ? Number(res.totalElements)
              : items.length;
          setMyBids(items);
          setBidTotalPages(totalPages);
          setBidTotalElements(totalElements);
          dispatch(
            setMyBidsCacheEntry({
              key: bidCacheKey,
              items,
              totalPages,
              totalElements,
            })
          );
        }
      } catch (err) {
        if (active) {
          if (err?.status === 401) {
            setBidsError('Vui lòng đăng nhập để xem lịch sử đặt giá cá nhân.');
          } else if (err?.status === 403) {
            setBidsError('Tài khoản hiện tại không có quyền xem lịch sử đặt giá cá nhân.');
          } else {
            setBidsError(err?.message || 'Không thể tải lịch sử đặt giá cá nhân.');
          }
          setMyBids([]);
        }
      } finally {
        if (active) {
          setBidsLoading(false);
        }
      }
    }

    fetchPersonalBids();
    return () => {
      active = false;
    };
  }, [activeTab, bidPage, bidPageSize, bidStatusTab, hasAuthSession, dispatch, reduxStore]);

  const categoryOptions = useMemo(() => {
    const cats = new Set(['Tất cả danh mục']);
    auctions.forEach((a) => {
      if (a.category) cats.add(a.category);
    });
    return Array.from(cats).map((cat) => ({ value: cat, label: cat }));
  }, [auctions]);

  const statusCounts = useMemo(() => {
    const counts = { LIVE: 0, UPCOMING: 0, ENDED: 0 };
    auctions.forEach((item) => {
      const st = getNormalizedStatus(item);
      if (counts[st] !== undefined) counts[st] += 1;
    });
    return counts;
  }, [auctions]);

  const filteredAuctions = useMemo(() => {
    if (activeTab === 'MY_BIDS') return [];

    let list = auctions.filter((item) => getNormalizedStatus(item) === activeTab);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (item) =>
          (item.title || '').toLowerCase().includes(q) ||
          (item.productTitle || '').toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q),
      );
    }

    if (selectedCategory !== 'Tất cả danh mục') {
      list = list.filter((item) => item.category === selectedCategory);
    }

    if (priceRange !== 'ALL') {
      list = list.filter((item) => {
        const price = getAuctionPrice(item);
        if (priceRange === 'UNDER_50M') return price < 50_000_000;
        if (priceRange === '50M_TO_200M') return price >= 50_000_000 && price <= 200_000_000;
        if (priceRange === 'OVER_200M') return price > 200_000_000;
        return true;
      });
    }

    list = [...list].sort((a, b) => {
      const priceA = getAuctionPrice(a);
      const priceB = getAuctionPrice(b);
      if (sortBy === 'PRICE_ASC') return priceA - priceB;
      if (sortBy === 'PRICE_DESC') return priceB - priceA;
      if (sortBy === 'MOST_BIDS') return Number(b.bidCount || 0) - Number(a.bidCount || 0);
      const dateA = new Date(a.endTime || a.startTime || 0).getTime();
      const dateB = new Date(b.endTime || b.startTime || 0).getTime();
      return dateA - dateB;
    });

    return list;
  }, [auctions, activeTab, searchQuery, selectedCategory, priceRange, sortBy]);

  const totalAuctionPages = Math.max(1, Math.ceil(filteredAuctions.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalAuctionPages);

  const paginatedAuctions = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredAuctions.slice(start, start + pageSize);
  }, [filteredAuctions, safeCurrentPage, pageSize]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'Tất cả danh mục' || priceRange !== 'ALL'
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('Tất cả danh mục');
    setPriceRange('ALL');
    setSortBy('ENDING_SOON');
    setCurrentPage(1);
  };

  const handleDiscoveryPageChange = (nextPage) => {
    setCurrentPage(nextPage);
    if (gridTopRef.current && typeof gridTopRef.current.scrollIntoView === 'function') {
      gridTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      style={NIMBUS_FONT_STYLE}
      className="font-nimbus bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#C2410C]"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-[#1b1c1a] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      <CatalogHeader />

      <main id="main-content" className="w-full flex-grow pb-16">
        {/* Editorial Hero Header */}
        <section
          aria-labelledby="auction-discovery-heading"
          className="relative overflow-hidden bg-gradient-to-b from-[#F4F3EE] to-[#FAF9F5] border-b border-[#EAEAEA] py-5 sm:py-6"
        >
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="min-w-0 flex-1">
              <Badge
                variant="warm"
                className="mb-2 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] bg-[#E46E2E]/12 text-[#9A3412] border-[#E46E2E]/30 gap-2"
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse motion-reduce:animate-none"
                />
                Sàn Đấu Giá Trực Tuyến Nexus
              </Badge>
              <h1
                id="auction-discovery-heading"
                className="text-2xl sm:text-[28px] lg:text-[30px] font-bold tracking-tight text-[#1b1c1a] leading-tight"
              >
                Khám Phá Các Phiên Đấu Giá Trực Tuyến
              </h1>
              <p className="mt-1.5 text-sm text-[#52525B] max-w-2xl leading-relaxed">
                Tham gia đặt giá trực tiếp cho các phiên đấu giá hàng hiệu, đồng hồ cao cấp, nghệ thuật và công nghệ độc bản được kiểm định minh bạch.
              </p>
            </div>

            <Card className="border-[#EAEAEA] bg-white rounded-2xl shadow-2xs shrink-0">
              <CardContent className="px-4 py-3 flex items-center divide-x divide-[#EAEAEA]">
                <div className="px-3.5 first:pl-1 last:pr-1 whitespace-nowrap">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    Tổng số phiên
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-[#1b1c1a] tabular-nums mt-0.5">
                    {auctions.length} phiên
                  </p>
                </div>
                <div className="px-3.5 first:pl-1 last:pr-1 whitespace-nowrap">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    Đang diễn ra
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-[#C2410C] tabular-nums mt-0.5">
                    {statusCounts.LIVE} phiên
                  </p>
                </div>
                <div className="hidden sm:block px-3.5 first:pl-1 last:pr-1 whitespace-nowrap">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    Sắp mở
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-[#1b1c1a] tabular-nums mt-0.5">
                    {statusCounts.UPCOMING} phiên
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Main Content Container */}
        <section
          ref={gridTopRef}
          aria-label="Danh sách phiên đấu giá và lịch sử đặt giá"
          className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 mt-5"
        >
          {/* Status Tabs + Personal Bid History Tab */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#EAEAEA]">
            <Tabs
              value={activeTab}
              onValueChange={(nextTab) => {
                setActiveTab(nextTab);
                setCurrentPage(1);
                if (nextTab === 'MY_BIDS') setBidPage(0);
              }}
            >
              <TabsList
                aria-label="Chế độ xem phiên đấu giá"
                className="flex flex-wrap h-auto gap-1.5 bg-[#EFECE5] border-[#EAEAEA] p-1.5 rounded-2xl"
              >
                <TabsTrigger
                  value="LIVE"
                  className="rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#434343] gap-2"
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      activeTab === 'LIVE' ? 'bg-[#E46E2E]' : 'bg-[#71717A]'
                    }`}
                  />
                  Đang diễn ra
                  <span className="text-xs opacity-85 tabular-nums">({statusCounts.LIVE})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="UPCOMING"
                  className="rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#434343] gap-2"
                >
                  Sắp mở
                  <span className="text-xs opacity-85 tabular-nums">({statusCounts.UPCOMING})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="ENDED"
                  className="rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#434343] gap-2"
                >
                  Đã kết thúc
                  <span className="text-xs opacity-85 tabular-nums">({statusCounts.ENDED})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="MY_BIDS"
                  className="rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 data-[state=active]:bg-[#C2410C] data-[state=active]:text-white data-[state=inactive]:text-[#434343] gap-2"
                >
                  <span className="material-symbols-outlined text-[16px] leading-none" aria-hidden="true">history</span>
                  Lịch sử đặt giá cá nhân
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs font-semibold text-[#434343] whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px] leading-none text-[#C2410C]" aria-hidden="true">auto_awesome</span>
              {activeTab === 'MY_BIDS' ? (
                <span>Theo dõi các lượt đặt giá bạn đã tham gia</span>
              ) : (
                <span className="tabular-nums">
                  Hiển thị {filteredAuctions.length} phiên đấu giá phù hợp
                </span>
              )}
            </div>
          </div>

          {/* Personal Bid History Panel View */}
          {activeTab === 'MY_BIDS' ? (
            <div className="mt-7">
              {!isAuthenticated ? (
                <Card className="rounded-2xl border-[#EAEAEA] bg-white shadow-2xs">
                  <CardContent className="p-10 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#FAF9F5] border border-[#EAEAEA] flex items-center justify-center text-[#52525B]">
                      <span className="material-symbols-outlined text-[20px] leading-none" aria-hidden="true">login</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#1b1c1a]">
                      Đăng nhập để xem lịch sử đặt giá cá nhân
                    </h2>
                    <p className="text-sm text-[#434343] max-w-md mx-auto leading-relaxed">
                      Bạn cần đăng nhập bằng tài khoản Người mua để theo dõi trạng thái dẫn đầu, bị vượt giá và các phiên đấu giá đã thắng.
                    </p>
                    <Button
                      variant="default"
                      onClick={() => navigate('/login')}
                      className="bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#C2410C]"
                    >
                      Đăng nhập ngay
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Suspense fallback={<PersonalBidsFallback />}>
                  <PersonalBidsHistoryPanel
                    myBids={myBids}
                    bidsLoading={bidsLoading}
                    bidsError={bidsError}
                    bidStatusTab={bidStatusTab}
                    bidPage={bidPage}
                    bidTotalPages={bidTotalPages}
                    bidTotalElements={bidTotalElements}
                    bidPageSize={bidPageSize}
                    onChangeStatusTab={(nextStatus) => {
                      setBidStatusTab(nextStatus);
                      setBidPage(0);
                    }}
                    onChangePage={(nextPage) => setBidPage(nextPage)}
                    onChangePageSize={(nextSize) => {
                      setBidPageSize(nextSize);
                      setBidPage(0);
                    }}
                    onReload={() => loadPersonalBids(bidPage, bidStatusTab, bidPageSize)}
                    onNavigate={(path) => navigate(path)}
                  />
                </Suspense>
              )}
            </div>
          ) : (
            <>
              {/* Filter & Search Toolbar */}
              <div
                role="search"
                aria-label="Bộ lọc tìm kiếm phiên đấu giá"
                className="mt-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 bg-white p-3 rounded-2xl border border-[#EAEAEA] shadow-2xs"
              >
                <div className="relative flex-1 min-w-0">
                  <label htmlFor="auction-search-input" className="sr-only">
                    Tìm theo tên phiên đấu giá
                  </label>
                  <span
                    className="material-symbols-outlined text-[16px] leading-none text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <Input
                    id="auction-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm theo tên phiên đấu giá..."
                    className="h-9 pl-10 pr-9 bg-[#FAF9F5] border-[#EAEAEA] text-xs sm:text-sm text-[#1b1c1a] placeholder:text-[#52525B] focus-visible:ring-[#E46E2E]/30 rounded-xl"
                  />
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => {
                        setSearchQuery('');
                        setCurrentPage(1);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#1b1c1a]"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                        close
                      </span>
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Select
                    id="auction-category-select"
                    ariaLabel="Lọc theo danh mục"
                    icon="category"
                    value={selectedCategory}
                    onValueChange={(val) => {
                      setSelectedCategory(val);
                      setCurrentPage(1);
                    }}
                    options={categoryOptions}
                    size="sm"
                    triggerClassName="bg-[#FAF9F5] border-[#EAEAEA] hover:border-[#C2410C]/45"
                    className="w-full sm:w-[175px]"
                  />

                  <Select
                    id="auction-price-select"
                    ariaLabel="Lọc theo mức giá"
                    icon="payments"
                    value={priceRange}
                    onValueChange={(val) => {
                      setPriceRange(val);
                      setCurrentPage(1);
                    }}
                    options={PRICE_RANGE_OPTIONS}
                    size="sm"
                    triggerClassName="bg-[#FAF9F5] border-[#EAEAEA] hover:border-[#C2410C]/45"
                    className="w-full sm:w-[175px]"
                  />

                  <Select
                    id="auction-sort-select"
                    ariaLabel="Sắp xếp phiên đấu giá"
                    icon="sort"
                    value={sortBy}
                    onValueChange={(val) => {
                      setSortBy(val);
                      setCurrentPage(1);
                    }}
                    options={SORT_OPTIONS}
                    size="sm"
                    triggerClassName="bg-[#FAF9F5] border-[#EAEAEA] hover:border-[#C2410C]/45"
                    className="w-full sm:w-[175px]"
                  />

                  {hasActiveFilters && (
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      onClick={handleResetFilters}
                      className="h-9 text-xs font-bold text-[#9A3412] border-[#E46E2E]/30 hover:bg-[#E46E2E]/15 whitespace-nowrap shrink-0"
                    >
                      Xóa bộ lọc
                    </Button>
                  )}
                </div>
              </div>

              {/* Auctions Grid */}
              <div className="mt-5">
                {isLoading ? (
                  <DiscoveryLoadingGrid />
                ) : filteredAuctions.length === 0 ? (
                  <Card className="rounded-2xl border-[#EAEAEA] bg-white text-center shadow-2xs">
                    <CardContent className="p-12 sm:p-14">
                      <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF9F5] border border-[#EAEAEA] flex items-center justify-center text-[#52525B] mb-4">
                        <span className="material-symbols-outlined text-[26px] leading-none" aria-hidden="true">gavel</span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-[#1b1c1a]">
                        Không tìm thấy phiên đấu giá nào
                      </h2>
                      <p className="mt-2 text-sm text-[#434343] max-w-md mx-auto leading-relaxed">
                        {activeTab === 'LIVE' && !hasActiveFilters && auctions.length > 0
                          ? 'Hiện chưa có phiên đấu giá nào đang trực tiếp mở trả giá. Bạn có thể xem trước các phiên sắp mở hoặc kết quả các phiên vừa khép lại.'
                          : 'Không có phiên đấu giá nào khớp với tiêu chí lọc của bạn. Vui lòng thử lại với từ khóa hoặc trạng thái khác.'}
                      </p>
                      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                        {activeTab === 'LIVE' && !hasActiveFilters && statusCounts.UPCOMING > 0 && (
                          <Button
                            type="button"
                            variant="brand"
                            onClick={() => {
                              setActiveTab('UPCOMING');
                              setCurrentPage(1);
                            }}
                            className="bg-[#C2410C] hover:bg-[#9A3412] text-white"
                          >
                            Xem {statusCounts.UPCOMING} phiên sắp mở
                          </Button>
                        )}
                        {activeTab === 'LIVE' && !hasActiveFilters && statusCounts.ENDED > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setActiveTab('ENDED');
                              setCurrentPage(1);
                            }}
                          >
                            Xem {statusCounts.ENDED} phiên đã kết thúc
                          </Button>
                        )}
                        {(hasActiveFilters || activeTab !== 'LIVE' || auctions.length === 0) && (
                          <Button
                            type="button"
                            onClick={handleResetFilters}
                            className="bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#C2410C]"
                          >
                            Đặt lại bộ lọc
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {paginatedAuctions.map((item, idx) => {
                        const isAboveFold = idx < 3;
                        const status = getNormalizedStatus(item);
                        const isLive = status === 'LIVE';
                        const isUpcoming = status === 'UPCOMING';
                        const currentPrice = getAuctionPrice(item);
                        const auctionId = item.id || item.auctionId;
                        const auctionPath = toAuctionPath(item);
                        const title = item.title || item.productTitle || 'Phiên đấu giá độc bản';
                        const titleId = `auction-card-title-${auctionId}`;

                        return (
                          <article key={auctionId} aria-labelledby={titleId} className="flex">
                            <Card
                              onClick={() => navigate(auctionPath)}
                              className="group relative w-full bg-white rounded-2xl border-[#EAEAEA] overflow-hidden shadow-2xs hover:shadow-lg hover:border-[#E46E2E]/45 hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:hover:translate-y-0 flex flex-col cursor-pointer"
                            >
                              {/* Image Frame */}
                              <div className="relative aspect-[16/10] bg-[#F4F3EE] overflow-hidden">
                                <img
                                  src={getPrimaryImage(item)}
                                  alt={title}
                                  width={480}
                                  height={360}
                                  loading={isAboveFold ? 'eager' : 'lazy'}
                                  fetchPriority={isAboveFold ? 'high' : 'auto'}
                                  decoding={isAboveFold ? 'sync' : 'async'}
                                  onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = FALLBACK_AUCTION_IMAGE;
                                  }}
                                  className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                                />

                                {/* Status Badge */}
                                <div className="absolute top-3.5 left-3.5">
                                  {isLive && (
                                    <Badge
                                      variant="default"
                                      className="px-3 py-1 bg-[#1b1c1a]/90 backdrop-blur-md text-white border-0 text-[11px] font-bold uppercase tracking-wider shadow-xs gap-1.5"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] animate-pulse motion-reduce:animate-none"
                                      />
                                      Đang diễn ra
                                    </Badge>
                                  )}
                                  {isUpcoming && (
                                    <Badge
                                      variant="outline"
                                      className="px-3 py-1 bg-white/95 backdrop-blur-md text-[#1b1c1a] text-[11px] font-bold uppercase tracking-wider shadow-xs border-[#EAEAEA]"
                                    >
                                      Sắp mở
                                    </Badge>
                                  )}
                                  {status === 'ENDED' && (
                                    <Badge
                                      variant="secondary"
                                      className="px-3 py-1 bg-[#1b1c1a]/85 backdrop-blur-md text-white border-0 text-[11px] font-bold uppercase tracking-wider shadow-xs"
                                    >
                                      Đã kết thúc
                                    </Badge>
                                  )}
                                </div>

                                {/* Countdown Pill */}
                                <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md text-[#1b1c1a] text-xs font-bold shadow-xs border border-[#EAEAEA] tabular-nums">
                                  <span className="material-symbols-outlined text-[14px] leading-none text-[#C2410C]" aria-hidden="true">schedule</span>
                                  <span>{getCountdownLabel(item, status)}</span>
                                </div>
                              </div>

                              {/* Content */}
                              <CardContent className="p-4 flex flex-col flex-grow justify-between gap-3">
                                <div>
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#52525B]">
                                    <span className="truncate">{item.category || 'Đấu giá tuyển chọn'}</span>
                                    <span className="tabular-nums shrink-0">{item.bidCount ?? item.bid_count ?? 0} lượt đặt</span>
                                  </div>
                                  <h2
                                    id={titleId}
                                    className="mt-1.5 text-[15px] sm:text-base font-bold text-[#1b1c1a] leading-snug line-clamp-2 min-h-[2.75rem]"
                                  >
                                    <a
                                      href={auctionPath}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        navigate(auctionPath);
                                      }}
                                      className="hover:text-[#C2410C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded-sm"
                                    >
                                      {title}
                                    </a>
                                  </h2>
                                </div>

                                <div className="pt-3.5 border-t border-[#EAEAEA] flex items-end justify-between gap-2.5">
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] whitespace-nowrap">
                                      {isUpcoming ? 'Giá khởi điểm' : 'Giá hiện tại'}
                                    </p>
                                    <p className="text-base sm:text-lg font-bold text-[#1b1c1a] tabular-nums mt-0.5 whitespace-nowrap">
                                      {formatVND(currentPrice)}
                                    </p>
                                  </div>

                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isLive ? 'default' : 'outline'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate(auctionPath);
                                    }}
                                    aria-label={`${
                                      isLive ? 'Vào phòng đấu giá' : 'Xem chi tiết'
                                    }: ${title}`}
                                    className={
                                      isLive
                                        ? 'rounded-xl px-3.5 text-xs font-bold gap-1.5 bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#C2410C] hover:text-white whitespace-nowrap shrink-0'
                                        : 'rounded-xl px-3.5 text-xs font-bold gap-1.5 border-[#EAEAEA] bg-[#FAF9F5] text-[#1b1c1a] hover:bg-[#1b1c1a] hover:text-[#FAF9F5] whitespace-nowrap shrink-0'
                                    }
                                  >
                                    {isLive ? 'Vào phòng đấu giá' : 'Xem chi tiết'}
                                    <span className="material-symbols-outlined text-[14px] leading-none" aria-hidden="true">arrow_outward</span>
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          </article>
                        );
                      })}
                    </div>

                    <PaginationBar
                      currentPage={safeCurrentPage}
                      totalPages={totalAuctionPages}
                      totalItems={filteredAuctions.length}
                      pageSize={pageSize}
                      pageSizeOptions={[9, 12, 24]}
                      onPageChange={handleDiscoveryPageChange}
                      onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setCurrentPage(1);
                      }}
                      itemLabel="phiên đấu giá"
                      ariaLabel="Phân trang danh sách phiên đấu giá"
                      className="mt-7 rounded-2xl border border-[#EAEAEA] bg-white shadow-2xs"
                    />
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      <LazySection minHeightClass="min-h-[160px]">
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </LazySection>
    </div>
  );
}

export default AuctionDiscoveryPage;

import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { getAuctionDiscoveryList, getMyBids } from '../../api/auction';
import { getAccessToken, getRefreshToken } from '../../api/client';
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

const NIMBUS_FONT_STYLE = { fontFamily: "'Nimbus Sans', sans-serif" };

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
  return 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=800&q=80';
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
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
    >
      {[1, 2, 3, 4, 5, 6].map((idx) => (
        <Card
          key={idx}
          className="rounded-3xl border-[#1b1c1a]/10 bg-white/80 overflow-hidden animate-pulse"
        >
          <div className="aspect-[4/3] bg-[#e9e8e2]" />
          <CardContent className="p-6 space-y-4">
            <div className="h-3 w-24 bg-[#e9e8e2] rounded-full" />
            <div className="h-6 w-3/4 bg-[#e9e8e2] rounded-full" />
            <div className="pt-4 border-t border-[#1b1c1a]/10 flex justify-between">
              <div className="h-5 w-28 bg-[#e9e8e2] rounded-full" />
              <div className="h-5 w-16 bg-[#e9e8e2] rounded-full" />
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
      className="rounded-3xl border-[#1b1c1a]/10 bg-white p-8 animate-pulse"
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

  // Personal Bid History ("Lịch sử đặt giá cá nhân") state
  const [myBids, setMyBids] = useState([]);
  const [bidsLoading, setBidsLoading] = useState(false);
  const [bidsError, setBidsError] = useState('');
  const [bidStatusTab, setBidStatusTab] = useState('ALL');
  const [bidPage, setBidPage] = useState(0);
  const [bidTotalPages, setBidTotalPages] = useState(1);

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
    async (page = bidPage, statusTab = bidStatusTab) => {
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
          size: 10,
        });
        const items = Array.isArray(res?.items) ? res.items : [];
        const totalPages = Math.max(1, Number(res?.totalPages || 1));
        setMyBids(items);
        setBidTotalPages(totalPages);
        dispatch(
          setMyBidsCacheEntry({
            key: `${statusTab}:${page}`,
            items,
            totalPages,
          })
        );
      } catch (err) {
        if (err?.status === 401) {
          setBidsError('Vui lòng đăng nhập bằng tài khoản Người mua để xem lịch sử đặt giá cá nhân.');
        } else if (err?.status === 403) {
          setBidsError('Chỉ tài khoản Người mua (BUYER) mới có lịch sử đặt giá cá nhân.');
        } else {
          setBidsError(err?.message || 'Không thể tải lịch sử đặt giá cá nhân.');
        }
        setMyBids([]);
      } finally {
        setBidsLoading(false);
      }
    },
    [bidPage, bidStatusTab, hasAuthSession, dispatch],
  );

  useEffect(() => {
    if (activeTab !== 'MY_BIDS') return undefined;
    let active = true;
    const bidCacheKey = `${bidStatusTab}:${bidPage}`;
    const cachedBids = selectMyBidsCache(reduxStore?.getState(), bidCacheKey);

    async function fetchPersonalBids() {
      if (cachedBids?.items) {
        await Promise.resolve();
        if (!active) return;
        setMyBids(cachedBids.items);
        setBidTotalPages(Math.max(1, Number(cachedBids.totalPages || 1)));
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
          size: 10,
        });
        if (active) {
          const items = Array.isArray(res?.items) ? res.items : [];
          const totalPages = Math.max(1, Number(res?.totalPages || 1));
          setMyBids(items);
          setBidTotalPages(totalPages);
          dispatch(
            setMyBidsCacheEntry({
              key: bidCacheKey,
              items,
              totalPages,
            })
          );
        }
      } catch (err) {
        if (active) {
          if (err?.status === 401) {
            setBidsError('Vui lòng đăng nhập bằng tài khoản Người mua để xem lịch sử đặt giá cá nhân.');
          } else if (err?.status === 403) {
            setBidsError('Chỉ tài khoản Người mua (BUYER) mới có lịch sử đặt giá cá nhân.');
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
  }, [activeTab, bidPage, bidStatusTab, hasAuthSession, dispatch, reduxStore]);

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

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('Tất cả danh mục');
    setPriceRange('ALL');
    setSortBy('ENDING_SOON');
  };

  return (
    <div
      style={NIMBUS_FONT_STYLE}
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col selection:bg-[#E46E2E]/20"
    >
      <CatalogHeader cartCount={2} />

      <main id="main-content" className="w-full flex-grow pt-24 pb-16">
        {/* Editorial Hero Header */}
        <section
          aria-labelledby="auction-discovery-heading"
          className="relative overflow-hidden bg-gradient-to-b from-[#F4F3EE] to-[#FAF9F5] border-b border-[#1b1c1a]/10 py-14 md:py-20 px-6 md:px-12"
        >
          <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl">
              <Badge
                variant="warm"
                className="mb-5 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] bg-[#E46E2E]/15 text-[#9A3412] border-[#E46E2E]/30 gap-2"
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse"
                />
                Sàn Đấu Giá Trực Tuyến Nexus
              </Badge>
              <h1
                id="auction-discovery-heading"
                className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#1b1c1a] leading-[1.08]"
              >
                Khám Phá Các Phiên Đấu Giá Trực Tuyến
              </h1>
              <p className="mt-4 text-base md:text-lg text-[#52525B] max-w-xl leading-relaxed">
                Tham gia đặt giá trực tiếp cho các phiên đấu giá hàng hiệu, đồng hồ cao cấp, nghệ thuật và công nghệ độc bản được kiểm định minh bạch.
              </p>
            </div>

            <div className="flex items-center gap-6 bg-white px-6 py-4 rounded-2xl border border-[#1b1c1a]/10 shadow-sm shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#52525B]">
                  Tổng số phiên hiện tại
                </p>
                <p className="text-2xl font-extrabold text-[#1b1c1a] tabular-nums">
                  {auctions.length} phiên
                </p>
              </div>
              <div className="h-10 w-px bg-[#1b1c1a]/10" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#52525B]">
                  Đang diễn ra
                </p>
                <p className="text-2xl font-extrabold text-[#C2410C] tabular-nums">
                  {statusCounts.LIVE} phiên
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Main Content Container */}
        <section
          aria-label="Danh sách phiên đấu giá và lịch sử đặt giá"
          className="max-w-7xl mx-auto px-6 md:px-12 mt-10"
        >
          {/* Status Tabs + Personal Bid History Tab */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#1b1c1a]/10">
            <Tabs
              value={activeTab}
              onValueChange={(nextTab) => {
                setActiveTab(nextTab);
                if (nextTab === 'MY_BIDS') setBidPage(0);
              }}
            >
              <TabsList
                aria-label="Chế độ xem phiên đấu giá"
                className="flex flex-wrap h-auto gap-1.5 bg-[#EFECE5] p-1.5 rounded-2xl"
              >
                <TabsTrigger
                  value="LIVE"
                  className="rounded-xl px-4 py-2 text-sm font-bold transition-all data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#52525B] gap-2"
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      activeTab === 'LIVE' ? 'bg-[#F97316]' : 'bg-[#71717A]'
                    }`}
                  />
                  Đang diễn ra
                  <span className="text-xs opacity-80 tabular-nums">({statusCounts.LIVE})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="UPCOMING"
                  className="rounded-xl px-4 py-2 text-sm font-bold transition-all data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#52525B] gap-2"
                >
                  Sắp mở
                  <span className="text-xs opacity-80 tabular-nums">({statusCounts.UPCOMING})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="ENDED"
                  className="rounded-xl px-4 py-2 text-sm font-bold transition-all data-[state=active]:bg-[#1b1c1a] data-[state=active]:text-[#FAF9F5] data-[state=inactive]:text-[#52525B] gap-2"
                >
                  Đã kết thúc
                  <span className="text-xs opacity-80 tabular-nums">({statusCounts.ENDED})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="MY_BIDS"
                  className="rounded-xl px-4 py-2 text-sm font-bold transition-all data-[state=active]:bg-[#E46E2E] data-[state=active]:text-white data-[state=inactive]:text-[#52525B] gap-2"
                >
                  <span className="material-symbols-outlined text-[16px] leading-none" aria-hidden="true">history</span>
                  Lịch sử đặt giá cá nhân
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-2 text-xs font-semibold text-[#52525B]">
              <span className="material-symbols-outlined text-[16px] leading-none text-[#C2410C]" aria-hidden="true">auto_awesome</span>
              {activeTab === 'MY_BIDS' ? (
                <span>Theo dõi các lượt đặt giá bạn đã tham gia</span>
              ) : (
                <span>Hiển thị {filteredAuctions.length} phiên đấu giá phù hợp</span>
              )}
            </div>
          </div>

          {/* Personal Bid History Panel View */}
          {activeTab === 'MY_BIDS' ? (
            <div className="mt-8">
              {!isAuthenticated ? (
                <Card className="rounded-3xl border-[#1b1c1a]/10 bg-white">
                  <CardContent className="p-10 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#FAF9F5] border border-[#1b1c1a]/10 flex items-center justify-center text-[#52525B]">
                      <span className="material-symbols-outlined text-[20px] leading-none" aria-hidden="true">login</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#1b1c1a]">
                      Đăng nhập để xem lịch sử đặt giá cá nhân
                    </h2>
                    <p className="text-sm text-[#52525B] max-w-md mx-auto">
                      Bạn cần đăng nhập bằng tài khoản Người mua để theo dõi trạng thái dẫn đầu, bị vượt giá và các phiên đấu giá đã thắng.
                    </p>
                    <Button
                      onClick={() => navigate('/login')}
                      className="bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#333330]"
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
                    onChangeStatusTab={(nextStatus) => {
                      setBidStatusTab(nextStatus);
                      setBidPage(0);
                    }}
                    onChangePage={(nextPage) => setBidPage(nextPage)}
                    onReload={() => loadPersonalBids(bidPage, bidStatusTab)}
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
                className="mt-6 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 bg-white p-3.5 rounded-2xl border border-[#1b1c1a]/10 shadow-sm"
              >
                <div className="relative flex-grow">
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
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên phiên đấu giá..."
                    className="pl-10 bg-[#FAF9F5] border-[#1b1c1a]/15 text-[#1b1c1a] placeholder:text-[#52525B]/80 focus-visible:ring-[#E46E2E]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] px-1">
                    <span className="material-symbols-outlined text-[14px] leading-none" aria-hidden="true">tune</span>
                    <span className="sr-only">Bộ lọc</span>
                  </div>

                  <Select
                    id="auction-category-select"
                    ariaLabel="Lọc theo danh mục"
                    value={selectedCategory}
                    onValueChange={setSelectedCategory}
                    options={categoryOptions}
                    size="sm"
                    className="min-w-[165px]"
                  />

                  <Select
                    id="auction-price-select"
                    ariaLabel="Lọc theo mức giá"
                    value={priceRange}
                    onValueChange={setPriceRange}
                    options={PRICE_RANGE_OPTIONS}
                    size="sm"
                    className="min-w-[165px]"
                  />

                  <Select
                    id="auction-sort-select"
                    ariaLabel="Sắp xếp phiên đấu giá"
                    value={sortBy}
                    onValueChange={setSortBy}
                    options={SORT_OPTIONS}
                    size="sm"
                    className="min-w-[185px]"
                  />

                  {(searchQuery ||
                    selectedCategory !== 'Tất cả danh mục' ||
                    priceRange !== 'ALL') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetFilters}
                      className="text-xs font-bold text-[#C2410C] hover:text-[#9A3412] hover:bg-[#E46E2E]/10"
                    >
                      Xóa bộ lọc
                    </Button>
                  )}
                </div>
              </div>

              {/* Auctions Grid */}
              <div className="mt-8">
                {isLoading ? (
                  <DiscoveryLoadingGrid />
                ) : filteredAuctions.length === 0 ? (
                  <Card className="rounded-3xl border-[#1b1c1a]/10 bg-white text-center">
                    <CardContent className="p-14">
                      <div className="w-16 h-16 mx-auto rounded-full bg-[#FAF9F5] border border-[#1b1c1a]/10 flex items-center justify-center text-[#52525B] mb-4">
                        <span className="material-symbols-outlined text-[28px] leading-none" aria-hidden="true">gavel</span>
                      </div>
                      <h2 className="text-xl font-bold text-[#1b1c1a]">
                        Không tìm thấy phiên đấu giá nào
                      </h2>
                      <p className="mt-2 text-sm text-[#52525B] max-w-md mx-auto">
                        Không có phiên đấu giá nào khớp với tiêu chí lọc của bạn. Vui lòng thử lại với từ khóa hoặc trạng thái khác.
                      </p>
                      <Button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-6 rounded-full bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#333330]"
                      >
                        Đặt lại bộ lọc
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {filteredAuctions.map((item) => {
                      const status = getNormalizedStatus(item);
                      const isLive = status === 'LIVE';
                      const isUpcoming = status === 'UPCOMING';
                      const currentPrice = getAuctionPrice(item);
                      const auctionId = item.id || item.auctionId;
                      const title = item.title || item.productTitle || 'Phiên đấu giá độc bản';

                      return (
                        <Card
                          key={auctionId}
                          onClick={() => navigate(`/auctions/${auctionId}`)}
                          className="group relative bg-white rounded-3xl border-[#1b1c1a]/10 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col cursor-pointer"
                        >
                          {/* Image Frame */}
                          <div className="relative aspect-[4/3] bg-[#F4F3EE] overflow-hidden">
                            <img
                              src={getPrimaryImage(item)}
                              alt={title}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                            />

                            {/* Status Badge */}
                            <div className="absolute top-4 left-4">
                              {isLive && (
                                <span className="inline-flex items-center rounded-full gap-1.5 px-3 py-1 bg-[#1b1c1a]/90 backdrop-blur-md text-white text-[11px] font-bold uppercase tracking-wider shadow-sm">
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 rounded-full bg-[#F97316] animate-pulse"
                                  />
                                  Đang diễn ra
                                </span>
                              )}
                              {isUpcoming && (
                                <span className="inline-flex items-center rounded-full px-3 py-1 bg-white/95 backdrop-blur-md text-[#1b1c1a] text-[11px] font-bold uppercase tracking-wider shadow-sm border border-[#1b1c1a]/10">
                                  Sắp mở
                                </span>
                              )}
                              {status === 'ENDED' && (
                                <span className="inline-flex items-center rounded-full px-3 py-1 bg-[#1b1c1a]/85 backdrop-blur-md text-white text-[11px] font-bold uppercase tracking-wider shadow-sm">
                                  Đã kết thúc
                                </span>
                              )}
                            </div>

                            {/* Countdown Pill */}
                            <div className="absolute bottom-3.5 right-3.5 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md text-[#1b1c1a] text-xs font-bold shadow-sm border border-[#1b1c1a]/10">
                              <span className="material-symbols-outlined text-[14px] leading-none text-[#C2410C]" aria-hidden="true">schedule</span>
                              <span>{getCountdownLabel(item, status)}</span>
                            </div>
                          </div>

                          {/* Content */}
                          <CardContent className="p-6 flex flex-col flex-grow justify-between gap-4">
                            <div>
                              <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
                                <span>{item.category || 'Đấu giá tuyển chọn'}</span>
                                <span className="tabular-nums">{item.bidCount ?? item.bid_count ?? 0} lượt đặt</span>
                              </div>
                              <h2 className="mt-2 text-lg font-extrabold text-[#1b1c1a] leading-snug line-clamp-2 group-hover:text-[#C2410C] transition-colors">
                                {title}
                              </h2>
                            </div>

                            <div className="pt-4 border-t border-[#1b1c1a]/10 flex items-end justify-between gap-3">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                                  {isUpcoming ? 'Giá khởi điểm' : 'Giá hiện tại'}
                                </p>
                                <p className="text-xl font-extrabold text-[#1b1c1a] tabular-nums">
                                  {formatVND(currentPrice)}
                                </p>
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/auctions/${auctionId}`);
                                }}
                                aria-label={`${
                                  isLive ? 'Vào phòng đấu giá' : 'Xem chi tiết'
                                }: ${title}`}
                                className={`rounded-full px-4 text-xs font-bold gap-1.5 ${
                                  isLive
                                    ? 'bg-[#1b1c1a] text-[#FAF9F5] hover:bg-[#E46E2E] hover:text-white'
                                    : 'bg-[#F4F3EE] text-[#1b1c1a] hover:bg-[#1b1c1a] hover:text-[#FAF9F5]'
                                }`}
                              >
                                {isLive ? 'Vào phòng đấu giá' : 'Xem chi tiết'}
                                <span className="material-symbols-outlined text-[14px] leading-none" aria-hidden="true">arrow_outward</span>
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      <Suspense fallback={null}>
        <CatalogFooter />
      </Suspense>
    </div>
  );
}

export default AuctionDiscoveryPage;

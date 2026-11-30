import { Suspense, lazy, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getAuthUser } from '../../utils/auth';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { LazySection } from '../../components/common/LazySection';
import { AuctionMediaViewer } from '../../components/auction/AuctionMediaViewer';
import { LiveBiddingCockpit } from '../../components/auction/LiveBiddingCockpit';
import { AuctionRoomSkeleton, Badge, Button, Select, Tabs, TabsList, TabsTrigger } from '../../components/ui';
import {
  getAuctionBids,
  getAuctionDetail,
  getAuctionSettlement,
  getMyBids,
  isAuctionClosed,
  normalizeBid,
  placeBid,
} from '../../api/auction';
import { getWalletByType, initiateTopUp } from '../../api/wallet';
import { getAccessToken, getRefreshToken } from '../../api/client';
import { ensureAuctionOrder } from '../../api/orders';
import { getProductById, getProductSellerInfo } from '../../api/catalog';
import { getPublicUserProfile } from '../../api/user';
import {
  AUCTION_POLL_INTERVAL_MS,
  AUCTION_WS_WATCHDOG_INTERVAL_MS,
  useAuctionPolling,
} from '../../hooks/useAuctionPolling';
import { useAuctionSocket } from '../../hooks/useAuctionSocket';
import { formatVND } from '../../utils/currency';
import { isUuid, toAuctionPath } from '../../utils/productSlug';
import { AUCTION_ROOM_PREVIEW_MOCK } from '../../data/auctionRoomPreviewMock';
import {
  useDispatch,
  useStore,
  isTestEnvironment,
  selectAuctionById,
  upsertAuctionDetail,
  upsertOrderDetail,
} from '../../store';

const CatalogFooter = lazy(() =>
  import('../../components/layout/CatalogFooter').then((m) => ({
    default: m.CatalogFooter,
  }))
);
const AuctionSellerCard = lazy(() =>
  import('../../components/auction/AuctionSellerCard').then((m) => ({
    default: m.AuctionSellerCard,
  }))
);
const AuctionCertificateCard = lazy(() =>
  import('../../components/auction/AuctionCertificateCard').then((m) => ({
    default: m.AuctionCertificateCard,
  }))
);
const AuctionSettlementCard = lazy(() =>
  import('../../components/auction/AuctionSettlementCard').then((m) => ({
    default: m.AuctionSettlementCard,
  }))
);

const NIMBUS_FONT_STYLE = {
  fontFamily: "'Nimbus Sans', 'NimbusSans', 'Nimbus Sans L', sans-serif",
};

const BID_SORT_OPTIONS = [
  { value: 'TIME_DESC', label: 'Mới nhất trước' },
  { value: 'AMOUNT_DESC', label: 'Giá cao nhất trước' },
];

const buildAuctionSpecs = (auction) => {
  if (Array.isArray(auction?.specifications) && auction.specifications.length > 0) {
    return auction.specifications.map((item, idx) => ({
      label: item.label || item.name || `Thông số ${idx + 1}`,
      value: item.value ?? '—',
      icon: item.icon || 'tune',
    }));
  }
  if (auction?.specifications && typeof auction.specifications === 'object') {
    return Object.entries(auction.specifications).map(([label, value]) => ({
      label,
      value: value ?? '—',
      icon: 'tune',
    }));
  }
  return [
    { label: 'Danh mục', value: auction?.category || 'Vật phẩm sưu tầm', icon: 'category' },
    { label: 'Mã lô', value: auction?.lotCode || 'LÔ ĐẤU GIÁ', icon: 'qr_code_2' },
    {
      label: 'Giá khởi điểm',
      value: formatVND(auction?.startingPrice ?? auction?.startingBid ?? 0),
      icon: 'payments',
    },
    {
      label: 'Bước giá',
      value: formatVND(auction?.bidIncrement ?? auction?.bidStep ?? 250000),
      icon: 'trending_up',
    },
    {
      label: 'Tình trạng',
      value: auction?.condition || 'Nguyên bản tuyển chọn',
      icon: 'verified',
    },
    {
      label: 'Bảo chứng',
      value: 'Ký quỹ NEXUS 100%',
      icon: 'shield',
    },
  ];
};

const formatBidTimestamp = (bid) => {
  if (bid?.timeFormatted) return bid.timeFormatted;
  const raw = bid?.timestamp || bid?.createdAt;
  if (!raw) return 'Vừa xong';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

/** Bỏ các khóa undefined để snapshot realtime không ghi đè dữ liệu tĩnh đã có. */
function definedOnly(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

function ScrollRevealSection({ children, scrollRootRef, className = '' }) {
  const sectionRef = useRef(null);
  const [isVisible, setIsVisible] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(entry.isIntersecting);
        }
      },
      {
        root: scrollRootRef?.current || null,
        threshold: 0.05,
        rootMargin: '0px 0px 40px 0px',
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRootRef]);

  return (
    <div
      ref={sectionRef}
      className={`transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform] motion-reduce:transition-none ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      } ${className}`}
    >
      {children}
    </div>
  );
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const LiveAuctionRoomPage = ({ auctionId }) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const [auction, setAuction] = useState(() =>
    selectAuctionById(reduxStore?.getState(), auctionId)
  );
  const [productGalleryState, setProductGalleryState] = useState({ productId: null, images: [] });
  const [sellerProfileState, setSellerProfileState] = useState({ key: null, data: null });
  const [isLoading, setIsLoading] = useState(
    () => !selectAuctionById(reduxStore?.getState(), auctionId)
  );
  const matchesCurrentRoute = Boolean(
    auction &&
      (String(auction.id) === String(auctionId) ||
        (auction.slug &&
          String(auction.slug).toLowerCase() === String(auctionId || '').toLowerCase()))
  );
  const resolvedAuctionId =
    (matchesCurrentRoute && auction?.id) || (isUuid(auctionId) ? auctionId : null);
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const bidLockRef = useRef(false);
  const topUpLockRef = useRef(false);
  const [bidError, setBidError] = useState(null);
  const [successFeedback, setSuccessFeedback] = useState(null);
  const [outbidAlert, setOutbidAlert] = useState(null);
  const BID_PAGE_STEP = 4;
  const [settlement, setSettlement] = useState(null);
  const [settlementLoading, setSettlementLoading] = useState(false);
  const [isOpeningWonOrder, setIsOpeningWonOrder] = useState(false);
  const [wonOrderError, setWonOrderError] = useState(null);
  const [bidHistoryTab, setBidHistoryTab] = useState('LATEST');
  const [bidSort, setBidSort] = useState('TIME_DESC');
  const [bidSize, setBidSize] = useState(BID_PAGE_STEP);
  const [isLoadingBids, setIsLoadingBids] = useState(false);
  const [myBids, setMyBids] = useState([]);
  const [myBidSize, setMyBidSize] = useState(BID_PAGE_STEP);
  const [isLoadingMyBids, setIsLoadingMyBids] = useState(false);
  const [myBidsError, setMyBidsError] = useState(null);
  const [walletBalance, setWalletBalance] = useState(null);
  const [walletBalanceError, setWalletBalanceError] = useState(false);
  const [walletShortfall, setWalletShortfall] = useState(null);
  const [isToppingUp, setIsToppingUp] = useState(false);
  const mainContentRef = useRef(null);
  const specsSectionRef = useRef(null);
  const scrollAnimRafRef = useRef(null);
  const isAnimatingScrollRef = useRef(false);

  const animateScrollTo = useCallback((targetTop, duration = 350) => {
    const mainEl = mainContentRef.current;
    if (!mainEl) return;

    if (scrollAnimRafRef.current) {
      cancelAnimationFrame(scrollAnimRafRef.current);
      scrollAnimRafRef.current = null;
      isAnimatingScrollRef.current = false;
    }

    const startTop = mainEl.scrollTop;
    const distance = targetTop - startTop;
    if (Math.abs(distance) < 2) {
      mainEl.scrollTop = targetTop;
      return;
    }

    isAnimatingScrollRef.current = true;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      mainEl.scrollTop = startTop + distance * easeInOutCubic(progress);

      if (progress < 1) {
        scrollAnimRafRef.current = requestAnimationFrame(step);
      } else {
        mainEl.scrollTop = targetTop;
        scrollAnimRafRef.current = null;
        setTimeout(() => {
          isAnimatingScrollRef.current = false;
        }, 20);
      }
    };

    scrollAnimRafRef.current = requestAnimationFrame(step);
  }, []);

  const scrollToSpecs = useCallback(() => {
    const targetEl = specsSectionRef.current;
    if (!targetEl) return;
    animateScrollTo(Math.max(0, targetEl.offsetTop), 350);
  }, [animateScrollTo]);

  const hasAuction = Boolean(auction);

  useEffect(() => {
    const mainEl = mainContentRef.current;
    if (!mainEl || !hasAuction) return undefined;

    const handleWheel = (e) => {
      if (Math.abs(e.deltaY) < 4 || e.ctrlKey) return;
      if (
        e.target instanceof Element &&
        e.target.closest('[role="dialog"], [role="listbox"]')
      ) {
        return;
      }

      const sections = Array.from(mainEl.querySelectorAll(':scope > section'));
      if (sections.length === 0) return;

      if (isAnimatingScrollRef.current) {
        e.preventDefault();
        return;
      }

      const scrollTop = mainEl.scrollTop;
      const viewHeight = mainEl.clientHeight;
      const direction = e.deltaY > 0 ? 1 : -1;

      let currentIdx = 0;
      for (let i = 0; i < sections.length; i += 1) {
        if (sections[i].offsetTop <= scrollTop + 12) {
          currentIdx = i;
        }
      }

      const currentSection = sections[currentIdx];
      const sectionTop = currentSection.offsetTop;
      const sectionBottom = sectionTop + currentSection.offsetHeight;

      if (direction > 0 && scrollTop + viewHeight < sectionBottom - 8) return;
      if (direction < 0 && scrollTop > sectionTop + 8) return;

      const nextIdx = Math.max(0, Math.min(sections.length - 1, currentIdx + direction));
      if (nextIdx === currentIdx) return;

      e.preventDefault();
      animateScrollTo(sections[nextIdx].offsetTop, 350);
    };

    mainEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      mainEl.removeEventListener('wheel', handleWheel);
      if (scrollAnimRafRef.current) {
        cancelAnimationFrame(scrollAnimRafRef.current);
        scrollAnimRafRef.current = null;
      }
      isAnimatingScrollRef.current = false;
    };
  }, [animateScrollTo, isLoading, hasAuction]);

  const handleNavigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.location.href = path;
    }
  };

  // Fetch auction details (lần tải đầu tiên)
  useEffect(() => {
    let isMounted = true;
    const cachedAuction = selectAuctionById(reduxStore?.getState(), auctionId);

    const fetchDetail = async () => {
      if (cachedAuction) {
        await Promise.resolve();
        if (!isMounted) return;
        setAuction((prev) => prev || cachedAuction);
        setIsLoading(false);
      } else {
        setIsLoading(true);
      }
      const isPreviewMock =
        auctionId === 'preview' ||
        (typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('mock') === '1');

      if (isPreviewMock) {
        if (isMounted) {
          setAuction(AUCTION_ROOM_PREVIEW_MOCK);
          setIsLoading(false);
        }
        return;
      }

      try {
        const res = await getAuctionDetail(auctionId);
        if (isMounted) {
          if (res?.success && res?.data) {
            setAuction(res.data);
            dispatch(upsertAuctionDetail(res.data));
          } else if (!cachedAuction) {
            setAuction(null);
          }
        }
      } catch (err) {
        console.error('Không thể tải chi tiết phiên đấu giá:', err);
        if (isMounted && !cachedAuction) {
          setAuction(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [auctionId, dispatch, reduxStore]);

  // Fetch full product gallery images from catalog-service so all seller-uploaded images are displayed
  useEffect(() => {
    if (auction?.title && typeof document !== 'undefined') {
      document.title = `${auction.title} | Đấu giá NEXUS`;
    }
    if (auction?.id && auction?.slug && !isTestEnvironment() && typeof window !== 'undefined') {
      const canonical = toAuctionPath(auction);
      if (
        canonical.startsWith('/auctions/') &&
        window.location.pathname.startsWith('/auctions/') &&
        window.location.pathname !== canonical
      ) {
        window.history.replaceState({}, '', `${canonical}${window.location.search || ''}`);
      }
    }
  }, [auction]);

  const auctionProductId = auction?.productId ?? auction?.product_id ?? null;
  const auctionTitleSnapshot = auction?.title ?? auction?.productName ?? '';
  useEffect(() => {
    if (!auctionProductId || isTestEnvironment()) return undefined;
    const isPreviewMock =
      auctionId === 'preview' ||
      (typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('mock') === '1');
    if (isPreviewMock) return undefined;

    let active = true;
    getProductById(auctionProductId)
      .then((product) => {
        if (!active || !product) return;
        const rawImgs = Array.isArray(product.images) ? product.images : [];
        const mapped = rawImgs
          .map((img, idx) => {
            const url = typeof img === 'string' ? img : img?.url ?? img?.imageUrl ?? img?.image_url;
            if (!url) return null;
            return {
              url,
              title: (typeof img === 'object' && img?.title) || product.name || auctionTitleSnapshot || `Ảnh ${idx + 1}`,
              tag: (typeof img === 'object' && img?.tag) || (idx === 0 ? 'Góc chính' : `Góc ${idx + 1}`),
            };
          })
          .filter(Boolean);
        if (mapped.length > 0) {
          setProductGalleryState({ productId: auctionProductId, images: mapped });
        } else if (product.thumbnail || product.primaryImageUrl || product.primary_image_url) {
          setProductGalleryState({
            productId: auctionProductId,
            images: [
              {
                url: product.thumbnail || product.primaryImageUrl || product.primary_image_url,
                title: product.name || auctionTitleSnapshot || 'Ảnh vật phẩm đấu giá',
                tag: 'Góc chính',
              },
            ],
          });
        }
      })
      .catch(() => {
        // Fallback to auction snapshot image
      });

    return () => {
      active = false;
    };
  }, [auctionId, auctionProductId, auctionTitleSnapshot]);

  const auctionSellerId = auction?.sellerId ?? auction?.seller_id ?? auction?.seller?.id ?? null;
  useEffect(() => {
    const fetchKey = auctionProductId || auctionSellerId;
    if (!fetchKey || isTestEnvironment()) return undefined;
    const isPreviewMock =
      auctionId === 'preview' ||
      (typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('mock') === '1');
    if (isPreviewMock) return undefined;

    let active = true;
    const resolveSeller = async () => {
      try {
        let resolvedId = auctionSellerId;
        let resolvedStoreId = auctionSellerId;
        let resolvedName = null;
        let resolvedAvatar = null;
        let resolvedLocation = null;
        let resolvedRating = null;
        let resolvedReviewCount = 0;

        const cleanAvatar = (url) => {
          if (!url || typeof url !== 'string') return null;
          const trimmed = url.trim();
          if (!trimmed || trimmed.includes('photo-1507003211169-0a1dd7228f2d')) return null;
          return trimmed;
        };

        if (auctionProductId) {
          const info = await getProductSellerInfo(auctionProductId);
          if (info) {
            const sellerObj = info.seller || {};
            const storeObj = info.store || {};
            const ratingObj =
              storeObj.rating && typeof storeObj.rating === 'object'
                ? storeObj.rating
                : info.rating && typeof info.rating === 'object'
                  ? info.rating
                  : null;

            resolvedId =
              sellerObj.id ||
              info.sellerId ||
              info.seller_id ||
              resolvedId;
            resolvedStoreId =
              storeObj.id ||
              info.storeId ||
              info.store_id ||
              resolvedId;
            resolvedName =
              storeObj.name ||
              storeObj.storeName ||
              storeObj.store_name ||
              info.storeName ||
              info.store_name ||
              sellerObj.name ||
              sellerObj.fullName ||
              info.name ||
              info.fullName ||
              null;
            resolvedAvatar =
              cleanAvatar(storeObj.logoUrl || storeObj.logo_url || storeObj.avatar || storeObj.avatarUrl) ||
              cleanAvatar(sellerObj.avatar || sellerObj.avatarUrl || sellerObj.avatar_url) ||
              cleanAvatar(info.avatarUrl || info.avatar_url || info.avatar);
            resolvedLocation =
              storeObj.location ||
              storeObj.address ||
              info.location ||
              info.address ||
              info.province ||
              null;
            resolvedRating =
              ratingObj?.averageRating ??
              ratingObj?.average_rating ??
              (typeof info.rating === 'number' || typeof info.rating === 'string' ? info.rating : null) ??
              info.averageRating ??
              null;
            resolvedReviewCount =
              ratingObj?.totalReviews ??
              ratingObj?.total_reviews ??
              info.reviewCount ??
              info.totalReviews ??
              0;
          }
        }

        const profileLookupId = resolvedId || auctionSellerId;
        if (profileLookupId && (!resolvedAvatar || !resolvedName || !resolvedLocation)) {
          const profile = await getPublicUserProfile(profileLookupId);
          if (profile) {
            resolvedId = resolvedId || profile.id || profileLookupId;
            resolvedStoreId = resolvedStoreId || profile.storeId || profile.id || profileLookupId;
            resolvedName =
              resolvedName ||
              profile.store_name ||
              profile.storeName ||
              profile.fullName ||
              profile.full_name ||
              profile.name ||
              null;
            resolvedAvatar =
              resolvedAvatar ||
              cleanAvatar(
                profile.storeAvatar ||
                  profile.store_avatar ||
                  profile.logoUrl ||
                  profile.logo_url ||
                  profile.avatarUrl ||
                  profile.avatar_url ||
                  profile.avatar
              );
            resolvedLocation =
              resolvedLocation ||
              profile.address ||
              profile.province ||
              profile.location ||
              null;
          }
        }

        if (active && (resolvedName || resolvedAvatar || resolvedId)) {
          setSellerProfileState({
            key: fetchKey,
            data: {
              id: resolvedId || auctionSellerId,
              sellerId: resolvedId || auctionSellerId,
              storeId: resolvedStoreId || resolvedId || auctionSellerId,
              name: resolvedName || 'Đối tác đấu giá NEXUS',
              avatar: resolvedAvatar,
              location: resolvedLocation,
              rating: resolvedRating,
              reviewCount: resolvedReviewCount,
            },
          });
        }
      } catch {
        // Fallback cleanly to auction.seller if available
      }
    };

    resolveSeller();
    return () => {
      active = false;
    };
  }, [auctionId, auctionProductId, auctionSellerId]);

  // Fetch settlement summary khi phiên đấu giá đã kết thúc (trừ phiên CANCELLED)
  const auctionStatusUpper = String(auction?.status || '').toUpperCase();
  const auctionClosed = isAuctionClosed(auction?.status);
  const shouldFetchSettlement = auctionClosed && auctionStatusUpper !== 'CANCELLED';
  useEffect(() => {
    if (!resolvedAuctionId || !shouldFetchSettlement) return undefined;
    const isPreviewMock =
      auctionId === 'preview' ||
      (typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('mock') === '1');
    if (isPreviewMock) return undefined;

    let active = true;
    let retryTimer = null;
    let attempts = 0;

    const fetchSettlement = async () => {
      setSettlementLoading(true);
      try {
        const res = await getAuctionSettlement(resolvedAuctionId);
        if (active && res?.success && res?.data) {
          setSettlement(res.data);
          return;
        }
      } catch (err) {
        const status = Number(err?.status ?? err?.statusCode ?? 0);
        const isNonRetryable =
          status === 404 ||
          status === 422 ||
          err?.code === 'AUC_020';
        if (!isNonRetryable) {
          console.error('Không thể tải thông tin chốt phiên:', err);
        }
        if (active && !isNonRetryable && !isTestEnvironment() && attempts < 4) {
          attempts += 1;
          retryTimer = setTimeout(fetchSettlement, 2500);
        }
      } finally {
        if (active) setSettlementLoading(false);
      }
    };

    fetchSettlement();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [auctionId, resolvedAuctionId, shouldFetchSettlement]);

  // Tải thêm lịch sử đặt giá phòng đấu giá (Mới nhất)
  const handleLoadMoreRoomBids = useCallback(
    async (nextSize, nextSort = bidSort) => {
      if (!resolvedAuctionId) return;
      setBidSize(nextSize);
      setIsLoadingBids(true);
      try {
        const items = await getAuctionBids(resolvedAuctionId, {
          sort: nextSort,
          size: nextSize,
        });
        setAuction((prev) => (prev ? { ...prev, bids: items } : prev));
      } catch (err) {
        console.error('Không thể tải lịch sử đặt giá:', err);
      } finally {
        setIsLoadingBids(false);
      }
    },
    [resolvedAuctionId, bidSort]
  );

  const handleBidSortChange = useCallback(
    async (nextSort) => {
      setBidSort(nextSort);
      await handleLoadMoreRoomBids(bidSize, nextSort);
    },
    [bidSize, handleLoadMoreRoomBids]
  );

  // Chuyển tab giữa Mới nhất (phòng đấu giá) và Lịch sử đặt giá (cá nhân)
  const handleBidTabChange = useCallback(
    async (nextTab) => {
      setBidHistoryTab(nextTab);
      if (nextTab === 'MY_BIDS') {
        const hasSession = Boolean(
          getAccessToken() ||
            getRefreshToken() ||
            (typeof window !== 'undefined' &&
              (window.sessionStorage?.getItem('nexus_user') ||
                window.localStorage?.getItem('nexus_user')))
        );
        if (!hasSession) {
          setMyBids([]);
          setMyBidsError('Vui lòng đăng nhập để xem lịch sử đặt giá cá nhân.');
          return;
        }
        setMyBidSize(BID_PAGE_STEP);
        setIsLoadingMyBids(true);
        setMyBidsError(null);
        try {
          const data = await getMyBids({ page: 0, size: 100 });
          const allMyBids = Array.isArray(data?.items) ? data.items : [];
          const currentAuctionBids = resolvedAuctionId
            ? allMyBids.filter((bid) => String(bid.auctionId) === String(resolvedAuctionId))
            : allMyBids;
          setMyBids(currentAuctionBids);
        } catch (err) {
          const msg =
            err?.status === 401
              ? 'Vui lòng đăng nhập để xem lịch sử đặt giá cá nhân.'
              : err?.status === 403
                ? 'Tài khoản hiện tại không có quyền xem lịch sử đặt giá cá nhân.'
                : err?.message || 'Không thể tải lịch sử đặt giá của bạn.';
          setMyBidsError(msg);
        } finally {
          setIsLoadingMyBids(false);
        }
      }
    },
    [resolvedAuctionId]
  );

  // Realtime: WebSocket STOMP (/ws/auctions -> /topic/auctions/{id}) + Polling fallback
  const postponeWatchdogRef = useRef(() => {});
  const refreshSnapshotRef = useRef(() => {});

  const handleSnapshot = useCallback(({ auction: fresh, bids }) => {
    setAuction((prev) => {
      if (!prev) return prev;
      const wasLeading = Boolean(prev.isLeading || prev.bids?.[0]?.isMine);
      const nextBids = bids ?? fresh.bids ?? prev.bids;
      const nowLeading =
        fresh.isLeading !== undefined
          ? Boolean(fresh.isLeading)
          : Boolean(nextBids?.[0]?.isMine);
      if (wasLeading && !nowLeading && !isAuctionClosed(fresh.status ?? prev.status)) {
        const minNext =
          fresh.minimumNextBid ??
          (fresh.currentHighestBid ?? prev.currentHighestBid ?? 0) +
            (fresh.minimumBidIncrement ?? prev.minimumBidIncrement ?? 250000);
        setOutbidAlert(`Mức đặt tối thiểu tiếp theo là ${formatVND(minNext)}.`);
      } else if (nowLeading) {
        setOutbidAlert(null);
      }
      return {
        ...prev,
        ...definedOnly(fresh),
        bids: nextBids,
      };
    });
  }, []);

  const handleSocketUpdate = useCallback((update) => {
    if (!update || typeof update !== 'object') return;
    postponeWatchdogRef.current?.();

    const latestBidRaw = update.latest_bid ?? update.latestBid;
    const currentUserId = getAuthUser()?.id;
    const latestBidderId = latestBidRaw?.bidder_id ?? latestBidRaw?.bidderId ?? null;
    const isMineLatest =
      latestBidRaw && typeof latestBidRaw === 'object'
        ? latestBidRaw.is_mine !== undefined
          ? Boolean(latestBidRaw.is_mine)
          : Boolean(
              currentUserId &&
                latestBidderId &&
                String(currentUserId) === String(latestBidderId)
            )
        : null;

    setAuction((prev) => {
      if (!prev) return prev;
      const nextPrice = Number(update.current_price ?? update.currentPrice);
      const nextMinBid = Number(update.minimum_next_bid ?? update.minimumNextBid);
      const nextBidCount = Number(update.bid_count ?? update.bidCount);
      const nextUniqueBidders = Number(update.unique_bidder_count ?? update.uniqueBidderCount);
      const nextEndTime = update.end_time ?? update.endTime ?? prev.endTime;
      const nextEndsIn = Number(update.ends_in_seconds ?? update.endsInSeconds);
      const nextExtCount = Number(update.extension_count ?? update.extensionCount);
      const nextStatus = update.status ?? prev.status;
      const endsAtMs = Number.isFinite(nextEndsIn)
        ? Date.now() + Math.max(0, nextEndsIn) * 1000
        : nextEndTime
          ? new Date(nextEndTime).getTime()
          : prev.endsAtMs;

      const wasLeading = Boolean(prev.isLeading || prev.bids?.[0]?.isMine);
      let nextBids = prev.bids || [];
      if (latestBidRaw && typeof latestBidRaw === 'object') {
        const normalizedLatest = normalizeBid({
          ...latestBidRaw,
          is_mine: Boolean(isMineLatest),
          is_winning: true,
        });
        if (normalizedLatest && !nextBids.some((b) => b.id === normalizedLatest.id)) {
          nextBids = [
            normalizedLatest,
            ...nextBids.map((b) => ({ ...b, isWinning: false, badge: 'Bị vượt giá' })),
          ];
        }
      }

      const resolvedPrice = Number.isFinite(nextPrice) ? nextPrice : prev.currentHighestBid;
      const step = prev.bidStep ?? prev.minimumBidIncrement ?? prev.bidIncrement ?? 250000;
      const resolvedMinBid = Number.isFinite(nextMinBid)
        ? nextMinBid
        : (resolvedPrice ?? 0) + step;

      if (isMineLatest === false && wasLeading && !isAuctionClosed(nextStatus)) {
        setOutbidAlert(`Mức đặt tối thiểu tiếp theo là ${formatVND(resolvedMinBid)}.`);
      } else if (isMineLatest === true) {
        setOutbidAlert(null);
      }

      return {
        ...prev,
        status: nextStatus,
        currentHighestBid: resolvedPrice,
        minimumNextBid: resolvedMinBid,
        bidCount: Number.isFinite(nextBidCount) ? nextBidCount : prev.bidCount,
        uniqueBidderCount: Number.isFinite(nextUniqueBidders)
          ? nextUniqueBidders
          : prev.uniqueBidderCount,
        endTime: nextEndTime,
        endsInSeconds: Number.isFinite(nextEndsIn) ? nextEndsIn : prev.endsInSeconds,
        endsAtMs: Number.isFinite(endsAtMs) ? endsAtMs : prev.endsAtMs,
        extensionCount: Number.isFinite(nextExtCount) ? nextExtCount : prev.extensionCount,
        antiSnipingExtended: Boolean(update.anti_sniping_extended ?? update.antiSnipingExtended),
        isLeading: isMineLatest !== null ? isMineLatest : prev.isLeading,
        bids: nextBids,
      };
    });

    if (latestBidRaw && typeof latestBidRaw === 'object' && resolvedAuctionId) {
      setMyBids((prev) => {
        if (prev.length === 0 && !isMineLatest) return prev;
        const demoted = prev.map((b) =>
          String(b.auctionId) === String(resolvedAuctionId) && b.status === 'WINNING'
            ? { ...b, status: 'OUTBID', isWinning: false }
            : b
        );
        if (!isMineLatest) return demoted;
        const bidId = latestBidRaw.id ?? latestBidRaw.bid_id;
        if (bidId && demoted.some((b) => String(b.id) === String(bidId))) {
          return demoted.map((b) =>
            String(b.id) === String(bidId)
              ? { ...b, status: 'WINNING', isWinning: true }
              : b
          );
        }
        return [
          {
            id: bidId ?? `ws-my-bid-${Date.now()}`,
            auctionId: resolvedAuctionId,
            productName: update.title ?? update.product_name ?? 'Phiên đấu giá',
            amount: Number(latestBidRaw.amount ?? update.current_price ?? 0),
            status: 'WINNING',
            isWinning: true,
            isMine: true,
            placedAt: latestBidRaw.placed_at ?? latestBidRaw.placedAt ?? new Date().toISOString(),
          },
          ...demoted,
        ];
      });
    }
  }, [resolvedAuctionId]);

  const handleSocketReconnect = useCallback(() => {
    refreshSnapshotRef.current?.({ includeBids: true });
  }, []);

  const { connected: wsConnected, status: wsStatus } = useAuctionSocket({
    auctionId: resolvedAuctionId,
    enabled: Boolean(auction && resolvedAuctionId) && !isAuctionClosed(auction?.status),
    onUpdate: handleSocketUpdate,
    onReconnect: handleSocketReconnect,
  });

  const { refresh, postpone, connection: pollConnection } = useAuctionPolling({
    auctionId: resolvedAuctionId,
    enabled: Boolean(auction && resolvedAuctionId),
    wsConnected,
    knownBidCount: auction?.bidCount,
    intervalMs: wsConnected ? AUCTION_WS_WATCHDOG_INTERVAL_MS : AUCTION_POLL_INTERVAL_MS,
    onSnapshot: handleSnapshot,
  });

  useEffect(() => {
    postponeWatchdogRef.current = postpone;
    refreshSnapshotRef.current = refresh;
  }, [postpone, refresh]);

  const connection = wsConnected ? 'live' : pollConnection;
  const realtimeMode = wsConnected
    ? 'ws'
    : connection === 'reconnecting' || wsStatus === 'reconnecting'
      ? 'reconnecting'
      : 'polling';

  useEffect(() => {
    if (!auction || auctionClosed || isTestEnvironment()) return undefined;
    const endMs =
      typeof auction.endsAtMs === 'number' && Number.isFinite(auction.endsAtMs)
        ? auction.endsAtMs
        : auction.endTime
          ? new Date(auction.endTime).getTime()
          : 0;
    if (!endMs) return undefined;
    const delay = Math.max(1200, endMs - Date.now() + 1500);
    const timer = setTimeout(() => {
      refresh();
    }, Math.min(delay, 2147483647));
    return () => clearTimeout(timer);
  }, [auction, auctionClosed, refresh]);

  const handleViewAndPayWonOrder = useCallback(
    async (settlementData) => {
      if (isOpeningWonOrder) return;
      setIsOpeningWonOrder(true);
      setWonOrderError(null);
      try {
        const order = await ensureAuctionOrder(settlementData || settlement, auction);
        if (order?.id) {
          dispatch(upsertOrderDetail(order));
          handleNavigate(`/orders/${order.id}`);
          return;
        }
        handleNavigate('/orders?channel=AUCTION_WIN');
      } catch (err) {
        setWonOrderError(err?.message || 'Không thể mở đơn hàng đấu giá. Vui lòng thử lại.');
        handleNavigate('/orders?channel=AUCTION_WIN');
      } finally {
        setIsOpeningWonOrder(false);
      }
    },
    [auction, dispatch, isOpeningWonOrder, settlement]
  );

  const refreshWalletBalance = useCallback(async () => {
    if (!getAccessToken() || isTestEnvironment()) return;
    try {
      const wallet = await getWalletByType('BUYER', { allowFallback: false, noCache: true });
      if (wallet && typeof wallet.availableBalance === 'number') {
        setWalletBalance(wallet);
        setWalletBalanceError(false);
      } else {
        setWalletBalance(null);
        setWalletBalanceError(true);
      }
    } catch {
      setWalletBalance(null);
      setWalletBalanceError(true);
    }
  }, []);

  useEffect(() => {
    if (!getAccessToken() || isTestEnvironment()) return undefined;
    let active = true;
    getWalletByType('BUYER', { allowFallback: false, noCache: true })
      .then((wallet) => {
        if (!active) return;
        if (wallet && typeof wallet.availableBalance === 'number') {
          setWalletBalance(wallet);
          setWalletBalanceError(false);
        } else {
          setWalletBalance(null);
          setWalletBalanceError(true);
        }
      })
      .catch(() => {
        if (active) {
          setWalletBalance(null);
          setWalletBalanceError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Handle Placing a new Bid (Authenticated API: Cần JWT)
  const handlePlaceBid = async (amount) => {
    if (!auction || bidLockRef.current || isPlacingBid) return;
    const token = getAccessToken();
    if (!token) {
      const redirectPath = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
      if (window.nexusNavigate) {
        window.nexusNavigate(redirectPath);
      } else {
        window.location.assign(redirectPath);
      }
      return;
    }
    bidLockRef.current = true;
    setIsPlacingBid(true);
    setBidError(null);
    setWalletShortfall(null);
    setSuccessFeedback(null);
    setOutbidAlert(null);

    let placedSuccessfully = false;
    try {
      const res = await placeBid({
        auctionId: auction.id,
        amount,
      });

      if (res.success) {
        placedSuccessfully = true;
        const d = res.data || {};
        const confirmedAmount = Number(d.amount ?? d.current_price ?? d.currentPrice ?? amount);
        const confirmedPrice = Number(d.current_price ?? d.currentPrice ?? confirmedAmount);
        const isBuyNowSettled =
          Boolean(
            auction.buyNowPrice &&
              auction.buyNowPrice > (auction.currentHighestBid ?? 0) &&
              Number(amount) >= Number(auction.buyNowPrice)
          ) || String(d.status || '').toUpperCase() === 'SETTLED';
        const confirmedMinNext = Number(d.minimum_next_bid ?? d.minimumNextBid);
        const confirmedBidCount = Number(d.bid_count ?? d.bidCount);
        const confirmedExtCount = Number(d.extension_count ?? d.extensionCount);
        const confirmedEndsIn = Number(d.ends_in_seconds ?? d.endsInSeconds);
        const confirmedEndTime = d.end_time ?? d.endTime;

        setAuction((prev) => {
          if (!prev) return prev;
          const step =
            prev.bidStep ?? prev.minimumBidIncrement ?? prev.bidIncrement ?? 250000;
          const resolvedPrice = Number.isFinite(confirmedPrice)
            ? Math.max(prev.currentHighestBid ?? 0, confirmedPrice)
            : prev.currentHighestBid;
          const resolvedMinNext = Number.isFinite(confirmedMinNext)
            ? confirmedMinNext
            : resolvedPrice + step;
          const nextEndsAtMs = Number.isFinite(confirmedEndsIn)
            ? Date.now() + Math.max(0, confirmedEndsIn) * 1000
            : confirmedEndTime
              ? new Date(confirmedEndTime).getTime()
              : prev.endsAtMs;

          const currentUserName = getAuthUser()?.name || 'Bạn';
          const optimisticBid = normalizeBid({
            id: d.bid_id ?? d.id ?? `bid-${Date.now()}`,
            bidder_id: getAuthUser()?.id ?? null,
            masked_bidder_name: currentUserName,
            amount: resolvedPrice,
            placed_at: new Date().toISOString(),
            is_mine: true,
            is_winning: true,
          });
          const prevBids = Array.isArray(prev.bids) ? prev.bids : [];
          const nextBids =
            optimisticBid && !prevBids.some((b) => String(b.id) === String(optimisticBid.id))
              ? [
                  optimisticBid,
                  ...prevBids.map((b) => ({ ...b, isWinning: false, badge: 'Bị vượt giá' })),
                ]
              : prevBids;

          return {
            ...prev,
            status: isBuyNowSettled ? 'SETTLED' : prev.status,
            endedByBuyNow: isBuyNowSettled ? true : prev.endedByBuyNow,
            winnerId: isBuyNowSettled ? (getAuthUser()?.id ?? prev.winnerId) : prev.winnerId,
            finalPrice: isBuyNowSettled ? resolvedPrice : prev.finalPrice,
            currentHighestBid: resolvedPrice,
            minimumNextBid: resolvedMinNext,
            bidCount: Number.isFinite(confirmedBidCount)
              ? confirmedBidCount
              : Math.max((prev.bidCount ?? 0) + 1, nextBids.length),
            extensionCount: Number.isFinite(confirmedExtCount)
              ? confirmedExtCount
              : prev.extensionCount,
            endTime: confirmedEndTime ?? prev.endTime,
            endsInSeconds: Number.isFinite(confirmedEndsIn)
              ? confirmedEndsIn
              : prev.endsInSeconds,
            endsAtMs: Number.isFinite(nextEndsAtMs) ? nextEndsAtMs : prev.endsAtMs,
            antiSnipingExtended:
              Boolean(d.anti_sniping_extended ?? d.antiSnipingExtended) ||
              prev.antiSnipingExtended,
            isLeading: true,
            myDepositStatus: prev.depositRequired ? 'HELD' : prev.myDepositStatus,
            bids: nextBids,
          };
        });

        setMyBids((prev) => {
          const bidId = d.bid_id ?? d.id ?? `local-my-bid-${Date.now()}`;
          const demoted = prev.map((b) =>
            String(b.auctionId) === String(auction.id) && b.status === 'WINNING'
              ? { ...b, status: 'OUTBID', isWinning: false }
              : b
          );
          if (demoted.some((b) => String(b.id) === String(bidId))) {
            return demoted;
          }
          return [
            {
              id: bidId,
              auctionId: auction.id,
              productName: auction.title || 'Phiên đấu giá',
              amount: Number.isFinite(confirmedAmount) ? confirmedAmount : amount,
              status: isBuyNowSettled ? 'WON' : 'WINNING',
              isWinning: true,
              isMine: true,
              placedAt: new Date().toISOString(),
            },
            ...demoted,
          ];
        });

        const displayAmount = Number.isFinite(confirmedAmount) ? confirmedAmount : amount;
        setSuccessFeedback(
          isBuyNowSettled
            ? `Mua ngay thành công ở mức ${formatVND(displayAmount)}! Phiên đấu giá đã khép lại và bạn là người thắng cuộc.`
            : `Đặt giá thành công ở mức ${formatVND(displayAmount)}! Bạn hiện là người trả giá cao nhất.`
        );
        setTimeout(() => setSuccessFeedback(null), 5000);
      }
    } catch (err) {
      const rawMsg = err?.message || '';
      const isForbiddenSeller =
        err?.status === 403 ||
        err?.statusCode === 403 ||
        /insufficient_scope|403|forbidden/i.test(String(rawMsg)) ||
        (getAuthUser()?.role === 'SELLER' && /an error occurred/i.test(String(rawMsg)));
      const msg = isForbiddenSeller
        ? 'Tài khoản Người bán (SELLER) hiện không có quyền đặt giá đấu giá. Vui lòng sử dụng tài khoản Người mua (BUYER).'
        : !rawMsg || /^an error occurred/i.test(String(rawMsg).trim())
          ? 'Không thể đặt giá thầu. Vui lòng kiểm tra quyền tài khoản hoặc thử lại.'
          : rawMsg;
      setBidError(msg);
      if (
        err?.code === 'AUC_031' ||
        /AUC_031|INSUFFICIENT_WALLET_BALANCE|số dư/i.test(String(msg))
      ) {
        const currentAvail =
          walletBalance && typeof walletBalance.availableBalance === 'number'
            ? walletBalance.availableBalance
            : 0;
        const suggestedShortfall = Math.max(10000, Number(amount || 0) - currentAvail);
        setWalletShortfall({
          shortfall: suggestedShortfall,
          message: msg,
        });
      }
    } finally {
      bidLockRef.current = false;
      setIsPlacingBid(false);
      // Nếu WebSocket đang kết nối và đặt giá thành công, STOMP đã đẩy bản tin chuẩn về phòng đấu giá nên tránh bắn trùng 2 GET request
      if (!wsConnected || !placedSuccessfully) {
        refresh();
      } else {
        postpone();
      }
      refreshWalletBalance();
    }
  };

  const handleQuickTopUp = async (shortfallAmount = 0) => {
    if (!auction || topUpLockRef.current || isToppingUp) return;
    const token = getAccessToken();
    if (!token) {
      const redirectPath = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
      if (window.nexusNavigate) {
        window.nexusNavigate(redirectPath);
      } else {
        window.location.assign(redirectPath);
      }
      return;
    }

    const currentPath =
      typeof window !== 'undefined' && window.location?.pathname?.startsWith('/auctions/')
        ? window.location.pathname
        : toAuctionPath(auction);
    try {
      sessionStorage.setItem(
        'nexus_return_to_auction',
        JSON.stringify({
          path: currentPath,
          auctionId: auction.id,
          title: auction.title || '',
        })
      );
    } catch {
      // ignore sessionStorage failure
    }

    const rawAmount = Number(shortfallAmount) || 0;
    if (rawAmount <= 0) {
      handleNavigate('/wallet?tab=topup');
      return;
    }

    const topUpAmount = Math.max(10000, Math.ceil(rawAmount / 1000) * 1000);
    topUpLockRef.current = true;
    setIsToppingUp(true);
    try {
      const res = await initiateTopUp({
        amount: topUpAmount,
        walletType: 'BUYER',
      });
      if (res?.paymentUrl) {
        window.location.assign(res.paymentUrl);
        return;
      }
      handleNavigate('/wallet?tab=topup');
    } catch {
      handleNavigate('/wallet?tab=topup');
    } finally {
      topUpLockRef.current = false;
      setIsToppingUp(false);
    }
  };

  const handleBuyNow = async (price) => {
    if (!auction) return;
    return handlePlaceBid(price || auction.buyNowPrice);
  };

  const productGalleryImages = useMemo(
    () =>
      productGalleryState.productId === auctionProductId ? productGalleryState.images : [],
    [productGalleryState, auctionProductId]
  );

  const effectiveImages = useMemo(() => {
    if (!auction) return [];
    const base = Array.isArray(auction.images) ? auction.images : [];
    const combined = productGalleryImages.length > 0 ? [...productGalleryImages, ...base] : base;
    const seen = new Set();
    const deduped = [];
    for (const img of combined) {
      const url = typeof img === 'string' ? img : img?.url ?? img?.imageUrl ?? img?.image_url;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      deduped.push(
        typeof img === 'string'
          ? {
              url,
              title: auction.title || 'Ảnh vật phẩm đấu giá',
              tag: deduped.length === 0 ? 'Góc chính' : `Góc ${deduped.length + 1}`,
            }
          : img
      );
    }
    if (deduped.length === 0 && (auction.imageUrl || auction.image_url || auction.thumbnail)) {
      deduped.push({
        url: auction.imageUrl || auction.image_url || auction.thumbnail,
        title: auction.title || 'Ảnh vật phẩm đấu giá',
        tag: 'Góc chính',
      });
    }
    return deduped;
  }, [auction, productGalleryImages]);

  const specsList = useMemo(() => (auction ? buildAuctionSpecs(auction) : []), [auction]);

  const bidHistory = useMemo(() => {
    if (!auction) return [];
    if (Array.isArray(auction.bids)) return auction.bids;
    if (Array.isArray(auction.recentBids)) return auction.recentBids;
    return [];
  }, [auction]);

  const uniqueBiddersFromHistory = useMemo(
    () =>
      new Set(
        bidHistory
          .map((b) => {
            if (b?.bidderId) return `id:${b.bidderId}`;
            const base =
              b?.baseBidderName ||
              String(b?.bidderName || '')
                .replace(/\s*\(Bạn\)\s*$/i, '')
                .trim();
            return base ? `name:${base}` : null;
          })
          .filter(Boolean)
      ).size,
    [bidHistory]
  );

  if (isLoading) {
    return (
      <div
        style={NIMBUS_FONT_STYLE}
        className="font-nimbus bg-surface text-on-surface min-h-screen flex flex-col"
      >
        <CatalogHeader />
        <main id="main-content" className="flex-grow">
          <AuctionRoomSkeleton withHeader={false} />
        </main>
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </div>
    );
  }

  if (!auction) {
    return (
      <div
        style={NIMBUS_FONT_STYLE}
        className="font-nimbus bg-surface text-on-surface min-h-screen flex flex-col"
      >
        <CatalogHeader />
        <main
          id="main-content"
          className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-20 flex-grow flex items-center justify-center"
        >
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl p-8 sm:p-12 max-w-md w-full text-center space-y-4 shadow-2xs">
            <div className="w-16 h-16 rounded-full bg-surface-container flex items-center justify-center text-secondary mx-auto">
              <span aria-hidden="true" className="material-symbols-outlined text-[32px]">gavel</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
              Không tìm thấy phiên đấu giá
            </h1>
            <p className="text-xs sm:text-sm text-secondary leading-relaxed">
              Phiên đấu giá không tồn tại hoặc đã kết thúc
            </p>
            <div className="pt-2">
              <Button
                type="button"
                variant="brand"
                onClick={() => handleNavigate('/auctions')}
                className="bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold rounded-xl gap-2"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Quay lại danh sách đấu giá</span>
              </Button>
            </div>
          </div>
        </main>
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </div>
    );
  }

  const firstRowSpecs = specsList.slice(0, 4);
  const fifthSpec = specsList[4];
  const heroBgImage =
    effectiveImages[0]?.url ||
    auction.thumbnail ||
    'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1000&q=80';
  const secondBgImage =
    effectiveImages[1]?.url ||
    heroBgImage;
  const visibleBidHistory = bidHistory.slice(0, bidSize);
  const totalRecordedBids = Math.max(auction.bidCount ?? 0, bidHistory.length);
  const visibleMyBids = myBids.slice(0, myBidSize);
  const baseStartingPrice = auction.startingPrice ?? auction.startingBid ?? 0;
  const currentHighestPrice =
    auction.currentHighestBid ?? auction.currentBid ?? baseStartingPrice;
  const serverUniqueBidders = auction.uniqueBidderCount ?? auction.bidderCount ?? null;
  const bidderCount =
    serverUniqueBidders !== null && serverUniqueBidders !== undefined
      ? Math.max(Number(serverUniqueBidders) || 0, uniqueBiddersFromHistory)
      : uniqueBiddersFromHistory > 0
        ? uniqueBiddersFromHistory
        : (auction.bidCount ?? 0) > 0
          ? 1
          : 0;
  const rawViewerCount =
    auction.viewCount ??
    auction.viewsCount ??
    auction.viewerCount ??
    auction.watchersCount ??
    auction.watcherCount ??
    0;
  const viewerCount = Math.max(Number(rawViewerCount) || 0, bidderCount, 1);

  return (
    <div
      style={NIMBUS_FONT_STYLE}
      className="font-nimbus bg-surface text-on-surface h-screen overflow-hidden flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-[#1b1c1a] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* 1. Top Navigation Bar */}
      <CatalogHeader />

      {/* 2. Main Live Auction Room Scrollable Canvas (animated smooth section glide below header) */}
      <main
        id="main-content"
        ref={mainContentRef}
        style={{ WebkitOverflowScrolling: 'touch' }}
        className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain w-full"
      >
        {connection === 'reconnecting' && (
          <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10">
            <div
              role="status"
              className="mt-4 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px] text-amber-600 animate-spin">
                sync_problem
              </span>
              <span>Mất kết nối máy chủ đấu giá, đang thử đồng bộ lại. Giá hiển thị có thể chưa mới nhất.</span>
            </div>
          </div>
        )}

        {/* PHẦN (1): Ảnh sản phẩm + Title & Description đè lên khung + Giá animation góc dưới phải */}
        <section
          aria-label="Hình ảnh sản phẩm đấu giá"
          className="w-full min-h-full flex flex-col justify-center py-4 sm:py-6"
        >
          <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10">
            <AuctionMediaViewer
              images={effectiveImages}
              title={auction.title}
              description={
                auction.description ||
                'Vật phẩm tuyển chọn đã qua kiểm định nguồn gốc độc lập và được bảo vệ ký quỹ NEXUS.'
              }
              startingPrice={baseStartingPrice}
              currentPrice={currentHighestPrice}
              viewerCount={viewerCount}
              bidderCount={bidderCount}
            />
          </div>
        </section>

        {/* PHẦN (2): Trái dùng ảnh thứ 2 làm background + tối đa 5 thông số (tối đa 4/dòng, không cắt chữ) | Phải trong suốt không viền */}
        <section
          aria-label="Thông số nổi bật và đặt giá"
          className="w-full min-h-full flex items-center py-6 sm:py-8"
        >
          <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10">
            <ScrollRevealSection scrollRootRef={mainContentRef} className="w-full">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left: 2nd product image background + max 5 specs overlaid (max 4 per row, full wrap) */}
                <div className="lg:col-span-6 relative rounded-2xl overflow-hidden min-h-[380px] flex flex-col justify-end p-5 sm:p-6">
                  <img
                    src={secondBgImage}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/30"
                  />

                  <div className="relative z-10 space-y-3 text-white">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-white/75 block">
                        {auction.lotCode || 'LÔ ĐẤU GIÁ'} • {auction.category || 'Vật phẩm sưu tầm'}
                      </span>
                      <h2 className="text-lg sm:text-xl font-bold leading-snug mt-0.5 break-words">
                        {auction.title}
                      </h2>
                    </div>

                    {/* Row 1: tối đa 4 thuộc tính, xuống dòng đầy đủ không cắt chữ */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {firstRowSpecs.map((spec) => (
                        <div
                          key={spec.label}
                          className="rounded-xl bg-black/35 backdrop-blur-xs p-2.5 space-y-1"
                        >
                          <div className="flex items-start gap-1.5 text-[11px] text-white/75">
                            <span className="material-symbols-outlined text-[14px] text-brand shrink-0 mt-0.5">
                              {spec.icon}
                            </span>
                            <span className="break-words whitespace-normal leading-snug">
                              {spec.label}
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm font-semibold text-white break-words whitespace-normal leading-snug">
                            {spec.value}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Row 2: thuộc tính thứ 5 + nút xem thêm bảng chi tiết */}
                    {(fifthSpec || specsList.length > 5) && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-stretch">
                        {fifthSpec && (
                          <div className="sm:col-span-3 rounded-xl bg-black/35 backdrop-blur-xs p-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs text-white/80">
                              <span className="material-symbols-outlined text-[15px] text-brand shrink-0">
                                {fifthSpec.icon}
                              </span>
                              <span className="break-words whitespace-normal">{fifthSpec.label}:</span>
                            </div>
                            <span className="text-xs sm:text-sm font-semibold text-white break-words whitespace-normal">
                              {fifthSpec.value}
                            </span>
                          </div>
                        )}

                        {specsList.length > 5 && (
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label="Xem thêm thông số sản phẩm"
                            onClick={scrollToSpecs}
                            className="h-auto min-h-[42px] rounded-xl bg-black/35 hover:bg-black/55 text-white border-0 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[20px] text-brand">more_horiz</span>
                            <span className="text-xs font-medium text-white/90">Xem thêm</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Transparent Live Bidding Cockpit + Settlement Card */}
                <div className="lg:col-span-6 relative z-20 flex flex-col justify-between space-y-4">
                  <LiveBiddingCockpit
                    auction={auction}
                    onPlaceBid={handlePlaceBid}
                    onBuyNow={handleBuyNow}
                    isPlacingBid={isPlacingBid}
                    error={bidError}
                    successFeedback={successFeedback}
                    walletBalance={walletBalance}
                    walletBalanceError={walletBalanceError}
                    onRetryWalletBalance={refreshWalletBalance}
                    walletShortfall={walletShortfall}
                    onQuickTopUp={handleQuickTopUp}
                    isToppingUp={isToppingUp}
                    onClearShortfall={() => setWalletShortfall(null)}
                    realtimeMode={realtimeMode}
                    outbidAlert={outbidAlert}
                    onDismissOutbid={() => setOutbidAlert(null)}
                    transparent
                  />

                  {auctionClosed && (settlementLoading || settlement) && (
                    <Suspense fallback={null}>
                      <AuctionSettlementCard
                        settlement={settlement}
                        loading={settlementLoading}
                        onNavigate={handleNavigate}
                        onViewOrder={handleViewAndPayWonOrder}
                        isOpeningOrder={isOpeningWonOrder}
                        orderError={wonOrderError}
                      />
                    </Suspense>
                  )}
                </div>
              </div>
            </ScrollRevealSection>
          </div>
        </section>

        {/* PHẦN (3): Toàn bộ phần Thông số chi tiết + Lịch sử đặt giá dùng ảnh nền trải full width & height thiết bị */}
        <section
          ref={specsSectionRef}
          id="auction-specs-table"
          aria-label="Bảng thông số kỹ thuật chi tiết"
          className="relative w-full min-h-full overflow-hidden flex flex-col justify-center py-8 sm:py-10"
        >
          <img
            src={heroBgImage}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover blur-lg opacity-30 scale-105 pointer-events-none select-none"
          />

          <div className="relative z-10 w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 space-y-8">
            <ScrollRevealSection scrollRootRef={mainContentRef}>
                <div className="bg-transparent space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                      Thông số kỹ thuật chi tiết
                    </h2>
                    <span className="text-xs text-secondary font-medium">
                      {specsList.length} hạng mục thông số
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-on-surface/10 bg-transparent">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm bg-transparent">
                      <thead>
                        <tr className="border-b border-on-surface/15 text-secondary">
                          <th className="py-3 px-4 font-semibold w-1/3">Thông số</th>
                          <th className="py-3 px-4 font-semibold">Giá trị chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-on-surface/10">
                        {specsList.map((spec) => (
                          <tr key={spec.label} className="hover:bg-on-surface/5 transition-colors">
                            <td className="py-3 px-4 font-medium text-secondary flex items-center gap-2">
                              <span className="material-symbols-outlined text-[16px] text-brand shrink-0">
                                {spec.icon}
                              </span>
                              <span className="break-words whitespace-normal">{spec.label}</span>
                            </td>
                            <td className="py-3 px-4 font-semibold text-on-surface break-words whitespace-normal">
                              {spec.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </ScrollRevealSection>
          </div>
        </section>

        {/* PHẦN (4): Lịch sử đặt giá là một section riêng full width & height thiết bị */}
        <section
          id="auction-bid-history"
          aria-label="Khu vực lịch sử đặt giá"
          className="relative w-full min-h-full overflow-hidden flex flex-col justify-start pt-10 sm:pt-14 pb-10"
        >
          <img
            src={secondBgImage}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover blur-lg opacity-25 scale-105 pointer-events-none select-none"
          />

          <div className="relative z-10 w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10">
              {/* Transparent Bid History with Horizontal Dividers & Price Difference */}
              <ScrollRevealSection scrollRootRef={mainContentRef} className="relative z-10">
                <div aria-label="Lịch sử đặt giá" className="bg-transparent space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                        Lịch sử đặt giá
                      </h2>
                      <span className="text-xs sm:text-sm text-secondary tabular-nums">
                        {bidHistoryTab === 'MY_BIDS'
                          ? `${myBids.length} lượt đặt giá cá nhân`
                          : `${totalRecordedBids} lượt đặt giá được ghi nhận`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      {bidHistoryTab === 'LATEST' && (
                        <Select
                          id="live-auction-bid-sort"
                          ariaLabel="Sắp xếp lịch sử đặt giá"
                          icon="sort"
                          value={bidSort}
                          onValueChange={handleBidSortChange}
                          options={BID_SORT_OPTIONS}
                          size="sm"
                          triggerClassName="bg-[#FAF9F5]/95 border-[#EAEAEA] hover:border-[#C2410C]/45"
                          className="w-[185px]"
                        />
                      )}

                      <Tabs
                        value={bidHistoryTab}
                        onValueChange={handleBidTabChange}
                        className="w-auto"
                      >
                        <TabsList className="bg-surface-container-low/95 border-line">
                          <TabsTrigger
                            value="LATEST"
                            className="text-xs font-semibold"
                          >
                            Mới nhất
                          </TabsTrigger>
                          <TabsTrigger
                            value="MY_BIDS"
                            className="text-xs font-semibold"
                          >
                            Lịch sử đặt giá
                          </TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </div>
                  </div>

                  {bidHistoryTab === 'MY_BIDS' ? (
                    isLoadingMyBids ? (
                      <div className="py-8 text-center text-sm text-secondary border-y border-dashed border-on-surface/15">
                        Đang tải lịch sử đặt giá của bạn...
                      </div>
                    ) : myBidsError ? (
                      <div className="py-8 text-center space-y-2 border-y border-dashed border-on-surface/15">
                        <p className="text-sm text-secondary">{myBidsError}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleNavigate('/bids')}
                          className="text-xs font-semibold"
                        >
                          Xem trang lịch sử cá nhân
                        </Button>
                      </div>
                    ) : myBids.length === 0 ? (
                      <div className="py-8 text-center text-sm text-secondary border-y border-dashed border-on-surface/15">
                        Bạn chưa có lượt đặt giá nào cho sản phẩm này.
                      </div>
                    ) : (
                      <div className="divide-y divide-on-surface/15 border-y border-on-surface/15 bg-transparent">
                        {visibleMyBids.map((bid, idx) => {
                          const statusLabel =
                            bid.status === 'WINNING'
                              ? 'Đang dẫn đầu'
                              : bid.status === 'OUTBID'
                                ? 'Bị vượt giá'
                                : bid.status === 'WON'
                                  ? 'Đã thắng'
                                  : 'Không trúng';
                          const statusVariant =
                            bid.status === 'WINNING'
                              ? 'success'
                              : bid.status === 'OUTBID'
                                ? 'warning'
                                : bid.status === 'WON'
                                  ? 'warm'
                                  : 'secondary';
                          return (
                            <div
                              key={bid.id || `my-bid-${idx}`}
                              className="py-3.5 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-transparent"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-semibold text-on-surface truncate">
                                    {bid.productName}
                                  </span>
                                  <Badge variant={statusVariant}>{statusLabel}</Badge>
                                </div>
                                <span className="text-xs text-secondary tabular-nums block">
                                  {bid.placedAt
                                    ? new Date(bid.placedAt).toLocaleString('vi-VN')
                                    : 'Vừa xong'}
                                </span>
                              </div>

                              <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1">
                                <span className="text-sm sm:text-base font-bold text-on-surface tabular-nums">
                                  {formatVND(bid.amount ?? 0)}
                                </span>
                                {bid.auctionId && bid.auctionId !== resolvedAuctionId && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      handleNavigate(
                                        toAuctionPath({ id: bid.auctionId, slug: bid.auctionSlug })
                                      )
                                    }
                                    className="h-auto px-2 py-0.5 text-xs font-semibold text-brand"
                                  >
                                    Xem phiên
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : bidHistory.length === 0 ? (
                    <div className="py-8 text-center text-sm text-secondary border-y border-dashed border-on-surface/15 bg-transparent">
                      Chưa có lượt đặt giá nào. Hãy là người đầu tiên mở giá cho phiên đấu giá này.
                    </div>
                  ) : (
                    <div className="divide-y divide-on-surface/15 border-y border-on-surface/15 bg-transparent">
                      {visibleBidHistory.map((bid, idx) => {
                        const prevAmount =
                          idx < bidHistory.length - 1
                            ? bidHistory[idx + 1]?.amount ?? baseStartingPrice
                            : baseStartingPrice;
                        const diffAmount = Math.max(0, (bid.amount ?? 0) - prevAmount);
                        const isHighest = idx === 0;

                        return (
                          <div
                            key={bid.id || `${bid.bidderName}-${bid.amount}-${idx}`}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                              isHighest
                                ? 'my-1.5 px-3.5 py-4 rounded-xl bg-white border border-red-300 shadow-sm'
                                : 'py-3.5 px-1 bg-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                  isHighest
                                    ? 'bg-red-600 text-white ring-2 ring-red-400/50 shadow-xs'
                                    : 'bg-on-surface/10 text-secondary'
                                }`}
                              >
                                #{totalRecordedBids - idx}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`truncate ${
                                      isHighest
                                        ? 'text-sm sm:text-base font-bold text-on-surface'
                                        : 'text-sm font-semibold text-on-surface'
                                    }`}
                                  >
                                    {bid.bidderName || 'Nhà sưu tầm ẩn danh'}
                                  </span>
                                  {isHighest && (
                                    <Badge variant="destructive" className="text-[10px] font-bold">
                                      Dẫn đầu
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-xs text-secondary tabular-nums">
                                  {formatBidTimestamp(bid)}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-baseline sm:flex-col sm:items-end justify-between gap-1 pl-10 sm:pl-0">
                              <span
                                className={`tabular-nums ${
                                  isHighest
                                    ? 'text-lg sm:text-xl font-extrabold text-red-600 tracking-tight'
                                    : 'text-xs sm:text-sm font-medium text-neutral-500'
                                }`}
                              >
                                {formatVND(bid.amount ?? 0)}
                              </span>
                              <span className="text-xs font-medium text-emerald-700 tabular-nums">
                                {diffAmount > 0 ? `+${formatVND(diffAmount)} so với lượt trước` : 'Giá khởi điểm'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {bidHistoryTab === 'LATEST' &&
                    (bidHistory.length > visibleBidHistory.length ||
                      totalRecordedBids > visibleBidHistory.length) && (
                    <div className="pt-2 flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isLoadingBids}
                        onClick={() => handleLoadMoreRoomBids(bidSize + BID_PAGE_STEP)}
                        className="text-xs font-semibold"
                      >
                        {isLoadingBids ? 'Đang tải...' : 'Xem thêm lượt đặt giá'}
                      </Button>
                    </div>
                  )}

                  {bidHistoryTab === 'MY_BIDS' && myBids.length > visibleMyBids.length && (
                    <div className="pt-2 flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setMyBidSize((prev) => prev + BID_PAGE_STEP)}
                        className="text-xs font-semibold"
                      >
                        Xem thêm lượt đặt giá
                      </Button>
                    </div>
                  )}
                </div>
              </ScrollRevealSection>
          </div>
        </section>

        {/* PHẦN CUỐI (4): Liquid Glass Seller + Tiêu chuẩn ký quỹ bảo chứng NEXUS (nền trong suốt) + Footer */}
        <section
          aria-label="Người bán và tiêu chuẩn NEXUS"
          className="w-full min-h-full flex flex-col justify-between pt-6 sm:pt-8 space-y-8"
        >
          <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10">
            <ScrollRevealSection scrollRootRef={mainContentRef} className="space-y-8">
              <div aria-label="Chứng chỉ kiểm định">
                <LazySection minHeightClass="min-h-[140px]">
                  <Suspense fallback={null}>
                    <AuctionCertificateCard certificate={auction.inspectionCertificate} />
                  </Suspense>
                </LazySection>
              </div>

              <div aria-label="Thông tin người bán">
                <LazySection minHeightClass="min-h-[160px]">
                  <Suspense fallback={null}>
                    <AuctionSellerCard
                      seller={
                        (sellerProfileState.key &&
                          sellerProfileState.key === (auctionProductId || auctionSellerId) &&
                          sellerProfileState.data) ||
                        auction.seller ||
                        null
                      }
                      sellerId={auctionSellerId}
                      auctionId={auction.id}
                      auctionSlug={auction.slug}
                      auctionTitle={auction.title}
                      auctionThumbnail={effectiveImages?.[0]?.url || auction.imageUrl}
                      currentPrice={auction.currentHighestBid ?? auction.startingPrice}
                    />
                  </Suspense>
                </LazySection>
              </div>

              <div className="bg-transparent py-4 space-y-5">
          <h2 className="text-base sm:text-lg font-bold text-on-surface text-center sm:text-left">
            Tiêu chuẩn ký quỹ bảo chứng &amp; Đấu giá NEXUS
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full border border-surface-container-high flex items-center justify-center text-[#C2410C] shrink-0 font-bold text-sm">
                1
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">Đấu giá trực tuyến minh bạch</h3>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Mọi lượt đặt giá trên sàn đều được đồng bộ thời gian thực. Cơ chế chống giật thầu phút chót tự động gia hạn đồng hồ khi có lượt trả giá sát giờ.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full border border-surface-container-high flex items-center justify-center text-[#C2410C] shrink-0 font-bold text-sm">
                2
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">Bảo vệ ký quỹ độc lập</h3>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Khoản tiền trúng thầu được phong tỏa an toàn trong tài khoản ký quỹ trung gian và chỉ giải ngân cho người bán sau khi người mua xác nhận vật phẩm.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full border border-surface-container-high flex items-center justify-center text-[#C2410C] shrink-0 font-bold text-sm">
                3
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">48 giờ đồng kiểm &amp; Giải ngân</h3>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Mỗi nhà sưu tầm có trọn 48 giờ kể từ khi nhận hàng thực tế để kiểm tra tính xác thực và tình trạng vận hành trước khi hoàn tất thanh toán.
                </p>
              </div>
            </div>
              </div>
              </div>
            </ScrollRevealSection>
          </div>

          {/* Shared Master Footer */}
          <LazySection minHeightClass="min-h-[160px]">
            <Suspense fallback={null}>
              <CatalogFooter />
            </Suspense>
          </LazySection>
        </section>
      </main>
    </div>
  );
};

export default LiveAuctionRoomPage;

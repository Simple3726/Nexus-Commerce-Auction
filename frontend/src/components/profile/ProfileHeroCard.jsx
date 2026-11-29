import { useState, useRef, useEffect } from 'react';
import { DEFAULT_USER_AVATAR, getValidAvatar, isLegacyDefaultAvatar } from '../../api/user';
import { authApi, clearAuthCookies } from '../../api/auth';
import { uploadAvatarImage } from '../../api/media';
import { isImageFileCandidate } from '../../utils/imageUpload';
import {
  Card,
  CardContent,
  Button,
  Badge,
  Input,
  Label,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui';

const PRESET_AVATARS = [
  {
    id: 'p1',
    label: 'Doanh nhân hiện đại',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'p2',
    label: 'Nhà sưu tầm tối giản',
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'p3',
    label: 'Chuyên gia đồng hồ',
    url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'p4',
    label: 'Nhà đầu tư sáng tạo',
    url: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=300&q=80',
  },
];

export const ProfileHeroCard = ({ profile, onAvatarUpdate }) => {
  const [toastMessage, setToastMessage] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const effectiveInitialAvatar = getValidAvatar(profile?.avatar, profile?.alias || profile?.fullName || 'User');
  const [tempAvatar, setTempAvatar] = useState(effectiveInitialAvatar);
  const [urlInput, setUrlInput] = useState('');
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [fitMode, setFitMode] = useState('contain'); // 'contain' (giữ nguyên đầy đủ ảnh gốc) | 'cover'
  const [activeDrag, setActiveDrag] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef(null);
  const dragStartRef = useRef({ mouseX: 0, mouseY: 0, panX: 0, panY: 0, zoom: 1, aspect: 1 });

  const resetTransform = () => {
    setZoom(1);
    setAspect(1);
    setPanX(0);
    setPanY(0);
    setFitMode('contain');
    setActiveDrag(null);
  };

  const handleMouseDownPan = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setActiveDrag('pan');
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      panX,
      panY,
      zoom,
      aspect,
    };
  };

  const handleMouseDownHandle = (e, handleType) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setActiveDrag(handleType);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      panX,
      panY,
      zoom,
      aspect,
    };
  };

  const handleWheelZoom = (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.0012;
    setZoom((z) => Math.max(0.15, Math.min(4.5, +(z + delta).toFixed(3))));
  };

  useEffect(() => {
    if (!activeDrag) return;

    const handleMouseMove = (e) => {
      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;

      if (activeDrag === 'pan') {
        setPanX(dragStartRef.current.panX + dx);
        setPanY(dragStartRef.current.panY + dy);
      } else if (activeDrag === 'corner-br' || activeDrag === 'corner-tr') {
        const delta = (dx + dy) * 0.008;
        setZoom(Math.max(0.15, Math.min(4.5, +(dragStartRef.current.zoom + delta).toFixed(2))));
      } else if (activeDrag === 'corner-tl' || activeDrag === 'corner-bl') {
        const delta = (-dx + dy) * 0.008;
        setZoom(Math.max(0.15, Math.min(4.5, +(dragStartRef.current.zoom + delta).toFixed(2))));
      } else if (activeDrag === 'side-right') {
        const delta = dx * 0.008;
        setAspect(Math.max(0.4, Math.min(2.5, +(dragStartRef.current.aspect + delta).toFixed(2))));
      } else if (activeDrag === 'side-left') {
        const delta = -dx * 0.008;
        setAspect(Math.max(0.4, Math.min(2.5, +(dragStartRef.current.aspect + delta).toFixed(2))));
      }
    };

    const handleMouseUp = () => {
      setActiveDrag(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeDrag]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      clearAuthCookies();
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }));
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }));
      if (window.nexusNavigate) {
        window.nexusNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const handleDownloadCertificate = () => {
    showToast('Đã tải xuống Chứng nhận xác thực danh tính KYC (PDF)');
  };

  const handleOpenModal = () => {
    setTempAvatar(currentDisplayAvatar);
    setUrlInput('');
    resetTransform();
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setUrlInput('');
    resetTransform();
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isImageFileCandidate(file)) {
      showToast('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP, GIF, BMP, AVIF, HEIC...)!');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      showToast('Kích thước ảnh gốc tối đa là 20MB!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (dataUrl) {
        setTempAvatar(dataUrl);
        resetTransform();
        showToast('Đã tải ảnh lên! Nhấn "Lưu ảnh đại diện" để áp dụng.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyUrl = () => {
    if (!urlInput || !urlInput.trim()) {
      showToast('Vui lòng nhập đường dẫn URL ảnh!');
      return;
    }
    const cleanUrl = urlInput.trim();
    setTempAvatar(cleanUrl);
    resetTransform();
    showToast('Đã tải ảnh từ URL!');
  };

  const exportTransformedImage = () => {
    return new Promise((resolve) => {
      // If user provided a remote URL that isn't a data URL and hasn't transformed it, keep the URL
      if (tempAvatar && typeof tempAvatar === 'string' && !tempAvatar.startsWith('data:') && zoom === 1 && aspect === 1 && panX === 0 && panY === 0) {
        resolve(tempAvatar);
        return;
      }

      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const size = 256;
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(tempAvatar);
              return;
            }

            // Clean white background for avatar
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, size, size);

            ctx.save();
            ctx.translate(size / 2 + panX, size / 2 + panY);
            ctx.scale(zoom * aspect, zoom);

            const imgAspect = img.width / img.height;
            let drawW = size;
            let drawH = size;

            if (fitMode === 'contain') {
              if (imgAspect > 1) {
                drawW = size;
                drawH = size / imgAspect;
              } else {
                drawH = size;
                drawW = size * imgAspect;
              }
            } else {
              // cover
              if (imgAspect > 1) {
                drawH = size;
                drawW = size * imgAspect;
              } else {
                drawW = size;
                drawH = size / imgAspect;
              }
            }

            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            ctx.restore();

            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            resolve(dataUrl);
          } catch {
            resolve(tempAvatar);
          }
        };
        img.onerror = () => resolve(tempAvatar);
        img.src = tempAvatar;
      } catch {
        resolve(tempAvatar);
      }
    });
  };

  const handleSaveAvatar = async () => {
    if (!tempAvatar) {
      setIsModalOpen(false);
      return;
    }

    setIsProcessing(true);
    try {
      let finalAvatar = await exportTransformedImage();

      // Upload local/cropped data:image/* to Object Storage (MinIO/S3) instead of storing base64 in DB
      if (typeof finalAvatar === 'string' && finalAvatar.startsWith('data:image/')) {
        const blob = await (await fetch(finalAvatar)).blob();
        const uploaded = await uploadAvatarImage(blob, 'avatar.jpg');
        finalAvatar = uploaded.url;
      }

      if (onAvatarUpdate) {
        await onAvatarUpdate(finalAvatar);
      }
      showToast('Cập nhật ảnh đại diện thành công!');
      setIsModalOpen(false);
    } catch (err) {
      console.error('Lỗi lưu ảnh đại diện:', err);
      showToast(err?.message || 'Không thể tải ảnh đại diện lên máy chủ lưu trữ. Vui lòng thử lại!');
    } finally {
      setIsProcessing(false);
    }
  };

  const rep = profile.reputation || {
    trustScore: 98,
    tierName: 'Hạng Kim Cương',
    totalTransactions: 42,
    successRate: 100,
    disputesCount: 0,
    auctionsWon: 15,
  };

  const currentDisplayAvatar = getValidAvatar(profile.avatar, profile.alias || profile.fullName || 'User');

  return (
    <Card className="mb-7 relative overflow-hidden">
      {/* Subtle Editorial Top Accent Line */}
      <div className="h-1 w-full bg-gradient-to-r from-primary via-brand to-primary-fixed-dim" />

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Toast Alert */}
      {toastMessage && (
        <div className="absolute top-5 right-5 z-30 bg-inverse-surface text-inverse-on-surface text-xs font-medium px-3.5 py-2 rounded-xl shadow-md flex items-center gap-2 border border-line/20">
          <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <CardContent className="p-5 md:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: User Profile Identity (7 cols) */}
          <div className="lg:col-span-7 flex flex-col sm:flex-row gap-5 items-start">
            {/* Avatar Unit with Hover Edit Effect */}
            <div
              className="relative shrink-0 group cursor-pointer"
              onClick={handleOpenModal}
              title="Nhấp để đổi ảnh đại diện"
            >
              <div className="w-20 h-20 md:w-24 md:h-24 rounded-2xl border border-line overflow-hidden bg-surface-container-low aspect-square relative shadow-xs ring-4 ring-surface-container-low/70">
                <img
                  loading="lazy"
decoding="async"
src={currentDisplayAvatar}
                  alt={profile.fullName}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  onError={(e) => {
                    e.target.onerror = null;
                    try {
                      const localUser = JSON.parse(window.localStorage?.getItem('nexus_user') || '{}');
                      if (localUser.avatar && !isLegacyDefaultAvatar(localUser.avatar) && localUser.avatar !== currentDisplayAvatar) {
                        e.target.src = localUser.avatar;
                        return;
                      }
                    } catch {
                      // ignore
                    }
                    e.target.src = DEFAULT_USER_AVATAR;
                  }}
                />
                <div className="absolute inset-0 bg-ink/50 rounded-2xl flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                  <span className="text-[10px] font-semibold mt-0.5 tracking-tight">Đổi ảnh</span>
                </div>
              </div>
              {profile.isOnline && (
                <span className="absolute -top-1.5 -right-1.5 px-2 py-0.5 text-[10px] font-semibold bg-emerald-600 text-white rounded-full ring-2 ring-surface-container-lowest">
                  Trực tuyến
                </span>
              )}
            </div>

            {/* User Details */}
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center flex-wrap gap-2.5">
                  <h1 className="text-xl md:text-2xl font-semibold text-on-surface tracking-tight">
                    {profile.alias || profile.fullName || 'Người dùng'}
                  </h1>
                  <Badge variant="warm" className="py-0.5 px-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                    <span>{profile.tierBadge || 'Nhà sưu tầm đã xác thực'}</span>
                  </Badge>
                  {profile.storeName && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      <span className="material-symbols-outlined text-[13px]">storefront</span>
                      Gian hàng: {profile.storeName}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-secondary">
                  <span className="inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-outline">mail</span>
                    <span>{profile.email}</span>
                  </span>
                  <span className="text-line">•</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-outline">phone</span>
                    <span>{profile.phone}</span>
                  </span>
                  <span className="text-line">•</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-outline">location_on</span>
                    <span>{profile.residences || 'Chưa cập nhật nơi cư trú'}</span>
                  </span>
                </div>
              </div>

              {/* Identity Badges Strip */}
              <div className="flex flex-wrap gap-2 pt-0.5">
                <Badge variant="secondary" className="rounded-lg py-1 px-2.5 font-medium">
                  <span className="material-symbols-outlined text-[14px] text-primary">diamond</span>
                  <span>{profile.tier || 'Thành viên Hạng Kim Cương'}</span>
                </Badge>

                {profile.isKycVerified && (
                  <Badge variant="success" className="rounded-lg py-1 px-2.5 font-medium">
                    <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                    <span>Đã xác minh danh tính (CCCD: {profile.idCardNumber})</span>
                  </Badge>
                )}

                <Badge variant="secondary" className="rounded-lg py-1 px-2.5 font-normal text-secondary">
                  <span className="material-symbols-outlined text-[14px] text-outline">calendar_month</span>
                  <span>Thành viên từ {profile.joinedDate}</span>
                </Badge>

                <Badge variant="secondary" className="rounded-lg py-1 px-2.5 font-normal text-secondary">
                  <span className="material-symbols-outlined text-[14px] text-outline">lock</span>
                  <span>{profile.vaultKeyStatus || 'Đã xác thực khóa bảo mật'}</span>
                </Badge>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 pt-1.5 flex-wrap">
                <Button variant="outline" size="sm" onClick={handleOpenModal}>
                  <span className="material-symbols-outlined text-[15px] text-secondary">photo_camera</span>
                  <span>Đổi ảnh đại diện</span>
                </Button>

                <Button variant="outline" size="sm" onClick={handleDownloadCertificate}>
                  <span className="material-symbols-outlined text-[15px] text-secondary">description</span>
                  <span>Tải chứng nhận xác thực (PDF)</span>
                </Button>

                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleLogout}
                  title="Đăng xuất"
                >
                  <span className="material-symbols-outlined text-[15px] text-rose-600">logout</span>
                  <span>Đăng xuất</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Right Column: Trust & Reputation Widget (5 cols) */}
          <div className="lg:col-span-5 bg-surface-container-low/90 border border-line rounded-2xl p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-secondary">
                  Chỉ số tin cậy &amp; An toàn
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl md:text-3xl font-bold text-on-surface tabular-nums">
                    {rep.trustScore}
                  </span>
                  <span className="text-sm text-secondary tabular-nums">
                    / {rep.maxScore || 100}
                  </span>
                </div>
              </div>
              <Badge variant="outline" className="rounded-xl px-3 py-1 text-xs shadow-2xs">
                <span className="material-symbols-outlined text-[15px] text-emerald-600">verified</span>
                <span>{rep.tierName}</span>
              </Badge>
            </div>

            <div className="w-full bg-surface-container-highest rounded-full h-2 overflow-hidden">
              <div
                className="bg-gradient-to-r from-primary to-emerald-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${rep.trustScore}%` }}
              ></div>
            </div>

            <div className="flex items-center justify-between text-xs text-secondary pt-0.5">
              <span className="font-semibold text-on-surface">Hồ sơ ký quỹ không vi phạm</span>
              <span>Độ tin cậy: 100%</span>
            </div>

            <div className="border-t border-line pt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
                  Quyền đấu giá: Không giới hạn hạn mức
                </span>
                <Badge variant="success" className="rounded-md px-1.5 py-0.5 text-[11px]">
                  Đủ điều kiện (&gt;= 40)
                </Badge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
                  Quyền tạo phiên đấu giá
                </span>
                <Badge variant="success" className="rounded-md px-1.5 py-0.5 text-[11px]">
                  Đủ điều kiện (&gt;= 50)
                </Badge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-primary">verified</span>
                  Miễn phí dịch vụ ký quỹ
                </span>
                <Badge variant="warm" className="rounded-md px-1.5 py-0.5 text-[11px]">
                  Đang áp dụng 0% phí
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-line text-center">
              <div>
                <div className="text-[10px] text-secondary uppercase tracking-wider font-medium">Tổng GD</div>
                <div className="text-sm font-semibold text-on-surface tabular-nums mt-0.5">
                  {rep.totalTransactions}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-secondary uppercase tracking-wider font-medium">Thành công</div>
                <div className="text-sm font-semibold text-on-surface tabular-nums mt-0.5">
                  {rep.successRate}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-secondary uppercase tracking-wider font-medium">Tranh chấp</div>
                <div className="text-sm font-semibold text-on-surface tabular-nums mt-0.5">
                  {rep.disputesCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-secondary uppercase tracking-wider font-medium">Thắng thầu</div>
                <div className="text-sm font-semibold text-on-surface tabular-nums mt-0.5">
                  {rep.auctionsWon}
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>

      {/* Avatar Picker Shadcn Dialog */}
      <Dialog open={isModalOpen} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent onClose={handleCloseModal} className="max-w-md space-y-5">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[22px]">photo_camera</span>
              <DialogTitle>Thay đổi ảnh đại diện</DialogTitle>
            </div>
            <DialogDescription>
              Tải ảnh cá nhân hoặc chọn bộ sưu tập chân dung NEXUS.
            </DialogDescription>
          </DialogHeader>

          {/* Avatar Preview & Direct Mouse Interactive Viewport */}
          <div className="flex flex-col items-center justify-center p-4 bg-surface-container-low/60 rounded-2xl border border-line">
            {/* Viewport Frame with Resize Handles */}
            <div className="relative p-2.5 select-none">
              {/* Avatar Circular Crop Area */}
              <div
                onMouseDown={handleMouseDownPan}
                onWheel={handleWheelZoom}
                title="Nhấn giữ và kéo chuột để di chuyển • Cuộn chuột để phóng to/nhỏ"
                className={`relative w-40 h-40 sm:w-44 sm:h-44 rounded-full border-2 border-primary/60 overflow-hidden shadow-lg bg-white ring-4 ring-primary/10 transition-shadow ${
                  activeDrag === 'pan' ? 'cursor-grabbing ring-primary/30 shadow-xl' : 'cursor-grab hover:ring-primary/25'
                }`}
              >
                <img
                  loading="lazy"
decoding="async"
src={tempAvatar || DEFAULT_USER_AVATAR}
                  alt="Xem trước ảnh đại diện"
                  draggable={false}
                  style={{
                    transform: `translate(${panX}px, ${panY}px) scale(${zoom * aspect}, ${zoom})`,
                    transformOrigin: 'center center',
                    transition: activeDrag ? 'none' : 'transform 0.05s ease-out',
                  }}
                  className={`w-full h-full select-none pointer-events-none ${
                    fitMode === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                  onError={(e) => {
                    e.target.onerror = null;
                    try {
                      const localUser = JSON.parse(window.localStorage?.getItem('nexus_user') || '{}');
                      if (localUser.avatar && !isLegacyDefaultAvatar(localUser.avatar) && localUser.avatar !== currentDisplayAvatar) {
                        e.target.src = localUser.avatar;
                        return;
                      }
                    } catch {
                      // ignore
                    }
                    e.target.src = DEFAULT_USER_AVATAR;
                  }}
                />

                {/* Subtle Crosshair Guide Overlay while dragging */}
                {activeDrag && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-full h-[1px] bg-primary/40 shadow-xs" />
                    <div className="absolute h-full w-[1px] bg-primary/40 shadow-xs" />
                  </div>
                )}
              </div>

              {/* Edge Handles: Left & Right (Chỉnh Rộng / Hẹp bằng chuột) */}
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'side-left')}
                title="Kéo sang trái / phải để chỉnh độ rộng hẹp"
                className="absolute left-0 top-1/2 -translate-y-1/2 w-3.5 h-7 bg-primary border-2 border-white rounded-full shadow-md cursor-ew-resize hover:scale-125 transition-transform"
              />
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'side-right')}
                title="Kéo sang trái / phải để chỉnh độ rộng hẹp"
                className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-7 bg-primary border-2 border-white rounded-full shadow-md cursor-ew-resize hover:scale-125 transition-transform"
              />

              {/* Corner Handles: 4 Góc (Chỉnh To / Nhỏ bằng chuột) */}
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'corner-tl')}
                title="Kéo chuột để phóng to / thu nhỏ kích thước"
                className="absolute left-0.5 top-0.5 w-3.5 h-3.5 bg-primary border-2 border-white rounded-full shadow-md cursor-nwse-resize hover:scale-125 transition-transform"
              />
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'corner-tr')}
                title="Kéo chuột để phóng to / thu nhỏ kích thước"
                className="absolute right-0.5 top-0.5 w-3.5 h-3.5 bg-primary border-2 border-white rounded-full shadow-md cursor-nesw-resize hover:scale-125 transition-transform"
              />
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'corner-bl')}
                title="Kéo chuột để phóng to / thu nhỏ kích thước"
                className="absolute left-0.5 bottom-0.5 w-3.5 h-3.5 bg-primary border-2 border-white rounded-full shadow-md cursor-nesw-resize hover:scale-125 transition-transform"
              />
              <div
                onMouseDown={(e) => handleMouseDownHandle(e, 'corner-br')}
                title="Kéo chuột để phóng to / thu nhỏ kích thước"
                className="absolute right-0.5 bottom-0.5 w-3.5 h-3.5 bg-primary border-2 border-white rounded-full shadow-md cursor-nwse-resize hover:scale-125 transition-transform"
              />
            </div>

            {/* Chế độ hiển thị: Vừa khung (đầy đủ) vs Lấp đầy */}
            <div className="flex items-center gap-1.5 my-1.5 bg-surface-container p-1 rounded-xl border border-line">
              <button
                type="button"
                onClick={() => setFitMode('contain')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  fitMode === 'contain'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                Vừa khung (Đầy đủ ảnh gốc)
              </button>
              <button
                type="button"
                onClick={() => setFitMode('cover')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  fitMode === 'cover'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                Lấp đầy (Cắt viền)
              </button>
            </div>

            {/* Direct Mouse Interaction Guide & Reset Pill */}
            <div className="w-full mt-2 pt-2 border-t border-line flex flex-col items-center gap-1 text-center">
              <div className="flex items-center gap-1.5 text-[11px] text-secondary font-medium">
                <span className="material-symbols-outlined text-[15px] text-primary">pan_tool</span>
                <span>Nhấn giữ kéo ảnh để di chuyển • Cuộn chuột để phóng to / thu nhỏ</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-secondary">
                <span className="material-symbols-outlined text-[13px] text-primary">drag_indicator</span>
                <span>Kéo các chốt tròn viền để chỉnh rộng / hẹp hoặc to / nhỏ bằng chuột</span>
              </div>

              {(zoom !== 1 || aspect !== 1 || panX !== 0 || panY !== 0 || fitMode !== 'contain') && (
                <button
                  type="button"
                  onClick={resetTransform}
                  className="mt-1 text-[11px] text-primary hover:underline font-semibold flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">restart_alt</span>
                  <span>Đặt lại ban đầu</span>
                </button>
              )}
            </div>
          </div>

          {/* Option 1: Upload from Device */}
          <div className="space-y-2">
            <Label>1. Tải ảnh từ máy tính (PNG, JPG, WEBP)</Label>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-4 bg-background hover:bg-brand-light border border-dashed border-outline/60 hover:border-primary text-on-surface hover:text-primary rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Chọn tệp ảnh từ máy của bạn...</span>
            </button>
          </div>

          {/* Option 2: Enter URL */}
          <div className="space-y-2">
            <Label>2. Hoặc nhập đường dẫn ảnh (URL)</Label>
            <div className="flex items-center gap-2">
              <Input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
                className="flex-1 h-9 text-xs"
              />
              <Button variant="secondary" size="sm" onClick={handleApplyUrl}>
                Xem thử
              </Button>
            </div>
          </div>

          {/* Option 3: Presets */}
          <div className="space-y-2">
            <Label>3. Hoặc chọn mẫu ảnh đại diện NEXUS</Label>
            <div className="grid grid-cols-4 gap-2.5">
              {PRESET_AVATARS.map((p) => {
                const isSelected = tempAvatar === p.url;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTempAvatar(p.url)}
                    className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer hover:scale-105 ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/25'
                        : 'border-line hover:border-outline'
                    }`}
                    title={p.label}
                  >
                    <img
                      src={p.url}
                      alt={p.label}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={handleCloseModal} disabled={isProcessing}>
              Hủy bỏ
            </Button>
            <Button variant="default" size="sm" onClick={handleSaveAvatar} disabled={isProcessing}>
              {isProcessing ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>Lưu ảnh đại diện</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

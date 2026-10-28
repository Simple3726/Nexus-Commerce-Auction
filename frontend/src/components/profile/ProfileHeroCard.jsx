import { useState, useRef } from 'react';
import { DEFAULT_USER_AVATAR } from '../../api/user';
import { authApi, clearAuthCookies } from '../../api/auth';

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
  const [tempAvatar, setTempAvatar] = useState(profile?.avatar || DEFAULT_USER_AVATAR);
  const [urlInput, setUrlInput] = useState('');
  const fileInputRef = useRef(null);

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
    showToast('KYC Verification Certificate downloaded (PDF)');
  };

  const handleOpenModal = () => {
    setTempAvatar(profile?.avatar || DEFAULT_USER_AVATAR);
    setUrlInput('');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setUrlInput('');
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP)!');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      showToast('Kích thước ảnh tối đa là 8MB!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (dataUrl) {
        setTempAvatar(dataUrl);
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
    showToast('Đã tải ảnh từ URL!');
  };

  const handleSaveAvatar = () => {
    if (tempAvatar && onAvatarUpdate) {
      onAvatarUpdate(tempAvatar);
      showToast('Cập nhật ảnh đại diện thành công!');
    }
    setIsModalOpen(false);
  };

  const rep = profile.reputation || {
    trustScore: 98,
    tierName: 'Diamond Verified',
    totalTransactions: 42,
    successRate: 100,
    disputesCount: 0,
    auctionsWon: 15,
  };

  const currentDisplayAvatar = profile.avatar || DEFAULT_USER_AVATAR;

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 mb-6 shadow-xs relative">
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
        <div className="absolute top-4 right-4 z-30 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-md shadow-sm flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: User Profile Identity (7 cols) */}
        <div className="lg:col-span-7 flex flex-col sm:flex-row gap-5 items-start">
          {/* Avatar Unit with Hover Edit Effect */}
          <div
            className="relative shrink-0 group cursor-pointer"
            onClick={handleOpenModal}
            title="Nhấp để đổi ảnh đại diện"
          >
            <div className="w-20 h-20 md:w-24 md:h-24 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 aspect-square relative shadow-xs">
              <img
                src={currentDisplayAvatar}
                alt={profile.fullName}
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = DEFAULT_USER_AVATAR;
                }}
              />
              <div className="absolute inset-0 bg-black/45 rounded-lg flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                <span className="text-[10px] font-semibold mt-0.5 tracking-tight">Đổi ảnh</span>
              </div>
            </div>
            {profile.isOnline && (
              <span className="absolute -top-1 -right-1 px-2 py-0.5 text-[10px] font-medium bg-emerald-600 text-white rounded-full ring-2 ring-white">
                Online
              </span>
            )}
          </div>

          {/* User Details */}
          <div className="flex-1 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-xl md:text-2xl font-semibold text-slate-900 tracking-tight">
                  {profile.fullName}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                  <span>{profile.tierBadge || 'Verified Collector'}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">mail</span>
                  <span>{profile.email}</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">phone</span>
                  <span>{profile.phone}</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">location_on</span>
                  <span>{profile.residences || 'Hanoi & Zurich'}</span>
                </span>
              </div>
            </div>

            {/* Identity Badges Strip */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-700">
                <span className="material-symbols-outlined text-[14px] text-slate-500">diamond</span>
                <span>{profile.tier || 'Diamond Member Tier-1'}</span>
              </span>

              {profile.isKycVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                  <span>Identity Verified (CCCD: {profile.idCardNumber})</span>
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-600">
                <span className="material-symbols-outlined text-[14px] text-slate-400">calendar_month</span>
                <span>Member since {profile.joinedDate}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-600">
                <span className="material-symbols-outlined text-[14px] text-slate-400">lock</span>
                <span>{profile.vaultKeyStatus || 'Security Key Verified'}</span>
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleOpenModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md text-slate-700 active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-slate-500">photo_camera</span>
                <span>Edit Avatar</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCertificate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md text-slate-700 active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-slate-500">description</span>
                <span>Download Verification PDF</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-50 border border-rose-200 hover:border-rose-300 hover:bg-rose-100 rounded-md text-rose-700 active:bg-rose-200 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none transition-colors duration-150 cursor-pointer"
                title="Sign Out"
              >
                <span className="material-symbols-outlined text-[15px] text-rose-600">logout</span>
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Trust & Reputation Widget (5 cols) */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3.5">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Trust & Safety Rating
              </div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-2xl md:text-3xl font-semibold text-slate-900 tabular-nums">
                  {rep.trustScore}
                </span>
                <span className="text-sm text-slate-500 tabular-nums">
                  / {rep.maxScore || 100}
                </span>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-slate-200 text-xs font-medium text-slate-800 shadow-2xs">
              <span className="material-symbols-outlined text-[14px] text-emerald-600">verified</span>
              <span>{rep.tierName}</span>
            </div>
          </div>

          <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-emerald-600 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${rep.trustScore}%` }}
            ></div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 pt-0.5">
            <span className="font-medium text-slate-700">Zero-Fault Escrow Standing</span>
            <span>Trust Rating: 100%</span>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
                Can Bid: Unlimited Volume
              </span>
              <span className="text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                Eligible (&gt;= 40)
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-emerald-600">check_circle</span>
                Can Create Auction Lots
              </span>
              <span className="text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                Eligible (&gt;= 50)
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-amber-600">verified</span>
                Escrow Fee Exemption
              </span>
              <span className="text-amber-800 font-medium bg-amber-50 px-1.5 py-0.5 rounded text-[11px]">
                0% Fee Active
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-center">
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Total Tx</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.totalTransactions}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Success</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.successRate}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Disputes</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.disputesCount}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Won Lots</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.auctionsWon}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Avatar Picker Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[22px]">photo_camera</span>
                <h3 className="text-base font-bold text-slate-900">
                  Thay đổi ảnh đại diện
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Avatar Preview */}
            <div className="flex flex-col items-center justify-center py-2">
              <div className="w-24 h-24 rounded-full border-2 border-primary/40 overflow-hidden shadow-md bg-slate-100 mb-2">
                <img
                  src={tempAvatar || DEFAULT_USER_AVATAR}
                  alt="Avatar Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = DEFAULT_USER_AVATAR;
                  }}
                />
              </div>
              <span className="text-xs text-slate-500">Xem trước ảnh đại diện</span>
            </div>

            {/* Option 1: Upload from Device */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                1. Tải ảnh từ máy tính (PNG, JPG, WEBP)
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 hover:border-primary text-slate-700 hover:text-primary rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                <span>Chọn tệp ảnh từ máy của bạn...</span>
              </button>
            </div>

            {/* Option 2: Enter URL */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                2. Hoặc nhập đường dẫn ảnh (URL)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={handleApplyUrl}
                  className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Xem thử
                </button>
              </div>
            </div>

            {/* Option 3: Presets */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                3. Hoặc chọn mẫu ảnh đại diện NEXUS
              </label>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_AVATARS.map((p) => {
                  const isSelected = tempAvatar === p.url;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setTempAvatar(p.url)}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer hover:scale-105 ${
                        isSelected
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                      title={p.label}
                    >
                      <img
                        src={p.url}
                        alt={p.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSaveAvatar}
                className="px-5 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">check</span>
                <span>Lưu ảnh đại diện</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

import { useState, useMemo } from 'react';
import { VIETNAM_BANKS } from '../../api/user';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Input,
  Label,
  Select,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui';
import { cn } from '../ui/cn';

// 8 Vibrant Luxury Card Color Themes (Matching the user's reference designs)
const CARD_COLOR_THEMES = [
  {
    id: 'cyan-wave',
    name: 'Xanh Đại Dương',
    gradient: 'from-[#00c6ff] via-[#0072ff] to-[#4e54c8]',
    pattern: 'waves',
    brand: 'mastercard',
    previewColor: '#00c6ff',
    title: 'Xanh Đại Dương Sóng Nước',
  },
  {
    id: 'neon-prism',
    name: 'Lăng Kính Tím',
    gradient: 'from-[#2b5876] via-[#4e4376] to-[#b02a8f]',
    pattern: 'prism',
    brand: 'mastercard',
    previewColor: '#b02a8f',
    title: 'Lăng Kính Tím Ánh Sáng',
  },
  {
    id: 'magenta-flow',
    name: 'Hồng Ánh Tím',
    gradient: 'from-[#f857a6] via-[#ff5858] to-[#9b51e0]',
    pattern: 'flow',
    brand: 'visa',
    previewColor: '#f857a6',
    title: 'Hồng Ánh Tím Chuyển Sắc',
  },
  {
    id: 'sunset-orange',
    name: 'Cam Hoàng Hôn',
    gradient: 'from-[#ff8008] via-[#ffc837] to-[#e46e2e]',
    pattern: 'waves',
    brand: 'visa',
    previewColor: '#ff8008',
    title: 'Cam Hoàng Hôn Ấm Áp',
  },
  {
    id: 'royal-violet',
    name: 'Tím Hoàng Gia',
    gradient: 'from-[#4776e6] via-[#8e54e9] to-[#6a11cb]',
    pattern: 'flow',
    brand: 'mastercard',
    previewColor: '#8e54e9',
    title: 'Tím Hoàng Gia Sang Trọng',
  },
  {
    id: 'cyber-blue',
    name: 'Xanh Titan',
    gradient: 'from-[#36d1dc] via-[#5b86e5] to-[#7f00ff]',
    pattern: 'prism',
    brand: 'mastercard',
    previewColor: '#5b86e5',
    title: 'Xanh Titan Hiện Đại',
  },
  {
    id: 'luxury-onyx',
    name: 'Đen Huyền Bí',
    gradient: 'from-[#232526] via-[#414345] to-[#141517]',
    pattern: 'mesh',
    brand: 'mastercard',
    previewColor: '#232526',
    title: 'Đen Huyền Bí Quyền Lực',
  },
  {
    id: 'emerald-mint',
    name: 'Xanh Ngọc Lục Bảo',
    gradient: 'from-[#11998e] via-[#38ef7d] to-[#059669]',
    pattern: 'waves',
    brand: 'visa',
    previewColor: '#11998e',
    title: 'Xanh Ngọc Lục Bảo Tinh Tế',
  },
];

function getCardTheme(themeId, index = 0) {
  if (themeId) {
    const found = CARD_COLOR_THEMES.find((t) => t.id === themeId);
    if (found) return found;
  }
  return CARD_COLOR_THEMES[index % CARD_COLOR_THEMES.length];
}

// SVG Pattern Overlays matching credit card artwork
function CardPatternOverlay({ pattern }) {
  if (pattern === 'prism') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-30 mix-blend-overlay"
        viewBox="0 0 400 250"
        fill="none"
        preserveAspectRatio="none"
      >
        <polygon points="0,0 220,0 140,250 0,250" fill="white" opacity="0.35" />
        <polygon points="180,0 360,0 280,250 100,250" fill="white" opacity="0.2" />
        <polygon points="260,0 400,0 400,250 200,250" fill="white" opacity="0.3" />
        <circle cx="330" cy="50" r="70" fill="white" opacity="0.15" />
      </svg>
    );
  }

  if (pattern === 'flow') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-30 mix-blend-overlay"
        viewBox="0 0 400 250"
        fill="none"
        preserveAspectRatio="none"
      >
        <path d="M-20 60 C120 180 260 20 420 120 L420 250 L-20 250 Z" fill="white" opacity="0.35" />
        <path d="M-20 120 C140 220 280 80 420 180 L420 250 L-20 250 Z" fill="white" opacity="0.25" />
        <circle cx="340" cy="70" r="60" fill="white" opacity="0.15" />
      </svg>
    );
  }

  if (pattern === 'mesh') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
        viewBox="0 0 400 250"
        fill="none"
      >
        <defs>
          <pattern id="card-mesh" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="white" strokeWidth="0.8" opacity="0.4" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#card-mesh)" />
        <circle cx="320" cy="60" r="100" fill="white" opacity="0.1" />
      </svg>
    );
  }

  // Default: vertical rhythmic wave lines (matching Diners ClubMiles & Solitaire in reference)
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none opacity-30 mix-blend-overlay"
      viewBox="0 0 400 250"
      fill="none"
      preserveAspectRatio="none"
    >
      <path d="M30 -20 Q50 60 30 140 T30 270" stroke="white" strokeWidth="18" opacity="0.35" fill="none" />
      <path d="M80 -20 Q100 60 80 140 T80 270" stroke="white" strokeWidth="16" opacity="0.3" fill="none" />
      <path d="M130 -20 Q150 60 130 140 T130 270" stroke="white" strokeWidth="18" opacity="0.35" fill="none" />
      <path d="M180 -20 Q200 60 180 140 T180 270" stroke="white" strokeWidth="16" opacity="0.3" fill="none" />
      <path d="M230 -20 Q250 60 230 140 T230 270" stroke="white" strokeWidth="18" opacity="0.35" fill="none" />
      <path d="M280 -20 Q300 60 280 140 T280 270" stroke="white" strokeWidth="16" opacity="0.3" fill="none" />
      <path d="M330 -20 Q350 60 330 140 T330 270" stroke="white" strokeWidth="18" opacity="0.35" fill="none" />
      <circle cx="340" cy="50" r="70" fill="white" opacity="0.12" />
    </svg>
  );
}

// Compact Luxury Bank Credit Card Component
function BankCreditCardView({
  pm,
  theme,
  isRevealed = false,
  onToggleReveal,
  onCopy,
  copied = false,
  onOpenQr,
  isLivePreview = false,
  className = '',
}) {
  const displayedAccount = isRevealed
    ? pm.accountNumber
    : pm.maskedAccountNumber || `•••• •••• ${String(pm.accountNumber || '').slice(-4)}`;

  return (
    <div
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
      className={cn(
        'relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white shadow-md hover:shadow-xl transition-all duration-300 aspect-[1.586/1] w-full flex flex-col justify-between select-none bg-gradient-to-br font-sans',
        theme.gradient,
        className
      )}
    >
      {/* Light sheen & Decorative Artwork Pattern */}
      <div className="absolute -inset-full bg-gradient-to-tr from-white/0 via-white/10 to-white/0 transform -rotate-45 pointer-events-none" />
      <CardPatternOverlay pattern={theme.pattern} />

      {/* Card Header: Label / Bank Name + Default Tag */}
      <div className="flex items-start justify-between gap-2 relative z-10 font-sans">
        <div className="min-w-0 flex-1">
          <span className="text-xs sm:text-sm font-bold tracking-wide text-white drop-shadow-xs block truncate max-w-[200px]">
            {pm.label || `Tài khoản ${pm.bankCode || 'Ngân hàng'}`}
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium text-white/80 block mt-0.5 truncate max-w-[200px]">
            {pm.bankCode} • {pm.bankName}
          </span>
        </div>

        <div className="shrink-0 flex items-center gap-1">
          {pm.isDefault ? (
            <span className="px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold tracking-wider uppercase bg-white/25 backdrop-blur-xs text-white border border-white/30 shadow-2xs">
              Mặc định
            </span>
          ) : (
            <span className="material-symbols-outlined text-white/80 text-[18px]" title="Thanh toán không tiếp xúc">
              contactless
            </span>
          )}
        </div>
      </div>

      {/* Card Middle: Account Number formatted */}
      <div className="relative z-10 my-auto py-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-sans text-sm sm:text-lg md:text-xl font-bold tracking-[0.16em] text-white drop-shadow-md select-all">
            {displayedAccount}
          </span>

          {!isLivePreview && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReveal?.(pm.id);
                }}
                title={isRevealed ? 'Ẩn số tài khoản' : 'Hiện số tài khoản đầy đủ'}
                className="p-1 sm:p-1.5 rounded-lg bg-black/20 hover:bg-black/35 text-white/90 hover:text-white transition-colors cursor-pointer border border-white/10"
              >
                <span className="material-symbols-outlined text-[15px]">
                  {isRevealed ? 'visibility_off' : 'visibility'}
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopy?.(pm);
                }}
                title="Sao chép số tài khoản"
                className="p-1 sm:p-1.5 rounded-lg bg-black/20 hover:bg-black/35 text-white/90 hover:text-white transition-colors cursor-pointer border border-white/10"
              >
                <span className="material-symbols-outlined text-[15px]">
                  {copied ? 'check' : 'content_copy'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer: Cardholder Name + VietQR Action Button instead of mastercard */}
      <div className="flex items-end justify-between gap-2 relative z-10">
        <div className="min-w-0 flex-1">
          <span className="text-[8px] sm:text-[9px] uppercase tracking-widest text-white/70 font-semibold block">
            Chủ tài khoản
          </span>
          <span className="font-bold text-[11px] sm:text-xs tracking-wider uppercase text-white drop-shadow-xs block truncate max-w-[160px] sm:max-w-[200px]">
            {pm.accountHolderName || 'CHU TAI KHOAN'}
          </span>
          {pm.branchName && (
            <span className="text-[9px] text-white/75 truncate max-w-[160px] block">
              {pm.branchName}
            </span>
          )}
        </div>

        {/* QR Button Emblem (Replaced mastercard/NAPAS icon as requested) */}
        <div className="shrink-0 flex items-center">
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onOpenQr?.(pm);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onOpenQr?.(pm);
              }
            }}
            title="Xem mã VietQR"
            aria-label="Xem mã VietQR"
            className="flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-xl bg-white/20 hover:bg-white/35 backdrop-blur-xs text-white border border-white/25 transition-all shadow-xs cursor-pointer group"
          >
            <span className="material-symbols-outlined text-[15px] sm:text-[16px] group-hover:scale-110 transition-transform">
              qr_code_2
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase">
              VietQR
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const INITIAL_FORM = {
  label: '',
  bankCode: 'VCB',
  bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
  accountNumber: '',
  accountHolderName: '',
  branchName: '',
  cardColor: 'sunset-orange',
  isDefault: false,
};

function stripAccentsAndUppercase(value = '') {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
}

export const ProfilePaymentMethodsTab = ({
  profile,
  onAddPaymentMethod,
  onUpdatePaymentMethod,
  onDeletePaymentMethod,
  onSetDefaultPaymentMethod,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [selectedCardForDetail, setSelectedCardForDetail] = useState(null);
  const [previewQrAccount, setPreviewQrAccount] = useState(null);
  const [revealedIds, setRevealedIds] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [activePaletteCardId, setActivePaletteCardId] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    ...INITIAL_FORM,
    accountHolderName: stripAccentsAndUppercase(profile?.fullName || ''),
  });

  const paymentMethods = profile?.paymentMethods || [];

  const bankSelectOptions = useMemo(
    () =>
      VIETNAM_BANKS.map((bank) => ({
        value: bank.code,
        badge: bank.code,
        label: bank.name,
      })),
    []
  );

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openAddModal = () => {
    setEditingPaymentId(null);
    setShowDeleteConfirm(false);
    setFormError('');
    setFormData({
      ...INITIAL_FORM,
      label: paymentMethods.length === 0 ? 'Tài khoản nhận hoàn cọc & giải ngân' : '',
      accountHolderName: stripAccentsAndUppercase(profile?.fullName || ''),
      cardColor: CARD_COLOR_THEMES[paymentMethods.length % CARD_COLOR_THEMES.length].id,
      isDefault: paymentMethods.length === 0,
    });
    setShowAddModal(true);
  };

  const openEditModal = (pm) => {
    setSelectedCardForDetail(null);
    setEditingPaymentId(pm.id);
    setShowDeleteConfirm(false);
    setFormError('');
    const matchedBank = VIETNAM_BANKS.find((b) => b.code === pm.bankCode);
    setFormData({
      label: pm.label || '',
      bankCode: pm.bankCode || 'VCB',
      bankName: pm.bankName || matchedBank?.name || 'Vietcombank',
      accountNumber: pm.accountNumber || '',
      accountHolderName: stripAccentsAndUppercase(pm.accountHolderName || ''),
      branchName: pm.branchName || '',
      cardColor: pm.cardColor || 'sunset-orange',
      isDefault: Boolean(pm.isDefault),
    });
    setShowAddModal(true);
  };

  const handleBankChange = (e) => {
    const selectedCode = e.target.value;
    const found = VIETNAM_BANKS.find((b) => b.code === selectedCode);
    setFormData((prev) => ({
      ...prev,
      bankCode: selectedCode,
      bankName: found ? found.name : selectedCode,
    }));
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'accountHolderName') {
      setFormData((prev) => ({
        ...prev,
        accountHolderName: stripAccentsAndUppercase(value),
      }));
      return;
    }
    if (name === 'accountNumber') {
      const cleaned = value.replace(/[^0-9A-Za-z\s-]/g, '');
      setFormData((prev) => ({ ...prev, accountNumber: cleaned }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const toggleRevealAccount = (id) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyAccountNumber = async (pm) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(pm.accountNumber);
      }
      setCopiedId(pm.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleQuickColorChange = async (pm, themeId) => {
    if (typeof onUpdatePaymentMethod === 'function') {
      await onUpdatePaymentMethod(pm.id, {
        ...pm,
        cardColor: themeId,
      });
      showToast(`Đã đổi màu sắc thẻ sang ${CARD_COLOR_THEMES.find((t) => t.id === themeId)?.name || 'mới'}.`);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!editingPaymentId) return;
    try {
      setIsSubmitting(true);
      if (typeof onDeletePaymentMethod === 'function') {
        await onDeletePaymentMethod(editingPaymentId);
        showToast('Đã xóa tài khoản ngân hàng thành công.');
      }
      setShowDeleteConfirm(false);
      setShowAddModal(false);
      setEditingPaymentId(null);
      setSelectedCardForDetail(null);
    } catch (err) {
      setFormError(err?.message || 'Không thể xóa tài khoản. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const cleanAcct = (formData.accountNumber || '').trim().replace(/[\s-]/g, '');
    if (cleanAcct.length < 4 || cleanAcct.length > 30) {
      setFormError('Số tài khoản ngân hàng phải có độ dài từ 4 đến 30 ký tự.');
      return;
    }
    if (!formData.accountHolderName.trim()) {
      setFormError('Vui lòng nhập họ tên chủ tài khoản (viết hoa không dấu).');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      ...formData,
      paymentType: 'BANK_ACCOUNT',
      label: formData.label.trim() || `Tài khoản ${formData.bankCode}`,
      accountNumber: cleanAcct,
      accountHolderName: stripAccentsAndUppercase(formData.accountHolderName.trim()),
      branchName: formData.branchName.trim(),
      cardColor: formData.cardColor || 'sunset-orange',
    };

    try {
      if (editingPaymentId && typeof onUpdatePaymentMethod === 'function') {
        await onUpdatePaymentMethod(editingPaymentId, payload);
        showToast('Đã cập nhật thông tin tài khoản thanh toán.');
      } else if (typeof onAddPaymentMethod === 'function') {
        await onAddPaymentMethod(payload);
        showToast('Đã liên kết tài khoản ngân hàng mới thành công.');
      }
      setShowAddModal(false);
      setEditingPaymentId(null);
    } catch (err) {
      setFormError(err?.message || 'Không thể lưu thông tin thanh toán. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setEditingPaymentId(null);
    setShowDeleteConfirm(false);
  };

  const activeModalTheme = getCardTheme(formData.cardColor, 0);

  const liveVietQrPreviewUrl =
    formData.bankCode && formData.accountNumber.trim().replace(/[\s-]/g, '').length >= 4
      ? `https://img.vietqr.io/image/${encodeURIComponent(formData.bankCode)}-${encodeURIComponent(
          formData.accountNumber.trim().replace(/[\s-]/g, '')
        )}-compact2.png?accountName=${encodeURIComponent(formData.accountHolderName.trim())}`
      : null;

  return (
    <div
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
      className="space-y-6 font-sans"
    >
      {/* Header Section */}
      <Card>
        <CardHeader className="border-b-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[22px]">account_balance</span>
              <CardTitle>
                Tài khoản nhận hoàn cọc &amp; giải ngân (Ký quỹ / VietQR)
              </CardTitle>
            </div>
            <CardDescription className="mt-1">
              Nhấp vào thẻ ngân hàng để xem đầy đủ chi tiết, chỉnh sửa thông tin hoặc tạo mã VietQR.
            </CardDescription>
          </div>

          <Button variant="default" size="default" onClick={openAddModal} className="shrink-0 font-sans">
            <span className="material-symbols-outlined text-[18px]">add_card</span>
            <span>Thêm tài khoản ngân hàng</span>
          </Button>
        </CardHeader>
      </Card>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2 font-sans"
        >
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Security Notice */}
      <div className="rounded-2xl bg-brand-light border border-outline-variant/80 px-5 py-4 flex items-start gap-3 font-sans">
        <span className="material-symbols-outlined text-primary text-[20px] mt-0.5 shrink-0">
          verified_user
        </span>
        <div className="text-xs text-on-surface-variant space-y-0.5">
          <p className="font-semibold text-on-surface">Quy chuẩn bảo mật thanh toán ký quỹ NEXUS</p>
          <p className="leading-relaxed">
            Họ tên chủ tài khoản thụ hưởng phải trùng khớp với hồ sơ xác minh danh tính để hệ thống tự động hoàn tiền cọc và tất toán phiên đấu giá 24/7 qua NAPAS 247.
          </p>
        </div>
      </div>

      {/* Compact Credit Cards Grid (Without outer toolbar, click card to view info & edit) */}
      {paymentMethods.length === 0 ? (
        <Card className="p-12 text-center">
          <CardContent className="p-0 flex flex-col items-center">
            <span className="material-symbols-outlined text-4xl text-outline mb-2">
              account_balance_wallet
            </span>
            <h3 className="text-sm font-semibold text-on-surface">
              Chưa có phương thức thanh toán nào được liên kết
            </h3>
            <p className="text-xs text-secondary mt-1 max-w-md mx-auto">
              Thêm tài khoản ngân hàng nội địa (hỗ trợ chuẩn NAPAS 247 / VietQR) để nhận tiền hoàn cọc đấu giá và thanh toán đơn hàng tự động.
            </p>
            <Button variant="default" size="sm" onClick={openAddModal} className="mt-4 font-sans">
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Liên kết ngân hàng ngay</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {paymentMethods.map((pm, index) => {
            const isRevealed = Boolean(revealedIds[pm.id]);
            const theme = getCardTheme(pm.cardColor, index);

            return (
              <div
                key={pm.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedCardForDetail(pm)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setSelectedCardForDetail(pm);
                  }
                }}
                className="group relative cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl sm:rounded-3xl transition-transform hover:-translate-y-1 duration-200"
                aria-label={`Chi tiết tài khoản ${pm.bankCode} ${pm.label || ''}`}
              >
                <BankCreditCardView
                  pm={pm}
                  theme={theme}
                  isRevealed={isRevealed}
                  onToggleReveal={toggleRevealAccount}
                  onCopy={handleCopyAccountNumber}
                  copied={copiedId === pm.id}
                  onOpenQr={setPreviewQrAccount}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Modal 1: Chi Tiết Toàn Bộ Thông Tin Thẻ Khi Click Vào Card */}
      <Dialog
        open={Boolean(selectedCardForDetail)}
        onOpenChange={(open) => !open && setSelectedCardForDetail(null)}
      >
        {selectedCardForDetail && (() => {
          const pm = selectedCardForDetail;
          const theme = getCardTheme(pm.cardColor, 0);
          const isRevealed = Boolean(revealedIds[pm.id]);
          const isPaletteOpen = activePaletteCardId === pm.id;

          return (
            <DialogContent
              onClose={() => setSelectedCardForDetail(null)}
              size="lg"
              className="max-w-2xl p-5 sm:p-7 space-y-5"
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[22px]">credit_card</span>
                  <span>Chi tiết tài khoản ngân hàng</span>
                </DialogTitle>
                <DialogDescription>
                  Thông tin đầy đủ tài khoản nhận tiền hoàn cọc và giải ngân doanh thu bán hàng.
                </DialogDescription>
              </DialogHeader>

              {/* Compact Card Display */}
              <div className="max-w-sm mx-auto w-full">
                <BankCreditCardView
                  pm={pm}
                  theme={theme}
                  isRevealed={isRevealed}
                  onToggleReveal={toggleRevealAccount}
                  onCopy={handleCopyAccountNumber}
                  copied={copiedId === pm.id}
                  onOpenQr={setPreviewQrAccount}
                />
              </div>

              {/* Quick Color Swatches when palette active */}
              {isPaletteOpen && (
                <div className="p-3 bg-surface-container-low rounded-2xl border border-line space-y-2 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">Đổi màu sắc thẻ:</span>
                    <span className="text-[11px] text-secondary font-medium">{theme.name}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {CARD_COLOR_THEMES.map((t) => {
                      const isSelected = (pm.cardColor || theme.id) === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            handleQuickColorChange(pm, t.id);
                            setSelectedCardForDetail((prev) => (prev ? { ...prev, cardColor: t.id } : null));
                            setActivePaletteCardId(null);
                          }}
                          className={`w-6 h-6 rounded-full transition-all duration-150 cursor-pointer flex items-center justify-center ${
                            isSelected
                              ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-lowest scale-110'
                              : 'hover:scale-110 opacity-80 hover:opacity-100'
                          }`}
                          style={{ background: t.previewColor }}
                          title={t.name}
                          aria-label={t.name}
                        >
                          {isSelected && (
                            <span className="material-symbols-outlined text-white text-[13px] font-bold">
                              check
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Account Details Table */}
              <div className="bg-surface-container-low/80 rounded-2xl border border-line p-4 divide-y divide-line text-xs space-y-2.5 font-sans">
                <div className="flex items-center justify-between py-1">
                  <span className="text-secondary font-medium">Tên gợi nhớ</span>
                  <span className="font-semibold text-on-surface">{pm.label || `Tài khoản ${pm.bankCode}`}</span>
                </div>
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-secondary font-medium">Ngân hàng</span>
                  <span className="font-semibold text-on-surface text-right">{pm.bankName} ({pm.bankCode})</span>
                </div>
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-secondary font-medium">Số tài khoản</span>
                  <div className="flex items-center gap-2">
                    <span className="font-sans font-bold text-sm text-primary tracking-wide">{pm.accountNumber}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyAccountNumber(pm)}
                      className="p-1 rounded-md hover:bg-surface-container text-secondary hover:text-on-surface cursor-pointer"
                      title="Sao chép"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        {copiedId === pm.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-secondary font-medium">Chủ tài khoản</span>
                  <span className="font-bold text-on-surface uppercase">{pm.accountHolderName}</span>
                </div>
                {pm.branchName && (
                  <div className="flex items-center justify-between pt-2.5">
                    <span className="text-secondary font-medium">Chi nhánh</span>
                    <span className="font-medium text-on-surface text-right">{pm.branchName}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-secondary font-medium">Trạng thái</span>
                  {pm.isDefault ? (
                    <Badge variant="success" className="text-[11px] gap-1">
                      <span className="material-symbols-outlined text-[13px]">check_circle</span>
                      <span>Tài khoản chính (Mặc định)</span>
                    </Badge>
                  ) : (
                    <span className="text-secondary text-[11px]">Tài khoản phụ</span>
                  )}
                </div>
              </div>

              {/* Actions Footer in Detail Modal */}
              <DialogFooter className="pt-2 border-t border-line flex items-center justify-between gap-2 flex-wrap sm:justify-between w-full font-sans">
                <div className="flex items-center gap-2">
                  {!pm.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="font-sans"
                      onClick={async () => {
                        if (typeof onSetDefaultPaymentMethod === 'function') {
                          await onSetDefaultPaymentMethod(pm.id);
                          showToast('Đã đặt làm tài khoản nhận thanh toán mặc định.');
                          setSelectedCardForDetail((prev) => (prev ? { ...prev, isDefault: true } : null));
                        }
                      }}
                    >
                      <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      <span>Đặt làm mặc định</span>
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    className="font-sans"
                    onClick={() =>
                      setActivePaletteCardId((prev) => (prev === pm.id ? null : pm.id))
                    }
                  >
                    <span className="material-symbols-outlined text-[16px]">palette</span>
                    <span>Đổi màu</span>
                  </Button>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {pm.vietQrUrl && (
                    <Button
                      variant="soft"
                      size="sm"
                      className="font-sans"
                      onClick={() => setPreviewQrAccount(pm)}
                    >
                      <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
                      <span>VietQR</span>
                    </Button>
                  )}

                  <Button
                    variant="default"
                    size="sm"
                    className="font-sans"
                    onClick={() => openEditModal(pm)}
                  >
                    <span className="material-symbols-outlined text-[15px]">edit</span>
                    <span>Sửa</span>
                  </Button>
                </div>
              </DialogFooter>
            </DialogContent>
          );
        })()}
      </Dialog>

      {/* Modal 2: Xem Mã VietQR */}
      <Dialog
        open={Boolean(previewQrAccount)}
        onOpenChange={(open) => !open && setPreviewQrAccount(null)}
      >
        {previewQrAccount && (
          <DialogContent
            onClose={() => setPreviewQrAccount(null)}
            className="max-w-sm text-center space-y-4 font-sans"
          >
            <DialogHeader className="text-left">
              <DialogTitle>Mã chuyển khoản nhanh VietQR</DialogTitle>
              <DialogDescription>
                Quét mã qua bất kỳ ứng dụng ngân hàng nào hỗ trợ NAPAS 247 để chuyển tiền trực tiếp.
              </DialogDescription>
            </DialogHeader>

            <div className="bg-surface-container-low rounded-2xl p-4 border border-line flex flex-col items-center">
              <img
                src={previewQrAccount.vietQrUrl}
                alt={`VietQR ${previewQrAccount.bankCode} ${previewQrAccount.accountNumber}`}
                className="w-56 h-auto rounded-xl object-contain bg-surface-container-lowest p-2 border border-line"
                loading="lazy"
                decoding="async"
              />
              <p className="text-xs font-semibold text-on-surface mt-3 uppercase font-sans">
                {previewQrAccount.accountHolderName}
              </p>
              <p className="text-xs text-secondary font-sans font-medium tracking-wide">
                {previewQrAccount.accountNumber}
              </p>
            </div>

            <DialogFooter className="w-full pt-1">
              <Button
                variant="default"
                size="sm"
                className="w-full font-sans"
                onClick={() => setPreviewQrAccount(null)}
              >
                Đóng
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modal 3: Thêm / Cập Nhật Tài Khoản Ngân Hàng (Có Nút Xóa và Xác Nhận Xóa) */}
      <Dialog open={showAddModal} onOpenChange={(open) => !open && closeAddModal()}>
        <DialogContent onClose={closeAddModal} size="xl" className="max-w-4xl p-5 sm:p-7 space-y-5">
          <DialogHeader>
            <DialogTitle>
              {editingPaymentId
                ? 'Cập nhật tài khoản ngân hàng'
                : 'Liên kết tài khoản ngân hàng (VietQR / NAPAS 247)'}
            </DialogTitle>
            <DialogDescription>
              Nhập thông tin tài khoản thụ hưởng để nhận tiền hoàn cọc và doanh thu bán hàng. Bạn có thể chọn màu sắc thẻ yêu thích.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{formError}</span>
            </div>
          )}

          {/* Delete Confirmation Warning Inside Edit Modal */}
          {showDeleteConfirm && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-rose-800 font-bold">
                <span className="material-symbols-outlined text-[18px]">warning</span>
                <span>Xác nhận xóa tài khoản ngân hàng?</span>
              </div>
              <p className="text-rose-700 leading-relaxed">
                Bạn có chắc chắn muốn xóa tài khoản này khỏi danh sách nhận hoàn cọc và giải ngân? Hành động này không thể hoàn tác.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={handleDeleteConfirmed}
                >
                  {isSubmitting ? 'Đang xóa...' : 'Xác nhận xóa'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(false)}
                >
                  Hủy bỏ
                </Button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form Input Fields */}
              <div className="lg:col-span-7 space-y-3.5 text-xs">
                {/* Tên gợi nhớ */}
                <div className="space-y-1">
                  <Label htmlFor="pm-label-input">Tên gợi nhớ tài khoản</Label>
                  <Input
                    id="pm-label-input"
                    type="text"
                    name="label"
                    value={formData.label}
                    onChange={handleChange}
                    placeholder="VD: Tài khoản nhận hoàn cọc đấu giá, Tài khoản cửa hàng..."
                    className="h-9"
                  />
                </div>

                {/* Chọn ngân hàng (Custom Searchable Shadcn Select) */}
                <div className="space-y-1">
                  <Label htmlFor="pm-bank-select">
                    Ngân hàng thụ hưởng <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    id="pm-bank-select"
                    name="bankCode"
                    icon="account_balance"
                    value={formData.bankCode}
                    onChange={handleBankChange}
                    options={bankSelectOptions}
                    searchable={true}
                    searchPlaceholder="Tìm ngân hàng (VD: VCB, Techcombank, MB)..."
                  />
                </div>

                {/* Số tài khoản & Chủ tài khoản */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="pm-account-number-input">
                      Số tài khoản <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="pm-account-number-input"
                      type="text"
                      name="accountNumber"
                      value={formData.accountNumber}
                      onChange={handleChange}
                      required
                      placeholder="VD: 1029384756"
                      className="font-sans h-9 tracking-wide"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="pm-holder-name-input">
                      Chủ tài khoản (In hoa không dấu) <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="pm-holder-name-input"
                      type="text"
                      name="accountHolderName"
                      value={formData.accountHolderName}
                      onChange={handleChange}
                      required
                      placeholder="NGUYEN VAN A"
                      className="uppercase h-9"
                    />
                  </div>
                </div>

                {/* Chi nhánh */}
                <div className="space-y-1">
                  <Label htmlFor="pm-branch-input">Chi nhánh ngân hàng (Tùy chọn)</Label>
                  <Input
                    id="pm-branch-input"
                    type="text"
                    name="branchName"
                    value={formData.branchName}
                    onChange={handleChange}
                    placeholder="VD: Chi nhánh TP. Hồ Chí Minh"
                    className="h-9"
                  />
                </div>

                {/* Color Swatch Selector */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-primary">palette</span>
                      <span>Chọn màu sắc thẻ ngân hàng</span>
                    </Label>
                    <span className="text-[11px] text-secondary font-medium">
                      {CARD_COLOR_THEMES.find((t) => t.id === formData.cardColor)?.name || 'Mặc định'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap p-2.5 bg-surface-container-low/75 rounded-2xl border border-line">
                    {CARD_COLOR_THEMES.map((t) => {
                      const isSelected = formData.cardColor === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, cardColor: t.id }))}
                          className={`w-7 h-7 rounded-full transition-all duration-150 relative cursor-pointer flex items-center justify-center shadow-xs ${
                            isSelected
                              ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-lowest scale-110'
                              : 'hover:scale-105 opacity-80 hover:opacity-100'
                          }`}
                          style={{ background: t.previewColor }}
                          title={t.name}
                          aria-label={t.name}
                        >
                          {isSelected && (
                            <span className="material-symbols-outlined text-white text-[15px] font-bold drop-shadow-xs">
                              check
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Đặt làm mặc định */}
                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="isDefault"
                    checked={formData.isDefault}
                    onChange={handleChange}
                    className="w-4 h-4 rounded accent-primary border-line text-primary focus:ring-primary cursor-pointer"
                  />
                  <span className="text-xs text-on-surface font-medium">
                    Đặt làm tài khoản mặc định cho hoàn tiền cọc & giải ngân
                  </span>
                </label>
              </div>

              {/* Right Column: Live Card Preview + VietQR */}
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary mb-2 block">
                    Xem trước diện mạo thẻ
                  </span>
                  <BankCreditCardView
                    pm={{
                      label: formData.label.trim() || `Tài khoản ${formData.bankCode}`,
                      bankCode: formData.bankCode,
                      bankName: formData.bankName,
                      accountNumber: formData.accountNumber.trim() || '•••• •••• •••• ••••',
                      accountHolderName: formData.accountHolderName.trim() || 'CHU TAI KHOAN',
                      branchName: formData.branchName,
                      isDefault: formData.isDefault,
                    }}
                    theme={activeModalTheme}
                    isRevealed={true}
                    isLivePreview={true}
                  />
                </div>

                {/* VietQR Live Preview */}
                <div className="bg-surface-container-low rounded-2xl border border-line p-3 flex items-center gap-3">
                  {liveVietQrPreviewUrl ? (
                    <>
                      <img
                        src={liveVietQrPreviewUrl}
                        alt="Xem trước mã VietQR"
                        className="w-20 h-auto rounded-xl border border-line bg-surface-container-lowest p-1 shadow-2xs shrink-0"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="min-w-0 flex-1 text-xs space-y-0.5">
                        <span className="font-semibold text-on-surface block text-[11px] uppercase truncate">
                          VietQR Tự Động Sẵn Sàng
                        </span>
                        <p className="text-[10px] text-secondary leading-snug">
                          Hỗ trợ quét nhận tiền tức thì 24/7 từ tất cả các ngân hàng Việt Nam.
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2.5 text-secondary py-1 text-xs">
                      <span className="material-symbols-outlined text-[20px] text-outline">qr_code_2</span>
                      <span className="text-[11px]">Nhập số tài khoản để tự động sinh mã VietQR.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="pt-3 border-t border-line flex items-center justify-between sm:justify-between w-full">
              {/* Nút Xóa Nằm Trong Phần Chỉnh Sửa và Yêu Cầu Xác Nhận */}
              {editingPaymentId ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                  <span>Xóa tài khoản này</span>
                </Button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={closeAddModal}>
                  Hủy
                </Button>
                <Button type="submit" variant="default" size="sm" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Đang lưu...'
                    : editingPaymentId
                      ? 'Cập nhật tài khoản'
                      : 'Lưu tài khoản ngân hàng'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProfilePaymentMethodsTab;

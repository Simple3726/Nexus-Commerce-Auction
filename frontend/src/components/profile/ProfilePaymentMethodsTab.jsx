import { useState } from 'react';
import { VIETNAM_BANKS } from '../../api/user';

const INITIAL_FORM = {
  label: '',
  bankCode: 'VCB',
  bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
  accountNumber: '',
  accountHolderName: '',
  branchName: '',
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
  const [previewQrAccount, setPreviewQrAccount] = useState(null);
  const [revealedIds, setRevealedIds] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    ...INITIAL_FORM,
    accountHolderName: stripAccentsAndUppercase(profile?.fullName || ''),
  });

  const paymentMethods = profile?.paymentMethods || [];

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openAddModal = () => {
    setEditingPaymentId(null);
    setFormError('');
    setFormData({
      ...INITIAL_FORM,
      label: paymentMethods.length === 0 ? 'Tài khoản nhận hoàn cọc & giải ngân' : '',
      accountHolderName: stripAccentsAndUppercase(profile?.fullName || ''),
      isDefault: paymentMethods.length === 0,
    });
    setShowAddModal(true);
  };

  const openEditModal = (pm) => {
    setEditingPaymentId(pm.id);
    setFormError('');
    const matchedBank = VIETNAM_BANKS.find((b) => b.code === pm.bankCode);
    setFormData({
      label: pm.label || '',
      bankCode: pm.bankCode || 'VCB',
      bankName: pm.bankName || matchedBank?.name || 'Vietcombank',
      accountNumber: pm.accountNumber || '',
      accountHolderName: stripAccentsAndUppercase(pm.accountHolderName || ''),
      branchName: pm.branchName || '',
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

  const liveVietQrPreviewUrl =
    formData.bankCode && formData.accountNumber.trim().replace(/[\s-]/g, '').length >= 4
      ? `https://img.vietqr.io/image/${encodeURIComponent(formData.bankCode)}-${encodeURIComponent(
          formData.accountNumber.trim().replace(/[\s-]/g, '')
        )}-compact2.png?accountName=${encodeURIComponent(formData.accountHolderName.trim())}`
      : null;

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 md:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[22px]">account_balance</span>
            <h2 className="text-lg font-semibold text-slate-900">
              Thông tin thanh toán & Ngân hàng (Escrow Payout / VietQR)
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Quản lý tài khoản ngân hàng nhận hoàn tiền đặt cọc đấu giá (Bid Deposit Refund) và giải ngân doanh thu bán hàng (Seller Escrow Settlement).
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-primary hover:bg-primary/90 text-white transition-all duration-150 cursor-pointer shrink-0 shadow-xs"
        >
          <span className="material-symbols-outlined text-[18px]">add_card</span>
          <span>Thêm tài khoản ngân hàng</span>
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Security & Escrow Settlement Notice */}
      <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-5 py-3.5 flex items-start gap-3">
        <span className="material-symbols-outlined text-amber-700 text-[20px] mt-0.5 shrink-0">
          verified_user
        </span>
        <div className="text-xs text-amber-900 space-y-0.5">
          <p className="font-semibold">Quy chuẩn bảo mật thanh toán NEXUS Escrow</p>
          <p className="text-amber-800/90 leading-relaxed">
            Tên chủ tài khoản ngân hàng nên trùng khớp với họ tên xác thực KYC trên hồ sơ để hệ thống tự động đối soát VietQR 24/7 khi hoàn cọc hoặc tất toán phiên đấu giá.
          </p>
        </div>
      </div>

      {/* Saved Payment Methods Grid */}
      {paymentMethods.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <span className="material-symbols-outlined text-4xl text-slate-400 mb-2">
            account_balance_wallet
          </span>
          <h3 className="text-sm font-medium text-slate-900">
            Chưa có phương thức thanh toán nào được liên kết
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Thêm tài khoản ngân hàng nội địa (hỗ trợ chuẩn NAPAS 247 / VietQR) để nhận tiền hoàn cọc đấu giá và thanh toán đơn hàng tự động.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-primary text-white hover:bg-primary/90 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Liên kết ngân hàng ngay</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {paymentMethods.map((pm) => {
            const isRevealed = Boolean(revealedIds[pm.id]);
            const displayedAccount = isRevealed
              ? pm.accountNumber
              : pm.maskedAccountNumber || `•••• •••• ${String(pm.accountNumber || '').slice(-4)}`;

            return (
              <div
                key={pm.id}
                className={`bg-white rounded-xl p-6 flex flex-col justify-between transition-all duration-150 ${
                  pm.isDefault
                    ? 'border-2 border-primary/80 shadow-xs'
                    : 'border border-slate-200 hover:border-slate-300 shadow-xs'
                }`}
              >
                <div>
                  {/* Top Bar: Bank Code Badge + Label + Default Tag */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs tracking-wider shrink-0 shadow-xs">
                        {pm.bankCode || 'BANK'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {pm.label || `Tài khoản ${pm.bankCode}`}
                          </h3>
                          {pm.isVerified !== false && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="material-symbols-outlined text-[12px]">verified</span>
                              NAPAS 247
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{pm.bankName}</p>
                      </div>
                    </div>

                    {pm.isDefault && (
                      <span className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                        Mặc định
                      </span>
                    )}
                  </div>

                  {/* Account Details Card */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium block">
                          Số tài khoản
                        </span>
                        <span className="text-base font-mono font-semibold text-slate-900 tracking-wide">
                          {displayedAccount}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleRevealAccount(pm.id)}
                          title={isRevealed ? 'Ẩn số tài khoản' : 'Hiện số tài khoản đầy đủ'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            {isRevealed ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyAccountNumber(pm)}
                          title="Sao chép số tài khoản"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            {copiedId === pm.id ? 'check' : 'content_copy'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Chủ tài khoản
                        </span>
                        <span className="font-semibold text-slate-800 uppercase">
                          {pm.accountHolderName}
                        </span>
                      </div>
                      {pm.branchName && (
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                            Chi nhánh
                          </span>
                          <span className="font-medium text-slate-700 line-clamp-1">
                            {pm.branchName}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3">
                    {!pm.isDefault ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (typeof onSetDefaultPaymentMethod === 'function') {
                            await onSetDefaultPaymentMethod(pm.id);
                            showToast('Đã đặt làm tài khoản nhận thanh toán mặc định.');
                          }
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-primary transition-colors duration-150 cursor-pointer"
                      >
                        Đặt làm mặc định
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">check_circle</span>
                        Tài khoản nhận tiền chính
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    {pm.vietQrUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewQrAccount(pm)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">qr_code_2</span>
                        <span>VietQR</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(pm)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">edit</span>
                      <span>Sửa</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (typeof onDeletePaymentMethod === 'function') {
                          await onDeletePaymentMethod(pm.id);
                          showToast('Đã xóa tài khoản ngân hàng.');
                        }
                      }}
                      className="text-xs font-medium text-red-600 hover:text-red-700 transition-colors duration-150 cursor-pointer px-1.5 py-1"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Xem Mã VietQR */}
      {previewQrAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setPreviewQrAccount(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 shadow-xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-left">
                <span className="material-symbols-outlined text-primary">qr_code_scanner</span>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Mã nhận tiền VietQR</h4>
                  <p className="text-[11px] text-slate-500">{previewQrAccount.bankCode} • {previewQrAccount.accountNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQrAccount(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-col items-center">
              <img
                src={previewQrAccount.vietQrUrl}
                alt={`VietQR ${previewQrAccount.bankCode} ${previewQrAccount.accountNumber}`}
                className="w-56 h-auto rounded-lg object-contain bg-white p-2 border border-slate-100"
              />
              <p className="text-xs font-semibold text-slate-900 mt-3 uppercase">
                {previewQrAccount.accountHolderName}
              </p>
              <p className="text-xs text-slate-500 font-mono">{previewQrAccount.accountNumber}</p>
            </div>

            <button
              type="button"
              onClick={() => setPreviewQrAccount(null)}
              className="w-full py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Modal Thêm / Cập Nhật Tài Khoản Ngân Hàng */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 md:p-7 shadow-xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingPaymentId
                    ? 'Cập nhật tài khoản ngân hàng'
                    : 'Liên kết tài khoản ngân hàng (VietQR / NAPAS 247)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nhập thông tin tài khoản thụ hưởng để nhận tiền hoàn cọc và doanh thu bán hàng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingPaymentId(null);
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[16px]">error</span>
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="md:col-span-2 space-y-4">
                  {/* Tên gợi nhớ */}
                  <div>
                    <label
                      htmlFor="pm-label-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Tên gợi nhớ tài khoản
                    </label>
                    <input
                      id="pm-label-input"
                      type="text"
                      name="label"
                      value={formData.label}
                      onChange={handleChange}
                      placeholder="VD: Tài khoản nhận hoàn cọc đấu giá, Tài khoản cửa hàng..."
                      className="w-full h-10 px-3.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  {/* Chọn ngân hàng */}
                  <div>
                    <label
                      htmlFor="pm-bank-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Ngân hàng thụ hưởng <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="pm-bank-select"
                      name="bankCode"
                      value={formData.bankCode}
                      onChange={handleBankChange}
                      className="w-full h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary"
                    >
                      {VIETNAM_BANKS.map((bank) => (
                        <option key={bank.code} value={bank.code}>
                          {bank.code} — {bank.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Số tài khoản & Chủ tài khoản */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="pm-account-number-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Số tài khoản <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="pm-account-number-input"
                        type="text"
                        name="accountNumber"
                        value={formData.accountNumber}
                        onChange={handleChange}
                        required
                        placeholder="VD: 1029384756"
                        className="w-full h-10 px-3.5 rounded-lg bg-white border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pm-holder-name-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Chủ tài khoản (In hoa không dấu) <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="pm-holder-name-input"
                        type="text"
                        name="accountHolderName"
                        value={formData.accountHolderName}
                        onChange={handleChange}
                        required
                        placeholder="NGUYEN VAN A"
                        className="w-full h-10 px-3.5 rounded-lg bg-white border border-slate-300 text-sm uppercase text-slate-900 focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Chi nhánh */}
                  <div>
                    <label
                      htmlFor="pm-branch-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Chi nhánh ngân hàng (Tùy chọn)
                    </label>
                    <input
                      id="pm-branch-input"
                      type="text"
                      name="branchName"
                      value={formData.branchName}
                      onChange={handleChange}
                      placeholder="VD: Chi nhánh Sở Giao Dịch TP. Hồ Chí Minh"
                      className="w-full h-10 px-3.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  {/* Đặt làm mặc định */}
                  <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      name="isDefault"
                      checked={formData.isDefault}
                      onChange={handleChange}
                      className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                    <span className="text-xs text-slate-700 font-medium">
                      Đặt làm tài khoản mặc định cho hoàn tiền cọc & giải ngân
                    </span>
                  </label>
                </div>

                {/* Cột phải: Xem trước mã VietQR trực tiếp */}
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Xem trước VietQR
                  </span>
                  {liveVietQrPreviewUrl ? (
                    <>
                      <img
                        src={liveVietQrPreviewUrl}
                        alt="VietQR Live Preview"
                        className="w-36 h-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-2xs"
                      />
                      <span className="text-[11px] font-semibold text-slate-800 mt-2 uppercase line-clamp-1">
                        {formData.accountHolderName || 'CHU TAI KHOAN'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {formData.bankCode} • {formData.accountNumber.trim().replace(/[\s-]/g, '')}
                      </span>
                    </>
                  ) : (
                    <div className="py-8 px-2 text-slate-400 space-y-1.5">
                      <span className="material-symbols-outlined text-3xl">qr_code_2</span>
                      <p className="text-[11px]">
                        Nhập số tài khoản để tạo mã VietQR tự động
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingPaymentId(null);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg text-xs font-medium bg-primary hover:bg-primary/90 text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Đang lưu...'
                    : editingPaymentId
                    ? 'Cập nhật tài khoản'
                    : 'Lưu tài khoản ngân hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilePaymentMethodsTab;


import { useState, useEffect, useMemo } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import {
  Button,
  Badge,
  Card,
  Input,
  Textarea,
  Label,
  Select,
} from '../../components/ui';
import { getAuthUser, setWorkspaceMode, ROLES } from '../../utils/auth';
import {
  submitStoreRegistration,
  resubmitStoreRegistration,
  getStoreRegistrationStatus,
} from '../../api/storeRegistration';
import {
  FALLBACK_VIETNAM_PROVINCES,
  fetchProvinces,
  fetchWardsByProvince,
  findProvince,
} from '../../api/vietnamProvinces';

export const StoreRegisterPage = () => {
  const currentUser = getAuthUser();

  // Application Status State
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [appStatus, setAppStatus] = useState({
    hasSubmitted: false,
    status: 'NONE', // NONE, PENDING_REVIEW, APPROVED, REJECTED
  });

  // Wizard Step State
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Form Fields
  const [form, setForm] = useState({
    storeName: '',
    phone: currentUser?.phone || '0916671227',
    email: currentUser?.email || 'nguyenngoc2151@gmail.com',
    businessType: 'INDIVIDUAL', // INDIVIDUAL, HOUSEHOLD, ENTERPRISE
    identificationNumber: '',
    pickupAddress: '',
    city: 'Thành phố Hồ Chí Minh',
    ward: '',
    description: '',
    agreedToTerms: false,
  });

  // Province & Ward Dropdowns
  const [provincesList, setProvincesList] = useState(FALLBACK_VIETNAM_PROVINCES);
  const [selectedProvince, setSelectedProvince] = useState('Thành phố Hồ Chí Minh');
  const [wardsList, setWardsList] = useState([]);
  const [isLoadingWards, setIsLoadingWards] = useState(false);

  // Load current registration status on mount
  useEffect(() => {
    let isMounted = true;
    getStoreRegistrationStatus()
      .then((res) => {
        if (!isMounted) return;
        if (res && res.hasSubmitted) {
          setAppStatus(res);
          if (res.status === 'REJECTED') {
            // Pre-fill form with existing values for quick resubmission
            setForm((prev) => ({
              ...prev,
              storeName: res.storeName || '',
              phone: res.phone || prev.phone,
              email: res.email || prev.email,
              businessType: res.businessType || 'INDIVIDUAL',
              identificationNumber: res.identificationNumber || '',
              pickupAddress: res.pickupAddress || '',
              city: res.city || 'Thành phố Hồ Chí Minh',
              ward: res.ward || '',
              description: res.description || '',
            }));
            if (res.city) setSelectedProvince(res.city);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoadingStatus(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch Provinces
  useEffect(() => {
    fetchProvinces()
      .then((list) => {
        if (list && list.length > 0) setProvincesList(list);
      })
      .catch(() => {});
  }, []);

  // Fetch Wards when Province changes
  useEffect(() => {
    let isMounted = true;
    if (!selectedProvince) {
      return;
    }
    const prov = findProvince(provincesList, selectedProvince);
    const code = prov?.code || 79;
    Promise.resolve().then(() => {
      if (isMounted) setIsLoadingWards(true);
      return fetchWardsByProvince(code);
    })
      .then((w) => {
        if (isMounted) setWardsList(w || []);
      })
      .catch(() => {
        if (isMounted) setWardsList([]);
      })
      .finally(() => {
        if (isMounted) setIsLoadingWards(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedProvince, provincesList]);

  const provinceSelectOptions = useMemo(() => {
    return provincesList.map((p) => ({
      value: p.name,
      label: p.name,
      keywords: [p.name, p.codename || '', String(p.code || '')],
    }));
  }, [provincesList]);

  const wardSelectOptions = useMemo(() => {
    return wardsList.map((w) => {
      const wardName = typeof w === 'string' ? w : w.name;
      return {
        value: wardName,
        label: wardName,
        keywords: [wardName],
      };
    });
  }, [wardsList]);

  const handleProvinceChange = (newVal) => {
    setSelectedProvince(newVal);
    setForm((prev) => ({
      ...prev,
      city: newVal,
      ward: '',
    }));
  };

  // Validation per step
  const validateStep = (step) => {
    setSubmitError('');
    if (step === 1) {
      if (!form.storeName.trim()) {
        setSubmitError('Vui lòng nhập Tên gian hàng / Thương hiệu kinh doanh');
        return false;
      }
      if (form.storeName.trim().length < 3) {
        setSubmitError('Tên gian hàng phải có ít nhất 3 ký tự');
        return false;
      }
      if (!form.phone.trim()) {
        setSubmitError('Vui lòng nhập Số điện thoại hotline gian hàng');
        return false;
      }
      if (!form.email.trim() || !form.email.includes('@')) {
        setSubmitError('Vui lòng nhập Email liên hệ hợp lệ');
        return false;
      }
      return true;
    }

    if (step === 2) {
      if (!form.city) {
        setSubmitError('Vui lòng chọn Tỉnh / Thành phố kho hàng');
        return false;
      }
      if (!form.pickupAddress.trim()) {
        setSubmitError('Vui lòng nhập Địa chỉ cụ thể kho lấy hàng (Số nhà, đường)');
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (!form.identificationNumber.trim()) {
        setSubmitError('Vui lòng cung cấp Số CCCD / Hộ chiếu hoặc Mã số thuế');
        return false;
      }
      if (!form.agreedToTerms) {
        setSubmitError('Vui lòng đọc và tích chọn đồng ý với Quy chế hoạt động sàn NEXUS');
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 3));
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setSubmitError('');
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Submit Handler
  const handleSubmitRegistration = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!validateStep(3)) return;

    setIsSubmitting(true);
    setSubmitError('');

    const payload = {
      storeName: form.storeName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      businessType: form.businessType,
      identificationNumber: form.identificationNumber.trim(),
      pickupAddress: form.pickupAddress.trim(),
      city: form.city,
      ward: form.ward || '',
      description: form.description.trim(),
    };

    try {
      const isResubmit = appStatus.status === 'REJECTED';
      const action = isResubmit ? resubmitStoreRegistration : submitStoreRegistration;
      await action(payload);

      setAppStatus({
        hasSubmitted: true,
        status: 'PENDING_REVIEW',
        storeName: payload.storeName,
        pickupAddress: payload.pickupAddress,
        city: payload.city,
        phone: payload.phone,
        submittedAt: new Date().toISOString(),
      });
      window.scrollTo({ top: 120, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err.message || 'Không thể nộp hồ sơ đăng ký. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Switch to Seller Hub (when APPROVED)
  const handleEnterSellerHub = () => {
    setWorkspaceMode(ROLES.SELLER);
    if (window.nexusNavigate) {
      window.nexusNavigate('/seller/products');
    } else {
      window.location.assign('/seller/products');
    }
  };

  return (
    <div
      className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-[#222222]"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
    >
      <CatalogHeader />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Loading Spinner */}
        {loadingStatus ? (
          <Card className="py-24 text-center max-w-md mx-auto bg-white/80 border-neutral-200">
            <div className="w-10 h-10 border-4 border-[#E46E2E]/20 border-t-[#E46E2E] rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm font-medium text-neutral-500">Đang kiểm tra trạng thái hồ sơ gian hàng...</p>
          </Card>
        ) : appStatus.status === 'APPROVED' ? (
          /* =========================================================================
             VIEW 1: ĐÃ ĐƯỢC PHÊ DUYỆT (APPROVED)
             ========================================================================= */
          <Card className="bg-white rounded-3xl border border-emerald-100 p-8 sm:p-12 shadow-sm text-center max-w-2xl mx-auto">
            <div className="w-20 h-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-6 shadow-xs ring-8 ring-emerald-50/50">
              <span className="material-symbols-outlined text-[42px]">verified</span>
            </div>
            <div className="mb-3">
              <Badge variant="success" className="px-3.5 py-1 text-xs font-bold uppercase tracking-wider">
                Gian hàng chính thức
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] mb-3">
              Chúc mừng! Gian hàng đã được kích hoạt
            </h1>
            <p className="text-sm text-neutral-600 max-w-lg mx-auto mb-8 leading-relaxed">
              Hồ sơ đăng ký gian hàng <strong className="text-[#222222] font-semibold">{appStatus.storeName || 'NEXUS Merchant'}</strong> đã được phê duyệt thành công. Tài khoản của bạn đã được nâng cấp quyền Người bán (SELLER).
            </p>

            <Card className="bg-neutral-50 rounded-2xl p-4 sm:p-6 border border-neutral-100 text-left mb-8 space-y-2 text-xs text-neutral-600">
              <div className="flex justify-between py-1 border-b border-neutral-200/60">
                <span className="text-neutral-500 font-medium">Tên gian hàng</span>
                <span className="font-bold text-[#222222]">{appStatus.storeName || 'NEXUS Store'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200/60">
                <span className="text-neutral-500 font-medium">Trạng thái</span>
                <span className="font-bold text-emerald-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Đang hoạt động (Active)
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-neutral-500 font-medium">Quyền hạn</span>
                <span className="font-bold text-[#222222]">Đăng sản phẩm, Tạo phiên đấu giá & Voucher</span>
              </div>
            </Card>

            <Button
              type="button"
              variant="brand"
              size="lg"
              onClick={handleEnterSellerHub}
              className="w-full sm:w-auto px-8 py-3.5 text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all mx-auto"
            >
              <span className="material-symbols-outlined text-[20px]">storefront</span>
              <span>Truy cập Kênh Người Bán (Seller Hub)</span>
            </Button>
          </Card>
        ) : appStatus.status === 'PENDING_REVIEW' ? (
          /* =========================================================================
             VIEW 2: ĐANG CHỜ PHÊ DUYỆT (PENDING_REVIEW)
             ========================================================================= */
          <Card className="bg-white rounded-3xl border border-amber-100 p-8 sm:p-12 shadow-sm text-center max-w-2xl mx-auto">
            <div className="w-20 h-20 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-6 shadow-xs ring-8 ring-amber-50/50 animate-pulse">
              <span className="material-symbols-outlined text-[42px]">hourglass_top</span>
            </div>

            <div className="mb-3">
              <Badge variant="warning" className="px-3.5 py-1 text-xs font-bold uppercase tracking-wider">
                Đang xét duyệt
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] mb-3">
              Hồ sơ đang chờ Admin phê duyệt
            </h1>
            <p className="text-sm text-neutral-600 max-w-lg mx-auto mb-8 leading-relaxed">
              Ban quản trị NEXUS đã tiếp nhận thông tin đăng ký gian hàng{' '}
              <strong className="text-[#222222] font-semibold">{appStatus.storeName || 'của bạn'}</strong>.
              Quy trình thẩm định pháp lý và địa chỉ kho thông thường mất từ 12 - 24 giờ làm việc.
            </p>

            {/* Application Overview Box */}
            <Card className="bg-[#FAF9F5] rounded-2xl p-5 sm:p-6 border border-neutral-200/80 text-left mb-8 space-y-3 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-neutral-200">
                <span className="text-neutral-500 font-medium">Tên gian hàng đã nộp</span>
                <span className="font-bold text-[#222222] text-sm">{appStatus.storeName || form.storeName}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-neutral-200">
                <span className="text-neutral-500 font-medium">Số điện thoại liên hệ</span>
                <span className="font-semibold text-neutral-800">{appStatus.phone || form.phone}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-neutral-200">
                <span className="text-neutral-500 font-medium">Địa chỉ kho hàng</span>
                <span className="font-semibold text-neutral-800 text-right max-w-xs truncate">
                  {appStatus.pickupAddress || form.pickupAddress}, {appStatus.city || form.city}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-neutral-500 font-medium">Thời gian nộp</span>
                <span className="text-neutral-600 font-medium">
                  {appStatus.submittedAt ? new Date(appStatus.submittedAt).toLocaleString('vi-VN') : 'Vừa xong'}
                </span>
              </div>
            </Card>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                variant="outline"
                size="default"
                onClick={() => {
                  if (window.nexusNavigate) window.nexusNavigate('/');
                  else window.location.assign('/');
                }}
                className="w-full sm:w-auto px-6 py-3 font-semibold text-xs rounded-xl"
              >
                Quay về Trang chủ mua sắm
              </Button>
              <Button
                variant="brand"
                size="default"
                onClick={() => {
                  if (window.nexusNavigate) window.nexusNavigate('/support/tickets');
                  else window.location.assign('/support/tickets');
                }}
                className="w-full sm:w-auto px-6 py-3 font-bold text-xs rounded-xl shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">support_agent</span>
                <span>Hỗ trợ xét duyệt ưu tiên</span>
              </Button>
            </div>
          </Card>
        ) : (
          /* =========================================================================
             VIEW 3: FORM ĐĂNG KÝ MỞ GIAN HÀNG (MULTI-STEP WIZARD)
             ========================================================================= */
          <div className="space-y-8">
            {/* Page Header */}
            <div className="text-center max-w-2xl mx-auto">
              <div className="mb-3">
                <Badge variant="warm" className="px-3 py-1 text-xs font-bold gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">store</span>
                  <span>NEXUS Seller Verification & KYC</span>
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
                Đăng ký mở Cửa hàng trên NEXUS
              </h1>
              <p className="text-xs sm:text-sm text-neutral-500 mt-2">
                Trở thành đối tác kinh doanh chính thức, mở khóa tính năng tạo phiên đấu giá trực tuyến và tiếp cận hàng vạn nhà sưu tập uy tín.
              </p>
            </div>

            {/* Rejection Alert Banner (if re-submitting) */}
            {appStatus.status === 'REJECTED' && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 sm:p-6 flex items-start gap-4">
                <span className="material-symbols-outlined text-rose-600 text-[28px] shrink-0 mt-0.5">
                  error
                </span>
                <div className="flex-1 text-xs">
                  <h3 className="text-sm font-bold text-rose-900 mb-1">
                    Hồ sơ đăng ký trước đó chưa được thông qua
                  </h3>
                  <p className="text-rose-800 font-medium">
                    Lý do từ chối: <span className="font-bold underline">{appStatus.rejectionReason || 'Thông tin giấy tờ hoặc địa chỉ chưa đạt chuẩn yêu cầu kiểm duyệt.'}</span>
                  </p>
                  <p className="text-rose-700 mt-1">
                    Bạn có thể cập nhật lại các thông tin chưa chính xác dưới đây và gửi lại để Admin xét duyệt lại.
                  </p>
                </div>
              </div>
            )}

            {/* Stepper Bar */}
            <Card className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-xs">
              <div className="grid grid-cols-3 gap-2 sm:gap-4 relative">
                {/* Step 1 Indicator */}
                <div
                  className={`flex flex-col sm:flex-row items-center gap-2 sm:gap-3 p-2 rounded-xl transition-all ${
                    currentStep === 1
                      ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                      : currentStep > 1
                        ? 'text-emerald-700 font-semibold'
                        : 'text-neutral-400 font-medium'
                  }`}
                >
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      currentStep > 1
                        ? 'bg-emerald-600 text-white'
                        : currentStep === 1
                          ? 'bg-[#E46E2E] text-white shadow-xs'
                          : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {currentStep > 1 ? <span className="material-symbols-outlined text-[16px]">check</span> : '1'}
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="text-xs">Bước 1</p>
                    <p className="text-[11px] sm:text-xs truncate hidden sm:block">Thông tin gian hàng</p>
                  </div>
                </div>

                {/* Step 2 Indicator */}
                <div
                  className={`flex flex-col sm:flex-row items-center gap-2 sm:gap-3 p-2 rounded-xl transition-all ${
                    currentStep === 2
                      ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                      : currentStep > 2
                        ? 'text-emerald-700 font-semibold'
                        : 'text-neutral-400 font-medium'
                  }`}
                >
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      currentStep > 2
                        ? 'bg-emerald-600 text-white'
                        : currentStep === 2
                          ? 'bg-[#E46E2E] text-white shadow-xs'
                          : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {currentStep > 2 ? <span className="material-symbols-outlined text-[16px]">check</span> : '2'}
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="text-xs">Bước 2</p>
                    <p className="text-[11px] sm:text-xs truncate hidden sm:block">Kho lấy hàng</p>
                  </div>
                </div>

                {/* Step 3 Indicator */}
                <div
                  className={`flex flex-col sm:flex-row items-center gap-2 sm:gap-3 p-2 rounded-xl transition-all ${
                    currentStep === 3
                      ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                      : 'text-neutral-400 font-medium'
                  }`}
                >
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      currentStep === 3
                        ? 'bg-[#E46E2E] text-white shadow-xs'
                        : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    3
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="text-xs">Bước 3</p>
                    <p className="text-[11px] sm:text-xs truncate hidden sm:block">Định danh & Cam kết</p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Error Banner */}
            {submitError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{submitError}</span>
              </div>
            )}

            {/* Wizard Form Container */}
            <form onSubmit={handleSubmitRegistration} className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-10 shadow-xs space-y-8">
              {/* STEP 1: THÔNG TIN GIAN HÀNG */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 1: Khởi tạo thương hiệu & Thông tin liên hệ
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Tên gian hàng sẽ được hiển thị công khai trên tất cả các lô hàng đấu giá và danh mục sản phẩm của bạn.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="storeName" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                        Tên gian hàng / Store Name <span className="text-[#E46E2E]">*</span>
                      </Label>
                      <Input
                        id="storeName"
                        type="text"
                        required
                        value={form.storeName}
                        onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                        placeholder="VD: NEXUS High-End Audio, Vintage Watch Vault..."
                        className="w-full h-11 px-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                      />
                      <p className="text-[11px] text-neutral-400 mt-1">
                        Khuyên dùng: Đặt tên ngắn gọn, phản ánh phong cách hoặc dòng sản phẩm kinh doanh chính.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="phone" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          Hotline liên hệ gian hàng <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Input
                          id="phone"
                          type="tel"
                          required
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                          placeholder="VD: 0916671227"
                          className="w-full h-11 px-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                        />
                      </div>

                      <div>
                        <Label htmlFor="email" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          Email chăm sóc khách hàng <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          required
                          value={form.email}
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                          placeholder="VD: store@nexus.io"
                          className="w-full h-11 px-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="description" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                        Mô tả tóm tắt gian hàng (Bio / Giới thiệu)
                      </Label>
                      <Textarea
                        id="description"
                        rows={3}
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        placeholder="Giới thiệu đôi nét về kinh nghiệm sưu tầm, nguồn gốc xuất xứ hàng hóa hoặc các cam kết đặc biệt của bạn..."
                        className="w-full p-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: ĐỊA CHỈ KHO HÀNG & LẤY HÀNG */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 2: Địa chỉ kho & Điểm nhận bàn giao vận chuyển
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Địa chỉ này dùng để các đơn vị vận chuyển đối tác của NEXUS đến lấy hàng khi bạn chốt đơn thành công.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          1. Tỉnh / Thành phố kho hàng <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Select
                          value={selectedProvince}
                          onValueChange={handleProvinceChange}
                          placeholder="-- Chọn Tỉnh / Thành phố --"
                          searchPlaceholder="Tìm nhanh Tỉnh / Thành phố..."
                          options={provinceSelectOptions}
                          searchable={true}
                          allowCustomInput={true}
                          size="md"
                          triggerClassName="h-11 text-xs sm:text-sm rounded-xl border-neutral-200 bg-white"
                        />
                      </div>

                      <div>
                        <Label className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          2. Phường / Xã kho hàng
                        </Label>
                        <Select
                          value={form.ward || ''}
                          onValueChange={(val) => setForm((prev) => ({ ...prev, ward: val }))}
                          disabled={!selectedProvince || isLoadingWards}
                          loading={isLoadingWards}
                          placeholder={
                            !selectedProvince
                              ? '-- Chọn Tỉnh / TP trước --'
                              : isLoadingWards
                                ? 'Đang tải danh sách...'
                                : '-- Chọn Phường / Xã --'
                          }
                          searchPlaceholder="Tìm nhanh Phường / Xã..."
                          options={wardSelectOptions}
                          searchable={true}
                          allowCustomInput={true}
                          size="md"
                          triggerClassName="h-11 text-xs sm:text-sm rounded-xl border-neutral-200 bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="pickupAddress" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                        3. Địa chỉ cụ thể kho hàng (Số nhà, tên đường, tòa nhà) <span className="text-[#E46E2E]">*</span>
                      </Label>
                      <Input
                        id="pickupAddress"
                        type="text"
                        required
                        value={form.pickupAddress}
                        onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
                        placeholder="VD: 215 Đường 138, Khu phố 3, Tòa nhà Văn phòng..."
                        className="w-full h-11 px-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                      />
                    </div>

                    <Card className="bg-[#FAF9F5] p-4 rounded-xl border border-neutral-200 text-xs text-neutral-600 flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0 mt-0.5">
                        local_shipping
                      </span>
                      <p>
                        Địa chỉ này sẽ được lưu mặc định vào danh bạ vận chuyển của tài khoản Seller để đồng bộ biểu phí với Fulfillment Service.
                      </p>
                    </Card>
                  </div>
                </div>
              )}

              {/* STEP 3: ĐỊNH DANH PHÁP LÝ & CAM KẾT */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 3: Định danh Merchant KYC & Cam kết Người bán
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      NEXUS bảo chứng nguồn gốc hàng hóa và quyền lợi người mua qua cơ chế Escrow ký quỹ.
                    </p>
                  </div>

                  <div className="space-y-5">
                    {/* Business Type Selector */}
                    <div>
                      <Label className="text-xs font-bold text-neutral-700 mb-2 block">
                        Loại hình kinh doanh <span className="text-[#E46E2E]">*</span>
                      </Label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { id: 'INDIVIDUAL', title: 'Cá nhân tự do', desc: 'Người sưu tầm, cá nhân bán lại hàng đã qua sử dụng' },
                          { id: 'HOUSEHOLD', title: 'Hộ kinh doanh', desc: 'Cửa hàng bán lẻ truyền thống, shop thời trang/phụ kiện' },
                          { id: 'ENTERPRISE', title: 'Doanh nghiệp / Brand', desc: 'Công ty phân phối, thương hiệu chính hãng có VAT' },
                        ].map((t) => (
                          <Card
                            key={t.id}
                            onClick={() => setForm({ ...form, businessType: t.id })}
                            className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                              form.businessType === t.id
                                ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                                : 'border-neutral-200 hover:border-neutral-300 bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              <input
                                type="radio"
                                name="businessType"
                                value={t.id}
                                checked={form.businessType === t.id}
                                onChange={() => setForm({ ...form, businessType: t.id })}
                                className="h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                              />
                              <span className="text-xs font-bold text-[#222222]">{t.title}</span>
                            </div>
                            <p className="text-[11px] text-neutral-500 pl-6 leading-relaxed">{t.desc}</p>
                          </Card>
                        ))}
                      </div>
                    </div>

                    {/* Citizen ID / Tax Code */}
                    <div>
                      <Label htmlFor="identificationNumber" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                        Số Căn cước công dân (CCCD) / Hộ chiếu hoặc Mã số thuế <span className="text-[#E46E2E]">*</span>
                      </Label>
                      <Input
                        id="identificationNumber"
                        type="text"
                        required
                        value={form.identificationNumber}
                        onChange={(e) => setForm({ ...form, identificationNumber: e.target.value })}
                        placeholder="VD: 001092003847 hoặc Mã số thuế doanh nghiệp..."
                        className="w-full h-11 px-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                      />
                      <p className="text-[11px] text-neutral-400 mt-1">
                        Thông tin được bảo mật và chỉ dùng để Admin đối chiếu tài khoản thanh toán nhận tiền bán hàng.
                      </p>
                    </div>

                    {/* Terms & Conditions Checkbox */}
                    <div className="pt-2 border-t border-neutral-100">
                      <label className="flex items-start gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          required
                          checked={form.agreedToTerms}
                          onChange={(e) => setForm({ ...form, agreedToTerms: e.target.checked })}
                          className="mt-0.5 h-4 w-4 text-[#E46E2E] rounded border-neutral-300 focus:ring-[#E46E2E] accent-[#E46E2E]"
                        />
                        <div className="text-xs text-neutral-600 leading-relaxed">
                          Tôi cam kết toàn bộ thông tin kê khai là chính xác, hàng hóa đăng bán là hàng thật 100% và tuân thủ{' '}
                          <a href="/terms" target="_blank" className="text-[#E46E2E] font-semibold hover:underline">
                            Quy chế kiểm duyệt sàn & Chính sách Escrow ký quỹ NEXUS
                          </a>.
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Navigation Buttons */}
              <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-4">
                {currentStep > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handlePrevStep}
                    className="px-5 py-2.5 rounded-xl text-neutral-700 font-semibold text-xs"
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                    <span>Quay lại</span>
                  </Button>
                ) : (
                  <div />
                )}

                {currentStep < 3 ? (
                  <Button
                    type="button"
                    variant="brand"
                    onClick={handleNextStep}
                    className="px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-xs"
                  >
                    <span>Tiếp tục</span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="brand"
                    disabled={isSubmitting}
                    className="px-8 py-2.5 rounded-xl text-white font-bold text-xs shadow-md disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Đang gửi hồ sơ...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[18px]">send</span>
                        <span>Gửi hồ sơ đăng ký mở gian hàng</span>
                      </>
                    )}
                  </Button>
                )}
              </div>
            </form>
          </div>
        )}
      </main>

      <CatalogFooter />
    </div>
  );
};

export default StoreRegisterPage;

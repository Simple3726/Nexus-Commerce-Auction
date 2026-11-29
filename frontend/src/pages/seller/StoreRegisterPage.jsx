import { useState, useEffect, useMemo, useRef } from 'react';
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui';
import { getAuthUser, setWorkspaceMode, ROLES } from '../../utils/auth';
import { refreshUserSession } from '../../api/auth';
import {
  submitStoreRegistration,
  resubmitStoreRegistration,
  getStoreRegistrationStatus,
} from '../../api/storeRegistration';
import { getPlaceDetail, verifyManualAddress } from '../../api/user';
import { getBrowserGoogleMapsApiKey } from '../../components/address/googleMapsConfig';
import {
  uploadKycDocumentImage,
  deleteKycDocumentImage,
  isInvalidLocalMediaUrl,
} from '../../api/media';
import { isImageFileCandidate, formatImageUploadError } from '../../utils/imageUpload';
import {
  fetchAdminProvinces,
  fetchAdminWards,
  findCatalogProvince,
  findCatalogWard,
} from '../../api/administrativeCatalog';
import {
  AddressAutocompleteField,
} from '../../components/address/AddressAutocompleteField';
import { InteractiveAddressMapPicker } from '../../components/profile/InteractiveAddressMapPicker';
import { formatAddressVerificationError } from '../../components/address/addressVerificationError';
import { useNotifications } from '../../context/NotificationContext';

const VIETNAM_BANKS = [
  { value: 'Vietcombank', label: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam' },
  { value: 'MB Bank', label: 'MB Bank - Ngân hàng TMCP Quân đội' },
  { value: 'Techcombank', label: 'Techcombank - Ngân hàng TMCP Kỹ thương Việt Nam' },
  { value: 'VietinBank', label: 'VietinBank - Ngân hàng TMCP Công thương Việt Nam' },
  { value: 'BIDV', label: 'BIDV - Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  { value: 'ACB', label: 'ACB - Ngân hàng TMCP Á Châu' },
  { value: 'VPBank', label: 'VPBank - Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { value: 'TPBank', label: 'TPBank - Ngân hàng TMCP Tiên Phong' },
  { value: 'Sacombank', label: 'Sacombank - Ngân hàng TMCP Sài Gòn Thương Tín' },
  { value: 'Agribank', label: 'Agribank - Ngân hàng NN&PTNT Việt Nam' },
  { value: 'VIB', label: 'VIB - Ngân hàng TMCP Quốc tế Việt Nam' },
  { value: 'HDBank', label: 'HDBank - Ngân hàng TMCP Phát triển TP.HCM' },
  { value: 'SHB', label: 'SHB - Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { value: 'MSB', label: 'MSB - Ngân hàng TMCP Hàng Hải Việt Nam' },
  { value: 'OCB', label: 'OCB - Ngân hàng TMCP Phương Đông' },
  { value: 'SeABank', label: 'SeABank - Ngân hàng TMCP Đông Nam Á' },
];

const BUSINESS_TYPE_LABELS = {
  INDIVIDUAL: 'Cá nhân tự do',
  HOUSEHOLD: 'Hộ kinh doanh',
  ENTERPRISE: 'Doanh nghiệp / Thương hiệu',
};

function toUppercaseNonAccent(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z\s]/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function readStoreRegisterDraft(storageKey) {
  if (typeof window === 'undefined' || !window.sessionStorage || !storageKey) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoreRegisterDraft(storageKey, payload) {
  if (typeof window === 'undefined' || !window.sessionStorage || !storageKey) return;
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}

function clearStoreRegisterDraft(storageKey) {
  if (typeof window === 'undefined' || !window.sessionStorage || !storageKey) return;
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore
  }
}

function KycDocumentUploadCard({
  label,
  required,
  hint,
  value,
  isUploading,
  error,
  testId,
  onFileSelect,
  onRemove,
  onPreview,
}) {
  const fileInputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileSelect(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-neutral-700 block">
          {label} {required && <span className="text-[#E46E2E]">*</span>}
        </label>
        {value && (
          <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">check_circle</span>
            Đã tải lên
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif,.avif,.bmp,.gif,.tif,.tiff,.jfif"
        data-testid={testId}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFileSelect(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {value ? (
        <div className="relative group rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900 h-44 shadow-2xs">
          <img
            src={value}
            alt={label}
            className="w-full h-full object-cover group-hover:scale-102 group-hover:opacity-90 transition-all duration-300"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onPreview(value, label)}
                className="px-2.5 py-1.5 bg-white/95 hover:bg-white text-neutral-900 rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]">visibility</span>
                <span>Xem lớn</span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 bg-neutral-800/90 hover:bg-neutral-800 text-white rounded-lg text-xs font-medium flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">autorenew</span>
                  <span>Thay ảnh</span>
                </button>
                <button
                  type="button"
                  onClick={onRemove}
                  className="px-2.5 py-1.5 bg-red-600/90 hover:bg-red-600 text-white rounded-lg text-xs font-medium flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">delete</span>
                  <span>Xóa</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl h-44 flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-all ${
            error
              ? 'border-red-300 bg-red-50/20'
              : isDragOver
                ? 'border-[#E46E2E] bg-[#FFF8F5]'
                : 'border-neutral-300 hover:border-[#E46E2E] hover:bg-[#FFF8F5]/40 bg-neutral-50/50'
          }`}
        >
          {isUploading ? (
            <div className="flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[28px] text-[#E46E2E] animate-spin">
                progress_activity
              </span>
              <span className="text-xs font-semibold text-neutral-700">Đang tải ảnh lên...</span>
              <span className="text-[11px] text-neutral-400">Vui lòng chờ trong giây lát</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <div className="w-10 h-10 rounded-full bg-white shadow-2xs border border-neutral-200 flex items-center justify-center text-neutral-500">
                <span className="material-symbols-outlined text-[22px] text-[#E46E2E]">
                  add_photo_alternate
                </span>
              </div>
              <span className="text-xs font-bold text-neutral-800 mt-1">
                Kéo thả hoặc nhấn để chọn ảnh
              </span>
              <span className="text-[11px] text-neutral-400 max-w-[200px] leading-tight">
                {hint || 'Định dạng JPG, PNG, WEBP, HEIC, AVIF... (Tối đa 5MB)'}
              </span>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
          <span className="material-symbols-outlined text-[14px]">error</span>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export const StoreRegisterPage = () => {
  const { addNotification } = useNotifications();
  const currentUser = getAuthUser();
  const draftStorageKey = useMemo(
    () => `nexus_store_register_draft_${currentUser?.id || currentUser?.email || 'anon'}`,
    [currentUser?.id, currentUser?.email]
  );
  const initialDraft = useMemo(() => readStoreRegisterDraft(draftStorageKey), [draftStorageKey]);
  const hasRestoredDraftRef = useRef(Boolean(initialDraft));

  const defaultHolderName = useMemo(() => {
    const rawName = currentUser?.fullName || currentUser?.name || '';
    return rawName ? toUppercaseNonAccent(rawName).trim() : '';
  }, [currentUser?.fullName, currentUser?.name]);

  // Application Status State
  const [loadingStatus, setLoadingStatus] = useState(true);
  const isPreviewParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === 'true';
  const isTestMode = isPreviewParam;

  const [appStatus, setAppStatus] = useState({
    hasSubmitted: false,
    status: 'NONE', // NONE, PENDING_REVIEW, APPROVED, REJECTED
  });

  // Wizard Step State (1 -> 4)
  const [currentStep, setCurrentStep] = useState(() => {
    const step = Number(initialDraft?.currentStep);
    return Number.isInteger(step) && step >= 1 && step <= 4 ? step : 1;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [pinMapGoogleState, setPinMapGoogleState] = useState({
    required: false,
    ready: false,
    unavailable: false,
    provenance: 'NONE',
  });

  // Form Fields
  const [form, setForm] = useState(() => ({
    storeName: '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    description: '',
    city: '',
    provinceCode: '',
    ward: '',
    wardCode: '',
    pickupAddress: '',
    pickupAddressDetail: '',
    providerPlaceId: null,
    verificationToken: null,
    pinConfirmationToken: null,
    pickupLatitude: null,
    pickupLongitude: null,
    addressVerificationStatus: 'UNVERIFIED',
    businessType: 'INDIVIDUAL', // INDIVIDUAL, HOUSEHOLD, ENTERPRISE
    identificationNumber: '',
    bankName: 'Vietcombank',
    bankAccountNumber: '',
    bankAccountHolder: '',
    cccdFrontUrl: '',
    cccdBackUrl: '',
    taxDocumentUrl: '',
    agreedToTerms: false,
    ...(initialDraft?.form && typeof initialDraft.form === 'object' ? initialDraft.form : {}),
  }));

  // Uploading, preview and pin challenge state
  const [uploadingSlots, setUploadingSlots] = useState({});
  const [pinChallenge, setPinChallenge] = useState(null);
  const [previewModal, setPreviewModal] = useState({ open: false, url: '', title: '' });
  const hasBrowserGoogleMapsKey = Boolean(getBrowserGoogleMapsApiKey());
  const isPinMapUnavailable = Boolean(
    pinChallenge && (!hasBrowserGoogleMapsKey || pinMapGoogleState.unavailable)
  );

  // Unified 2-Level Province & Ward Dropdowns (no legacy 63-province fallback)
  const [provincesList, setProvincesList] = useState([]);
  const [selectedProvince, setSelectedProvince] = useState(() => initialDraft?.form?.city || '');
  const [wardsList, setWardsList] = useState([]);
  const [isLoadingWards, setIsLoadingWards] = useState(false);

  // Persist wizard step & form draft in sessionStorage so F5 keeps current position and entered fields
  useEffect(() => {
    if (loadingStatus) return;
    if (appStatus.status === 'NONE' || appStatus.status === 'REJECTED') {
      writeStoreRegisterDraft(draftStorageKey, { currentStep, form });
    }
  }, [loadingStatus, appStatus.status, draftStorageKey, currentStep, form]);

  // Load current registration status on mount
  useEffect(() => {
    let isMounted = true;
    getStoreRegistrationStatus()
      .then((res) => {
        if (!isMounted) return;
        if (res && res.hasSubmitted) {
          setAppStatus(res);
          if (res.status === 'PENDING_REVIEW' || res.status === 'APPROVED') {
            clearStoreRegisterDraft(draftStorageKey);
          }
          if (res.status === 'APPROVED') {
            refreshUserSession().catch(() => {});
          }
          if (res.status === 'REJECTED' && !hasRestoredDraftRef.current) {
            setForm((prev) => ({
              ...prev,
              storeName: res.storeName || '',
              phone: res.phone || res.storePhone || prev.phone,
              email: res.email || res.storeEmail || prev.email,
              businessType: res.businessType || 'INDIVIDUAL',
              identificationNumber: res.identificationNumber || '',
              pickupAddress: res.pickupAddress || '',
              pickupAddressDetail: res.pickupAddressDetail || '',
              city: res.city || res.province || '',
              provinceCode: res.pickupProvinceCode || res.provinceCode || '',
              ward: res.ward || '',
              wardCode: res.pickupWardCode || res.wardCode || '',
              providerPlaceId: res.pickupProviderPlaceId || res.providerPlaceId || null,
              verificationToken: null,
              addressVerificationStatus: res.addressVerificationStatus || 'UNVERIFIED',
              description: res.description || '',
              bankName: res.bankName || prev.bankName,
              bankAccountNumber: res.bankAccountNumber || '',
              bankAccountHolder: res.bankAccountHolder || prev.bankAccountHolder,
              cccdFrontUrl: res.cccdFrontUrl || res.cccd_front_url || '',
              cccdBackUrl: res.cccdBackUrl || res.cccd_back_url || '',
              taxDocumentUrl: res.taxDocumentUrl || res.tax_document_url || res.businessLicenseUrl || res.business_license_url || '',
            }));
            if (res.city || res.province) setSelectedProvince(res.city || res.province);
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
  }, [draftStorageKey]);

  // Fetch Provinces (unified 2-level catalog)
  useEffect(() => {
    fetchAdminProvinces()
      .then((list) => {
        if (Array.isArray(list)) setProvincesList(list);
      })
      .catch(() => setProvincesList([]));
  }, []);

  // Fetch Wards when Province changes
  useEffect(() => {
    let isMounted = true;
    if (!selectedProvince || provincesList.length === 0) {
      return;
    }
    const prov = findCatalogProvince(provincesList, selectedProvince);
    if (!prov?.code) {
      return;
    }
    Promise.resolve()
      .then(() => {
        if (isMounted) setIsLoadingWards(true);
        return fetchAdminWards(prov.code);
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

  const updateField = (field, value) => {
    if (field === 'ward' || field === 'pickupAddress' || field === 'pickupAddressDetail') {
      setPinChallenge(null);
    }
    setForm((prev) => {
      if (field === 'ward') {
        const matchedWard = findCatalogWard(wardsList, value);
        return {
          ...prev,
          ward: matchedWard ? matchedWard.name : value,
          wardCode: matchedWard ? matchedWard.code : '',
          providerPlaceId: null,
          verificationToken: null,
          pinConfirmationToken: null,
          pickupLatitude: null,
          pickupLongitude: null,
          addressVerificationStatus: 'UNVERIFIED',
        };
      }
      if (field === 'pickupAddress') {
        return {
          ...prev,
          pickupAddress: value,
          providerPlaceId: null,
          verificationToken: null,
          pinConfirmationToken: null,
          pickupLatitude: null,
          pickupLongitude: null,
          addressVerificationStatus: 'UNVERIFIED',
        };
      }
      if (field === 'pickupAddressDetail') {
        return {
          ...prev,
          pickupAddressDetail: value,
          verificationToken: null,
          pinConfirmationToken: null,
          addressVerificationStatus: 'UNVERIFIED',
        };
      }
      return { ...prev, [field]: value };
    });
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitError) setSubmitError('');
  };

  const handleProvinceChange = (newVal) => {
    setPinChallenge(null);
    setSelectedProvince(newVal);
    const matchedProv = findCatalogProvince(provincesList, newVal);
    setForm((prev) => ({
      ...prev,
      city: matchedProv ? matchedProv.name : newVal,
      provinceCode: matchedProv ? matchedProv.code : '',
      ward: '',
      wardCode: '',
      providerPlaceId: null,
      verificationToken: null,
      pinConfirmationToken: null,
      pickupLatitude: null,
      pickupLongitude: null,
      addressVerificationStatus: 'UNVERIFIED',
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.city;
      delete next.ward;
      return next;
    });
  };

  const KYC_FIELD_TO_SLOT = {
    cccdFrontUrl: 'cccd_front',
    cccdBackUrl: 'cccd_back',
    taxDocumentUrl: 'tax_document',
  };

  // Upload handler for document images (KYC endpoint accessible to BUYER; never stores blob: fallback)
  const handleUploadDocument = async (fieldKey, files) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!isImageFileCandidate(file)) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: 'Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP, HEIC, AVIF, GIF, BMP...).',
      }));
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: 'Kích thước ảnh gốc quá lớn (tối đa 30MB).',
      }));
      return;
    }
    const previousUrl = form[fieldKey] || '';
    setUploadingSlots((prev) => ({ ...prev, [fieldKey]: true }));
    setFieldErrors((prev) => ({ ...prev, [fieldKey]: '' }));
    try {
      const res = await uploadKycDocumentImage(file, {
        documentType: KYC_FIELD_TO_SLOT[fieldKey],
        previousUrl,
      });
      if (res && res.url && !isInvalidLocalMediaUrl(res.url)) {
        updateField(fieldKey, res.url);
      } else {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldKey]: 'Hệ thống lưu trữ không trả về đường dẫn ảnh hợp lệ. Vui lòng thử lại.',
        }));
      }
    } catch (err) {
      console.warn('Lỗi tải ảnh tài liệu KYC:', err);
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: formatImageUploadError(err, 5),
      }));
    } finally {
      setUploadingSlots((prev) => ({ ...prev, [fieldKey]: false }));
    }
  };

  const handleRemoveDocument = (fieldKey) => {
    const existingUrl = form[fieldKey];
    updateField(fieldKey, '');
    if (existingUrl && typeof deleteKycDocumentImage === 'function') {
      deleteKycDocumentImage(existingUrl);
    }
  };

  // Validation per step
  const validateStep = (step) => {
    setSubmitError('');
    const errors = {};

    if (step === 1) {
      const cleanName = form.storeName.trim();
      const cleanPhone = form.phone.trim().replace(/[\s.-]/g, '');
      const cleanEmail = form.email.trim();

      if (!cleanName) {
        errors.storeName = 'Vui lòng nhập Tên gian hàng / Thương hiệu kinh doanh';
      } else if (cleanName.length < 5 || cleanName.length > 50) {
        errors.storeName = 'Tên gian hàng phải có độ dài từ 5 đến 50 ký tự';
      }

      if (!cleanPhone) {
        errors.phone = 'Vui lòng nhập Số điện thoại hotline CSKH';
      } else if (!/^(0[35789][0-9]{8}|(\+?84)[35789][0-9]{8})$/.test(cleanPhone)) {
        errors.phone = 'Số điện thoại hotline phải đúng chuẩn 10 số Việt Nam (VD: 0901234567)';
      }

      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        errors.email = 'Vui lòng nhập Email liên hệ hợp lệ';
      }
    }

    if (step === 2) {
      if (!form.city) {
        errors.city = 'Vui lòng chọn Tỉnh / Thành phố kho hàng';
      }
      if (!form.ward && wardSelectOptions.length > 0) {
        errors.ward = 'Vui lòng chọn Phường / Xã kho hàng';
      }
      if (!form.pickupAddress.trim()) {
        errors.pickupAddress = 'Vui lòng nhập Địa chỉ cụ thể kho lấy hàng (Số nhà, tên đường)';
      }
    }

    if (step === 3) {
      const cleanId = form.identificationNumber.trim().replace(/\s+/g, '');
      if (!cleanId) {
        errors.identificationNumber = 'Vui lòng cung cấp Số CCCD hoặc Mã số thuế';
      } else if (form.businessType === 'INDIVIDUAL' && !/^\d{9,12}$/.test(cleanId)) {
        errors.identificationNumber = 'Số CCCD cá nhân phải gồm từ 9 đến 12 chữ số';
      } else if (form.businessType !== 'INDIVIDUAL' && !/^\d{9,13}(-\d{3})?$/.test(cleanId)) {
        errors.identificationNumber = 'Mã số thuế / CCCD phải gồm 10 - 13 chữ số hợp lệ';
      }

      if (!form.bankName) {
        errors.bankName = 'Vui lòng chọn Ngân hàng nhận tiền giải ngân';
      }

      const cleanBankNo = form.bankAccountNumber.trim().replace(/\s+/g, '');
      if (!cleanBankNo) {
        errors.bankAccountNumber = 'Vui lòng nhập Số tài khoản ngân hàng thụ hưởng';
      } else if (!/^\d{6,20}$/.test(cleanBankNo)) {
        errors.bankAccountNumber = 'Số tài khoản ngân hàng chỉ gồm chữ số (6 - 20 số)';
      }

      const cleanHolder = toUppercaseNonAccent(form.bankAccountHolder).trim();
      if (!cleanHolder || cleanHolder.length < 3) {
        errors.bankAccountHolder = 'Vui lòng nhập Tên chủ tài khoản (viết hoa không dấu)';
      }

      // KYC Document Photo Upload Validation
      if (form.businessType === 'INDIVIDUAL') {
        if (!form.cccdFrontUrl) {
          errors.cccdFrontUrl = 'Vui lòng tải lên ảnh Mặt trước Căn cước công dân (CCCD)';
        } else if (isInvalidLocalMediaUrl(form.cccdFrontUrl)) {
          errors.cccdFrontUrl = 'Ảnh Mặt trước CCCD chưa được tải lên máy chủ hợp lệ. Vui lòng tải lại.';
        }
        if (!form.cccdBackUrl) {
          errors.cccdBackUrl = 'Vui lòng tải lên ảnh Mặt sau Căn cước công dân (CCCD)';
        } else if (isInvalidLocalMediaUrl(form.cccdBackUrl)) {
          errors.cccdBackUrl = 'Ảnh Mặt sau CCCD chưa được tải lên máy chủ hợp lệ. Vui lòng tải lại.';
        }
      } else {
        if (!form.taxDocumentUrl) {
          errors.taxDocumentUrl = 'Vui lòng tải lên ảnh Giấy phép ĐKKD hoặc Mã số thuế';
        } else if (isInvalidLocalMediaUrl(form.taxDocumentUrl)) {
          errors.taxDocumentUrl = 'Ảnh Giấy phép ĐKKD / MST chưa được tải lên máy chủ hợp lệ. Vui lòng tải lại.';
        }
        if (!form.cccdFrontUrl) {
          errors.cccdFrontUrl = 'Vui lòng tải lên ảnh CCCD của Người đại diện pháp luật';
        } else if (isInvalidLocalMediaUrl(form.cccdFrontUrl)) {
          errors.cccdFrontUrl = 'Ảnh CCCD chưa được tải lên máy chủ hợp lệ. Vui lòng tải lại.';
        }
      }
      if (form.cccdBackUrl && isInvalidLocalMediaUrl(form.cccdBackUrl)) {
        errors.cccdBackUrl = 'Ảnh Mặt sau CCCD chưa được tải lên máy chủ hợp lệ. Vui lòng tải lại.';
      }
    }

    if (step === 4) {
      if (
        isInvalidLocalMediaUrl(form.cccdFrontUrl) ||
        isInvalidLocalMediaUrl(form.cccdBackUrl) ||
        isInvalidLocalMediaUrl(form.taxDocumentUrl)
      ) {
        errors.cccdFrontUrl =
          'Ảnh giấy tờ KYC không hợp lệ (URL cục bộ/tạm thời). Vui lòng quay lại Bước 3 để tải lại ảnh.';
      }
      if (!form.agreedToTerms) {
        errors.agreedToTerms =
          'Vui lòng tích chọn đồng ý cam kết bán hàng chính hãng và tuân thủ quy chế ký quỹ Escrow';
      }
    }

    setFieldErrors(errors);
    const firstError = Object.values(errors)[0];
    if (firstError) {
      setSubmitError(firstError);
      return false;
    }
    return true;
  };

  const handleNextStep = async () => {
    if (validateStep(currentStep)) {
      if (currentStep === 1) {
        setForm((prev) => ({
          ...prev,
          storeName: prev.storeName.trim(),
          phone: prev.phone.trim(),
          email: prev.email.trim(),
        }));
      }
      if (currentStep === 2 && isPinMapUnavailable) {
        const msg =
          'Thiếu cấu hình khóa Google Maps JavaScript API (VITE_GOOGLE_MAPS_API_KEY). Không thể xác nhận ghim kho hàng từ dữ liệu Google.';
        setFieldErrors((prev) => ({ ...prev, pickupAddress: msg }));
        setSubmitError(msg);
        return;
      }
      if (
        currentStep === 2 &&
        !pinChallenge &&
        !form.providerPlaceId &&
        !form.verificationToken &&
        !form.pinConfirmationToken &&
        typeof verifyManualAddress === 'function'
      ) {
        try {
          const manualRes = await verifyManualAddress({
            provinceCode: form.provinceCode,
            wardCode: form.wardCode,
            streetAddress: form.pickupAddress,
            addressDetail: form.pickupAddressDetail,
            purpose: 'STORE_REGISTRATION',
          });
          if (manualRes?.verificationOutcome === 'NEEDS_PIN_CONFIRMATION' && manualRes?.pinConfirmationToken) {
            const suggestedLat = Number(manualRes.suggestedLatitude ?? manualRes.latitude);
            const suggestedLng = Number(manualRes.suggestedLongitude ?? manualRes.longitude);
            setPinChallenge({
              token: manualRes.pinConfirmationToken,
              suggestedLatitude: suggestedLat,
              suggestedLongitude: suggestedLng,
              maxPinDriftMeters: manualRes.maxPinDriftMeters ?? 1500,
              viewport: manualRes.viewport || null,
              reasonCode: manualRes.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
            });
            setForm((prev) => ({
              ...prev,
              pickupLatitude: suggestedLat,
              pickupLongitude: suggestedLng,
              pinConfirmationToken: manualRes.pinConfirmationToken,
            }));
            return;
          }
          if (manualRes?.verificationOutcome === 'VERIFIED' && manualRes?.verificationToken) {
            setForm((prev) => ({
              ...prev,
              pickupAddress: manualRes.streetAddress || prev.pickupAddress,
              providerPlaceId: manualRes.placeId || prev.providerPlaceId,
              verificationToken: manualRes.verificationToken,
              pickupLatitude: manualRes.latitude ?? prev.pickupLatitude,
              pickupLongitude: manualRes.longitude ?? prev.pickupLongitude,
            }));
          }
        } catch (err) {
          const errCode = err?.code || err?.error?.code;
          if (errCode?.startsWith('USR_ADDRESS_') && errCode !== 'USR_ADDRESS_PROVIDER_UNAVAILABLE') {
            const msg = formatAddressVerificationError(err);
            setFieldErrors((prev) => ({ ...prev, pickupAddress: msg }));
            setSubmitError(msg);
            return;
          }
        }
      }
      setCurrentStep((prev) => Math.min(prev + 1, 4));
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setSubmitError('');
    setFieldErrors({});
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Submit Handler
  const handleSubmitRegistration = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!validateStep(4)) return;

    setIsSubmitting(true);
    setSubmitError('');

    let effectiveVerificationToken = form.verificationToken || null;
    if (form.providerPlaceId && !effectiveVerificationToken && typeof getPlaceDetail === 'function') {
      try {
        const refreshed = await getPlaceDetail(form.providerPlaceId, {
          provinceCode: form.provinceCode,
          wardCode: form.wardCode,
          purpose: 'STORE_REGISTRATION',
          addressDetail: form.pickupAddressDetail,
        });
        if (refreshed?.verificationToken) {
          effectiveVerificationToken = refreshed.verificationToken;
        }
      } catch {
        // Keep verificationToken null in SHADOW mode or let backend enforce
      }
    }

    const payload = {
      storeName: form.storeName.trim(),
      storeEmail: form.email.trim(),
      email: form.email.trim(),
      storePhone: form.phone.trim(),
      phone: form.phone.trim(),
      description: form.description.trim(),
      province: form.city,
      city: form.city,
      provinceCode: form.provinceCode || null,
      ward: form.ward || '',
      wardCode: form.wardCode || null,
      pickupAddress: form.pickupAddress.trim(),
      pickupAddressDetail: form.pickupAddressDetail?.trim() || null,
      providerPlaceId: form.providerPlaceId || null,
      verificationToken: effectiveVerificationToken,
      pinConfirmationToken: form.pinConfirmationToken || null,
      pickupLatitude: form.pickupLatitude ?? null,
      pickupLongitude: form.pickupLongitude ?? null,
      businessType: form.businessType,
      identificationNumber: form.identificationNumber.trim(),
      bankName: form.bankName,
      bankAccountNumber: form.bankAccountNumber.trim(),
      bankAccountHolder: toUppercaseNonAccent(form.bankAccountHolder).trim(),
      cccdFrontUrl: form.cccdFrontUrl,
      cccdBackUrl: form.cccdBackUrl,
      taxDocumentUrl: form.taxDocumentUrl,
    };

    try {
      const isResubmit = appStatus.status === 'REJECTED';
      const action = isResubmit ? resubmitStoreRegistration : submitStoreRegistration;
      await action(payload);
      clearStoreRegisterDraft(draftStorageKey);

      setAppStatus({
        hasSubmitted: true,
        status: 'PENDING_REVIEW',
        storeName: payload.storeName,
        pickupAddress: payload.pickupAddress,
        city: payload.city,
        ward: payload.ward,
        phone: payload.phone,
        email: payload.email,
        bankName: payload.bankName,
        bankAccountNumber: payload.bankAccountNumber,
        bankAccountHolder: payload.bankAccountHolder,
        cccdFrontUrl: payload.cccdFrontUrl,
        cccdBackUrl: payload.cccdBackUrl,
        taxDocumentUrl: payload.taxDocumentUrl,
        submittedAt: new Date().toISOString(),
      });
      addNotification?.({
        type: 'STORE_SUBMITTED',
        category: 'SYSTEM',
        title: isResubmit
          ? `Đã gửi lại hồ sơ gian hàng: ${payload.storeName}`
          : `Đã gửi hồ sơ đăng ký mở gian hàng: ${payload.storeName}`,
        content: `Hồ sơ mở gian hàng "${payload.storeName}" của bạn đang được bộ phận Kiểm duyệt Nexus xem xét.`,
        targetUrl: '/seller/register',
        targetLabel: 'Theo dõi trạng thái hồ sơ →',
      });
      window.scrollTo({ top: 120, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(formatAddressVerificationError(err) || 'Không thể nộp hồ sơ đăng ký. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Switch to Seller Hub (when APPROVED)
  const handleEnterSellerHub = async () => {
    try {
      await refreshUserSession();
    } catch (e) {
      console.warn('Could not refresh session before entering seller hub', e);
    }
    setWorkspaceMode(ROLES.SELLER);
    if (window.nexusNavigate) {
      window.nexusNavigate('/seller/products');
    } else {
      window.location.assign('/seller/products');
    }
  };

  const stepsMeta = [
    { step: 1, title: 'Bước 1', subtitle: 'Thông tin gian hàng' },
    { step: 2, title: 'Bước 2', subtitle: 'Kho & Lấy hàng' },
    { step: 3, title: 'Bước 3', subtitle: 'Định danh & Ngân hàng' },
    { step: 4, title: 'Bước 4', subtitle: 'Cam kết & Xác nhận' },
  ];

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
        ) : (appStatus.status === 'APPROVED' && !isTestMode) ? (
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
            <h1 className="text-2xl sm:text-3xl font-bold font-sans text-[#222222] tracking-tight mb-3">
              Chúc mừng! Gian hàng đã được kích hoạt
            </h1>
            <p className="text-sm text-neutral-600 max-w-lg mx-auto mb-8 leading-relaxed">
              Hồ sơ đăng ký gian hàng <strong className="text-[#222222] font-semibold">{appStatus.storeName || 'Đối tác NEXUS'}</strong> đã được phê duyệt thành công. Tài khoản của bạn đã được nâng cấp quyền Người bán.
            </p>

            <Card className="bg-neutral-50 rounded-2xl p-4 sm:p-6 border border-neutral-100 text-left mb-8 space-y-2 text-xs text-neutral-600">
              <div className="flex justify-between py-1 border-b border-neutral-200/60">
                <span className="text-neutral-500 font-medium">Tên gian hàng</span>
                <span className="font-bold text-[#222222]">{appStatus.storeName || 'Gian hàng NEXUS'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200/60">
                <span className="text-neutral-500 font-medium">Trạng thái</span>
                <span className="font-bold text-emerald-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Đang hoạt động
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-neutral-500 font-medium">Quyền hạn</span>
                <span className="font-bold text-[#222222]">Đăng sản phẩm, Tạo phiên đấu giá &amp; Voucher</span>
              </div>
            </Card>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                type="button"
                variant="brand"
                size="lg"
                onClick={handleEnterSellerHub}
                className="w-full sm:w-auto px-8 py-3.5 text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all"
              >
                <span className="material-symbols-outlined text-[20px]">storefront</span>
                <span>Truy cập Kênh Người Bán</span>
              </Button>
            </div>
          </Card>
        ) : (appStatus.status === 'PENDING_REVIEW' && !isTestMode) ? (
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
            <h1 className="text-2xl sm:text-3xl font-bold font-sans text-[#222222] tracking-tight mb-3">
              Hồ sơ đang chờ Quản trị viên phê duyệt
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
                <span className="text-neutral-500 font-medium">Hotline CSKH</span>
                <span className="font-semibold text-neutral-800">{appStatus.phone || form.phone}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-neutral-200">
                <span className="text-neutral-500 font-medium">Địa chỉ kho hàng</span>
                <span className="font-semibold text-neutral-800 text-right max-w-xs truncate">
                  {appStatus.pickupAddress || form.pickupAddress}
                  {(appStatus.ward || form.ward) ? `, ${appStatus.ward || form.ward}` : ''}, {appStatus.city || form.city}
                </span>
              </div>
              {(appStatus.bankName || form.bankName) && (appStatus.bankAccountNumber || form.bankAccountNumber) && (
                <div className="flex justify-between items-center py-1 border-b border-neutral-200">
                  <span className="text-neutral-500 font-medium">Tài khoản thụ hưởng</span>
                  <span className="font-semibold text-neutral-800">
                    {appStatus.bankName || form.bankName} • {appStatus.bankAccountNumber || form.bankAccountNumber}
                  </span>
                </div>
              )}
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
             VIEW 3: FORM ĐĂNG KÝ MỞ GIAN HÀNG (4-STEP MULTI-STEP WIZARD)
             ========================================================================= */
          <div className="space-y-8">
            {/* Page Header */}
            <div className="text-center max-w-2xl mx-auto">
              <div className="mb-3">
                <Badge variant="warm" className="px-3 py-1 text-xs font-bold gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">store</span>
                  <span>Xác thực &amp; Định danh Nhà bán hàng NEXUS</span>
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-sans text-[#222222] tracking-tight">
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
                    Bạn có thể cập nhật lại các thông tin chưa chính xác dưới đây và gửi lại để Quản trị viên xét duyệt lại.
                  </p>
                </div>
              </div>
            )}

            {/* 4-Step Stepper Bar */}
            <Card className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 relative">
                {stepsMeta.map((item) => (
                  <div
                    key={item.step}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl transition-all ${
                      currentStep === item.step
                        ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold border border-[#E46E2E]/20'
                        : currentStep > item.step
                          ? 'text-emerald-700 font-semibold'
                          : 'text-neutral-400 font-medium'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        currentStep > item.step
                          ? 'bg-emerald-600 text-white'
                          : currentStep === item.step
                            ? 'bg-[#E46E2E] text-white shadow-xs'
                            : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {currentStep > item.step ? (
                        <span className="material-symbols-outlined text-[16px]">check</span>
                      ) : (
                        item.step
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider opacity-80">{item.title}</p>
                      <p className="text-xs truncate">{item.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Error Banner (for server/API errors) */}
            {submitError && Object.keys(fieldErrors).length === 0 && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{submitError}</span>
              </div>
            )}

            {/* Wizard Form Container */}
            <form onSubmit={handleSubmitRegistration} noValidate className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-10 shadow-xs space-y-8">
              {/* =========================================================================
                 STEP 1: THÔNG TIN GIAN HÀNG (Store Identity)
                 ========================================================================= */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 1: Khởi tạo thương hiệu &amp; Thông tin liên hệ
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Tên gian hàng (Alias) sẽ hiển thị công khai trên Kênh Người Bán, banner cửa hàng và tất cả sản phẩm đăng bán.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <Label htmlFor="storeName" className="text-xs font-bold text-neutral-700">
                          Tên gian hàng (Store Name / Alias) <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <span className="text-[11px] text-neutral-400">
                          {form.storeName.trim().length}/50 ký tự (tối thiểu 5)
                        </span>
                      </div>
                      <Input
                        id="storeName"
                        type="text"
                        required
                        maxLength={50}
                        value={form.storeName}
                        onChange={(e) => updateField('storeName', e.target.value)}
                        onBlur={() => updateField('storeName', form.storeName.trim())}
                        placeholder="VD: Âm thanh Cao cấp NEXUS, Đồng hồ Cổ điển Sài Gòn..."
                        className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl ${
                          fieldErrors.storeName ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                        }`}
                      />
                      {fieldErrors.storeName ? (
                        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">error</span>
                          <span>{fieldErrors.storeName}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-neutral-400 mt-1">
                          Từ 5 - 50 ký tự, tự động chuẩn hóa khoảng trắng thừa.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="phone" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          Hotline CSKH (10 số) <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Input
                          id="phone"
                          type="tel"
                          required
                          value={form.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="VD: 0901234567"
                          className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl ${
                            fieldErrors.phone ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                          }`}
                        />
                        {fieldErrors.phone && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{fieldErrors.phone}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <Label htmlFor="email" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          Email liên hệ gian hàng <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          required
                          value={form.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="VD: lienhe@cuahang.vn"
                          className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl ${
                            fieldErrors.email ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                          }`}
                        />
                        {fieldErrors.email && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{fieldErrors.email}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="description" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                        Mô tả ngắn gian hàng (Ngành hàng kinh doanh)
                      </Label>
                      <Textarea
                        id="description"
                        rows={3}
                        value={form.description}
                        onChange={(e) => updateField('description', e.target.value)}
                        placeholder="Giới thiệu đôi nét về ngành hàng kinh doanh, kinh nghiệm sưu tầm, nguồn gốc xuất xứ sản phẩm..."
                        className="w-full p-4 text-xs sm:text-sm rounded-xl border-neutral-200"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* =========================================================================
                 STEP 2: ĐỊA CHỈ KHO / LẤY HÀNG (Pickup & Return Address)
                 ========================================================================= */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 2: Địa chỉ kho &amp; Điểm nhận bàn giao vận chuyển
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Địa chỉ này dùng để shipper GHN / GHTK đến lấy hàng khi có đơn đặt mua và nhận hoàn trả hàng.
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
                          allowCustomInput={false}
                          size="md"
                          triggerClassName="h-11 text-xs sm:text-sm rounded-xl border-neutral-200 bg-white"
                        />
                        {fieldErrors.city && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{fieldErrors.city}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <Label className="text-xs font-bold text-neutral-700 mb-1.5 block">
                          2. Phường / Xã kho hàng <span className="text-[#E46E2E]">*</span>
                        </Label>
                        <Select
                          value={form.ward || ''}
                          onValueChange={(val) => updateField('ward', val)}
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
                          allowCustomInput={false}
                          size="md"
                          triggerClassName="h-11 text-xs sm:text-sm rounded-xl border-neutral-200 bg-white"
                        />
                        {fieldErrors.ward && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{fieldErrors.ward}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <AddressAutocompleteField
                      id="pickupAddress"
                      purpose="STORE_REGISTRATION"
                      label="3. Địa chỉ cụ thể kho hàng (Tìm & chọn gợi ý)"
                      detailLabel="Chi tiết kho / Tòa nhà / Cổng vào (không bắt buộc)"
                      province={form.city}
                      provinceCode={form.provinceCode}
                      ward={form.ward}
                      wardCode={form.wardCode}
                      value={form.pickupAddress}
                      addressDetail={form.pickupAddressDetail}
                      providerPlaceId={form.providerPlaceId}
                      verificationStatus={form.addressVerificationStatus}
                      placeholder="VD: 215 Đường 138, Tên đường..."
                      detailPlaceholder="VD: Kho B2, Cổng số 2..."
                      onStreetTextChange={(val) => updateField('pickupAddress', val)}
                      onAddressDetailChange={(val) => updateField('pickupAddressDetail', val)}
                      onSelectSuggestion={(loc) => {
                        const needsPin = loc?.verificationOutcome === 'NEEDS_PIN_CONFIRMATION' && loc?.pinConfirmationToken;
                        if (needsPin) {
                          setPinChallenge({
                            token: loc.pinConfirmationToken,
                            suggestedLatitude: Number(loc.suggestedLatitude ?? loc.latitude),
                            suggestedLongitude: Number(loc.suggestedLongitude ?? loc.longitude),
                            maxPinDriftMeters: loc.maxPinDriftMeters ?? 1500,
                            viewport: loc.viewport || null,
                            reasonCode: loc.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
                          });
                        } else {
                          setPinChallenge(null);
                        }
                        setForm((prev) => ({
                          ...prev,
                          pickupAddress: loc.streetAddress || loc.mainText || prev.pickupAddress,
                          providerPlaceId: loc.placeId || null,
                          verificationToken: needsPin ? null : (loc.verificationToken || null),
                          pinConfirmationToken: needsPin ? loc.pinConfirmationToken : null,
                          pickupLatitude: loc.suggestedLatitude ?? loc.latitude ?? null,
                          pickupLongitude: loc.suggestedLongitude ?? loc.longitude ?? null,
                          addressVerificationStatus: 'UNVERIFIED',
                        }));
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.pickupAddress;
                          return next;
                        });
                      }}
                      error={fieldErrors.pickupAddress}
                    />

                    {pinChallenge && (
                      <div
                        data-testid="store-pin-challenge-panel"
                        className="p-4 rounded-2xl border border-amber-300 bg-amber-50/70 space-y-3"
                      >
                        <div className="flex items-start gap-2 text-xs text-amber-900">
                          <span className="material-symbols-outlined text-[18px] text-[#E46E2E] shrink-0 mt-0.5">
                            where_to_vote
                          </span>
                          <div>
                            <p className="font-semibold">
                              Vui lòng xác nhận hoặc kéo ghim đúng vị trí kho nhận hàng trên bản đồ
                            </p>
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              Kéo ghim trong bán kính tối đa {pinChallenge.maxPinDriftMeters}m rồi bấm &ldquo;Tiếp tục&rdquo;.
                            </p>
                          </div>
                        </div>
                        <InteractiveAddressMapPicker
                          pinChallengeMode={true}
                          locationProvenance={pinChallenge.provider || 'GOOGLE_PLACES'}
                          anchorCenter={{
                            lat: pinChallenge.suggestedLatitude,
                            lng: pinChallenge.suggestedLongitude,
                          }}
                          maxDriftMeters={pinChallenge.maxPinDriftMeters}
                          latitude={form.pickupLatitude ?? pinChallenge.suggestedLatitude}
                          longitude={form.pickupLongitude ?? pinChallenge.suggestedLongitude}
                          onGoogleMapStateChange={setPinMapGoogleState}
                          onPinDrag={({ latitude, longitude }) => {
                            setForm((prev) => ({
                              ...prev,
                              pickupLatitude: latitude,
                              pickupLongitude: longitude,
                            }));
                          }}
                        />
                      </div>
                    )}

                    <Card className="bg-[#FAF9F5] p-4 rounded-xl border border-neutral-200 text-xs text-neutral-600 flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0 mt-0.5">
                        local_shipping
                      </span>
                      <p>
                        Địa chỉ này sẽ được lưu mặc định vào sổ địa chỉ kho của Người bán để tính phí vận chuyển GHN/GHTK tự động.
                      </p>
                    </Card>
                  </div>
                </div>
              )}

              {/* =========================================================================
                 STEP 3: ĐỊNH DANH PHÁP LÝ & TÀI KHOẢN THỤ HƯỞNG (KYC & Payout Details)
                 ========================================================================= */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 3: Định danh pháp lý &amp; Tài khoản ngân hàng nhận tiền giải ngân
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Cung cấp thông tin pháp lý (CCCD / Mã số thuế) và tài khoản ngân hàng chính chủ để nhận tiền đối soát đơn hàng từ Ví Seller.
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
                          { id: 'INDIVIDUAL', title: 'Cá nhân tự do', desc: 'Người sưu tầm, cá nhân kinh doanh tự do (Dùng CCCD 9-12 số)' },
                          { id: 'HOUSEHOLD', title: 'Hộ kinh doanh', desc: 'Cửa hàng bán lẻ đăng ký hộ cá thể (Dùng MST hoặc CCCD)' },
                          { id: 'ENTERPRISE', title: 'Doanh nghiệp', desc: 'Công ty phân phối, thương hiệu pháp nhân (Dùng MST 10-13 số)' },
                        ].map((t) => (
                          <Card
                            key={t.id}
                            onClick={() => updateField('businessType', t.id)}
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
                                onChange={() => updateField('businessType', t.id)}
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
                        {form.businessType === 'INDIVIDUAL'
                          ? 'Số Căn cước công dân (CCCD 9 - 12 số)'
                          : 'Mã số thuế (10 - 13 số) hoặc Số CCCD đại diện'}{' '}
                        <span className="text-[#E46E2E]">*</span>
                      </Label>
                      <Input
                        id="identificationNumber"
                        type="text"
                        required
                        value={form.identificationNumber}
                        onChange={(e) => updateField('identificationNumber', e.target.value)}
                        placeholder={
                          form.businessType === 'INDIVIDUAL'
                            ? 'VD: 079201009988 (9 - 12 chữ số)'
                            : 'VD: 0312345678 hoặc 0312345678-001'
                        }
                        className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl ${
                          fieldErrors.identificationNumber ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                        }`}
                      />
                      {fieldErrors.identificationNumber ? (
                        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">error</span>
                          <span>{fieldErrors.identificationNumber}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-neutral-400 mt-1">
                          Dữ liệu định danh chỉ phục vụ Quản trị viên đối chiếu pháp lý, không hiển thị công khai.
                        </p>
                      )}
                    </div>

                    {/* KYC Documents Upload Section */}
                    <div className="pt-4 border-t border-neutral-100 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <Label className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">badge</span>
                            <span>
                              {form.businessType === 'INDIVIDUAL'
                                ? 'Ảnh chụp Căn cước công dân (CCCD 2 mặt)'
                                : 'Hồ sơ pháp lý (Giấy phép ĐKKD / Mã số thuế & CCCD Người đại diện)'}
                            </span>
                            <span className="text-[#E46E2E]">*</span>
                          </Label>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Ảnh chụp rõ nét, đủ 4 góc, không chói lóa, đọc được rõ số và thông tin.
                          </p>
                        </div>
                      </div>

                      {/* INDIVIDUAL upload fields: CCCD Mặt trước & CCCD Mặt sau */}
                      {form.businessType === 'INDIVIDUAL' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <KycDocumentUploadCard
                            label="Mặt trước Căn cước công dân"
                            required={true}
                            hint="Chụp mặt trước CCCD gắn chip (rõ số, họ tên, ảnh chân dung)"
                            value={form.cccdFrontUrl}
                            isUploading={Boolean(uploadingSlots.cccdFrontUrl)}
                            error={fieldErrors.cccdFrontUrl}
                            testId="input-cccd-front"
                            onFileSelect={(files) => handleUploadDocument('cccdFrontUrl', files)}
                            onRemove={() => handleRemoveDocument('cccdFrontUrl')}
                            onPreview={(url, title) => setPreviewModal({ open: true, url, title })}
                          />

                          <KycDocumentUploadCard
                            label="Mặt sau Căn cước công dân"
                            required={true}
                            hint="Chụp mặt sau CCCD (rõ mã QR / MRZ và đặc điểm nhận dạng)"
                            value={form.cccdBackUrl}
                            isUploading={Boolean(uploadingSlots.cccdBackUrl)}
                            error={fieldErrors.cccdBackUrl}
                            testId="input-cccd-back"
                            onFileSelect={(files) => handleUploadDocument('cccdBackUrl', files)}
                            onRemove={() => handleRemoveDocument('cccdBackUrl')}
                            onPreview={(url, title) => setPreviewModal({ open: true, url, title })}
                          />
                        </div>
                      ) : (
                        /* HOUSEHOLD / ENTERPRISE upload fields: Giấy phép ĐKKD & CCCD Người đại diện */
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <KycDocumentUploadCard
                              label="Giấy phép ĐKKD / Xác nhận mã số thuế"
                              required={true}
                              hint="Chụp Giấy chứng nhận ĐKDN / ĐKKD hoặc xác nhận MST có dấu đỏ"
                              value={form.taxDocumentUrl}
                              isUploading={Boolean(uploadingSlots.taxDocumentUrl)}
                              error={fieldErrors.taxDocumentUrl}
                              testId="input-tax-document"
                              onFileSelect={(files) => handleUploadDocument('taxDocumentUrl', files)}
                              onRemove={() => handleRemoveDocument('taxDocumentUrl')}
                              onPreview={(url, title) => setPreviewModal({ open: true, url, title })}
                            />

                            <KycDocumentUploadCard
                              label="Mặt trước CCCD Người đại diện pháp luật"
                              required={true}
                              hint="Chụp mặt trước CCCD của Chủ hộ kinh doanh / Đại diện pháp luật"
                              value={form.cccdFrontUrl}
                              isUploading={Boolean(uploadingSlots.cccdFrontUrl)}
                              error={fieldErrors.cccdFrontUrl}
                              testId="input-cccd-front"
                              onFileSelect={(files) => handleUploadDocument('cccdFrontUrl', files)}
                              onRemove={() => handleRemoveDocument('cccdFrontUrl')}
                              onPreview={(url, title) => setPreviewModal({ open: true, url, title })}
                            />
                          </div>

                          <div className="pt-1">
                            <KycDocumentUploadCard
                              label="Mặt sau CCCD Người đại diện (Tùy chọn)"
                              required={false}
                              hint="Bổ sung mặt sau CCCD người đại diện để hồ sơ duyệt nhanh hơn"
                              value={form.cccdBackUrl}
                              isUploading={Boolean(uploadingSlots.cccdBackUrl)}
                              error={fieldErrors.cccdBackUrl}
                              testId="input-cccd-back"
                              onFileSelect={(files) => handleUploadDocument('cccdBackUrl', files)}
                              onRemove={() => handleRemoveDocument('cccdBackUrl')}
                              onPreview={(url, title) => setPreviewModal({ open: true, url, title })}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Payout Bank Details Section */}
                    <div className="pt-4 border-t border-neutral-100 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[#E46E2E] text-[20px]">account_balance</span>
                        <h3 className="text-sm font-bold text-[#222222]">
                          Tài khoản ngân hàng nhận tiền giải ngân (Payout)
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label className="text-xs font-bold text-neutral-700 mb-1.5 block">
                            Ngân hàng thụ hưởng <span className="text-[#E46E2E]">*</span>
                          </Label>
                          <Select
                            value={form.bankName}
                            onValueChange={(val) => updateField('bankName', val)}
                            placeholder="-- Chọn Ngân hàng --"
                            searchPlaceholder="Tìm ngân hàng (Vietcombank, MB, Techcombank...)"
                            options={VIETNAM_BANKS}
                            searchable={true}
                            allowCustomInput={true}
                            size="md"
                            triggerClassName="h-11 text-xs sm:text-sm rounded-xl border-neutral-200 bg-white"
                          />
                          {fieldErrors.bankName && (
                            <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">error</span>
                              <span>{fieldErrors.bankName}</span>
                            </p>
                          )}
                        </div>

                        <div>
                          <Label htmlFor="bankAccountNumber" className="text-xs font-bold text-neutral-700 mb-1.5 block">
                            Số tài khoản ngân hàng <span className="text-[#E46E2E]">*</span>
                          </Label>
                          <Input
                            id="bankAccountNumber"
                            type="text"
                            required
                            value={form.bankAccountNumber}
                            onChange={(e) => updateField('bankAccountNumber', e.target.value.replace(/[^\d]/g, ''))}
                            placeholder="VD: 19036889999012"
                            className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl font-mono ${
                              fieldErrors.bankAccountNumber ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                            }`}
                          />
                          {fieldErrors.bankAccountNumber && (
                            <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">error</span>
                              <span>{fieldErrors.bankAccountNumber}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <Label htmlFor="bankAccountHolder" className="text-xs font-bold text-neutral-700">
                            Tên chủ tài khoản (IN HOA KHÔNG DẤU) <span className="text-[#E46E2E]">*</span>
                          </Label>
                          {defaultHolderName && form.bankAccountHolder !== defaultHolderName && (
                            <button
                              type="button"
                              onClick={() => updateField('bankAccountHolder', defaultHolderName)}
                              className="text-[11px] font-semibold text-[#E46E2E] hover:underline cursor-pointer"
                            >
                              Điền theo tên định danh ({defaultHolderName})
                            </button>
                          )}
                        </div>
                        <Input
                          id="bankAccountHolder"
                          type="text"
                          required
                          value={form.bankAccountHolder}
                          onChange={(e) => updateField('bankAccountHolder', toUppercaseNonAccent(e.target.value))}
                          placeholder="VD: NGUYEN VAN A"
                          className={`w-full h-11 px-4 text-xs sm:text-sm rounded-xl uppercase font-semibold tracking-wide ${
                            fieldErrors.bankAccountHolder ? 'border-red-400 bg-red-50/20' : 'border-neutral-200'
                          }`}
                        />
                        {fieldErrors.bankAccountHolder ? (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{fieldErrors.bankAccountHolder}</span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-neutral-400 mt-1">
                            Tên chủ tài khoản phải viết hoa không dấu và trùng khớp với họ tên định danh pháp lý.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* =========================================================================
                 STEP 4: CAM KẾT & XÁC NHẬN (Terms & SLA Review Summary)
                 ========================================================================= */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div className="border-b border-neutral-100 pb-4">
                    <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                      Bước 4: Kiểm tra thông tin &amp; Xác nhận cam kết nhà bán hàng
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Vui lòng rà soát lại toàn bộ thông tin hồ sơ trước khi gửi đến bộ phận Kiểm duyệt NEXUS.
                    </p>
                  </div>

                  {/* Review Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Summary 1: Store Identity */}
                    <Card className="p-4 rounded-2xl bg-[#FAF9F5] border border-neutral-200/80 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                        <span className="font-bold text-[#222222] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">storefront</span>
                          1. Thông tin gian hàng
                        </span>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(1)}
                          className="text-[11px] font-semibold text-[#E46E2E] hover:underline cursor-pointer"
                        >
                          Chỉnh sửa
                        </button>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500">Tên gian hàng:</span>
                        <span className="font-bold text-[#222222] text-right">{form.storeName}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500">Hotline CSKH:</span>
                        <span className="font-semibold text-neutral-800">{form.phone}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500">Email liên hệ:</span>
                        <span className="font-semibold text-neutral-800 break-all text-right">{form.email}</span>
                      </div>
                      {form.description && (
                        <div className="pt-1 border-t border-neutral-200/60">
                          <span className="text-neutral-500 block mb-0.5">Mô tả ngành hàng:</span>
                          <p className="text-neutral-700 line-clamp-2">{form.description}</p>
                        </div>
                      )}
                    </Card>

                    {/* Summary 2: Pickup Address */}
                    <Card className="p-4 rounded-2xl bg-[#FAF9F5] border border-neutral-200/80 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                        <span className="font-bold text-[#222222] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">warehouse</span>
                          2. Địa chỉ kho / Lấy hàng
                        </span>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(2)}
                          className="text-[11px] font-semibold text-[#E46E2E] hover:underline cursor-pointer"
                        >
                          Chỉnh sửa
                        </button>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500">Tỉnh / Thành phố:</span>
                        <span className="font-semibold text-neutral-800 text-right">{form.city}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500">Phường / Xã:</span>
                        <span className="font-semibold text-neutral-800 text-right">{form.ward || '—'}</span>
                      </div>
                      <div className="pt-1 border-t border-neutral-200/60">
                        <span className="text-neutral-500 block mb-0.5">Địa chỉ chi tiết:</span>
                        <p className="font-semibold text-[#222222]">{form.pickupAddress}</p>
                      </div>
                    </Card>

                    {/* Summary 3: KYC & Payout Bank */}
                    <Card className="md:col-span-2 p-4 rounded-2xl bg-[#FAF9F5] border border-neutral-200/80 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                        <span className="font-bold text-[#222222] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">verified_user</span>
                          3. Định danh pháp lý &amp; Tài khoản nhận tiền giải ngân
                        </span>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(3)}
                          className="text-[11px] font-semibold text-[#E46E2E] hover:underline cursor-pointer"
                        >
                          Chỉnh sửa
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1.5">
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Loại hình:</span>
                            <span className="font-semibold text-neutral-800">
                              {BUSINESS_TYPE_LABELS[form.businessType] || form.businessType}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Số CCCD / MST:</span>
                            <span className="font-mono font-bold text-[#222222]">{form.identificationNumber}</span>
                          </div>
                        </div>
                        <div className="space-y-1.5 sm:border-l sm:border-neutral-200 sm:pl-4">
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Ngân hàng thụ hưởng:</span>
                            <span className="font-bold text-[#222222]">{form.bankName}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Số tài khoản:</span>
                            <span className="font-mono font-semibold text-neutral-800">{form.bankAccountNumber}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Chủ tài khoản:</span>
                            <span className="font-bold text-emerald-700">{form.bankAccountHolder}</span>
                          </div>
                        </div>

                        {/* KYC Documents Preview in Review Card */}
                        {(form.cccdFrontUrl || form.cccdBackUrl || form.taxDocumentUrl) && (
                          <div className="sm:col-span-2 pt-2.5 border-t border-neutral-200/60 mt-1 space-y-2">
                            <span className="text-neutral-500 font-semibold block text-[11px]">
                              Hồ sơ &amp; Giấy tờ định danh đã đính kèm:
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                              {form.cccdFrontUrl && (
                                <div
                                  onClick={() =>
                                    setPreviewModal({
                                      open: true,
                                      url: form.cccdFrontUrl,
                                      title: form.businessType === 'INDIVIDUAL' ? 'Mặt trước CCCD' : 'CCCD Người đại diện',
                                    })
                                  }
                                  className="group cursor-pointer rounded-xl overflow-hidden border border-neutral-200 bg-white hover:border-[#E46E2E] shadow-2xs transition-all"
                                >
                                  <img
                                    src={form.cccdFrontUrl}
                                    alt="Mặt trước CCCD"
                                    className="w-full h-20 object-cover group-hover:scale-105 transition-transform"
                                    loading="lazy"
                                    decoding="async"
                                  />
                                  <div className="p-1 bg-neutral-50 text-[10px] font-bold text-neutral-700 truncate text-center border-t border-neutral-100">
                                    {form.businessType === 'INDIVIDUAL' ? 'CCCD Mặt trước' : 'CCCD Đại diện'}
                                  </div>
                                </div>
                              )}
                              {form.cccdBackUrl && (
                                <div
                                  onClick={() =>
                                    setPreviewModal({
                                      open: true,
                                      url: form.cccdBackUrl,
                                      title: 'Mặt sau CCCD',
                                    })
                                  }
                                  className="group cursor-pointer rounded-xl overflow-hidden border border-neutral-200 bg-white hover:border-[#E46E2E] shadow-2xs transition-all"
                                >
                                  <img
                                    src={form.cccdBackUrl}
                                    alt="Mặt sau CCCD"
                                    className="w-full h-20 object-cover group-hover:scale-105 transition-transform"
                                    loading="lazy"
                                    decoding="async"
                                  />
                                  <div className="p-1 bg-neutral-50 text-[10px] font-bold text-neutral-700 truncate text-center border-t border-neutral-100">
                                    CCCD Mặt sau
                                  </div>
                                </div>
                              )}
                              {form.taxDocumentUrl && (
                                <div
                                  onClick={() =>
                                    setPreviewModal({
                                      open: true,
                                      url: form.taxDocumentUrl,
                                      title: 'Giấy phép ĐKKD / Mã số thuế',
                                    })
                                  }
                                  className="group cursor-pointer rounded-xl overflow-hidden border border-neutral-200 bg-white hover:border-[#E46E2E] shadow-2xs transition-all"
                                >
                                  <img
                                    src={form.taxDocumentUrl}
                                    alt="Giấy phép ĐKKD / MST"
                                    className="w-full h-20 object-cover group-hover:scale-105 transition-transform"
                                    loading="lazy"
                                    decoding="async"
                                  />
                                  <div className="p-1 bg-neutral-50 text-[10px] font-bold text-neutral-700 truncate text-center border-t border-neutral-100">
                                    GPKD / MST
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </Card>
                  </div>

                  {/* Mandatory SLA & Escrow Commitment Checkbox */}
                  <div className="p-4 rounded-2xl bg-[#FFF8F5] border border-[#E46E2E]/30">
                    <label className="flex items-start gap-3 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        required
                        checked={form.agreedToTerms}
                        onChange={(e) => updateField('agreedToTerms', e.target.checked)}
                        className="mt-0.5 h-4 w-4 text-[#E46E2E] rounded border-neutral-300 focus:ring-[#E46E2E] accent-[#E46E2E]"
                      />
                      <div className="text-xs text-neutral-700 leading-relaxed font-medium">
                        Tôi cam kết chỉ bán hàng chính hãng/đúng mô tả, tuân thủ quy chế ký quỹ Escrow và biểu phí sàn Nexus.
                      </div>
                    </label>
                    {fieldErrors.agreedToTerms && (
                      <p className="text-xs text-red-600 mt-2 pl-7 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">error</span>
                        <span>{fieldErrors.agreedToTerms}</span>
                      </p>
                    )}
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

                {currentStep < 4 ? (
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
                        <span>Gửi hồ sơ xét duyệt</span>
                      </>
                    )}
                  </Button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* Image Preview Lightbox Dialog */}
        <Dialog open={previewModal.open} onOpenChange={(open) => setPreviewModal((prev) => ({ ...prev, open }))}>
          {previewModal.open && (
            <DialogContent
              size="lg"
              className="rounded-3xl p-5 bg-white border-neutral-100 shadow-2xl max-w-2xl"
              onClose={() => setPreviewModal((prev) => ({ ...prev, open: false }))}
            >
              <DialogHeader className="p-0 border-0 mb-3 flex items-center justify-between">
                <DialogTitle className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#E46E2E] text-[18px]">verified</span>
                  <span>{previewModal.title || 'Xem ảnh giấy tờ KYC'}</span>
                </DialogTitle>
              </DialogHeader>
              <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900 max-h-[70vh] flex items-center justify-center p-2">
                <img
                  src={previewModal.url}
                  alt={previewModal.title}
                  className="max-h-[68vh] w-auto max-w-full object-contain mx-auto rounded-lg shadow-sm"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="flex justify-end pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewModal((prev) => ({ ...prev, open: false }))}
                  className="rounded-xl text-xs font-semibold"
                >
                  Đóng
                </Button>
              </div>
            </DialogContent>
          )}
        </Dialog>
      </main>

      <CatalogFooter />
    </div>
  );
};

export default StoreRegisterPage;

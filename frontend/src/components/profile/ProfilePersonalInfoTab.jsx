import { useState, useEffect, useMemo } from 'react';
import { fetchProvinces, fetchWardsByProvince } from '../../api/vietnamProvinces';
import {
  validateFullName,
  validateAlias,
  validateEmail,
  validatePhone,
  validateDob,
  validateResidences,
  validateBio,
  validatePersonalInfoForm,
} from '../../utils/profileValidation';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Input,
  Textarea,
  Label,
  Select,
} from '../ui';

const daySelectOptions = Array.from({ length: 31 }, (_, i) => {
  const val = String(i + 1).padStart(2, '0');
  return { value: val, label: val };
});

const monthOptions = Array.from({ length: 12 }, (_, i) => {
  const val = String(i + 1).padStart(2, '0');
  return { value: val, label: val };
});

const currentYear = new Date().getFullYear();
const yearSelectOptions = Array.from({ length: currentYear - 1930 + 1 }, (_, i) => {
  const val = String(currentYear - i);
  return { value: val, label: val };
});

const genderOptions = [
  { value: 'Male', label: 'Nam' },
  { value: 'Female', label: 'Nữ' },
  { value: 'Non-binary', label: 'Phi nhị nguyên' },
  { value: 'Prefer not to say', label: 'Không tiết lộ' },
];

const GENDER_LABELS_VI = {
  Male: 'Nam',
  Female: 'Nữ',
  'Non-binary': 'Phi nhị nguyên',
  'Prefer not to say': 'Không tiết lộ',
};

function translatePersonalError(msg) {
  if (!msg) return null;
  const s = String(msg);
  if (/full legal name is required/i.test(s)) return 'Vui lòng nhập họ và tên hợp pháp.';
  if (/full legal name/i.test(s)) return 'Họ và tên hợp pháp phải từ 2 đến 120 ký tự.';
  if (/alias|display name/i.test(s)) return 'Tên hiển thị phải từ 2 đến 60 ký tự.';
  if (/email address is required|email is required/i.test(s)) return 'Vui lòng nhập địa chỉ email.';
  if (/valid email/i.test(s)) return 'Vui lòng nhập địa chỉ email hợp lệ.';
  if (/phone number is required|phone is required/i.test(s)) return 'Vui lòng nhập số điện thoại chính.';
  if (/valid phone/i.test(s)) return 'Vui lòng nhập số điện thoại hợp lệ.';
  if (/date of birth/i.test(s) || /years old/i.test(s)) return 'Ngày sinh không hợp lệ (từ 13 tuổi trở lên).';
  if (/residence|location/i.test(s)) return 'Địa chỉ cư trú không được vượt quá 255 ký tự.';
  if (/bio/i.test(s)) return 'Phần giới thiệu không được vượt quá 500 ký tự.';
  return s;
}

function translateErrorsMap(errs = {}) {
  const mapped = {};
  for (const [k, v] of Object.entries(errs)) {
    if (v) mapped[k] = translatePersonalError(v);
  }
  return mapped;
}

function parseDob(dobString) {
  if (!dobString) return ['', '', ''];
  const str = String(dobString).trim();
  if (str.includes('-')) {
    const parts = str.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return [parts[0], parts[1].padStart(2, '0'), parts[2].padStart(2, '0')];
      } else if (parts[2].length === 4) {
        return [parts[2], parts[1].padStart(2, '0'), parts[0].padStart(2, '0')];
      }
    }
  } else if (str.includes('/')) {
    const parts = str.split('/');
    if (parts.length === 3) {
      if (parts[2].length === 4) {
        return [parts[2], parts[1].padStart(2, '0'), parts[0].padStart(2, '0')];
      } else if (parts[0].length === 4) {
        return [parts[0], parts[1].padStart(2, '0'), parts[2].padStart(2, '0')];
      }
    }
  }
  return ['', '', ''];
}

export const ProfilePersonalInfoTab = ({ profile, onSave, initialIsEditing = false }) => {
  const [isEditing, setIsEditing] = useState(initialIsEditing);
  const [formData, setFormData] = useState({
    fullName: profile?.fullName || '',
    alias: profile?.alias !== undefined && profile?.alias !== '' ? profile.alias : (profile?.fullName || ''),
    storeName: profile?.storeName || '',
    dob: profile?.dob || '',
    gender: profile?.gender || 'Male',
    phone: profile?.phone || '',
    email: profile?.email || '',
    residences: profile?.residences || profile?.address || '',
    bio: profile?.bio || '',
    idCardNumber: profile?.idCardNumber !== undefined ? profile.idCardNumber : '',
  });

  const [errors, setErrors] = useState({});
  const [provinces, setProvinces] = useState([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [selectedProvinceName, setSelectedProvinceName] = useState('');
  const [selectedWardName, setSelectedWardName] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [residenceWards, setResidenceWards] = useState([]);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const provinceSelectOptions = useMemo(
    () =>
      provinces.map((p) => ({
        value: String(p.code),
        label: p.name,
      })),
    [provinces]
  );

  const wardSelectOptions = useMemo(
    () =>
      residenceWards.map((w) => ({
        value: w.name,
        label: w.name,
      })),
    [residenceWards]
  );

  const validateField = (name, value) => {
    let rawError = null;
    switch (name) {
      case 'fullName':
        rawError = validateFullName(value);
        break;
      case 'alias':
        rawError = validateAlias(value);
        break;
      case 'email':
        rawError = validateEmail(value);
        break;
      case 'phone':
        rawError = validatePhone(value, true);
        break;
      case 'dob':
        rawError = validateDob(value);
        break;
      case 'residences':
        rawError = validateResidences(value);
        break;
      case 'bio':
        rawError = validateBio(value);
        break;
      default:
        break;
    }
    const error = translatePersonalError(rawError);
    setErrors((prev) => {
      const next = { ...prev };
      if (error) {
        next[name] = error;
      } else {
        delete next[name];
      }
      return next;
    });
    return error;
  };

  const updateCombinedResidence = (street, ward, province) => {
    const parts = [street, ward, province].map((s) => (s || '').trim()).filter(Boolean);
    const combined = parts.join(', ');
    setFormData((prev) => ({ ...prev, residences: combined }));
    if (touched.residences) {
      validateField('residences', combined);
    }
  };

  const handleProvinceSelect = async (e) => {
    const code = e.target.value;
    setSelectedProvinceCode(code);

    if (!code) {
      setSelectedProvinceName('');
      setSelectedWardName('');
      setResidenceWards([]);
      updateCombinedResidence(streetAddress, '', '');
      return;
    }

    const found = provinces.find((p) => String(p.code) === String(code));
    const pName = found ? found.name : '';
    setSelectedProvinceName(pName);
    setSelectedWardName('');
    updateCombinedResidence(streetAddress, '', pName);

    setIsLoadingWards(true);
    try {
      const wards = await fetchWardsByProvince(code);
      setResidenceWards(wards || []);
    } catch {
      setResidenceWards([]);
    } finally {
      setIsLoadingWards(false);
    }
  };

  const handleWardSelect = (e) => {
    const ward = e.target.value;
    setSelectedWardName(ward);
    updateCombinedResidence(streetAddress, ward, selectedProvinceName);
  };

  const handleStreetChange = (e) => {
    const street = e.target.value;
    setStreetAddress(street);
    updateCombinedResidence(street, selectedWardName, selectedProvinceName);
  };

  useEffect(() => {
    let isMounted = true;
    fetchProvinces().then((data) => {
      if (isMounted && data) {
        setProvinces(data);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const [prevProfile, setPrevProfile] = useState(profile);
  if (profile !== prevProfile) {
    setPrevProfile(profile);
    setFormData({
      fullName: profile?.fullName || '',
      alias: profile?.alias !== undefined && profile?.alias !== '' ? profile.alias : (profile?.fullName || ''),
      storeName: profile?.storeName || '',
      dob: profile?.dob || '',
      gender: profile?.gender || 'Male',
      phone: profile?.phone || '',
      email: profile?.email || '',
      residences: profile?.residences || profile?.address || '',
      bio: profile?.bio || '',
      idCardNumber: profile?.idCardNumber !== undefined ? profile.idCardNumber : '',
    });
    setErrors({});
    setTouched({});
  }

  // Parse formData.dob into [year, month, day]
  const [dobYear, dobMonth, dobDay] = parseDob(formData.dob);

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateField(field, formData[field]);
  };

  const handleDobPartChange = (part, value) => {
    const cYear = dobYear || '2000';
    const cMonth = dobMonth || '01';
    const cDay = dobDay || '01';

    let nextYear = cYear;
    let nextMonth = cMonth;
    let nextDay = cDay;

    if (part === 'day') {
      nextDay = value ? value.padStart(2, '0') : '';
    } else if (part === 'month') {
      nextMonth = value ? value.padStart(2, '0') : '';
    } else if (part === 'year') {
      nextYear = value;
    }

    let nextDob = '';
    if (nextDay || nextMonth || nextYear) {
      const finalYear = nextYear || '2000';
      const finalMonth = nextMonth || '01';
      let finalDay = nextDay || '01';

      const maxDays = new Date(Number(finalYear), Number(finalMonth), 0).getDate();
      if (Number(finalDay) > maxDays) {
        finalDay = String(maxDays).padStart(2, '0');
      }
      nextDob = `${finalYear}-${finalMonth}-${finalDay}`;
    }

    setFormData((prev) => ({ ...prev, dob: nextDob }));
    if (touched.dob) {
      validateField('dob', nextDob);
    }
  };

  const handleDobBlur = () => {
    setTouched((prev) => ({ ...prev, dob: true }));
    validateField('dob', formData.dob);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (touched[name]) {
      validateField(name, value);
    }
  };

  const handleReset = () => {
    setFormData({
      fullName: profile?.fullName || '',
      alias: profile?.alias !== undefined && profile?.alias !== '' ? profile.alias : (profile?.fullName || ''),
      storeName: profile?.storeName || '',
      dob: profile?.dob || '',
      gender: profile?.gender || 'Male',
      phone: profile?.phone || '',
      email: profile?.email || '',
      residences: profile?.residences || profile?.address || '',
      bio: profile?.bio || '',
      idCardNumber: profile?.idCardNumber !== undefined ? profile.idCardNumber : '',
    });
    setErrors({});
    setTouched({});
    setErrorMessage(null);
  };

  const handleCancel = () => {
    handleReset();
    setIsEditing(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(null);

    setTouched({
      fullName: true,
      alias: true,
      dob: true,
      phone: true,
      email: true,
      residences: true,
      bio: true,
    });

    const validation = validatePersonalInfoForm(formData);
    if (!validation.isValid) {
      setErrors(translateErrorsMap(validation.errors));
      setErrorMessage('Vui lòng kiểm tra và sửa các trường báo lỗi trước khi lưu.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (onSave) {
        await onSave(formData);
      }
      setSuccessMessage('Đã lưu thông tin hồ sơ thành công!');
      setIsEditing(false);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err) {
      setErrorMessage(err.message || 'Không thể cập nhật thông tin hồ sơ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle>Thông tin định danh &amp; Hồ sơ pháp lý</CardTitle>
          <CardDescription>
            {isEditing
              ? 'Cập nhật thông tin nhận dạng, liên hệ và tùy chọn tài khoản của bạn.'
              : 'Quản lý thông tin định danh cá nhân, phương thức liên hệ và tùy chọn hồ sơ.'}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Badge variant="success" className="py-1 px-3 rounded-xl self-start sm:self-auto">
            <span className="material-symbols-outlined text-[15px] text-emerald-600">verified_user</span>
            <span>Đã xác minh danh tính</span>
          </Badge>
          {!isEditing && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">edit_note</span>
              <span>Chỉnh sửa</span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {successMessage && (
          <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-600 text-[18px]">check_circle</span>
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-outlined text-rose-600 text-[18px]">error</span>
            <span>{errorMessage}</span>
          </div>
        )}

        {!isEditing ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Full Legal Name */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Họ và tên hợp pháp
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    Thông tin Admin đối chiếu
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.fullName || '—'}
                </p>
              </div>

              {/* Public Display Name (Buyer) */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Tên hiển thị công khai
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Kênh Mua Sắm (Buyer)
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.alias || '—'}
                </p>
              </div>

              {/* Store Display Name (Seller) */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Tên hiển thị Shop Seller
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                    Kênh Người Bán (Seller)
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.storeName || profile?.storeName || 'Chưa cập nhật tên shop'}
                </p>
              </div>

              {/* Date of Birth */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Ngày sinh
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  {dobDay && dobMonth && dobYear ? `${dobDay}/${dobMonth}/${dobYear}` : (formData.dob || 'Chưa cập nhật')}
                </p>
              </div>

              {/* Gender */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Giới tính
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  {GENDER_LABELS_VI[formData.gender] || formData.gender || '—'}
                </p>
              </div>

              {/* Phone Number */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Số điện thoại chính
                  </span>
                  {formData.phone ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <span className="material-symbols-outlined text-[13px]">check_circle</span>
                      <span>Đã xác minh</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                      <span>Chưa cập nhật</span>
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-on-surface tabular-nums">
                  {formData.phone || '—'}
                </p>
              </div>

              {/* Email Address */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Địa chỉ email chính
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    <span>Đã xác minh</span>
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface break-all">
                  {formData.email || '—'}
                </p>
              </div>

              {/* Citizen ID / Passport */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Số CCCD / Hộ chiếu
                  </span>
                  {formData.idCardNumber ? (
                    <Badge variant="secondary" className="text-[10px] py-0 px-2">
                      Đã xác minh
                    </Badge>
                  ) : (
                    <span className="text-[10px] text-secondary">
                      Chưa định danh KYC
                    </span>
                  )}
                </div>
                <p className="text-sm font-mono font-semibold text-on-surface">
                  {formData.idCardNumber || profile?.idCardNumber || 'Chưa cập nhật'}
                </p>
              </div>

              {/* Primary Location / Residence */}
              <div className="md:col-span-2 p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Nơi cư trú chính
                </span>
                <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <span className="material-symbols-outlined text-primary text-[18px] shrink-0">location_on</span>
                  <span>{formData.residences || 'Chưa cập nhật địa chỉ'}</span>
                </div>
              </div>

              {/* About / Collector Interests */}
              <div className="md:col-span-2 p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Giới thiệu &amp; Sở thích sưu tầm
                </span>
                <p className="text-sm text-on-surface whitespace-pre-wrap">
                  {formData.bio || 'Chưa có thông tin giới thiệu.'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Form Grid */
          <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Full Legal Name */}
            <div className="space-y-1.5">
              <Label>
                Họ và tên hợp pháp <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                onBlur={() => handleBlur('fullName')}
                aria-invalid={Boolean(touched.fullName && errors.fullName)}
                placeholder="VD: Nguyễn Minh Quân"
                required
              />
              {touched.fullName && errors.fullName ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.fullName}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Thông tin pháp lý chỉ để Admin đối chiếu xác minh, không hiển thị công khai (2–120 ký tự).
                </span>
              )}
            </div>

            {/* Display Name (Buyer) */}
            <div className="space-y-1.5">
              <Label>Tên hiển thị công khai (Buyer)</Label>
              <Input
                type="text"
                name="alias"
                value={formData.alias}
                onChange={handleChange}
                onBlur={() => handleBlur('alias')}
                aria-invalid={Boolean(touched.alias && errors.alias)}
                placeholder="VD: Minh Quân"
              />
              {touched.alias && errors.alias ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.alias}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Tên hiển thị bên Kênh Mua Sắm, hồ sơ công khai và phòng đấu giá (2–60 ký tự).
                </span>
              )}
            </div>

            {/* Store Display Name (Seller) */}
            <div className="space-y-1.5">
              <Label>Tên hiển thị Shop Seller</Label>
              <Input
                type="text"
                name="storeName"
                value={formData.storeName}
                onChange={handleChange}
                onBlur={() => handleBlur('storeName')}
                placeholder="VD: Nexus Watch Boutique"
              />
              <span className="text-xs text-secondary block">
                Tên thương hiệu gian hàng hiển thị bên Kênh Người Bán và trên trang chi tiết sản phẩm (2–120 ký tự).
              </span>
            </div>

            {/* Date of Birth - Day first, Month second, Year third (DD/MM/YYYY) */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center gap-2">
                <Label>
                  Ngày sinh <span className="text-secondary font-normal">(Ngày / Tháng / Năm)</span>{' '}
                  <span className="text-rose-500">*</span>
                </Label>
                {dobDay && dobMonth && dobYear ? (
                  <Badge variant="warm" className="font-mono text-[11px] rounded-md px-2 py-0.5">
                    {dobDay}/{dobMonth}/{dobYear}
                  </Badge>
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <Select
                  ariaLabel="Ngày sinh"
                  value={dobDay}
                  onChange={(e) => handleDobPartChange('day', e.target.value)}
                  onBlur={handleDobBlur}
                  placeholder="Ngày (DD)"
                  options={daySelectOptions}
                  searchable={false}
                  error={Boolean(touched.dob && errors.dob)}
                />
                <Select
                  ariaLabel="Tháng sinh"
                  value={dobMonth}
                  onChange={(e) => handleDobPartChange('month', e.target.value)}
                  onBlur={handleDobBlur}
                  placeholder="Tháng (MM)"
                  options={monthOptions}
                  searchable={false}
                  error={Boolean(touched.dob && errors.dob)}
                />
                <Select
                  ariaLabel="Năm sinh"
                  value={dobYear}
                  onChange={(e) => handleDobPartChange('year', e.target.value)}
                  onBlur={handleDobBlur}
                  placeholder="Năm (YYYY)"
                  searchPlaceholder="Nhập năm..."
                  options={yearSelectOptions}
                  searchable={true}
                  error={Boolean(touched.dob && errors.dob)}
                />
              </div>
              <input type="hidden" name="dob" value={formData.dob} />
              {touched.dob && errors.dob ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.dob}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Bắt buộc để xác minh danh tính (từ 13 tuổi trở lên).
                </span>
              )}
            </div>

            {/* Gender */}
            <div className="space-y-1.5">
              <Label>Giới tính</Label>
              <Select
                name="gender"
                icon="person"
                value={formData.gender}
                onChange={handleChange}
                options={genderOptions}
                searchable={false}
              />
              <span className="text-xs text-secondary block">Chỉ phục vụ mục đích hồ sơ định danh.</span>
            </div>

            {/* Phone Number */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <Label>
                  Số điện thoại chính
                </Label>
                {formData.phone ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    <span>Đã xác minh</span>
                  </span>
                ) : null}
              </div>
              <div className="relative">
                <Input
                  type="text"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  onBlur={() => handleBlur('phone')}
                  aria-invalid={Boolean(touched.phone && errors.phone)}
                  placeholder="VD: 0987654321 hoặc +84987654321"
                  className="pr-9 tabular-nums"
                />
                <span
                  className={`absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none ${
                    touched.phone && errors.phone ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {touched.phone && errors.phone ? 'error' : 'check_circle'}
                  </span>
                </span>
              </div>
              {touched.phone && errors.phone ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.phone}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Dùng để nhận thông báo giao hàng, mã xác thực và cảnh báo bảo mật.
                </span>
              )}
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <Label>
                  Địa chỉ email chính <span className="text-rose-500">*</span>
                </Label>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <span className="material-symbols-outlined text-[13px]">check_circle</span>
                  <span>Đã xác minh</span>
                </span>
              </div>
              <div className="relative">
                <Input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={() => handleBlur('email')}
                  aria-invalid={Boolean(touched.email && errors.email)}
                  placeholder="VD: thanhvien@nexus.vn"
                  className="pr-9"
                />
                <span
                  className={`absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none ${
                    touched.email && errors.email ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {touched.email && errors.email ? 'error' : 'check_circle'}
                  </span>
                </span>
              </div>
              {touched.email && errors.email ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.email}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Nhận hóa đơn đấu giá, biên nhận đơn hàng và thông báo hệ thống (tối đa 200 ký tự).
                </span>
              )}
            </div>

            {/* National ID / CCCD */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <Label htmlFor="idCardNumber">Số CCCD / Hộ chiếu</Label>
                <Badge variant="secondary" className="text-[10px] py-0 px-2">
                  Có thể sửa
                </Badge>
              </div>
              <Input
                id="idCardNumber"
                type="text"
                name="idCardNumber"
                value={formData.idCardNumber}
                onChange={handleChange}
                placeholder="VD: 001092123456"
                className="font-mono"
              />
              <span className="text-xs text-secondary block">
                Dùng để xác thực danh tính và xuất hóa đơn đấu giá / mua hàng.
              </span>
            </div>

            {/* Primary Location / Residence */}
            <div className="md:col-span-2 space-y-3 p-4 sm:p-5 bg-surface-container-low/80 border border-line rounded-2xl">
              <div className="pb-2 border-b border-line flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <Label className="text-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-primary">location_on</span>
                    <span>Nơi cư trú chính</span>
                  </Label>
                  <span className="text-[11px] text-secondary mt-0.5 block">
                    Chọn Tỉnh/Thành phố → Chọn Phường/Xã → Tự nhập địa chỉ chi tiết cụ thể
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {/* Bước 1: Chọn Tỉnh / Thành phố */}
                <div className="space-y-1.5">
                  <Label htmlFor="residence-province-select" className="text-[11px]">
                    1. Chọn Tỉnh / Thành phố <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    id="residence-province-select"
                    ariaLabel="Chọn Tỉnh / Thành phố"
                    icon="location_city"
                    size="sm"
                    allowClear
                    value={selectedProvinceCode}
                    onChange={handleProvinceSelect}
                    placeholder="-- Chọn Tỉnh / Thành phố --"
                    searchPlaceholder="Tìm nhanh Tỉnh / Thành phố..."
                    options={provinceSelectOptions}
                  />
                </div>

                {/* Bước 2: Chọn Phường / Xã */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="residence-ward-select" className="text-[11px]">
                      2. Chọn Phường / Xã
                    </Label>
                    {isLoadingWards && (
                      <span className="text-[10px] text-secondary flex items-center gap-1">
                        <span className="w-2.5 h-2.5 border border-line border-t-primary rounded-full animate-spin"></span>
                        <span>Đang tải...</span>
                      </span>
                    )}
                  </div>
                  <Select
                    id="residence-ward-select"
                    ariaLabel="Chọn Phường / Xã"
                    icon="signpost"
                    size="sm"
                    allowClear
                    value={selectedWardName}
                    onChange={handleWardSelect}
                    disabled={!selectedProvinceCode || isLoadingWards}
                    loading={isLoadingWards}
                    placeholder={
                      !selectedProvinceCode
                        ? '-- Chọn Tỉnh / Thành trước --'
                        : isLoadingWards
                          ? 'Đang tải Phường / Xã...'
                          : residenceWards.length === 0
                            ? 'Không có danh sách (tự nhập ô bên cạnh)'
                            : '-- Chọn Phường / Xã --'
                    }
                    searchPlaceholder="Tìm nhanh Phường / Xã..."
                    options={wardSelectOptions}
                  />
                </div>

                {/* Bước 3: Tự nhập địa chỉ cụ thể */}
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label htmlFor="residence-street-input" className="text-[11px]">
                    3. Thêm địa chỉ cụ thể <span className="text-secondary font-normal">(Tự nhập)</span>
                  </Label>
                  <Input
                    id="residence-street-input"
                    type="text"
                    value={streetAddress}
                    onChange={handleStreetChange}
                    placeholder="Số nhà, ngõ/ngách, tên đường..."
                    className="h-9 text-xs bg-surface-container-lowest"
                  />
                </div>
              </div>

              {/* Ô hiển thị và lưu trữ địa chỉ hoàn chỉnh */}
              <div className="space-y-1.5 pt-2.5 border-t border-line">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px]">
                    Địa chỉ hoàn chỉnh (Lưu vào hồ sơ){' '}
                    <span className="text-secondary font-normal">(có thể chỉnh sửa trực tiếp)</span>
                  </Label>
                  <span
                    className={`text-[10px] tabular-nums ${
                      formData.residences?.length > 255 ? 'text-rose-600 font-semibold' : 'text-secondary'
                    }`}
                  >
                    {formData.residences?.length || 0}/255
                  </span>
                </div>
                <Input
                  type="text"
                  name="residences"
                  value={formData.residences}
                  onChange={handleChange}
                  onBlur={() => handleBlur('residences')}
                  aria-invalid={Boolean(touched.residences && errors.residences)}
                  placeholder="VD: Hà Nội, Việt Nam"
                  className="bg-surface-container-lowest"
                />
                {touched.residences && errors.residences ? (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.residences}</span>
                  </p>
                ) : (
                  <span className="text-[11px] text-secondary block">
                    Dùng để ước tính thời gian vận chuyển và biểu phí khu vực (tối đa 255 ký tự).
                  </span>
                )}
              </div>
            </div>

            {/* Biography */}
            <div className="md:col-span-2 space-y-1.5">
              <div className="flex justify-between items-center">
                <Label>Giới thiệu &amp; Sở thích sưu tầm</Label>
                <span
                  className={`text-[11px] tabular-nums ${
                    formData.bio.length > 500 ? 'text-rose-600 font-semibold' : 'text-secondary'
                  }`}
                >
                  {formData.bio.length}/500
                </span>
              </div>
              <Textarea
                name="bio"
                rows="3"
                value={formData.bio}
                onChange={handleChange}
                onBlur={() => handleBlur('bio')}
                aria-invalid={Boolean(touched.bio && errors.bio)}
                placeholder="Chia sẻ niềm đam mê đồng hồ, nghệ thuật hoặc lĩnh vực sưu tầm của bạn..."
              />
              {touched.bio && errors.bio ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.bio}</span>
                </p>
              ) : (
                <span className="text-xs text-secondary block">
                  Hiển thị trên hồ sơ nhà sưu tầm khi giao dịch với các phòng trưng bày và người bán.
                </span>
              )}
            </div>

            {/* Submit Actions */}
            <div className="md:col-span-2 flex items-center justify-end gap-3 pt-4 border-t border-line">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancel}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="default"
                size="sm"
                disabled={isSubmitting}
                aria-label="Lưu thay đổi"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">save</span>
                    <span>Lưu thay đổi</span>
                  </div>
                )}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
};

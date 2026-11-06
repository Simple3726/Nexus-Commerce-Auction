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

const monthOptions = [
  { value: '01', label: '01 - Jan' },
  { value: '02', label: '02 - Feb' },
  { value: '03', label: '03 - Mar' },
  { value: '04', label: '04 - Apr' },
  { value: '05', label: '05 - May' },
  { value: '06', label: '06 - Jun' },
  { value: '07', label: '07 - Jul' },
  { value: '08', label: '08 - Aug' },
  { value: '09', label: '09 - Sep' },
  { value: '10', label: '10 - Oct' },
  { value: '11', label: '11 - Nov' },
  { value: '12', label: '12 - Dec' },
];

const currentYear = new Date().getFullYear();
const yearSelectOptions = Array.from({ length: currentYear - 1930 + 1 }, (_, i) => {
  const val = String(currentYear - i);
  return { value: val, label: val };
});

const genderOptions = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Non-binary', label: 'Non-binary' },
  { value: 'Prefer not to say', label: 'Prefer not to say' },
];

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
    alias: profile?.alias !== undefined ? profile.alias : (profile?.fullName || ''),
    dob: profile?.dob || '1988-11-14',
    gender: profile?.gender || 'Male',
    phone: profile?.phone || '',
    email: profile?.email || '',
    residences: profile?.residences || profile?.address || 'Hanoi, Vietnam',
    bio: profile?.bio || '',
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
    let error = null;
    switch (name) {
      case 'fullName':
        error = validateFullName(value);
        break;
      case 'alias':
        error = validateAlias(value);
        break;
      case 'email':
        error = validateEmail(value);
        break;
      case 'phone':
        error = validatePhone(value, true);
        break;
      case 'dob':
        error = validateDob(value);
        break;
      case 'residences':
        error = validateResidences(value);
        break;
      case 'bio':
        error = validateBio(value);
        break;
      default:
        break;
    }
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
      alias: profile?.alias !== undefined ? profile.alias : (profile?.fullName || ''),
      dob: profile?.dob || '1988-11-14',
      gender: profile?.gender || 'Male',
      phone: profile?.phone || '',
      email: profile?.email || '',
      residences: profile?.residences || profile?.address || 'Hanoi, Vietnam',
      bio: profile?.bio || '',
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
      alias: profile?.alias !== undefined ? profile.alias : (profile?.fullName || ''),
      dob: profile?.dob || '1988-11-14',
      gender: profile?.gender || 'Male',
      phone: profile?.phone || '',
      email: profile?.email || '',
      residences: profile?.residences || profile?.address || 'Hanoi, Vietnam',
      bio: profile?.bio || '',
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
      setErrors(validation.errors);
      setErrorMessage('Please correct the highlighted errors before saving.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (onSave) {
        await onSave(formData);
      }
      setSuccessMessage('Profile information saved successfully!');
      setIsEditing(false);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to update profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle>Primary Identity & Legal Profile</CardTitle>
          <CardDescription>
            {isEditing
              ? 'Cập nhật thông tin nhận dạng, liên hệ và tùy chọn tài khoản của bạn.'
              : 'Manage your personal identification, contact details, and account preferences.'}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Badge variant="success" className="py-1 px-3 rounded-xl self-start sm:self-auto">
            <span className="material-symbols-outlined text-[15px] text-emerald-600">verified_user</span>
            <span>Identity Verified</span>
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
              <span>Chỉnh sửa thông tin</span>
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
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Full Legal Name (Họ và tên)
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.fullName || '—'}
                </p>
              </div>

              {/* Public Display Name */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Public Display Name (Tên hiển thị)
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.alias || '—'}
                </p>
              </div>

              {/* Date of Birth */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Date of Birth (Ngày sinh)
                </span>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-on-surface">
                    {dobDay && dobMonth && dobYear ? `${dobDay}/${dobMonth}/${dobYear}` : (formData.dob || '—')}
                  </p>
                  {dobDay && dobMonth && dobYear && (
                    <Badge variant="warm" className="font-mono text-[11px] rounded-md px-2 py-0.5">
                      {dobDay}/{dobMonth}/{dobYear}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Gender */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Gender (Giới tính)
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  {formData.gender || '—'}
                </p>
              </div>

              {/* Phone Number */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Primary Phone Number (Số điện thoại)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    <span>Verified</span>
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface tabular-nums">
                  {formData.phone || '—'}
                </p>
              </div>

              {/* Email Address */}
              <div className="p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block">
                    Primary Email Address (Email)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    <span>Verified</span>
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
                    Citizen ID / Passport Number (CCCD)
                  </span>
                  <Badge variant="secondary" className="text-[10px] py-0 px-2">
                    Encrypted
                  </Badge>
                </div>
                <p className="text-sm font-mono font-semibold text-on-surface">
                  {profile?.idCardNumber || '001092******'}
                </p>
              </div>

              {/* Spacer */}
              <div className="hidden md:block"></div>

              {/* Primary Location / Residence */}
              <div className="md:col-span-2 p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  Primary Location / Residence (Nơi cư trú)
                </span>
                <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <span className="material-symbols-outlined text-primary text-[18px] shrink-0">location_on</span>
                  <span>{formData.residences || 'Chưa cập nhật địa chỉ'}</span>
                </div>
              </div>

              {/* About / Collector Interests */}
              <div className="md:col-span-2 p-4 rounded-xl bg-surface-container-low/60 border border-line">
                <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider block mb-1">
                  About / Collector Interests (Giới thiệu bản thân)
                </span>
                <p className="text-sm text-on-surface whitespace-pre-wrap">
                  {formData.bio || 'Chưa có thông tin giới thiệu.'}
                </p>
              </div>
            </div>

            {/* Bottom Action Button */}
            <div className="flex items-center justify-end pt-4 border-t border-line">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => setIsEditing(true)}
                className="flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                <span>Chỉnh sửa thông tin</span>
              </Button>
            </div>
          </div>
        ) : (
          /* Form Grid */
          <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Full Legal Name */}
          <div className="space-y-1.5">
            <Label>
              Full Legal Name <span className="text-rose-500">*</span>
            </Label>
            <Input
              type="text"
              name="fullName"
              value={formData.fullName}
              onChange={handleChange}
              onBlur={() => handleBlur('fullName')}
              aria-invalid={Boolean(touched.fullName && errors.fullName)}
              placeholder="e.g. Alexander Vance"
              required
            />
            {touched.fullName && errors.fullName ? (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                <span>{errors.fullName}</span>
              </p>
            ) : (
              <span className="text-xs text-secondary block">
                Must match your government-issued ID or passport (2-120 chars).
              </span>
            )}
          </div>

          {/* Display Name */}
          <div className="space-y-1.5">
            <Label>Public Display Name</Label>
            <Input
              type="text"
              name="alias"
              value={formData.alias}
              onChange={handleChange}
              onBlur={() => handleBlur('alias')}
              aria-invalid={Boolean(touched.alias && errors.alias)}
              placeholder="e.g. Alex Vance"
            />
            {touched.alias && errors.alias ? (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                <span>{errors.alias}</span>
              </p>
            ) : (
              <span className="text-xs text-secondary block">
                Displayed on your public profile and during live auctions (2-60 chars).
              </span>
            )}
          </div>

          {/* Date of Birth - Day first, Month second, Year third (DD/MM/YYYY) */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center gap-2">
              <Label>
                Date of Birth <span className="text-secondary font-normal">(Day / Month / Year)</span>{' '}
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
                ariaLabel="Day of Birth"
                value={dobDay}
                onChange={(e) => handleDobPartChange('day', e.target.value)}
                onBlur={handleDobBlur}
                placeholder="Day (DD)"
                options={daySelectOptions}
                searchable={false}
                error={Boolean(touched.dob && errors.dob)}
              />
              <Select
                ariaLabel="Month of Birth"
                value={dobMonth}
                onChange={(e) => handleDobPartChange('month', e.target.value)}
                onBlur={handleDobBlur}
                placeholder="Month (MM)"
                options={monthOptions}
                searchable={false}
                error={Boolean(touched.dob && errors.dob)}
              />
              <Select
                ariaLabel="Year of Birth"
                value={dobYear}
                onChange={(e) => handleDobPartChange('year', e.target.value)}
                onBlur={handleDobBlur}
                placeholder="Year (YYYY)"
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
                Required for identity verification (must be at least 13 years old).
              </span>
            )}
          </div>

          {/* Gender */}
          <div className="space-y-1.5">
            <Label>Gender</Label>
            <Select
              name="gender"
              icon="person"
              value={formData.gender}
              onChange={handleChange}
              options={genderOptions}
              searchable={false}
            />
            <span className="text-xs text-secondary block">Used for demographic records only.</span>
          </div>

          {/* Phone Number */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <Label>
                Primary Phone Number <span className="text-rose-500">*</span>
              </Label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <span className="material-symbols-outlined text-[13px]">check_circle</span>
                <span>Verified</span>
              </span>
            </div>
            <div className="relative">
              <Input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                onBlur={() => handleBlur('phone')}
                aria-invalid={Boolean(touched.phone && errors.phone)}
                placeholder="e.g. 0987654321 or +84987654321"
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
                Used for delivery updates, verification codes, and security alerts.
              </span>
            )}
          </div>

          {/* Email Address */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <Label>
                Primary Email Address <span className="text-rose-500">*</span>
              </Label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <span className="material-symbols-outlined text-[13px]">check_circle</span>
                <span>Verified</span>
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
                placeholder="e.g. user@nexus.com"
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
                Receives auction invoices, order receipts, and system notifications (max 200 chars).
              </span>
            )}
          </div>

          {/* National ID / CCCD */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <Label>Citizen ID / Passport Number</Label>
              <Badge variant="secondary" className="text-[10px] py-0 px-2">
                Encrypted
              </Badge>
            </div>
            <Input
              type="text"
              readOnly
              value={profile?.idCardNumber || '001092******'}
              className="font-mono select-all cursor-not-allowed"
            />
            <span className="text-xs text-secondary block">
              Verified via Citizen Identity Database. Contact support to update.
            </span>
          </div>

          {/* Primary Location / Residence - Chọn Tỉnh -> Chọn Phường/Xã -> Tự nhập số nhà tên đường */}
          <div className="md:col-span-2 space-y-3 p-4 sm:p-5 bg-surface-container-low/80 border border-line rounded-2xl">
            <div className="pb-2 border-b border-line flex items-center justify-between gap-2 flex-wrap">
              <div>
                <Label className="text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-primary">location_on</span>
                  <span>Primary Location / Residence (Nơi cư trú)</span>
                </Label>
                <span className="text-[11px] text-secondary mt-0.5 block">
                  Chọn Tỉnh/Thành phố → Chọn Phường/Xã → Tự nhập địa chỉ chi tiết cụ thể
                </span>
              </div>
            </div>

            {/* 3 Bước chọn địa chỉ: 1. Tỉnh/Thành -> 2. Phường/Xã -> 3. Tự nhập số nhà đường */}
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
                placeholder="e.g. Hanoi, Vietnam"
                className="bg-surface-container-lowest"
              />
              {touched.residences && errors.residences ? (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.residences}</span>
                </p>
              ) : (
                <span className="text-[11px] text-secondary block">
                  Used for delivery estimates and regional tax calculations (max 255 chars).
                </span>
              )}
            </div>
          </div>

          {/* Biography */}
          <div className="md:col-span-2 space-y-1.5">
            <div className="flex justify-between items-center">
              <Label>About / Collector Interests</Label>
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
              placeholder="Share your horological, artistic, or collector interests..."
            />
            {touched.bio && errors.bio ? (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                <span>{errors.bio}</span>
              </p>
            ) : (
              <span className="text-xs text-secondary block">
                Displayed on your collector profile when interacting with galleries and sellers.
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
              aria-label="Save Changes"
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

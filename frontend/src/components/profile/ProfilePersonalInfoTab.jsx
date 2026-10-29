import { useState, useEffect } from 'react';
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

const dayOptions = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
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
const yearOptions = Array.from({ length: currentYear - 1930 + 1 }, (_, i) => String(currentYear - i));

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

export const ProfilePersonalInfoTab = ({ profile, onSave }) => {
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
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(null);

    // Touch all fields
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
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to update profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Primary Identity & Legal Profile
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Manage your personal identification, contact details, and account preferences.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md font-medium shrink-0 self-start sm:self-auto">
          <span className="material-symbols-outlined text-[15px] text-emerald-600">verified_user</span>
          <span>Identity Verified</span>
        </span>
      </div>

      {successMessage && (
        <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md text-xs font-medium flex items-center gap-2">
          <span className="material-symbols-outlined text-emerald-600 text-[18px]">check_circle</span>
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md text-xs font-medium flex items-center gap-2">
          <span className="material-symbols-outlined text-rose-600 text-[18px]">error</span>
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Form Grid */}
      <form onSubmit={handleSubmit} noValidate className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Full Legal Name */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Full Legal Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            name="fullName"
            value={formData.fullName}
            onChange={handleChange}
            onBlur={() => handleBlur('fullName')}
            aria-invalid={Boolean(touched.fullName && errors.fullName)}
            className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
              touched.fullName && errors.fullName
                ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
            }`}
            placeholder="e.g. Alexander Vance"
            required
          />
          {touched.fullName && errors.fullName ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">error</span>
              <span>{errors.fullName}</span>
            </p>
          ) : (
            <span className="text-xs text-slate-500 block">
              Must match your government-issued ID or passport (2-120 chars).
            </span>
          )}
        </div>

        {/* Display Name */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Public Display Name
          </label>
          <input
            type="text"
            name="alias"
            value={formData.alias}
            onChange={handleChange}
            onBlur={() => handleBlur('alias')}
            aria-invalid={Boolean(touched.alias && errors.alias)}
            className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
              touched.alias && errors.alias
                ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
            }`}
            placeholder="e.g. Alex Vance"
          />
          {touched.alias && errors.alias ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">error</span>
              <span>{errors.alias}</span>
            </p>
          ) : (
            <span className="text-xs text-slate-500 block">
              Displayed on your public profile and during live auctions (2-60 chars).
            </span>
          )}
        </div>

        {/* Date of Birth - Day first, Month second, Year third (DD/MM/YYYY) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              Date of Birth <span className="text-slate-400 font-normal">(Day / Month / Year)</span> <span className="text-rose-500">*</span>
            </label>
            {dobDay && dobMonth && dobYear ? (
              <span className="text-[11px] font-mono font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded">
                {dobDay}/{dobMonth}/{dobYear}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <select
                aria-label="Day of Birth"
                value={dobDay}
                onChange={(e) => handleDobPartChange('day', e.target.value)}
                onBlur={handleDobBlur}
                className={`w-full bg-white border rounded-md px-2 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 cursor-pointer ${
                  touched.dob && errors.dob
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                    : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                }`}
              >
                <option value="">Day (DD)</option>
                {dayOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <select
                aria-label="Month of Birth"
                value={dobMonth}
                onChange={(e) => handleDobPartChange('month', e.target.value)}
                onBlur={handleDobBlur}
                className={`w-full bg-white border rounded-md px-2 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 cursor-pointer ${
                  touched.dob && errors.dob
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                    : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                }`}
              >
                <option value="">Month (MM)</option>
                {monthOptions.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <select
                aria-label="Year of Birth"
                value={dobYear}
                onChange={(e) => handleDobPartChange('year', e.target.value)}
                onBlur={handleDobBlur}
                className={`w-full bg-white border rounded-md px-2 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 cursor-pointer ${
                  touched.dob && errors.dob
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                    : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                }`}
              >
                <option value="">Year (YYYY)</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <input type="hidden" name="dob" value={formData.dob} />
          {touched.dob && errors.dob ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">error</span>
              <span>{errors.dob}</span>
            </p>
          ) : (
            <span className="text-xs text-slate-500 block">
              Required for identity verification (must be at least 13 years old).
            </span>
          )}
        </div>

        {/* Gender */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Gender
          </label>
          <select
            name="gender"
            value={formData.gender}
            onChange={handleChange}
            className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150 cursor-pointer"
          >
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Non-binary">Non-binary</option>
            <option value="Prefer not to say">Prefer not to say</option>
          </select>
          <span className="text-xs text-slate-500 block">Used for demographic records only.</span>
        </div>

        {/* Phone Number */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              Primary Phone Number <span className="text-rose-500">*</span>
            </label>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="material-symbols-outlined text-[13px]">check_circle</span>
              <span>Verified</span>
            </span>
          </div>
          <div className="relative">
            <input
              type="text"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              onBlur={() => handleBlur('phone')}
              aria-invalid={Boolean(touched.phone && errors.phone)}
              placeholder="e.g. 0987654321 or +84987654321"
              className={`w-full bg-white border rounded-md pl-3 pr-9 py-2 text-sm text-slate-900 tabular-nums focus:outline-none transition-colors duration-150 ${
                touched.phone && errors.phone
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                  : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
              }`}
            />
            <span className={`absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none ${
              touched.phone && errors.phone ? 'text-rose-600' : 'text-emerald-600'
            }`}>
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
            <span className="text-xs text-slate-500 block">
              Used for delivery updates, verification codes, and security alerts.
            </span>
          )}
        </div>

        {/* Email Address */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              Primary Email Address <span className="text-rose-500">*</span>
            </label>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="material-symbols-outlined text-[13px]">check_circle</span>
              <span>Verified</span>
            </span>
          </div>
          <div className="relative">
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              onBlur={() => handleBlur('email')}
              aria-invalid={Boolean(touched.email && errors.email)}
              placeholder="e.g. user@nexus.com"
              className={`w-full bg-white border rounded-md pl-3 pr-9 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 ${
                touched.email && errors.email
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                  : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
              }`}
            />
            <span className={`absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none ${
              touched.email && errors.email ? 'text-rose-600' : 'text-emerald-600'
            }`}>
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
            <span className="text-xs text-slate-500 block">
              Receives auction invoices, order receipts, and system notifications (max 200 chars).
            </span>
          )}
        </div>

        {/* National ID / CCCD */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              Citizen ID / Passport Number
            </label>
            <span className="text-xs font-medium text-slate-500">Encrypted</span>
          </div>
          <input
            type="text"
            readOnly
            value={profile?.idCardNumber || '001092******'}
            className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-500 font-mono select-all cursor-not-allowed"
          />
          <span className="text-xs text-slate-500 block">
            Verified via Citizen Identity Database. Contact support to update.
          </span>
        </div>

        {/* Primary Location / Residence - Chọn Tỉnh -> Chọn Phường/Xã -> Tự nhập số nhà tên đường */}
        <div className="md:col-span-2 space-y-2.5 p-4 bg-slate-50/80 border border-slate-200 rounded-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-1.5 border-b border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                Primary Location / Residence (Nơi cư trú)
              </label>
              <span className="text-[11px] text-slate-500">
                Chọn Tỉnh/Thành phố $\rightarrow$ Chọn Phường/Xã $\rightarrow$ Tự nhập địa chỉ chi tiết cụ thể
              </span>
            </div>
            <span className="text-[11px] text-primary font-medium flex items-center gap-1 self-start sm:self-auto">
              <span className="material-symbols-outlined text-[15px]">pin_drop</span>
              <span>Vietnam Open API v2</span>
            </span>
          </div>

          {/* 3 Bước chọn địa chỉ: 1. Tỉnh/Thành -> 2. Phường/Xã -> 3. Tự nhập số nhà đường */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {/* Bước 1: Chọn Tỉnh / Thành phố */}
            <div className="space-y-1">
              <label htmlFor="residence-province-select" className="block text-[11px] font-medium text-slate-700">
                1. Chọn Tỉnh / Thành phố <span className="text-rose-500">*</span>
              </label>
              <select
                id="residence-province-select"
                aria-label="Chọn Tỉnh / Thành phố"
                value={selectedProvinceCode}
                onChange={handleProvinceSelect}
                className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-2 text-xs text-slate-900 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150 cursor-pointer"
              >
                <option value="">-- Chọn Tỉnh / Thành phố --</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Bước 2: Chọn Phường / Xã */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="residence-ward-select" className="block text-[11px] font-medium text-slate-700">
                  2. Chọn Phường / Xã
                </label>
                {isLoadingWards && (
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <span className="w-2.5 h-2.5 border border-slate-300 border-t-primary rounded-full animate-spin"></span>
                    <span>Đang tải...</span>
                  </span>
                )}
              </div>
              <select
                id="residence-ward-select"
                aria-label="Chọn Phường / Xã"
                value={selectedWardName}
                onChange={handleWardSelect}
                disabled={!selectedProvinceCode || isLoadingWards}
                className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150 cursor-pointer"
              >
                <option value="">
                  {!selectedProvinceCode
                    ? '-- Chọn Tỉnh / Thành trước --'
                    : isLoadingWards
                      ? 'Đang tải Phường / Xã...'
                      : residenceWards.length === 0
                        ? 'Không có danh sách (tự nhập ô bên cạnh)'
                        : '-- Chọn Phường / Xã --'}
                </option>
                {residenceWards.map((w) => (
                  <option key={w.code} value={w.name}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Bước 3: Tự nhập địa chỉ cụ thể */}
            <div className="space-y-1 sm:col-span-2 lg:col-span-1">
              <label htmlFor="residence-street-input" className="block text-[11px] font-medium text-slate-700">
                3. Thêm địa chỉ cụ thể <span className="text-slate-400 font-normal">(Tự nhập)</span>
              </label>
              <input
                id="residence-street-input"
                type="text"
                value={streetAddress}
                onChange={handleStreetChange}
                placeholder="Số nhà, ngõ/ngách, tên đường..."
                className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
              />
            </div>
          </div>

          {/* Ô hiển thị và lưu trữ địa chỉ hoàn chỉnh */}
          <div className="space-y-1 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-medium text-slate-700">
                Địa chỉ hoàn chỉnh (Lưu vào hồ sơ) <span className="text-slate-400 font-normal">(có thể chỉnh sửa trực tiếp)</span>
              </label>
              <span className={`text-[10px] ${formData.residences?.length > 255 ? 'text-rose-600 font-medium' : 'text-slate-400'}`}>
                {formData.residences?.length || 0}/255
              </span>
            </div>
            <input
              type="text"
              name="residences"
              value={formData.residences}
              onChange={handleChange}
              onBlur={() => handleBlur('residences')}
              aria-invalid={Boolean(touched.residences && errors.residences)}
              placeholder="e.g. Hanoi, Vietnam"
              className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 ${
                touched.residences && errors.residences
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                  : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
              }`}
            />
            {touched.residences && errors.residences ? (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                <span>{errors.residences}</span>
              </p>
            ) : (
              <span className="text-[11px] text-slate-500 block">
                Used for delivery estimates and regional tax calculations (max 255 chars).
              </span>
            )}
          </div>
        </div>

        {/* Biography */}
        <div className="md:col-span-2 space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              About / Collector Interests
            </label>
            <span className={`text-[11px] ${formData.bio.length > 500 ? 'text-rose-600 font-medium' : 'text-slate-400'}`}>
              {formData.bio.length}/500
            </span>
          </div>
          <textarea
            name="bio"
            rows="3"
            value={formData.bio}
            onChange={handleChange}
            onBlur={() => handleBlur('bio')}
            aria-invalid={Boolean(touched.bio && errors.bio)}
            className={`w-full bg-white border rounded-md p-3 text-sm text-slate-900 focus:outline-none transition-colors duration-150 ${
              touched.bio && errors.bio
                ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
            }`}
            placeholder="Share your horological, artistic, or collector interests..."
          />
          {touched.bio && errors.bio ? (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">error</span>
              <span>{errors.bio}</span>
            </p>
          ) : (
            <span className="text-xs text-slate-500 block">
              Displayed on your collector profile when interacting with galleries and sellers.
            </span>
          )}
        </div>

        {/* Submit Actions */}
        <div className="md:col-span-2 flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none"
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-medium bg-primary hover:bg-primary-hover text-white rounded-md transition-colors duration-150 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                <span>Saving...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

import { useState, useEffect, useRef } from 'react';
import { autocompleteAddress, getPlaceDetail } from '../../api/user';
import { Input, Label } from '../ui';
import { formatAddressVerificationError } from './addressVerificationError';

function checkAddressGeocodingEnabled() {
  if (import.meta.env?.MODE === 'test') return true;
  const raw = String(import.meta.env?.VITE_ENABLE_ADDRESS_GEOCODING || '').trim().toLowerCase();
  return raw === 'true' || raw === '1';
}

function createSessionUuid() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Reusable AddressAutocompleteField shared across ProfileAddressesTab, CheckoutAddAddressModal,
 * and StoreRegisterPage.
 *
 * Manages Google Places sessionToken lifecycle (400ms debounce, >=3 char threshold) while
 * permitting both autocomplete selection and manual street entry.
 */
export function AddressAutocompleteField({
  id = 'address-autocomplete-input',
  label = '3. Địa chỉ cụ thể (Chọn gợi ý hoặc nhập tay)',
  detailLabel = 'Chi tiết bổ sung (Tòa nhà, số tầng, phòng, ngõ/ngách)',
  required = true,
  province = '',
  provinceCode = '',
  ward = '',
  wardCode = '',
  purpose = 'USER_ADDRESS',
  value = '',
  addressDetail = '',
  providerPlaceId = null,
  verificationStatus = null,
  disabled = false,
  error = '',
  placeholder = 'Nhập số nhà, tên đường để tìm gợi ý (hoặc hẻm/ngõ)...',
  detailPlaceholder = 'VD: Tòa A, Tầng 5, Phòng 502, hẻm/ngõ phụ...',
  onStreetTextChange,
  onSelectSuggestion,
  onAddressDetailChange,
  onBlur,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [providerError, setProviderError] = useState('');
  const [notFoundHint, setNotFoundHint] = useState(false);
  const [isResolvingDetail, setIsResolvingDetail] = useState(false);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);
  const sessionTokenRef = useRef(null);

  const hasDivisionSelected = Boolean((province || provinceCode) && (ward || wardCode));
  const geocodingEnabled = checkAddressGeocodingEnabled();

  useEffect(() => {
    sessionTokenRef.current = null;
  }, [province, provinceCode, ward, wardCode]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const triggerSearch = (queryText) => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    const clean = String(queryText || '').trim();
    if (!geocodingEnabled || clean.length < 3 || !hasDivisionSelected || disabled) {
      setSuggestions([]);
      setIsOpen(false);
      setNotFoundHint(false);
      setProviderError('');
      return;
    }

    if (!sessionTokenRef.current) {
      sessionTokenRef.current = createSessionUuid();
    }

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      setProviderError('');
      setNotFoundHint(false);
      try {
        const activeSession = sessionTokenRef.current;
        const list = await autocompleteAddress(clean, {
          province,
          ward,
          provinceCode,
          wardCode,
          sessionToken: activeSession,
          limit: 6,
        });
        const items = Array.isArray(list) ? list : [];
        setSuggestions(items);
        setIsOpen(true);
        if (items.length === 0) {
          setNotFoundHint(true);
        }
      } catch (err) {
        const errCode = err?.code || err?.error?.code;
        setSuggestions([]);
        if (errCode === 'USR_ADDRESS_PROVIDER_UNAVAILABLE') {
          setProviderError('');
          setIsOpen(false);
        } else {
          setIsOpen(true);
          setProviderError(formatAddressVerificationError(err));
        }
      } finally {
        setIsSearching(false);
      }
    }, 400);
  };

  const handleInputChange = (e) => {
    const nextVal = e.target.value;
    if (onStreetTextChange) {
      onStreetTextChange(nextVal);
    }
    triggerSearch(nextVal);
  };

  const handlePickSuggestion = async (item) => {
    setIsOpen(false);
    setProviderError('');
    setNotFoundHint(false);

    let resolved = item;
    const activeSession = sessionTokenRef.current;
    if (item?.placeId) {
      setIsResolvingDetail(true);
      try {
        const detail = await getPlaceDetail(item.placeId, {
          provinceCode,
          wardCode,
          purpose,
          addressDetail,
          sessionToken: activeSession,
        });
        if (detail) {
          resolved = { ...item, ...detail };
        }
      } catch (err) {
        if (item.latitude == null || item.longitude == null) {
          setProviderError(formatAddressVerificationError(err));
          setIsResolvingDetail(false);
          return;
        }
        resolved = { ...item, verificationToken: null };
      } finally {
        sessionTokenRef.current = null;
        setIsResolvingDetail(false);
      }
    } else {
      sessionTokenRef.current = null;
    }

    if (onSelectSuggestion) {
      onSelectSuggestion(resolved);
    }
  };

  const hasSelectedPlace = Boolean(providerPlaceId);
  const isServerVerified = verificationStatus === 'VERIFIED';
  const isPinConfirmed = verificationStatus === 'PIN_CONFIRMED';

  return (
    <div ref={containerRef} className="space-y-3">
      <div className="space-y-1.5 relative">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Label htmlFor={id}>
            {label} {required && <span className="text-rose-500">*</span>}
          </Label>
          {isServerVerified ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <span className="material-symbols-outlined text-[12px]">verified</span>
              <span>Đã xác minh</span>
            </span>
          ) : isPinConfirmed ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
              <span className="material-symbols-outlined text-[12px]">where_to_vote</span>
              <span>Đã xác nhận ghim bản đồ</span>
            </span>
          ) : hasSelectedPlace ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
              <span className="material-symbols-outlined text-[12px]">pin_drop</span>
              <span>Đã chọn gợi ý (chờ xác minh)</span>
            </span>
          ) : (
            <span className="text-[10px] text-amber-700 font-medium">
              {hasDivisionSelected
                ? (geocodingEnabled
                    ? 'Chọn gợi ý hoặc nhập tay địa chỉ (sẽ xác minh khi lưu)'
                    : 'Nhập số nhà, tên đường cụ thể')
                : 'Chọn Tỉnh/TP và Phường/Xã trước'}
            </span>
          )}
        </div>

        <div className="relative">
          <Input
            id={id}
            type="text"
            autoComplete="off"
            disabled={disabled || !hasDivisionSelected || isResolvingDetail}
            value={value}
            onChange={handleInputChange}
            onBlur={() => {
              if (onBlur) onBlur();
            }}
            onFocus={() => {
              if (suggestions.length > 0 || providerError || notFoundHint) {
                setIsOpen(true);
              }
            }}
            aria-invalid={Boolean(error)}
            placeholder={
              !hasDivisionSelected
                ? 'Vui lòng chọn Tỉnh/Thành phố và Phường/Xã ở trên trước...'
                : placeholder
            }
            className="h-9 pr-8"
            required={required}
          />
          {(isSearching || isResolvingDetail) && (
            <span
              aria-label="Đang tìm gợi ý địa chỉ"
              className="absolute right-2.5 top-2.5 w-4 h-4 border-2 border-neutral-300 border-t-primary rounded-full animate-spin"
            />
          )}
        </div>

        {isOpen && (
          <div
            role="listbox"
            className="absolute z-40 left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-neutral-100"
          >
            {providerError ? (
              <div className="p-2.5 text-xs text-amber-800 bg-amber-50 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">warning</span>
                <div className="space-y-0.5">
                  <div>{providerError}</div>
                  <div className="text-[11px] text-amber-700/90">
                    Bạn vẫn có thể nhập tay địa chỉ cụ thể ở trên.
                  </div>
                </div>
              </div>
            ) : notFoundHint ? (
              <div className="p-2.5 text-xs text-neutral-600 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">search_off</span>
                <span>Không tìm thấy gợi ý khớp trong {ward || 'Phường/Xã'}, {province || 'Tỉnh/TP'} — bạn vẫn có thể nhập tay để xác minh ghim bản đồ.</span>
              </div>
            ) : (
              suggestions.map((s) => (
                <button
                  key={s.placeId || s.description}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePickSuggestion(s);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-neutral-50 transition-colors cursor-pointer flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">
                    location_on
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-neutral-900 truncate">
                      {s.mainText || s.streetAddress || s.description}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {s.secondaryText || s.description}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-600 flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">error</span>
            <span>{formatAddressVerificationError(error)}</span>
          </p>
        )}
      </div>

      {/* Separate non-spatial detail input: edits here do NOT invalidate selected location */}
      <div className="space-y-1">
        <Label htmlFor={`${id}-detail`} className="text-[11px] text-neutral-600">
          {detailLabel}
        </Label>
        <Input
          id={`${id}-detail`}
          type="text"
          disabled={disabled}
          value={addressDetail}
          onChange={(e) => onAddressDetailChange && onAddressDetailChange(e.target.value)}
          placeholder={detailPlaceholder}
          className="h-9 text-xs"
        />
      </div>
    </div>
  );
}

export default AddressAutocompleteField;

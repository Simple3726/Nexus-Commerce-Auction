import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
} from '../ui';

export const CheckoutSelectAddressModal = ({
  isOpen,
  onClose,
  addresses = [],
  selectedAddressId,
  onSelectAddress,
  onOpenAddAddressModal,
  onEditAddress,
  onDeleteAddress,
}) => {
  const [currentSelectedId, setCurrentSelectedId] = useState(selectedAddressId);
  const [prevSyncState, setPrevSyncState] = useState({ isOpen, selectedAddressId });
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  if (prevSyncState.isOpen !== isOpen || prevSyncState.selectedAddressId !== selectedAddressId) {
    setPrevSyncState({ isOpen, selectedAddressId });
    if (isOpen) {
      setCurrentSelectedId(selectedAddressId);
    }
  }

  const handleConfirm = () => {
    const chosen = addresses.find((a) => a.id === currentSelectedId) || addresses[0];
    if (chosen && onSelectAddress) {
      onSelectAddress(chosen);
    }
    onClose();
  };

  const handleCardClick = (addr) => {
    setCurrentSelectedId(addr.id);
  };

  const handleCardDoubleClick = (addr) => {
    setCurrentSelectedId(addr.id);
    if (onSelectAddress) {
      onSelectAddress(addr);
    }
    onClose();
  };

  const handleDeleteClick = async (addr) => {
    let ok = true;
    const addressName = addr.street || addr.addressLine || addr.fullAddress || 'này';
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa địa chỉ nhận hàng',
        message: `Bạn có chắc chắn muốn xóa địa chỉ "${addressName}" không?`,
        confirmText: 'Xóa địa chỉ',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm(`Bạn có chắc chắn muốn xóa địa chỉ "${addressName}" không?`);
    }
    if (!ok) return;

    try {
      setDeletingId(addr.id);
      setDeleteError(null);
      if (onDeleteAddress) {
        await onDeleteAddress(addr.id);
      }
      if (currentSelectedId === addr.id) {
        const remaining = (addresses || []).filter((a) => a.id !== addr.id);
        const nextSelected = remaining.find((a) => a.isDefault) || remaining[0] || null;
        setCurrentSelectedId(nextSelected ? nextSelected.id : null);
      }
    } catch (err) {
      setDeleteError(err?.message || 'Không thể xóa địa chỉ. Vui lòng thử lại.');
    } finally {
      setDeletingId(null);
    }
  };

  const displayAddresses = (addresses || []).filter((addr) => {
    const street = String(addr?.street || addr?.addressLine || addr?.streetAddress || '');
    return Boolean(addr && street.trim() && addr.id !== 'addr-primary');
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onClose={onClose} size="2xl" className="max-w-2xl sm:max-w-3xl p-5 sm:p-6 space-y-4 max-h-[85vh] my-auto overflow-y-auto">
        <DialogHeader className="pb-3 pr-8 space-y-1 border-b border-[#E5E5E0]">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base sm:text-lg font-bold text-[#222222] flex items-center gap-2">
              <span className="material-symbols-outlined text-[#E46E2E] text-[22px]">
                local_shipping
              </span>
              <span>Địa chỉ nhận hàng đã lưu</span>
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-[#71717A]">
            Chọn địa chỉ bạn muốn giao hàng đến trong danh sách dưới đây, hoặc thêm một địa chỉ mới.
          </DialogDescription>
        </DialogHeader>

        {deleteError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-rose-500">error</span>
              <span>{deleteError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDeleteError(null)}
              className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {displayAddresses.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-[#E5E5E0] bg-[#FAFAF8] text-center space-y-3">
            <span className="material-symbols-outlined text-neutral-400 text-4xl">location_off</span>
            <p className="text-xs text-neutral-600 font-medium">Bạn chưa lưu địa chỉ giao hàng nào.</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddAddressModal?.();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E46E2E] text-white hover:bg-[#d05d1f] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Thêm địa chỉ mới</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {displayAddresses.map((addr) => {
                const isSelected = currentSelectedId === addr.id;
                const tagLabel = addr.tag || addr.label || 'Nhà riêng';
                const name = addr.fullName || addr.recipientName || '';
                const phone = addr.phone || addr.phoneNumber || '';
                const street = addr.street || addr.addressLine || '';
                const city = addr.city || addr.province || '';
                const fullAddr = addr.fullAddress || [street, addr.ward, city, addr.country].filter(Boolean).join(', ');

                return (
                  <div
                    key={addr.id}
                    onClick={() => handleCardClick(addr)}
                    onDoubleClick={() => handleCardDoubleClick(addr)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#E46E2E] bg-[#FFF8F5] ring-2 ring-[#E46E2E]/25 shadow-2xs'
                        : 'border-[#E5E5E0] hover:border-neutral-300 bg-white hover:shadow-2xs'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                          <span>{tagLabel}</span>
                          {addr.isDefault && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
                              Mặc định
                            </span>
                          )}
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                            isSelected ? 'border-[#E46E2E] bg-[#E46E2E] text-white' : 'border-neutral-300 bg-white'
                          }`}
                        >
                          {isSelected && (
                            <span className="material-symbols-outlined text-[14px] font-bold">check</span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs font-semibold text-[#222222]">{name} • {phone}</p>
                      <p className="text-xs text-[#71717A] mt-1.5 line-clamp-3 leading-relaxed">
                        {fullAddr}
                      </p>
                    </div>

                    <div className="pt-3 mt-2 border-t border-dashed border-[#E5E5E0] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-neutral-400">
                          {isSelected ? 'Đang chọn' : 'Nhấp để chọn'}
                        </span>
                        {isSelected && (
                          <span className="text-[11px] font-semibold text-[#E46E2E]">Đã chọn</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onEditAddress && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditAddress(addr);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E46E2E] hover:text-[#d05d1f] hover:underline cursor-pointer transition-colors px-1.5 py-0.5 rounded"
                            title="Chỉnh sửa địa chỉ này"
                          >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            <span>Chỉnh sửa</span>
                          </button>
                        )}
                        {onDeleteAddress && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteClick(addr);
                            }}
                            disabled={deletingId === addr.id}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer transition-colors px-1.5 py-0.5 rounded disabled:opacity-50"
                            title="Xóa địa chỉ này"
                          >
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            <span>{deletingId === addr.id ? 'Đang xóa...' : 'Xóa'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter className="pt-3 border-t border-[#E5E5E0] flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onOpenAddAddressModal?.();
            }}
            className="text-xs font-semibold text-[#E46E2E] border-[#E46E2E]/30 bg-[#FFF8F5] hover:bg-[#FFEFE7] gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Thêm địa chỉ mới</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
            >
              Đóng
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={addresses.length === 0}
              className="bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold"
            >
              Giao đến địa chỉ này
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CheckoutSelectAddressModal;


import { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
} from '../ui';
import { isPickupAddress } from '../../api/user';

export const CheckoutSelectAddressModal = ({
  isOpen,
  onClose,
  addresses = [],
  selectedAddressId,
  onSelectAddress,
  onOpenAddAddressModal,
  onEditAddress,
  onDeleteAddress,
  shippingOnly = false,
  mode = 'profile',
}) => {
  const isShippingOnly = Boolean(shippingOnly || mode === 'checkout');
  const [currentSelectedId, setCurrentSelectedId] = useState(selectedAddressId);
  const [activeTab, setActiveTab] = useState('delivery'); // 'delivery' | 'pickup'
  const [prevSyncState, setPrevSyncState] = useState({ isOpen, selectedAddressId, isShippingOnly });
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const displayAddresses = useMemo(() => {
    return (addresses || []).filter((addr) => {
      const street = String(addr?.street || addr?.addressLine || addr?.streetAddress || '');
      return Boolean(addr && street.trim() && addr.id !== 'addr-primary');
    });
  }, [addresses]);

  const deliveryList = useMemo(() => {
    return displayAddresses.filter((a) => !isPickupAddress(a));
  }, [displayAddresses]);

  const pickupList = useMemo(() => {
    return displayAddresses.filter((a) => isPickupAddress(a));
  }, [displayAddresses]);

  if (
    prevSyncState.isOpen !== isOpen ||
    prevSyncState.selectedAddressId !== selectedAddressId ||
    prevSyncState.isShippingOnly !== isShippingOnly
  ) {
    setPrevSyncState({ isOpen, selectedAddressId, isShippingOnly });
    if (isOpen) {
      if (isShippingOnly) {
        setActiveTab('delivery');
        const isDeliverySelected = selectedAddressId && deliveryList.some((a) => a.id === selectedAddressId);
        if (isDeliverySelected) {
          setCurrentSelectedId(selectedAddressId);
        } else {
          const defaultDelivery = deliveryList.find((a) => a.isDefault) || deliveryList[0];
          setCurrentSelectedId(defaultDelivery ? defaultDelivery.id : null);
        }
      } else {
        setCurrentSelectedId(selectedAddressId);
        const isCurrentPickup = Boolean(
          selectedAddressId && pickupList.some((a) => a.id === selectedAddressId)
        );
        if (isCurrentPickup && deliveryList.length === 0) {
          setActiveTab('pickup');
        } else {
          setActiveTab('delivery');
        }
      }
    }
  }

  const handleConfirm = () => {
    const listToChoose = isShippingOnly ? deliveryList : (activeTab === 'delivery' ? deliveryList : pickupList);
    const chosen = listToChoose.find((a) => a.id === currentSelectedId) || listToChoose[0];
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

  const currentList = isShippingOnly ? deliveryList : (activeTab === 'delivery' ? deliveryList : pickupList);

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

        {/* Sub-tab navigation - Only displayed when not in shippingOnly/checkout mode */}
        {!isShippingOnly && (
          <div className="flex items-center gap-2 border-b border-[#E5E5E0] pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('delivery')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'delivery'
                  ? 'bg-[#E46E2E] text-white shadow-2xs'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">home_pin</span>
              <span>Địa chỉ nhận hàng ({deliveryList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pickup')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'pickup'
                  ? 'bg-[#E46E2E] text-white shadow-2xs'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">warehouse</span>
              <span>Kho hàng của Shop ({pickupList.length})</span>
            </button>
          </div>
        )}

        {currentList.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-[#E5E5E0] bg-[#FAFAF8] text-center space-y-3">
            <span className="material-symbols-outlined text-neutral-400 text-4xl">
              {isShippingOnly || activeTab === 'delivery' ? 'home_pin' : 'warehouse'}
            </span>
            <p className="text-xs text-neutral-600 font-medium">
              {isShippingOnly || activeTab === 'delivery'
                ? 'Bạn chưa lưu địa chỉ nhận hàng cá nhân nào.'
                : 'Bạn chưa có địa chỉ kho hàng / lấy hàng nào.'}
            </p>
            {(isShippingOnly || activeTab === 'delivery') && (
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
            )}
          </div>
        ) : (
          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentList.map((addr) => {
                const isSelected = currentSelectedId === addr.id;
                const isPickup = isPickupAddress(addr);
                const tagLabel = addr.tag || addr.label || (isPickup ? 'Kho hàng / Địa chỉ lấy hàng' : 'Nhà riêng');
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
                        <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5 flex-wrap">
                          <span>{tagLabel}</span>
                          {isPickup ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px]">warehouse</span>
                              Kho hàng Shop
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px]">home_pin</span>
                              Địa chỉ nhận hàng
                            </span>
                          )}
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

                      {isPickup && (
                        <div className="mt-2 p-1.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-800 flex items-start gap-1">
                          <span className="material-symbols-outlined text-[14px] text-amber-600 shrink-0 mt-0.5">info</span>
                          <span>Kho lấy hàng của shop. Chỉ chọn nếu bạn muốn nhận hàng tại kho.</span>
                        </div>
                      )}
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

        <DialogFooter className="pt-3 border-t border-[#E5E5E0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onOpenAddAddressModal?.();
            }}
            className="text-xs font-semibold text-[#E46E2E] border-[#E46E2E]/30 bg-[#FFF8F5] hover:bg-[#FFEFE7] gap-1.5 justify-center"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Thêm địa chỉ mới</span>
          </Button>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="flex-1 sm:flex-none justify-center"
            >
              Đóng
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleConfirm}
              disabled={currentList.length === 0}
              className="flex-1 sm:flex-none justify-center bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold"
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


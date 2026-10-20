import { useState } from 'react';

export const ProfileAddressesTab = ({
  profile,
  onAddAddress,
  onDeleteAddress,
  onSetDefaultAddress,
}) => {
  const [addresses, setAddresses] = useState(profile.addresses || []);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const [newAddr, setNewAddr] = useState({
    label: '',
    recipientName: '',
    phone: '',
    addressLine: '',
    ward: '',
    city: '',
    country: 'Vietnam',
    deliveryNotes: '',
    isDefault: false,
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSetDefault = async (id) => {
    try {
      if (onSetDefaultAddress) {
        await onSetDefaultAddress(id);
      }
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, isDefault: a.id === id }))
      );
      showToast('Default delivery address updated.');
    } catch {
      showToast('Could not update default address.');
    }
  };

  const handleDelete = async (id) => {
    if (confirm('Are you sure you want to remove this delivery address?')) {
      try {
        if (onDeleteAddress) {
          await onDeleteAddress(id);
        }
        setAddresses((prev) => prev.filter((a) => a.id !== id));
        showToast('Address removed successfully.');
      } catch {
        showToast('Could not remove address.');
      }
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newAddr.label || !newAddr.recipientName || !newAddr.addressLine) {
      alert('Please fill in required fields.');
      return;
    }

    try {
      const created = {
        id: `addr-${Date.now()}`,
        ...newAddr,
      };

      if (onAddAddress) {
        await onAddAddress(created);
      }

      if (created.isDefault) {
        setAddresses((prev) => [
          ...prev.map((a) => ({ ...a, isDefault: false })),
          created,
        ]);
      } else {
        setAddresses((prev) => [...prev, created]);
      }

      setIsModalOpen(false);
      setNewAddr({
        label: '',
        recipientName: '',
        phone: '',
        addressLine: '',
        ward: '',
        city: '',
        country: 'Vietnam',
        deliveryNotes: '',
        isDefault: false,
      });
      showToast('New shipping address added successfully.');
    } catch {
      showToast('Could not add new address.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-xs font-medium flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-emerald-600">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Saved Shipping Addresses
              </h2>
              <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 border border-slate-200 text-slate-600 tabular-nums">
                {addresses.length}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Manage delivery addresses and recipient contact details for auction shipments and orders.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-primary hover:bg-primary-hover text-white rounded-md transition-colors duration-150 cursor-pointer shadow-xs self-start sm:self-auto focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Add New Address</span>
          </button>
        </div>

        {/* Addresses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-5">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`p-4 rounded-md border flex flex-col justify-between transition-colors duration-150 ${
                addr.isDefault
                  ? 'border-primary bg-slate-50/70 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                    {addr.label}
                  </h3>
                  {addr.isDefault && (
                    <span className="px-2 py-0.5 text-[10px] font-medium uppercase rounded bg-primary text-white shrink-0">
                      Default
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 text-xs text-slate-600">
                  <div className="font-medium text-slate-800">{addr.recipientName}</div>
                  <div className="font-mono text-slate-500">{addr.phone}</div>
                  <div className="pt-1 text-slate-600 leading-relaxed">
                    {addr.addressLine}
                    {addr.ward && `, ${addr.ward}`}
                    {addr.city && `, ${addr.city}`}
                    {addr.country && ` (${addr.country})`}
                  </div>
                </div>

                {addr.deliveryNotes && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 italic">
                    Note: {addr.deliveryNotes}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-200 text-xs">
                {!addr.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.id)}
                    className="font-medium text-primary hover:text-primary-hover transition-colors duration-150 cursor-pointer"
                  >
                    Set as Default
                  </button>
                ) : (
                  <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">check</span>
                    <span>Primary Address</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer p-1 rounded hover:bg-rose-50 transition-colors duration-150"
                  title="Remove Address"
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Address Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Add New Shipping Address</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Address Label</label>
                <input
                  type="text"
                  placeholder="e.g. Home (Hanoi), Office (District 1)"
                  value={newAddr.label}
                  onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Recipient Name</label>
                  <input
                    type="text"
                    value={newAddr.recipientName}
                    onChange={(e) => setNewAddr({ ...newAddr, recipientName: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Phone Number</label>
                  <input
                    type="text"
                    value={newAddr.phone}
                    onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Street Address</label>
                <input
                  type="text"
                  placeholder="House / building number, street name..."
                  value={newAddr.addressLine}
                  onChange={(e) => setNewAddr({ ...newAddr, addressLine: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Ward / District</label>
                  <input
                    type="text"
                    value={newAddr.ward}
                    onChange={(e) => setNewAddr({ ...newAddr, ward: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">City / Province</label>
                  <input
                    type="text"
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Country</label>
                  <input
                    type="text"
                    value={newAddr.country}
                    onChange={(e) => setNewAddr({ ...newAddr, country: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Delivery Instructions (Optional)</label>
                <input
                  type="text"
                  placeholder="Gate code, reception drop-off instructions..."
                  value={newAddr.deliveryNotes}
                  onChange={(e) => setNewAddr({ ...newAddr, deliveryNotes: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="setAsDefault"
                  checked={newAddr.isDefault}
                  onChange={(e) => setNewAddr({ ...newAddr, isDefault: e.target.checked })}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                <label htmlFor="setAsDefault" className="text-slate-700 font-normal cursor-pointer">
                  Set as default shipping address
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors duration-150 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-primary hover:bg-primary-hover text-white font-medium text-xs rounded-md shadow-xs transition-colors duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

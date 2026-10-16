import { useState } from 'react';

export const ProfilePersonalInfoTab = ({ profile, onSave }) => {
  const [formData, setFormData] = useState({
    fullName: profile.fullName || '',
    alias: profile.alias || '',
    dob: profile.dob || '1988-11-14',
    gender: profile.gender || 'Male',
    phone: profile.phone || '',
    email: profile.email || '',
    residences: profile.residences || 'Hanoi & Zurich',
    bio: profile.bio || '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (onSave) {
        await onSave(formData);
      }
      setSuccessMessage('Profile information saved successfully!');
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch {
      // handled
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

      {/* Form Grid */}
      <form onSubmit={handleSubmit} className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Full Legal Name */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Full Legal Name
          </label>
          <input
            type="text"
            name="fullName"
            value={formData.fullName}
            onChange={handleChange}
            className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
            required
          />
          <span className="text-xs text-slate-500 block">
            Must match your government-issued ID or passport.
          </span>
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
            className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
          />
          <span className="text-xs text-slate-500 block">
            Displayed on your public profile and during live auctions.
          </span>
        </div>

        {/* Date of Birth */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Date of Birth
          </label>
          <input
            type="date"
            name="dob"
            value={formData.dob}
            onChange={handleChange}
            className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
          />
          <span className="text-xs text-slate-500 block">
            Required for identity verification and age-restricted categories.
          </span>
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
              Primary Phone Number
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
              className="w-full bg-white border border-slate-200 rounded-md pl-3 pr-9 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
            />
            <span className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-emerald-600">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </span>
          </div>
          <span className="text-xs text-slate-500 block">
            Used for delivery updates, verification codes, and security alerts.
          </span>
        </div>

        {/* Email Address */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="block text-xs font-medium text-slate-700">
              Primary Email Address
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
              className="w-full bg-white border border-slate-200 rounded-md pl-3 pr-9 py-2 text-sm text-slate-900 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
            />
            <span className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-emerald-600">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </span>
          </div>
          <span className="text-xs text-slate-500 block">
            Receives auction invoices, order receipts, and system notifications.
          </span>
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
            value={profile.idCardNumber || '001092******'}
            className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-500 font-mono select-all cursor-not-allowed"
          />
          <span className="text-xs text-slate-500 block">
            Verified via Citizen Identity Database. Contact support to update.
          </span>
        </div>

        {/* Dual Residences */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            Primary Location / Residence
          </label>
          <input
            type="text"
            name="residences"
            value={formData.residences}
            onChange={handleChange}
            className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
          />
          <span className="text-xs text-slate-500 block">
            Used for delivery estimates and regional tax calculations.
          </span>
        </div>

        {/* Biography */}
        <div className="md:col-span-2 space-y-1">
          <label className="block text-xs font-medium text-slate-700">
            About / Collector Interests
          </label>
          <textarea
            name="bio"
            rows="3"
            value={formData.bio}
            onChange={handleChange}
            className="w-full bg-white border border-slate-200 rounded-md p-3 text-sm text-slate-900 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
            placeholder="Share your horological, artistic, or collector interests..."
          />
          <span className="text-xs text-slate-500 block">
            Displayed on your collector profile when interacting with galleries and sellers.
          </span>
        </div>

        {/* Submit Actions */}
        <div className="md:col-span-2 flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() =>
              setFormData({
                fullName: profile.fullName || '',
                alias: profile.alias || '',
                dob: profile.dob || '1988-11-14',
                gender: profile.gender || 'Male',
                phone: profile.phone || '',
                email: profile.email || '',
                residences: profile.residences || 'Hanoi & Zurich',
                bio: profile.bio || '',
              })
            }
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

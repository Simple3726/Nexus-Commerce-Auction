import React, { useState } from 'react'

export default function CreateUserModal({ isOpen, onClose, onSaveUser }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'buyer',
    gender: 'male',
    status: 'active',
    idType: 'National ID (KYC Verified)',
    score: 85,
    bio: '',
  })

  if (!isOpen) return null

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.name || !formData.email) return

    onSaveUser({
      ...formData,
      id: `USR-${Math.floor(10000 + Math.random() * 90000)}`,
      roleLabel: formData.role.charAt(0).toUpperCase() + formData.role.slice(1),
      statusLabel: formData.status.toUpperCase(),
      initials: formData.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      registeredDate: 'Today',
      lastActive: 'Online Now',
      isOnline: true,
      securityIcon: 'verified',
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-[#E5E5E0] shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E46E2E] text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">person_add</span>
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#222222]">
                Create New User Account
              </h3>
              <p className="text-[11px] sm:text-xs text-[#434343]">
                Provision credentials &amp; configure privileges
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body - Scrollable */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                name="name"
                required
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g. John Doe"
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                name="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="e.g. user@nexusvault.io"
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Phone Number
              </label>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+1 (555) 000-0000"
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Role Privilege
              </label>
              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all cursor-pointer"
              >
                <option value="buyer">Buyer</option>
                <option value="seller">Seller</option>
                <option value="support">Support / Moderation</option>
                <option value="admin">System Admin</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Gender
              </label>
              <select
                name="gender"
                value={formData.gender}
                onChange={handleChange}
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all cursor-pointer"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other / Unspecified</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
                Account Status
              </label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all cursor-pointer"
              >
                <option value="active">Active</option>
                <option value="pending">Pending KYC</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#434343] mb-1">
              Admin Notes / Bio
            </label>
            <textarea
              name="bio"
              rows={2}
              value={formData.bio}
              onChange={handleChange}
              placeholder="Notes on KYC provenance, verification level, or consignment history..."
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] px-3 py-2 rounded-lg outline-none transition-all resize-none"
            />
          </div>

          {/* Modal Actions */}
          <div className="pt-3 border-t border-[#E5E5E0] flex items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 sm:px-4 py-2 border border-[#E5E5E0] hover:bg-[#FAF9F5] rounded-lg text-xs font-medium text-[#434343] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 bg-[#E46E2E] hover:bg-[#D25E1F] text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              Save Account
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

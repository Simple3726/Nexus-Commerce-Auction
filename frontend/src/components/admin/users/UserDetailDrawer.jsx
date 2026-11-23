
import { useState, useRef, useEffect } from 'react'

export default function UserDetailDrawer({
  user,
  isOpen,
  onClose,
  onResetPassword,
  onToggleSuspend,
  onApproveKyc,
}) {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMoreMenuOpen(false)
      }
    }
    if (isMoreMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick)
      document.addEventListener('touchstart', handleOutsideClick)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('touchstart', handleOutsideClick)
    }
  }, [isMoreMenuOpen])

  if (!isOpen || !user) return null

  const isSuspended = user.status === 'suspended'
  const isPending = user.status === 'pending'
  const isAdmin = user.role === 'admin'

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end">
      <div className="w-full sm:max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#E5E5E0] animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#434343]">
              badge
            </span>
            <h2 className="text-sm sm:text-base font-bold text-[#222222]">
              User Dossier &amp; Privileges
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (window.nexusNavigate) {
                  window.nexusNavigate(`/admin/users/${user.id}`)
                }
              }}
              title="Open Full Profile Page"
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">open_in_new</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
          {/* Profile Overview Card */}
          <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0]">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border border-[#E5E5E0] shadow-2xs shrink-0"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-bold text-sm sm:text-base shadow-2xs border shrink-0 ${
                  user.initialsBg || 'bg-gray-100 text-gray-700 border-gray-200'
                }`}
              >
                {user.initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-[#222222] truncate">
                  {user.name}
                </h3>
                <span className="text-[10px] font-mono text-[#434343] px-1.5 py-0.5 bg-white border border-[#E5E5E0] rounded">
                  #{user.id}
                </span>
              </div>
              <p className="text-xs text-[#434343] font-mono truncate">{user.email}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white border border-[#E5E5E0] text-[#222222]">
                  {user.roleLabel || user.role}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    isSuspended
                      ? 'bg-rose-100 text-rose-700'
                      : isPending
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSuspended
                        ? 'bg-rose-600'
                        : isPending
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                    }`}
                  ></span>
                  {user.statusLabel || user.status}
                </span>
              </div>
            </div>
          </div>

          {/* Trust & Reputation Metrics */}
          <div className="border border-[#E5E5E0] rounded-xl p-3.5 sm:p-4 bg-white space-y-2.5 sm:space-y-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#434343]">
              Trust &amp; Reputation Metrics
            </span>
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-[#222222]">
                Audit Score: {user.score}/100
              </span>
              <span className="text-xs font-semibold text-[#434343]">
                {user.tier}
              </span>
            </div>
            <div className="w-full bg-[#E5E5E0] h-2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  isSuspended
                    ? 'bg-rose-500'
                    : isPending
                    ? 'bg-amber-500'
                    : user.role === 'admin'
                    ? 'bg-purple-600'
                    : 'bg-[#E46E2E]'
                }`}
                style={{ width: `${user.score}%` }}
              ></div>
            </div>
            {user.rating && (
              <div className="flex items-center gap-1 text-xs text-amber-600 font-semibold pt-0.5">
                <span
                  className="material-symbols-outlined text-[16px] text-amber-500"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  star
                </span>
                <span>Average Seller Rating: {user.rating} / 5.0</span>
              </div>
            )}
          </div>

          {/* Identification & Security Profile */}
          <div className="border border-[#E5E5E0] rounded-xl p-3.5 sm:p-4 bg-white space-y-2.5 sm:space-y-3">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#434343]">
              Identification &amp; Security
            </span>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-[#FAF9F5]">
                <span className="text-[#434343]">Phone:</span>
                <span className="font-medium text-[#222222] font-mono">{user.phone}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#FAF9F5]">
                <span className="text-[#434343]">ID Credential:</span>
                <span className="font-medium text-[#222222] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">
                    {user.securityIcon || 'verified'}
                  </span>
                  {user.idType}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#FAF9F5]">
                <span className="text-[#434343]">Registered:</span>
                <span className="font-medium text-[#222222]">{user.registeredDate}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#FAF9F5]">
                <span className="text-[#434343]">Last Active:</span>
                <span className="font-medium text-[#222222]">{user.lastActive}</span>
              </div>
              {user.escrowVolume && (
                <div className="flex justify-between py-1">
                  <span className="text-[#434343]">Escrow Settled:</span>
                  <span className="font-bold text-[#E46E2E]">{user.escrowVolume}</span>
                </div>
              )}
            </div>
          </div>

          {/* Dossier Notes / Bio */}
          {user.bio && (
            <div className="border border-[#E5E5E0] rounded-xl p-3.5 sm:p-4 bg-white space-y-2">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#434343]">
                Dossier Notes
              </span>
              <p className="text-xs text-[#434343] leading-relaxed bg-[#FAF9F5] p-3 rounded-lg border border-[#E5E5E0]/60">
                {user.bio}
              </p>
            </div>
          )}
        </div>

        {/* Drawer Action Bar */}
        <div className="p-3.5 sm:p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {isPending && (
            <button
              type="button"
              onClick={() => onApproveKyc(user)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Approve KYC
            </button>
          )}

          {!isAdmin && (
            <button
              type="button"
              onClick={() => onToggleSuspend(user)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                isSuspended
                  ? 'border border-[#434343] hover:bg-white text-[#222222]'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isSuspended ? 'lock_open' : 'block'}
              </span>
              {isSuspended ? 'Unsuspend' : 'Suspend / Ban'}
            </button>
          )}

          {/* 3-dots More Actions Menu */}
          <div className="relative inline-block text-left" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              className="p-2 border border-[#E5E5E0] hover:bg-white text-[#434343] hover:text-[#222222] rounded-lg transition-colors cursor-pointer flex items-center justify-center"
              title="More Options"
              aria-label="More options"
            >
              <span className="material-symbols-outlined text-[18px]">more_vert</span>
            </button>

            {isMoreMenuOpen && (
              <div className="absolute right-0 bottom-full mb-2 w-48 bg-white rounded-xl shadow-xl border border-[#E5E5E0] py-1.5 z-50 text-left text-xs divide-y divide-[#E5E5E0]/60 animate-in fade-in zoom-in-95 duration-150">
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false)
                      onResetPassword(user)
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-[17px] text-[#434343]">
                      lock_reset
                    </span>
                    <span>Reset Password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false)
                      if (navigator.clipboard) {
                        navigator.clipboard.writeText(user.id)
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-[17px] text-[#434343]">
                      content_copy
                    </span>
                    <span>Copy User ID</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false)
                      if (window.nexusNavigate) {
                        window.nexusNavigate(`/admin/users/${user.id}`)
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-[17px] text-[#434343]">
                      open_in_new
                    </span>
                    <span>Open Full Profile</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

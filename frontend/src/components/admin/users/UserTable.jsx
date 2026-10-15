import React, { useState, useRef, useEffect } from 'react'

function UserActionMenu({
  user,
  isNearBottom = false,
  onViewUserDetail,
  onEditUser,
  onResetPassword,
  onToggleSuspend,
  onApproveKyc,
}) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick)
      document.addEventListener('touchstart', handleOutsideClick)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('touchstart', handleOutsideClick)
    }
  }, [isOpen])

  const isSuspended = user.status === 'suspended'
  const isPending = user.status === 'pending'
  const isAdmin = user.role === 'admin'

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="p-1.5 hover:text-[#222222] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer text-[#434343]"
        title="More Actions"
        aria-label="User actions"
      >
        <span className="material-symbols-outlined text-[20px] select-none">
          more_vert
        </span>
      </button>

      {isOpen && (
        <div
          className={`absolute right-0 ${
            isNearBottom ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } w-48 bg-white rounded-xl shadow-xl border border-[#E5E5E0] py-1.5 z-40 text-left text-xs divide-y divide-[#E5E5E0]/60 animate-in fade-in zoom-in-95 duration-150`}
        >
          <div className="py-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                if (window.nexusNavigate) {
                  window.nexusNavigate(`/admin/users/${user.id}`)
                } else {
                  onViewUserDetail(user)
                }
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
            >
              <span className="material-symbols-outlined text-[17px] text-[#434343]">
                open_in_new
              </span>
              <span>Full Profile Page</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                onViewUserDetail(user)
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
            >
              <span className="material-symbols-outlined text-[17px] text-[#434343]">
                visibility
              </span>
              <span>Quick Dossier</span>
            </button>

            {isPending ? (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onApproveKyc(user)
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer text-left font-medium"
              >
                <span className="material-symbols-outlined text-[17px]">
                  check_circle
                </span>
                <span>Approve KYC</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onEditUser(user)
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
              >
                <span className="material-symbols-outlined text-[17px] text-[#434343]">
                  edit
                </span>
                <span>Edit User</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                onResetPassword(user)
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
            >
              <span className="material-symbols-outlined text-[17px] text-[#434343]">
                lock_reset
              </span>
              <span>Reset Password</span>
            </button>
          </div>

          <div className="py-1">
            {isSuspended ? (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onToggleSuspend(user)
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer text-left font-medium"
              >
                <span className="material-symbols-outlined text-[17px]">
                  lock_open
                </span>
                <span>Unsuspend User</span>
              </button>
            ) : isAdmin ? (
              <div className="flex items-center gap-2.5 px-3.5 py-2 text-gray-400 cursor-not-allowed select-none">
                <span className="material-symbols-outlined text-[17px]">lock</span>
                <span>Admin Protected</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onToggleSuspend(user)
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
              >
                <span className="material-symbols-outlined text-[17px]">
                  block
                </span>
                <span>Suspend / Ban</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function UserTable({
  users,
  selectedUserIds,
  onToggleSelectAll,
  onToggleSelectUser,
  onViewUserDetail,
  onEditUser,
  onResetPassword,
  onToggleSuspend,
  onApproveKyc,
}) {
  const allSelected =
    users.length > 0 && selectedUserIds.length === users.length
  const isIndeterminate =
    selectedUserIds.length > 0 && selectedUserIds.length < users.length

  const getRoleBadgeClasses = (role) => {
    switch (role.toLowerCase()) {
      case 'admin':
        return 'bg-purple-50 text-purple-700 border-purple-200'
      case 'seller':
        return 'bg-amber-50 text-amber-700 border-amber-200'
      case 'support':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200'
      case 'buyer':
      default:
        return 'bg-blue-50 text-blue-700 border-blue-200'
    }
  }

  const getProgressBarColor = (user) => {
    if (user.status === 'suspended') return 'bg-rose-500'
    if (user.status === 'pending') return 'bg-amber-500'
    if (user.role === 'admin') return 'bg-purple-600'
    if (user.role === 'seller') return 'bg-amber-600'
    if (user.role === 'support') return 'bg-emerald-600'
    return 'bg-blue-600'
  }

  return (
    <section className="bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
      {/* ------------------------------------------------------------- */}
      {/* MOBILE CARD VIEW (iPhone / Small Screens < 768px)              */}
      {/* ------------------------------------------------------------- */}
      <div className="block md:hidden">
        {/* Mobile Select-All Banner */}
        <div className="bg-[#FAF9F5] px-4 py-2.5 border-b border-[#E5E5E0] flex items-center justify-between text-xs rounded-t-xl">
          <label className="flex items-center gap-2 font-semibold text-[#434343] cursor-pointer">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(input) => {
                if (input) input.indeterminate = isIndeterminate
              }}
              onChange={onToggleSelectAll}
              className="rounded border-[#cfc4c5] text-[#E46E2E] focus:ring-0 cursor-pointer w-4 h-4 accent-[#E46E2E]"
            />
            <span>Select All ({users.length})</span>
          </label>
          <span className="text-[11px] text-[#434343] font-mono">
            {selectedUserIds.length} selected
          </span>
        </div>

        {users.length === 0 ? (
          <div className="py-12 text-center text-[#434343] px-4">
            <span className="material-symbols-outlined text-[36px] text-gray-400">
              person_search
            </span>
            <p className="text-sm font-medium mt-1">No users match your filters.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E5E0]/70">
            {users.map((user, index) => {
              const isSelected = selectedUserIds.includes(user.id)
              const isSuspended = user.status === 'suspended'
              const isNearBottom = index >= users.length - 2 && users.length > 2

              return (
                <div
                  key={user.id}
                  className={`p-4 transition-colors ${
                    isSuspended
                      ? 'bg-rose-50/20'
                      : isSelected
                      ? 'bg-[#FAF9F5]'
                      : 'bg-white'
                  }`}
                >
                  {/* Top: Checkbox, Avatar, Name, ID & Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectUser(user.id)}
                        className="mt-1 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer w-4 h-4 shrink-0"
                      />
                      {user.avatar ? (
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#efeeea] shrink-0 border border-[#E5E5E0]">
                          <img
                            src={user.avatar}
                            alt={user.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${
                            user.initialsBg || 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                        >
                          {user.initials}
                        </div>
                      )}
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            onClick={() => onViewUserDetail(user)}
                            className="text-sm font-bold text-[#222222] hover:text-[#E46E2E] cursor-pointer transition-colors"
                          >
                            {user.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#434343] px-1 py-0.2 bg-[#FAF9F5] border border-[#E5E5E0] rounded">
                            #{user.id}
                          </span>
                        </div>
                        <span className="text-xs text-[#434343] font-mono truncate max-w-[180px]">
                          {user.email}
                        </span>
                      </div>
                    </div>

                    {/* Status Pill & 3-Dots Menu */}
                    <div className="flex items-center gap-1 shrink-0">
                      {user.status === 'active' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                          ACTIVE
                        </span>
                      )}
                      {user.status === 'suspended' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                          SUSPENDED
                        </span>
                      )}
                      {user.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          PENDING
                        </span>
                      )}

                      <UserActionMenu
                        user={user}
                        isNearBottom={isNearBottom}
                        onViewUserDetail={onViewUserDetail}
                        onEditUser={onEditUser}
                        onResetPassword={onResetPassword}
                        onToggleSuspend={onToggleSuspend}
                        onApproveKyc={onApproveKyc}
                      />
                    </div>
                  </div>

                  {/* Middle Meta: Phone, KYC, Role, Score */}
                  <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-[#E5E5E0]/60 text-xs">
                    <div>
                      <span className="text-[10px] font-semibold text-[#434343] uppercase tracking-wider block">
                        Role &amp; Phone
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold border ${getRoleBadgeClasses(
                            user.role
                          )}`}
                        >
                          {user.roleLabel || user.role}
                        </span>
                        <span className="text-xs text-[#222222] font-medium truncate">
                          {user.phone}
                        </span>
                      </div>
                      <div
                        className={`flex items-center gap-1 mt-0.5 text-[10px] truncate ${
                          user.securityColor || 'text-emerald-700'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[13px]">
                          {user.securityIcon || 'verified'}
                        </span>
                        <span className="font-mono truncate">{user.idType}</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#222222]">
                          Score: {user.score}/100
                        </span>
                        {user.rating && (
                          <span className="text-[10px] text-amber-600 font-bold flex items-center">
                            ★ {user.rating}
                          </span>
                        )}
                      </div>
                      <div className="w-full bg-[#E5E5E0] h-1.5 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${getProgressBarColor(user)}`}
                          style={{ width: `${user.score}%` }}
                        ></div>
                      </div>
                      <span className="text-[10px] text-[#434343] block mt-0.5 truncate">
                        {user.tier}
                      </span>
                    </div>
                  </div>

                  {/* Bottom: Timestamps */}
                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-[#E5E5E0]/50 text-xs text-[#434343]">
                    <span className="text-[11px]">
                      Registered: {user.registeredDate}
                    </span>
                    <span className="text-[11px]">
                      {user.isOnline ? (
                        <span className="text-emerald-700 font-semibold">Online Now</span>
                      ) : (
                        user.lastActive
                      )}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* DESKTOP & TABLET TABLE VIEW (iPad / Desktop >= 768px)          */}
      {/* ------------------------------------------------------------- */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1100px]">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0]">
              <th className="py-3.5 pl-4 pr-2 w-10 text-center" scope="col">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isIndeterminate
                  }}
                  onChange={onToggleSelectAll}
                  aria-label="Select all users"
                  className="rounded border-[#cfc4c5] text-[#E46E2E] focus:ring-0 cursor-pointer w-4 h-4 accent-[#E46E2E]"
                />
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                User Profile
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                Phone &amp; Identification
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                Role
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                Trust &amp; Reputation
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                Status
              </th>
              <th
                className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-[#434343]"
                scope="col"
              >
                Registered / Last Active
              </th>
              <th
                className="py-3.5 pl-4 pr-6 text-xs font-semibold uppercase tracking-wider text-[#434343] text-right w-16"
                scope="col"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5E0]/60">
            {users.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-[#434343] bg-white"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      person_search
                    </span>
                    <p className="text-sm font-medium">No users match your filters.</p>
                  </div>
                </td>
              </tr>
            ) : (
              users.map((user, index) => {
                const isSelected = selectedUserIds.includes(user.id)
                const isSuspended = user.status === 'suspended'
                const isPending = user.status === 'pending'
                const isNearBottom = index >= users.length - 2 && users.length > 2

                return (
                  <tr
                    key={user.id}
                    className={`transition-colors group ${
                      isSuspended
                        ? 'bg-rose-50/20 hover:bg-rose-50/40'
                        : isSelected
                        ? 'bg-[#FAF9F5]'
                        : 'hover:bg-[#FAF9F5]/70'
                    }`}
                  >
                    {/* Checkbox Column */}
                    <td className="py-3.5 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectUser(user.id)}
                        aria-label={`Select ${user.name}`}
                        className="rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer w-4 h-4"
                      />
                    </td>

                    {/* User Profile Column */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {user.avatar ? (
                          <div className="relative w-10 h-10 rounded-full overflow-hidden bg-[#efeeea] shrink-0 border border-[#E5E5E0]">
                            <img
                              src={user.avatar}
                              alt={user.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${
                              user.initialsBg || 'bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                          >
                            {user.initials}
                          </div>
                        )}
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span
                              onClick={() => onViewUserDetail(user)}
                              className="text-sm font-semibold text-[#222222] hover:text-[#E46E2E] cursor-pointer transition-colors"
                            >
                              {user.name}
                            </span>
                            <a
                              href={`/admin/users/${user.id}`}
                              onClick={(e) => {
                                e.preventDefault()
                                if (window.nexusNavigate) {
                                  window.nexusNavigate(`/admin/users/${user.id}`)
                                } else {
                                  onViewUserDetail(user)
                                }
                              }}
                              className="text-[10px] font-mono text-[#434343] hover:text-[#000000] hover:border-[#1b1c1a] px-1.5 py-0.2 bg-[#FAF9F5] border border-[#E5E5E0] rounded transition-colors"
                            >
                              #{user.id}
                            </a>
                          </div>
                          <span className="text-xs text-[#434343] font-mono">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Phone & Identification */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-medium text-[#222222]">
                          {user.phone}
                        </span>
                        <div
                          className={`flex items-center gap-1 mt-0.5 text-[11px] ${
                            user.securityColor || 'text-emerald-700'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {user.securityIcon || 'verified'}
                          </span>
                          <span className="font-mono">{user.idType}</span>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getRoleBadgeClasses(
                          user.role
                        )}`}
                      >
                        {user.roleLabel || user.role}
                      </span>
                    </td>

                    {/* Trust & Reputation */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 w-36">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-semibold ${
                              isSuspended ? 'text-rose-700' : 'text-[#222222]'
                            }`}
                          >
                            Score: {user.score}/100
                          </span>
                          {user.rating ? (
                            <span className="text-[10px] text-amber-600 font-semibold flex items-center">
                              <span
                                className="material-symbols-outlined text-[13px] text-amber-500"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                star
                              </span>{' '}
                              {user.rating}
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-semibold ${
                                isSuspended
                                  ? 'text-rose-600'
                                  : user.role === 'admin'
                                  ? 'text-purple-700'
                                  : isPending
                                  ? 'text-amber-600'
                                  : user.role === 'support'
                                  ? 'text-emerald-700'
                                  : 'text-[#434343]'
                              }`}
                            >
                              {user.tierSub || user.tier}
                            </span>
                          )}
                        </div>
                        <div className="w-full bg-[#E5E5E0] h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                              user
                            )}`}
                            style={{ width: `${user.score}%` }}
                          ></div>
                        </div>
                        <span className="text-[10px] text-[#434343] font-medium truncate">
                          {user.tier}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {user.status === 'active' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span
                            className={`w-1.5 h-1.5 rounded-full bg-emerald-600 ${
                              user.pulse ? 'animate-pulse' : ''
                            }`}
                          ></span>
                          ACTIVE
                        </span>
                      )}
                      {user.status === 'suspended' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                          SUSPENDED
                        </span>
                      )}
                      {user.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          PENDING KYC
                        </span>
                      )}
                    </td>

                    {/* Registered / Last Active */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col text-xs text-[#434343]">
                        <span className="text-[#222222] font-medium">
                          {user.registeredDate}
                        </span>
                        {user.isOnline ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            {user.lastActive}
                          </span>
                        ) : (
                          <span className="text-[11px]">{user.lastActive}</span>
                        )}
                      </div>
                    </td>

                    {/* Actions Column: 3-Dots Menu */}
                    <td className="py-3.5 pl-4 pr-6 text-right">
                      <UserActionMenu
                        user={user}
                        isNearBottom={isNearBottom}
                        onViewUserDetail={onViewUserDetail}
                        onEditUser={onEditUser}
                        onResetPassword={onResetPassword}
                        onToggleSuspend={onToggleSuspend}
                        onApproveKyc={onApproveKyc}
                      />
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

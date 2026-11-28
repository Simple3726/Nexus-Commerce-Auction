import { getAuthUser } from '../../../utils/auth'

export function UserRowActions({
  user,
  onViewUserDetail,
  onEditUser,
  onResetPassword,
  onToggleSuspend,
  onApproveKyc,
}) {
  const isSuspended = user.status === 'suspended'
  const isPending = user.status === 'pending'
  const currentUser = getAuthUser()
  const isSelfOrAdmin =
    String(user.role || '').toLowerCase() === 'admin' ||
    (currentUser?.id && String(user.id) === String(currentUser.id)) ||
    (currentUser?.email &&
      user.email &&
      String(user.email).toLowerCase() === String(currentUser.email).toLowerCase())

  return (
    <div className="flex items-center justify-end gap-1">
      {/* View Profile */}
      <button
        type="button"
        onClick={() => {
          if (window.nexusNavigate) {
            window.nexusNavigate(`/admin/users/${user.id}`)
          } else if (onViewUserDetail) {
            onViewUserDetail(user)
          } else if (onEditUser) {
            onEditUser(user)
          }
        }}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-[#574239] hover:text-[#1b1c1a] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0] transition-colors cursor-pointer"
        title="Xem Hồ Sơ"
        aria-label={`Xem hồ sơ của ${user.name}`}
      >
        <span className="material-symbols-outlined text-[18px]">
          visibility
        </span>
      </button>

      {/* Approve KYC (if pending) */}
      {isPending && onApproveKyc && (
        <button
          type="button"
          onClick={() => onApproveKyc(user)}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
          title="Duyệt KYC"
          aria-label={`Duyệt KYC cho ${user.name}`}
        >
          <span className="material-symbols-outlined text-[18px]">
            check_circle
          </span>
        </button>
      )}

      {/* Reset Password */}
      {onResetPassword && (
        <button
          type="button"
          onClick={() => onResetPassword(user)}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#574239] hover:text-[#1b1c1a] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0] transition-colors cursor-pointer"
          title="Đặt Lại Mật Khẩu"
          aria-label={`Đặt lại mật khẩu cho ${user.name}`}
        >
          <span className="material-symbols-outlined text-[18px]">
            lock_reset
          </span>
        </button>
      )}

      {/* Suspend / Unsuspend (disabled/hidden for own Admin account) */}
      {onToggleSuspend && !isSelfOrAdmin && (
        isSuspended ? (
          <button
            type="button"
            onClick={() => onToggleSuspend(user)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
            title="Mở Khóa Tài Khoản"
            aria-label={`Mở khóa tài khoản ${user.name}`}
          >
            <span className="material-symbols-outlined text-[18px]">
              lock_open
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggleSuspend(user)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#574239] hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
            title="Khóa Tài Khoản"
            aria-label={`Khóa tài khoản ${user.name}`}
          >
            <span className="material-symbols-outlined text-[18px]">
              block
            </span>
          </button>
        )
      )}
    </div>
  )
}

export const UserActionMenu = UserRowActions


export default function UserTable({
  users,
  isLoading = false,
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
    <section
      className="bg-white border border-[#E5E5E0] rounded-2xl shadow-xs font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* ------------------------------------------------------------- */}
      {/* MOBILE CARD VIEW (iPhone / Small Screens < 768px)              */}
      {/* ------------------------------------------------------------- */}
      <div className="block md:hidden">
        {/* Mobile Select-All Banner */}
        <div className="bg-[#FAF9F5] px-4 py-2.5 border-b border-[#E5E5E0] flex items-center justify-between text-xs rounded-t-2xl">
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
            <span>Chọn Tất Cả ({users.length})</span>
          </label>
          <span className="text-[11px] text-[#434343] tabular-nums">
            Đã chọn {selectedUserIds.length}
          </span>
        </div>

        {isLoading && users.length === 0 ? (
          <div className="py-12 text-center text-[#434343] px-4">
            <div className="w-9 h-9 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] mx-auto mb-2">
              <span className="material-symbols-outlined text-[20px] animate-spin">sync</span>
            </div>
            <p className="text-sm font-semibold text-[#1b1c1a]">Đang tải danh sách người dùng...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-[#434343] px-4">
            <span className="material-symbols-outlined text-[36px] text-gray-400">
              person_search
            </span>
            <p className="text-sm font-medium mt-1">Không tìm thấy người dùng phù hợp với bộ lọc.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E5E0]/70">
            {users.map((user) => {
              const isSelected = selectedUserIds.includes(user.id)
              const isSuspended = user.status === 'suspended'
              const shortId = String(user.id || '').slice(0, 8)
              const scoreValue = user.score ?? 0

              return (
                <div
                  key={user.id}
                  className={`p-4 transition-colors ${isSuspended
                    ? 'bg-rose-50/20'
                    : isSelected
                      ? 'bg-[#FAF9F5]'
                      : 'bg-white'
                    }`}
                >
                  {/* Top: Checkbox, Avatar, Name, ID & Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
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
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${user.initialsBg || 'bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                        >
                          {user.initials}
                        </div>
                      )}
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            onClick={() => onViewUserDetail(user)}
                            className="text-sm font-semibold text-[#1b1c1a] hover:text-[#E46E2E] cursor-pointer transition-colors truncate"
                          >
                            {user.name}
                          </span>
                          <span
                            title={user.id}
                            className="text-[10px] tabular-nums text-[#525252] px-1.5 py-0.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded whitespace-nowrap"
                          >
                            #{shortId}
                          </span>
                        </div>
                        <span className="text-xs text-[#525252] truncate max-w-[200px]">
                          {user.email}
                        </span>
                      </div>
                    </div>

                    {/* Status Pill & Action Icons */}
                    <div className="flex items-center gap-1 shrink-0">
                      {user.status === 'active' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                          {user.statusLabel || 'Đang hoạt động'}
                        </span>
                      )}
                      {user.status === 'suspended' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                          {user.statusLabel || 'Đã khóa'}
                        </span>
                      )}
                      {user.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          {user.statusLabel || 'Chờ duyệt KYC'}
                        </span>
                      )}

                      <UserRowActions
                        user={user}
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
                      <span className="text-[10px] font-semibold text-[#525252] uppercase tracking-wider block">
                        Vai trò &amp; SĐT
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${getRoleBadgeClasses(
                            user.role
                          )}`}
                        >
                          {user.roleLabel || user.role}
                        </span>
                        <span className="text-xs text-[#222222] font-medium tabular-nums truncate">
                          {user.phone || 'Chưa cập nhật'}
                        </span>
                      </div>
                      <div
                        className={`flex items-center gap-1 mt-0.5 text-[11px] truncate ${user.securityColor || 'text-[#757575]'
                          }`}
                      >
                        <span className="material-symbols-outlined text-[13px]">
                          {user.securityIcon || 'badge'}
                        </span>
                        <span className="tabular-nums truncate">{user.idType}</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#222222] tabular-nums">
                          {user.score !== null && user.score !== undefined
                            ? `Uy tín: ${user.score}/100`
                            : 'Chưa có điểm'}
                        </span>
                        {user.rating !== null && user.rating !== undefined && (
                          <span className="text-[10px] text-amber-600 font-semibold flex items-center tabular-nums">
                            ★ {user.rating}
                          </span>
                        )}
                      </div>
                      <div className="w-full bg-[#E5E5E0] h-1.5 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${getProgressBarColor(user)}`}
                          style={{ width: `${scoreValue}%` }}
                        ></div>
                      </div>
                      <span className="text-[10px] text-[#525252] block mt-0.5 truncate">
                        {user.totalTx > 0 ? `${user.totalTx} giao dịch` : user.tier}
                      </span>
                    </div>
                  </div>

                  {/* Bottom: Timestamps */}
                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-[#E5E5E0]/50 text-xs text-[#525252]">
                    <span className="text-[11px] tabular-nums">
                      Đăng ký: {user.registeredDate}
                    </span>
                    <span className="text-[11px]">
                      {user.isOnline ? (
                        <span className="text-emerald-700 font-semibold">Đang trực tuyến</span>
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
      <div className="hidden md:block w-full overflow-x-auto rounded-t-2xl">
        <table
          aria-label="Bảng danh sách người dùng hệ thống"
          className="w-full text-left border-collapse min-w-[920px]"
        >
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold text-[#434343] uppercase tracking-wider">
              <th className="py-3.5 pl-4 pr-2 w-10 text-center" scope="col">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isIndeterminate
                  }}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả người dùng"
                  className="rounded border-[#cfc4c5] text-[#E46E2E] focus:ring-0 cursor-pointer w-4 h-4 accent-[#E46E2E]"
                />
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                Hồ Sơ Người Dùng
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                SĐT &amp; Định Danh
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                Vai Trò
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                Độ Tin Cậy &amp; Uy Tín
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                Trạng Thái
              </th>
              <th className="py-3.5 px-3 whitespace-nowrap" scope="col">
                Ngày Đăng Ký
              </th>
              <th
                className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap sticky right-0 z-10 bg-[#FAF9F5] border-l border-[#E5E5E0]/70"
                scope="col"
              >
                Thao Tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5E0]/60 text-[13px] leading-5">
            {isLoading && users.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-[#434343] bg-white"
                >
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin">
                        sync
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      Đang tải danh sách người dùng...
                    </p>
                    <p className="text-xs text-[#737373]">
                      Hệ thống đang đồng bộ hồ sơ người dùng, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-[#434343] bg-white"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      person_search
                    </span>
                    <p className="text-sm font-medium text-[#222222]">
                      Không tìm thấy người dùng phù hợp với bộ lọc.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              users.map((user) => {
                const isSelected = selectedUserIds.includes(user.id)
                const isSuspended = user.status === 'suspended'
                const shortId = String(user.id || '').slice(0, 8)
                const scoreValue = user.score ?? 0

                return (
                  <tr
                    key={user.id}
                    className={`transition-colors group ${isSuspended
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
                        aria-label={`Chọn ${user.name}`}
                        className="rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer w-4 h-4"
                      />
                    </td>

                    {/* User Profile Column */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        {user.avatar ? (
                          <div className="relative w-10 h-10 rounded-full overflow-hidden bg-[#efeeea] shrink-0 border border-[#E5E5E0]">
                            <img
                              src={user.avatar}
                              alt={user.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${user.initialsBg || 'bg-gray-100 text-gray-700 border-gray-200'
                              }`}
                          >
                            {user.initials}
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              onClick={() => onViewUserDetail(user)}
                              title={user.name}
                              className="text-sm font-semibold text-[#1b1c1a] hover:text-[#E46E2E] cursor-pointer transition-colors whitespace-nowrap truncate max-w-[180px]"
                            >
                              {user.name}
                            </span>
                            <a
                              href={`/admin/users/${user.id}`}
                              title={user.id}
                              onClick={(e) => {
                                e.preventDefault()
                                if (window.nexusNavigate) {
                                  window.nexusNavigate(`/admin/users/${user.id}`)
                                } else {
                                  onViewUserDetail(user)
                                }
                              }}
                              className="text-[11px] tabular-nums text-[#525252] hover:text-[#1b1c1a] hover:border-[#1b1c1a] px-1.5 py-0.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded transition-colors whitespace-nowrap shrink-0"
                            >
                              #{shortId}
                            </a>
                          </div>
                          <span className="text-xs text-[#525252] truncate max-w-[230px] mt-0.5">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Phone & Identification */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className={`text-xs font-medium tabular-nums ${user.phone ? 'text-[#1b1c1a]' : 'text-[#757575] italic'}`}>
                          {user.phone || 'Chưa cập nhật'}
                        </span>
                        <div
                          className={`flex items-center gap-1 mt-0.5 text-[11px] ${user.securityColor || 'text-[#757575]'
                            }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {user.securityIcon || 'badge'}
                          </span>
                          <span className="tabular-nums">{user.idType}</span>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${getRoleBadgeClasses(
                          user.role
                        )}`}
                      >
                        {user.roleLabel || user.role}
                      </span>
                    </td>

                    {/* Trust & Reputation */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 w-36">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-semibold tabular-nums ${isSuspended ? 'text-rose-700' : 'text-[#1b1c1a]'
                              }`}
                          >
                            {user.score !== null && user.score !== undefined
                              ? `Uy tín: ${user.score}/100`
                              : 'Chưa có điểm'}
                          </span>
                          {user.rating !== null && user.rating !== undefined && (
                            <span className="text-[11px] text-amber-600 font-semibold flex items-center tabular-nums">
                              <span
                                className="material-symbols-outlined text-[13px] text-amber-500"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                star
                              </span>{' '}
                              {user.rating}
                            </span>
                          )}
                        </div>
                        <div className="w-full bg-[#E5E5E0] h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                              user
                            )}`}
                            style={{ width: `${scoreValue}%` }}
                          ></div>
                        </div>
                        <span className="text-[11px] text-[#525252] font-medium truncate">
                          {user.totalTx > 0 ? `${user.totalTx} giao dịch` : user.tier}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {user.status === 'active' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                          <span
                            className={`w-1.5 h-1.5 rounded-full bg-emerald-600 ${user.pulse ? 'animate-pulse' : ''
                              }`}
                          ></span>
                          {user.statusLabel || 'Đang hoạt động'}
                        </span>
                      )}
                      {user.status === 'suspended' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                          {user.statusLabel || 'Đã khóa'}
                        </span>
                      )}
                      {user.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                          {user.statusLabel || 'Chờ duyệt KYC'}
                        </span>
                      )}
                    </td>

                    {/* Registered / Last Active */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col text-xs text-[#525252]">
                        <span className="text-[#1b1c1a] font-medium tabular-nums">
                          {user.registeredDate}
                        </span>
                        {user.isOnline ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Đang trực tuyến
                          </span>
                        ) : user.lastActive ? (
                          <span className="text-[11px]">{user.lastActive}</span>
                        ) : null}
                      </div>
                    </td>

                    {/* Actions Column: Sticky right so always accessible at 100% zoom */}
                    <td
                      className={`py-3.5 pl-3 pr-4 text-right whitespace-nowrap sticky right-0 z-10 border-l border-[#E5E5E0]/60 ${
                        isSuspended
                          ? 'bg-[#fffafa] group-hover:bg-[#fdf2f4]'
                          : isSelected
                          ? 'bg-[#FAF9F5]'
                          : 'bg-white group-hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <UserRowActions
                        user={user}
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

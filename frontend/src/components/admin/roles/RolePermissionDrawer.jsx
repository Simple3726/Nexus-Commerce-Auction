import { SYSTEM_PERMISSION_MODULES } from '../../../constants/adminRoles'

const ROLE_BADGE_LABELS = {
  'SYSTEM CORE': 'Cốt lõi hệ thống',
  COMMERCIAL: 'Thương mại',
  STANDARD: 'Tiêu chuẩn',
  CUSTOM: 'Tùy chỉnh',
}

export default function RolePermissionDrawer({
  isOpen,
  onClose,
  role,
  onEditRole,
}) {
  if (!isOpen || !role) return null

  const getBadgeClasses = (color) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-50 text-purple-700 border-purple-200'
      case 'blue':
        return 'bg-blue-50 text-blue-700 border-blue-200'
      case 'emerald':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200'
      case 'amber':
        return 'bg-amber-50 text-amber-700 border-amber-200'
      case 'teal':
        return 'bg-teal-50 text-teal-700 border-teal-200'
      case 'orange':
      default:
        return 'bg-orange-50 text-[#E46E2E] border-orange-200'
    }
  }

  const rolePermissions = role.permissions || []

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end font-['Nimbus_Sans',sans-serif]"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết quyền của vai trò ${role.name}`}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-[#E5E2DA] animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-6 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#222222] text-white flex items-center justify-center shadow-xs shrink-0">
              <span className="material-symbols-outlined text-[22px]">
                {role.icon || 'admin_panel_settings'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                  {role.name}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeClasses(
                    role.badgeColor
                  )}`}
                >
                  {ROLE_BADGE_LABELS[role.badgeType] || role.badgeType}
                </span>
                {role.isSystem && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                    Cốt Lõi Hệ Thống
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-[#737373]">{role.code}</p>
              <p className="text-xs text-[#737373] mt-1">{role.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn chi tiết"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#222222] hover:bg-[#F4F1EA] transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Drawer Body: Permissions Breakdown */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Summary Banner */}
          <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">
                Tổng Đặc Quyền Được Gán
              </span>
              <span className="text-lg font-black text-[#222222]">
                {role.privilegeCount} / {role.totalPrivileges || 84} Đặc Quyền
              </span>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider block">
                Người Dùng Đang Gán
              </span>
              <span className="text-sm font-bold text-[#222222]">
                {role.assignedUsersCount == null
                  ? '—'
                  : `${role.assignedUsersCount.toLocaleString('vi-VN')} tài khoản`}
              </span>
            </div>
          </div>

          {/* Description */}
          {role.description && (
            <div>
              <h4 className="text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Mô Tả &amp; Phạm Vi Hoạt Động
              </h4>
              <p className="text-xs text-[#737373] leading-relaxed bg-[#FAF9F5] p-3 rounded-xl border border-[#E5E2DA]">
                {role.description}
              </p>
            </div>
          )}

          {/* Module-by-Module Permission Inspection */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold text-[#222222] uppercase tracking-wider">
              Danh Sách Đặc Quyền Theo Phân Hệ
            </h4>

            {SYSTEM_PERMISSION_MODULES.map((module) => {
              const assignedInModule = module.permissions.filter((p) =>
                rolePermissions.includes(p.code)
              )

              return (
                <div
                  key={module.id}
                  className="rounded-xl border border-[#E5E2DA] bg-white overflow-hidden shadow-2xs"
                >
                  <div className="px-4 py-3 bg-[#FAF9F5] border-b border-[#E5E2DA] flex items-center justify-between">
                    <div>
                      <span className="font-bold text-xs text-[#222222]">{module.name}</span>
                      <p className="text-[10px] text-[#737373]">{module.description}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        assignedInModule.length > 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-gray-100 text-gray-500 border border-gray-200'
                      }`}
                    >
                      {assignedInModule.length} / {module.permissions.length} gán
                    </span>
                  </div>

                  <div className="p-3 divide-y divide-gray-100">
                    {module.permissions.map((perm) => {
                      const isGranted = rolePermissions.includes(perm.code)
                      return (
                        <div
                          key={perm.id}
                          className="py-2.5 flex items-start justify-between gap-3 first:pt-1 last:pb-1"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`material-symbols-outlined text-[16px] ${
                                  isGranted ? 'text-emerald-600' : 'text-gray-300'
                                }`}
                              >
                                {isGranted ? 'check_circle' : 'radio_button_unchecked'}
                              </span>
                              <span
                                className={`font-semibold text-xs ${
                                  isGranted ? 'text-[#222222]' : 'text-gray-400'
                                }`}
                              >
                                {perm.label}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[#737373] pl-6 block">
                              {perm.code}
                            </span>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider shrink-0 ${
                              isGranted
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-gray-100 text-gray-400'
                            }`}
                          >
                            {isGranted ? 'CHO PHÉP' : 'TỪ CHỐI'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-[#E5E2DA] bg-white hover:bg-[#F4F1EA] text-[#737373] hover:text-[#222222] text-xs font-bold transition-colors cursor-pointer"
          >
            Đóng Lại
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              onEditRole(role)
            }}
            className="h-9 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#CE5E20] text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">edit_square</span>
            <span>Chỉnh Sửa Quyền Hạn</span>
          </button>
        </div>
      </div>
    </div>
  )
}

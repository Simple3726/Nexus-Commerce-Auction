import { SYSTEM_PERMISSION_MODULES } from '../../../data/mockAdminRoles'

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
        return 'bg-[#FDF3EC] text-[#E46E2E] border-[#F5D6C3]'
    }
  }

  const rolePermissions = role.permissions || []

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-charcoal/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-xl bg-surface-card h-full shadow-2xl flex flex-col border-l border-border-subtle animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-6 border-b border-border-subtle bg-surface-warm flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-charcoal text-white flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-[24px]">
                {role.icon || 'admin_panel_settings'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold font-display text-charcoal">{role.name}</h2>
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border ${getBadgeClasses(
                    role.badgeColor
                  )}`}
                >
                  {role.badgeType}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-mono text-xs text-muted-text px-2 py-0.5 rounded bg-surface-tinted border border-border-subtle">
                  {role.code}
                </span>
                <span className="text-xs text-muted-text">•</span>
                <span className="text-xs text-muted-text font-medium">{role.subtitle}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text hover:text-charcoal hover:bg-surface-tinted transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-surface-warm border border-border-subtle">
              <span className="text-[11px] font-medium text-muted-text uppercase tracking-wider block">
                Privileges Granted
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold font-display text-charcoal">
                  {role.privilegeCount}
                </span>
                <span className="text-xs text-muted-text">/ {role.totalPrivileges || 13} privileges</span>
              </div>
              {role.isWildcard && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded mt-1">
                  <span className="material-symbols-outlined text-[13px]">lock_open</span>
                  Wildcard Root Active
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-surface-warm border border-border-subtle">
              <span className="text-[11px] font-medium text-muted-text uppercase tracking-wider block">
                Bound Principals
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold font-display text-charcoal">
                  {(role.assignedUsersCount || 0).toLocaleString()}
                </span>
                <span className="text-xs text-muted-text">{role.assignedUsersUnit || 'users'}</span>
              </div>
              <span className="text-[11px] text-muted-text block mt-1 truncate">
                {role.securityNote}
              </span>
            </div>
          </div>

          {/* Description Card */}
          <div className="p-4 rounded-xl bg-surface-tinted/50 border border-border-subtle text-xs text-muted-text leading-relaxed">
            <strong className="text-charcoal font-semibold block mb-1">
              Authority Description & Scope
            </strong>
            {role.description}
          </div>

          {/* Detailed Module Permission Matrix */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                RBAC Module Privilege Matrix
              </h3>
              <span className="text-[11px] font-mono text-muted-text">
                Protocol: SEC-RBAC-01
              </span>
            </div>

            <div className="space-y-4">
              {SYSTEM_PERMISSION_MODULES.map((module) => {
                const grantedInModule = module.permissions.filter(
                  (p) => role.isWildcard || rolePermissions.includes(p.code)
                )

                return (
                  <div
                    key={module.id}
                    className="p-4 rounded-xl bg-surface-card border border-border-subtle shadow-xs"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-charcoal">{module.name}</span>
                        <span className="text-xs font-medium text-muted-text">
                          ({grantedInModule.length} of {module.permissions.length} active)
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          grantedInModule.length > 0
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                            : 'bg-surface-tinted text-muted-text border border-border-subtle'
                        }`}
                      >
                        {grantedInModule.length === module.permissions.length
                          ? 'Fully Permitted'
                          : grantedInModule.length > 0
                          ? 'Partial Access'
                          : 'Restricted'}
                      </span>
                    </div>

                    <p className="text-xs text-muted-text mb-3">{module.description}</p>

                    <div className="divide-y divide-border-subtle/50 text-xs">
                      {module.permissions.map((perm) => {
                        const isGranted =
                          role.isWildcard || rolePermissions.includes(perm.code)
                        return (
                          <div
                            key={perm.id}
                            className={`py-2.5 flex items-start justify-between gap-3 ${
                              isGranted ? 'opacity-100' : 'opacity-40'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                                  isGranted ? 'text-emerald-600' : 'text-muted-text'
                                }`}
                              >
                                {isGranted ? 'check_circle' : 'cancel'}
                              </span>
                              <div>
                                <span className="font-semibold text-charcoal block">
                                  {perm.label}
                                </span>
                                <span className="text-[11px] text-muted-text block">
                                  {perm.description}
                                </span>
                              </div>
                            </div>

                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-tinted border border-border-subtle text-muted-text shrink-0">
                              {perm.code}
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
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-border-subtle bg-surface-warm flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-border-subtle bg-surface-card hover:bg-surface-tinted text-charcoal text-xs font-semibold transition-colors cursor-pointer"
          >
            Close Matrix Inspector
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              onEditRole(role)
            }}
            className="h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">edit_square</span>
            <span>Edit Role Privileges</span>
          </button>
        </div>
      </div>
    </div>
  )
}

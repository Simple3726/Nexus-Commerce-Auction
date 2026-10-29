export default function RoleTable({
  roles = [],
  selectedRoleIds = [],
  onToggleSelectRole,
  onToggleSelectAll,
  onViewMatrix,
  onEditRole,
  onDeleteRole,
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  rowsPerPage = 10,
  onRowsPerPageChange,
  isLoading = false,
}) {
  const allSelectableRoles = roles.filter((r) => r.canDelete)
  const isAllSelected =
    allSelectableRoles.length > 0 &&
    allSelectableRoles.every((r) => selectedRoleIds.includes(r.id))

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

  const getIconContainerClasses = (color) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'blue':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'emerald':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200'
      case 'amber':
        return 'bg-amber-100 text-amber-700 border-amber-200'
      case 'teal':
        return 'bg-teal-100 text-teal-700 border-teal-200'
      case 'orange':
      default:
        return 'bg-orange-100 text-orange-700 border-orange-200'
    }
  }

  const getDotClasses = (color) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-500'
      case 'blue':
        return 'bg-blue-500'
      case 'emerald':
        return 'bg-emerald-500'
      case 'amber':
        return 'bg-amber-500'
      case 'teal':
        return 'bg-teal-500'
      case 'orange':
      default:
        return 'bg-[#E46E2E]'
    }
  }

  return (
    <div className="rounded-xl bg-surface-card border border-border-subtle shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-tinted/60 border-b border-border-subtle text-[12px] font-semibold text-muted-text uppercase tracking-wider">
              <th scope="col" className="py-3.5 px-6 w-12 text-center">
                <input
                  type="checkbox"
                  disabled={isLoading}
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all roles"
                  className="rounded border-border-subtle text-brand focus:ring-brand focus:ring-offset-0 cursor-pointer disabled:opacity-40"
                />
              </th>
              <th scope="col" className="py-3.5 px-4 font-semibold">Role Name</th>
              <th scope="col" className="py-3.5 px-4 font-semibold">Role Code</th>
              <th scope="col" className="py-3.5 px-6 font-semibold">Role Description</th>
              <th scope="col" className="py-3.5 px-4 font-semibold">Privileges Assigned</th>
              <th scope="col" className="py-3.5 px-4 font-semibold">Assigned Users</th>
              <th scope="col" className="py-3.5 px-6 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-sm">
            {isLoading ? (
              [...Array(rowsPerPage > 5 ? 5 : rowsPerPage)].map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-4 px-6 text-center">
                    <div className="w-4 h-4 bg-surface-tinted rounded mx-auto" />
                  </td>
                  <td className="py-4 px-4 min-w-[220px]">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-surface-tinted shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 bg-surface-tinted rounded w-28" />
                        <div className="h-3 bg-surface-tinted rounded w-36" />
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-6 bg-surface-tinted rounded w-20" />
                  </td>
                  <td className="py-4 px-6 max-w-xs">
                    <div className="h-3.5 bg-surface-tinted rounded w-full mb-1" />
                    <div className="h-3 bg-surface-tinted rounded w-2/3" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-3.5 bg-surface-tinted rounded w-16 mb-1" />
                    <div className="h-1.5 bg-surface-tinted rounded w-24" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-4 bg-surface-tinted rounded w-20" />
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <div className="w-7 h-7 bg-surface-tinted rounded" />
                      <div className="w-7 h-7 bg-surface-tinted rounded" />
                    </div>
                  </td>
                </tr>
              ))
            ) : roles.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-muted-text">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-muted-text/50">
                      search_off
                    </span>
                    <p className="font-medium text-charcoal">No roles found matching your criteria</p>
                    <p className="text-xs text-muted-text">Try adjusting your search query or filter settings</p>
                  </div>
                </td>
              </tr>
            ) : (
              roles.map((role) => {
                const isSelected = selectedRoleIds.includes(role.id)
                return (
                  <tr
                    key={role.id}
                    className={`hover:bg-surface-warm/75 transition-colors group ${
                      isSelected ? 'bg-brand/5' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-4 px-6 text-center">
                      <input
                        type="checkbox"
                        disabled={!role.canDelete}
                        checked={isSelected}
                        onChange={() => onToggleSelectRole(role.id)}
                        aria-label={`Select ${role.name}`}
                        className={`rounded border-border-subtle text-brand focus:ring-brand focus:ring-offset-0 ${
                          !role.canDelete ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      />
                    </td>

                    {/* Role Name & Type */}
                    <td className="py-4 px-4 min-w-[220px]">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${getIconContainerClasses(
                            role.badgeColor
                          )}`}
                        >
                          <span className="material-symbols-outlined text-[20px]">
                            {role.icon || 'admin_panel_settings'}
                          </span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-charcoal">{role.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${getBadgeClasses(
                                role.badgeColor
                              )}`}
                            >
                              {role.badgeType}
                            </span>
                          </div>
                          <span className="text-xs text-muted-text line-clamp-1">
                            {role.subtitle}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Role Code */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-tinted border border-border-subtle text-xs font-mono font-medium text-charcoal">
                        <span className={`w-1.5 h-1.5 rounded-full ${getDotClasses(role.badgeColor)}`}></span>
                        {role.code}
                      </span>
                    </td>

                    {/* Role Description */}
                    <td className="py-4 px-6 text-muted-text text-xs leading-relaxed max-w-md">
                      {role.description}
                    </td>

                    {/* Privileges Assigned */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {role.isWildcard ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                            {role.privilegeCount} of {role.totalPrivileges} privileges (All)
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-tinted text-charcoal border border-border-subtle">
                            {role.privilegeCount} privileges assigned
                          </span>
                        )}
                      </div>

                      {role.isWildcard && (
                        <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-muted-text">
                          <span className="material-symbols-outlined text-[14px] text-emerald-600">
                            lock_open
                          </span>
                          <span>{role.privilegeSnippet}</span>
                        </div>
                      )}

                      {!role.isWildcard && role.permissionPills && (
                        <div className="flex flex-wrap gap-1 mt-1.5 max-w-xs">
                          {role.permissionPills.map((pill) => (
                            <span
                              key={pill}
                              className="text-[10px] font-mono px-1.5 py-0.5 bg-surface-tinted rounded text-muted-text border border-border-subtle/50"
                            >
                              {pill}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Assigned Users */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-charcoal">
                          {role.assignedUsersCount.toLocaleString()}
                        </span>
                        <span className="text-xs text-muted-text">{role.assignedUsersUnit}</span>
                      </div>
                      <span
                        className={`text-[11px] block mt-0.5 ${
                          role.securityNote.includes('Verified')
                            ? 'text-emerald-600 font-medium'
                            : 'text-muted-text'
                        }`}
                      >
                        {role.securityNote}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewMatrix(role)}
                          title="View Permission Matrix"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text hover:text-charcoal hover:bg-surface-tinted border border-transparent hover:border-border-subtle transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            visibility
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditRole(role)}
                          title="Edit Role & Privileges"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text hover:text-charcoal hover:bg-surface-tinted border border-transparent hover:border-border-subtle transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            edit_square
                          </span>
                        </button>

                        {role.canDelete ? (
                          <button
                            type="button"
                            onClick={() => onDeleteRole(role)}
                            title="Delete Role"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-all cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              delete
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="System Core Role Cannot be Deleted"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text/30 cursor-not-allowed"
                          >
                            <span className="material-symbols-outlined text-[18px]">lock</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Pagination & Table Footer Section */}
      <div className="px-6 py-4 bg-surface-card border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Showing entries info & Rows per page */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-text">
          <span>
            Showing <strong className="text-charcoal font-semibold">{roles.length > 0 ? 1 : 0} to {roles.length}</strong> of{' '}
            <strong className="text-charcoal font-semibold">{roles.length}</strong> roles
          </span>
          <span className="hidden sm:inline text-border-subtle">•</span>
          <span className="hidden sm:inline">
            Selected:{' '}
            <strong className="text-charcoal font-semibold">
              {selectedRoleIds.length} {selectedRoleIds.length === 1 ? 'role' : 'roles'}
            </strong>
          </span>
          <span className="hidden sm:inline text-border-subtle">•</span>
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-7 px-2 text-xs rounded border border-border-subtle bg-surface-card text-charcoal font-medium focus:ring-1 focus:ring-brand focus:border-brand cursor-pointer"
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
            </select>
          </div>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Previous page"
            className="px-3 h-8 rounded-lg border border-border-subtle text-xs font-medium text-muted-text hover:text-charcoal hover:bg-surface-tinted disabled:text-muted-text/40 disabled:bg-surface-card disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            <span className="hidden sm:inline">Previous</span>
          </button>

          {Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`w-8 h-8 rounded-lg font-semibold text-xs flex items-center justify-center transition-all cursor-pointer ${
                currentPage === page
                  ? 'bg-brand text-white shadow-sm'
                  : 'border border-border-subtle hover:bg-surface-tinted text-charcoal font-medium'
              }`}
            >
              {page}
            </button>
          ))}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Next page"
            className="px-3 h-8 rounded-lg border border-border-subtle hover:bg-surface-tinted text-xs font-medium text-charcoal disabled:text-muted-text/40 disabled:bg-surface-card disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </button>
        </div>
      </div>
    </div>
  )
}

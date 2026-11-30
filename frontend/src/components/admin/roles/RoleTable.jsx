import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Select } from '../../ui/select'

const ROLE_BADGE_LABELS = {
  'SYSTEM CORE': 'Cốt lõi hệ thống',
  COMMERCIAL: 'Thương mại',
  STANDARD: 'Tiêu chuẩn',
  CUSTOM: 'Tùy chỉnh',
}

const PERMISSION_PILL_LABELS = {
  READ_ONLY: 'Chỉ xem',
}

const ROLE_ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
]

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
        return 'bg-orange-50 text-[#E46E2E] border-orange-200'
    }
  }

  const getIconContainerClasses = (color) => {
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
    <div className="rounded-2xl bg-white border border-[#E5E2DA] shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-[#F4F1EA]/60 border-b border-[#E5E2DA] text-xs font-bold text-[#737373] uppercase tracking-wider">
              <th scope="col" className="py-3.5 px-4 w-12 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả vai trò"
                  className="rounded border-[#E5E2DA] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                />
              </th>
              <th scope="col" className="py-3.5 px-4 min-w-[260px] whitespace-nowrap">
                Vai Trò &amp; Phân Cấp
              </th>
              <th scope="col" className="py-3.5 px-4 whitespace-nowrap">
                Mã Định Danh
              </th>
              <th scope="col" className="py-3.5 px-4 min-w-[260px]">
                Mô Tả Vai Trò
              </th>
              <th scope="col" className="py-3.5 px-4 whitespace-nowrap">
                Số Quyền Hạn
              </th>
              <th scope="col" className="py-3.5 px-4 whitespace-nowrap">
                Người Dùng Gán
              </th>
              <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">
                Thao Tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E2DA]">
            {isLoading ? (
              [...Array(rowsPerPage > 5 ? 5 : rowsPerPage)].map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-3.5 px-4 text-center">
                    <div className="w-4 h-4 bg-[#E5E2DA] rounded mx-auto" />
                  </td>
                  <td className="py-3.5 px-4 min-w-[200px]">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#E5E2DA] shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-3.5 bg-[#E5E2DA] rounded w-28" />
                        <div className="h-3 bg-[#E5E2DA] rounded w-36" />
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-6 bg-[#E5E2DA] rounded w-24" />
                  </td>
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="h-3.5 bg-[#E5E2DA] rounded w-full mb-1" />
                    <div className="h-3 bg-[#E5E2DA] rounded w-2/3" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 bg-[#E5E2DA] rounded w-16 mb-1" />
                    <div className="h-1.5 bg-[#E5E2DA] rounded w-24" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 bg-[#E5E2DA] rounded w-20" />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <div className="w-7 h-7 bg-[#E5E2DA] rounded" />
                      <div className="w-7 h-7 bg-[#E5E2DA] rounded" />
                    </div>
                  </td>
                </tr>
              ))
            ) : roles.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#737373]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-300">
                      search_off
                    </span>
                    <p className="font-semibold text-sm text-[#222222]">Không tìm thấy vai trò nào phù hợp</p>
                    <p className="text-xs text-[#737373]">Hãy thử điều chỉnh từ khóa tìm kiếm hoặc bộ lọc phân loại</p>
                  </div>
                </td>
              </tr>
            ) : (
              roles.map((role) => {
                const isSelected = selectedRoleIds.includes(role.id)
                return (
                  <tr
                    key={role.id}
                    className={`hover:bg-[#FAF9F5] transition-colors group ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        disabled={!role.canDelete}
                        checked={isSelected}
                        onChange={() => onToggleSelectRole(role.id)}
                        aria-label={`Chọn vai trò ${role.name}`}
                        className={`rounded border-[#E5E2DA] text-[#E46E2E] focus:ring-[#E46E2E] ${
                          !role.canDelete ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      />
                    </td>

                    {/* Role Name & Type */}
                    <td className="py-4 px-4 min-w-[260px]">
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
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-[#222222]">{role.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeClasses(
                                role.badgeColor
                              )}`}
                            >
                              {ROLE_BADGE_LABELS[role.badgeType] || role.badgeType}
                            </span>
                          </div>
                          <p className="text-xs text-[#737373] mt-0.5 line-clamp-1">
                            {role.subtitle}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Role Code */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FAF9F5] border border-[#E5E2DA] text-xs font-mono font-bold text-[#222222]">
                        <span className={`w-1.5 h-1.5 rounded-full ${getDotClasses(role.badgeColor)}`}></span>
                        {role.code}
                      </span>
                    </td>

                    {/* Role Description */}
                    <td className="py-4 px-4 text-[#525252] text-sm leading-relaxed max-w-sm">
                      <p className="line-clamp-2" title={role.description}>
                        {role.description}
                      </p>
                    </td>

                    {/* Privileges Assigned */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {role.isWildcard ? (
                          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs">
                            {role.privilegeCount}/{role.totalPrivileges} Toàn Quyền (*)
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">
                            {role.privilegeCount} đặc quyền
                          </Badge>
                        )}
                      </div>

                      {role.isWildcard && (
                        <div className="flex items-center gap-1 mt-1.5 text-xs text-[#737373]">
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
                              className="text-[11px] font-medium px-2 py-0.5 bg-[#FAF9F5] rounded text-[#525252] border border-[#E5E2DA]"
                            >
                              {PERMISSION_PILL_LABELS[pill] || pill}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Assigned Users */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-[#222222]">
                          {typeof role.assignedUsersCount === 'number'
                            ? role.assignedUsersCount.toLocaleString('vi-VN')
                            : '—'}
                        </span>
                        {typeof role.assignedUsersCount === 'number' && (
                          <span className="text-xs text-[#737373]">
                            {role.assignedUsersUnit}
                          </span>
                        )}
                      </div>
                      {role.securityNote && (
                        <span
                          className={`text-[10px] block mt-0.5 ${
                            role.securityNote.includes('Verified') ||
                            role.securityNote.includes('Core')
                              ? 'text-emerald-600 font-semibold'
                              : 'text-[#737373]'
                          }`}
                        >
                          {role.securityNote}
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => onViewMatrix(role)}
                          title="Xem Ma Trận Quyền Hạn"
                          className="px-2.5 py-1 text-xs text-[#5A5A5A] hover:text-[#222222] bg-white border-[#E5E2DA] hover:bg-[#F4F1EA]"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            visibility
                          </span>
                          <span>Ma trận</span>
                        </Button>

                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => onEditRole(role)}
                          title="Chỉnh Sửa Vai Trò"
                          className="px-2.5 py-1 text-xs text-[#5A5A5A] hover:text-[#222222] bg-white border-[#E5E2DA] hover:bg-[#F4F1EA]"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            edit_square
                          </span>
                        </Button>

                        {role.canDelete ? (
                          <Button
                            variant="destructive"
                            size="xs"
                            onClick={() => onDeleteRole(role)}
                            title="Xóa Vai Trò"
                            className="px-2 py-1 text-xs"
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              delete
                            </span>
                          </Button>
                        ) : (
                          <span
                            title="Vai trò hệ thống bảo vệ không thể xóa"
                            className="px-2 py-1 text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-lg cursor-not-allowed flex items-center"
                          >
                            <span className="material-symbols-outlined text-[15px]">lock</span>
                          </span>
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
      <div className="p-4 bg-[#FAF9F5] border-t border-[#E5E2DA] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#737373]">
        {/* Showing entries info & Rows per page */}
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Hiển thị <strong className="text-[#222222] font-semibold">{roles.length > 0 ? 1 : 0} đến {roles.length}</strong> trong tổng số{' '}
            <strong className="text-[#222222] font-semibold">{roles.length}</strong> vai trò
          </span>
          <span className="hidden sm:inline text-gray-300">•</span>
          <span className="hidden sm:inline">
            Đã chọn:{' '}
            <strong className="text-[#222222] font-semibold">
              {selectedRoleIds.length} vai trò
            </strong>
          </span>
          <span className="hidden sm:inline text-gray-300">•</span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="role-rows-per-page">Dòng/trang:</label>
            <div className="w-20">
              <Select
                id="role-rows-per-page"
                ariaLabel="Số dòng mỗi trang"
                size="sm"
                searchable={false}
                contentClassName="top-auto bottom-full mb-1.5 mt-0"
                value={String(rowsPerPage)}
                onValueChange={(val) => onRowsPerPageChange(Number(val))}
                options={ROLE_ROWS_PER_PAGE_OPTIONS}
              />
            </div>
          </div>
        </div>

        {/* Pagination Controls */}
        <nav aria-label="Phân trang danh sách vai trò" className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Trang trước"
            className="h-7 px-2.5 gap-1"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">chevron_left</span>
            <span className="hidden sm:inline">Trước</span>
          </Button>

          {Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1).map((page) => (
            <Button
              key={page}
              variant={currentPage === page ? 'brand' : 'outline'}
              size="xs"
              onClick={() => onPageChange(page)}
              aria-label={`Trang ${page}`}
              aria-current={currentPage === page ? 'page' : undefined}
              className="w-7 h-7 p-0"
            >
              {page}
            </Button>
          ))}

          <Button
            variant="outline"
            size="xs"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Trang tiếp"
            className="h-7 px-2.5 gap-1"
          >
            <span className="hidden sm:inline">Tiếp</span>
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">chevron_right</span>
          </Button>
        </nav>
      </div>
    </div>
  )
}

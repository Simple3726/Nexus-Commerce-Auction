import { useState } from 'react'
import { SYSTEM_PERMISSION_MODULES } from '../../../constants/adminRoles'
import { Select } from '../../ui/select'

const CREATE_ROLE_SCOPE_OPTIONS = [
  { value: 'admin', label: 'Quản Trị Hệ Thống' },
  { value: 'commercial', label: 'Thương Mại & Mua Bán' },
  { value: 'operations', label: 'Vận Hành & Trọng Tài' },
]

const CREATE_ROLE_COLOR_OPTIONS = [
  { value: 'purple', label: 'Tím (Cốt lõi / Admin)' },
  { value: 'blue', label: 'Xanh Dương (Thương mại)' },
  { value: 'emerald', label: 'Xanh Lá (Khách hàng)' },
  { value: 'amber', label: 'Hổ Phách (Vận hành)' },
  { value: 'teal', label: 'Xanh Mòng Két (Tuân thủ)' },
  { value: 'orange', label: 'Cam (Thương hiệu Nexus)' },
]

export default function CreateRoleModal({
  isOpen,
  onClose,
  onSave,
  roleToEdit = null,
  isSubmitting = false,
}) {
  const isEditing = !!roleToEdit

  // Form state initialized directly from props or defaults
  const [formData, setFormData] = useState(() => ({
    name: roleToEdit?.name || '',
    code: roleToEdit?.code || 'ROLE_',
    scope: roleToEdit?.scope || 'commercial',
    badgeType: roleToEdit?.badgeType || 'CUSTOM',
    badgeColor: roleToEdit?.badgeColor || 'orange',
    subtitle: roleToEdit?.subtitle || '',
    description: roleToEdit?.description || '',
    permissions: roleToEdit?.permissions ? [...roleToEdit.permissions] : [],
  }))

  const [formErrors, setFormErrors] = useState({})

  if (!isOpen) return null

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: null }))
    }
  }

  const handleTogglePermission = (permCode) => {
    setFormData((prev) => {
      const exists = prev.permissions.includes(permCode)
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== permCode)
          : [...prev.permissions, permCode],
      }
    })
  }

  const handleToggleModuleAll = (module) => {
    const modulePermCodes = module.permissions.map((p) => p.code)
    const allModuleSelected = modulePermCodes.every((code) =>
      formData.permissions.includes(code)
    )

    setFormData((prev) => {
      if (allModuleSelected) {
        return {
          ...prev,
          permissions: prev.permissions.filter((code) => !modulePermCodes.includes(code)),
        }
      } else {
        const set = new Set([...prev.permissions, ...modulePermCodes])
        return {
          ...prev,
          permissions: Array.from(set),
        }
      }
    })
  }

  const handleSubmit = (e) => {
    e.preventDefault()

    const errors = {}
    if (!formData.name.trim()) {
      errors.name = 'Tên vai trò không được để trống'
    }
    if (!formData.code.trim() || formData.code === 'ROLE_') {
      errors.code = 'Mã vai trò không được để trống (VD: ROLE_DISPUTE_ARBITER)'
    } else if (!/^ROLE_[A-Z0-9_]+$/.test(formData.code)) {
      errors.code = 'Mã vai trò phải bắt đầu bằng ROLE_ và viết hoa có dấu gạch dưới'
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors)
      return
    }

    const savedPayload = {
      ...roleToEdit,
      id: roleToEdit?.id || `role-custom-${Date.now()}`,
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      scope: formData.scope,
      badgeType: formData.badgeType.toUpperCase(),
      badgeColor: formData.badgeColor,
      subtitle: formData.subtitle.trim() || 'Vai trò phân quyền tùy chỉnh hệ thống',
      description: formData.description.trim() || 'Vai trò tùy chỉnh được cấu hình qua cổng RBAC Admin.',
      privilegeCount: formData.permissions.length,
      totalPrivileges: 84,
      isWildcard: formData.permissions.includes('gov:root'),
      privilegeSnippet: formData.permissions.includes('gov:root')
        ? 'Toàn quyền gốc (*)'
        : null,
      permissionPills: formData.permissions.slice(0, 3),
      assignedUsersCount: roleToEdit?.assignedUsersCount ?? null,
      assignedUsersUnit: roleToEdit?.assignedUsersUnit || 'người dùng',
      securityNote: roleToEdit?.securityNote || 'Cấu hình qua cổng RBAC',
      isSystem: roleToEdit?.isSystem ?? false,
      canDelete: roleToEdit?.canDelete ?? true,
      icon: roleToEdit?.icon || 'admin_panel_settings',
      permissions: formData.permissions,
    }

    onSave(savedPayload)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-['Nimbus_Sans',sans-serif]"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Chỉnh Sửa Vai Trò & Đặc Quyền' : 'Tạo Vai Trò Phân Quyền Mới'}
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#E46E2E] flex items-center justify-center border border-orange-200">
              <span className="material-symbols-outlined text-[20px]">
                {isEditing ? 'edit_square' : 'add_moderator'}
              </span>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                {isEditing ? 'Chỉnh Sửa Vai Trò & Đặc Quyền' : 'Tạo Vai Trò Phân Quyền Mới'}
              </h2>
              <p className="text-xs text-[#737373]">
                {isEditing
                  ? `Điều chỉnh cấp bậc và phạm vi quyền cho ${roleToEdit.name}`
                  : 'Định nghĩa vai trò bảo mật và gán danh sách đặc quyền'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#222222] hover:bg-[#F4F1EA] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* Row 1: Name and Code */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Tên Vai Trò <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="VD: Trọng Tài Tranh Chấp Escrow"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className={`w-full h-9 px-3 rounded-xl bg-white border text-xs text-[#222222] placeholder:text-[#737373] focus:outline-none focus:border-[#E46E2E] transition-all ${
                  formErrors.name ? 'border-red-500' : 'border-[#E5E2DA]'
                }`}
              />
              {formErrors.name && (
                <p className="text-[11px] text-red-500 mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Mã Định Danh Vai Trò <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="VD: ROLE_DISPUTE_ARBITER"
                value={formData.code}
                onChange={(e) => handleInputChange('code', e.target.value.toUpperCase())}
                className={`w-full h-9 px-3 rounded-xl bg-white border font-mono text-xs text-[#222222] placeholder:text-[#737373] focus:outline-none focus:border-[#E46E2E] transition-all ${
                  formErrors.code ? 'border-red-500' : 'border-[#E5E2DA]'
                }`}
              />
              {formErrors.code && (
                <p className="text-[11px] text-red-500 mt-1">{formErrors.code}</p>
              )}
            </div>
          </div>

          {/* Row 2: Scope, Badge Label & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="create-role-scope" className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Phạm Vi Truy Cập
              </label>
              <Select
                id="create-role-scope"
                ariaLabel="Phạm Vi Truy Cập"
                size="sm"
                searchable={false}
                value={formData.scope}
                onValueChange={(val) => handleInputChange('scope', val)}
                options={CREATE_ROLE_SCOPE_OPTIONS}
              />
            </div>

            <div>
              <label htmlFor="create-role-badge" className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Nhãn Phân Cấp
              </label>
              <input
                id="create-role-badge"
                type="text"
                placeholder="VD: VAN_HANH"
                value={formData.badgeType}
                onChange={(e) => handleInputChange('badgeType', e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E] transition-all"
              />
            </div>

            <div>
              <label htmlFor="create-role-color" className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
                Màu Sắc Đại Diện
              </label>
              <Select
                id="create-role-color"
                ariaLabel="Màu Sắc Đại Diện"
                size="sm"
                searchable={false}
                value={formData.badgeColor}
                onValueChange={(val) => handleInputChange('badgeColor', val)}
                options={CREATE_ROLE_COLOR_OPTIONS}
              />
            </div>
          </div>

          {/* Row 3: Subtitle */}
          <div>
            <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
              Tiêu Đề Ngắn
            </label>
            <input
              type="text"
              placeholder="VD: Xử lý khiếu nại, đóng băng thanh toán, phán quyết trọng tài"
              value={formData.subtitle}
              onChange={(e) => handleInputChange('subtitle', e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E] transition-all"
            />
          </div>

          {/* Row 4: Description */}
          <div>
            <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-1.5">
              Mô Tả Chi Tiết Vai Trò
            </label>
            <textarea
              rows={3}
              placeholder="Mô tả các phạm vi bảo mật và tác vụ được phép thực hiện bởi vai trò này..."
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              className="w-full p-3 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E] transition-all"
            />
          </div>

          {/* Module-wise Permissions Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider">
                Gán Đặc Quyền Theo Phân Hệ ({formData.permissions.length} đã chọn)
              </label>
              <span className="text-[11px] text-[#737373]">
                Chuẩn an ninh SOC-2 • Đặc quyền tối thiểu
              </span>
            </div>

            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {SYSTEM_PERMISSION_MODULES.map((module) => {
                const moduleCodes = module.permissions.map((p) => p.code)
                const allSelected = moduleCodes.every((c) =>
                  formData.permissions.includes(c)
                )

                return (
                  <div
                    key={module.id}
                    className="p-3.5 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[#E5E2DA] mb-2">
                      <div>
                        <span className="font-bold text-xs text-[#222222]">{module.name}</span>
                        <p className="text-[11px] text-[#737373]">{module.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAll(module)}
                        className="text-xs font-bold text-[#E46E2E] hover:underline cursor-pointer shrink-0 ml-3"
                      >
                        {allSelected ? 'Bỏ chọn tất cả' : 'Chọn toàn bộ'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {module.permissions.map((perm) => {
                        const isChecked = formData.permissions.includes(perm.code)
                        return (
                          <label
                            key={perm.id}
                            className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-orange-50/50 border-orange-300 text-[#222222]'
                                : 'bg-white border-[#E5E2DA] text-[#737373] hover:bg-[#FAF9F5]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleTogglePermission(perm.code)}
                              className="rounded border-[#E5E2DA] text-[#E46E2E] focus:ring-[#E46E2E] mt-0.5 cursor-pointer"
                            />
                            <div>
                              <span className="font-semibold block text-[#222222]">
                                {perm.label}
                              </span>
                              <span className="font-mono text-[10px] text-[#737373] block">
                                {perm.code}
                              </span>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-[#E5E2DA] flex items-center justify-end gap-2.5 bg-[#FAF9F5]">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-[#E5E2DA] bg-white hover:bg-[#F4F1EA] text-[#737373] hover:text-[#222222] text-xs font-bold transition-colors cursor-pointer"
            >
              Hủy Bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-5 rounded-xl bg-[#E46E2E] hover:bg-[#CE5E20] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isSubmitting ? 'sync' : isEditing ? 'save' : 'add'}
              </span>
              <span>
                {isSubmitting
                  ? 'Đang lưu...'
                  : isEditing
                    ? 'Lưu Thay Đổi'
                    : 'Tạo Vai Trò Mới'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { SYSTEM_PERMISSION_MODULES } from '../../../data/mockAdminRoles'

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
      errors.name = 'Role Name is required'
    }
    if (!formData.code.trim() || formData.code === 'ROLE_') {
      errors.code = 'Role Code is required (e.g. ROLE_CUSTOM_ARBITER)'
    } else if (!/^ROLE_[A-Z0-9_]+$/.test(formData.code)) {
      errors.code = 'Role Code must start with ROLE_ and contain uppercase letters & underscores'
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
      subtitle: formData.subtitle.trim() || 'Custom tenant access privilege role',
      description: formData.description.trim() || 'Custom access role configured via RBAC portal.',
      privilegeCount: formData.permissions.length,
      totalPrivileges: 84,
      isWildcard: formData.permissions.includes('gov:root'),
      privilegeSnippet: formData.permissions.includes('gov:root')
        ? 'Wildcard root authority (`*`)'
        : null,
      permissionPills: formData.permissions.slice(0, 3),
      assignedUsersCount: roleToEdit?.assignedUsersCount ?? 0,
      assignedUsersUnit: roleToEdit?.assignedUsersUnit || 'assigned users',
      securityNote: roleToEdit?.securityNote || 'Configured via RBAC Portal',
      isSystem: roleToEdit?.isSystem ?? false,
      canDelete: roleToEdit?.canDelete ?? true,
      icon: roleToEdit?.icon || 'admin_panel_settings',
      permissions: formData.permissions,
    }

    onSave(savedPayload)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-surface-card rounded-2xl border border-border-subtle shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-border-subtle flex items-center justify-between bg-surface-warm/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center border border-brand-border">
              <span className="material-symbols-outlined text-[22px]">
                {isEditing ? 'edit_square' : 'add_moderator'}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold font-display text-charcoal">
                {isEditing ? 'Edit System Role & Privileges' : 'Create Custom System Role'}
              </h2>
              <p className="text-xs text-muted-text">
                {isEditing
                  ? `Modifying privilege tier and scopes for ${roleToEdit.name}`
                  : 'Define a new RBAC authority tier and privilege assignments'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-text hover:text-charcoal hover:bg-surface-tinted transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Row 1: Name and Code */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
                Role Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Escrow Dispute Arbiter"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                className={`w-full h-10 px-3.5 rounded-lg bg-surface-warm border text-sm text-charcoal placeholder:text-muted-text/60 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all ${
                  formErrors.name ? 'border-red-500' : 'border-border-subtle'
                }`}
              />
              {formErrors.name && (
                <p className="text-xs text-red-500 mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
                Role Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. ROLE_DISPUTE_ARBITER"
                value={formData.code}
                onChange={(e) => handleInputChange('code', e.target.value.toUpperCase())}
                className={`w-full h-10 px-3.5 rounded-lg bg-surface-warm border font-mono text-sm text-charcoal placeholder:text-muted-text/60 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all ${
                  formErrors.code ? 'border-red-500' : 'border-border-subtle'
                }`}
              />
              {formErrors.code && (
                <p className="text-xs text-red-500 mt-1">{formErrors.code}</p>
              )}
            </div>
          </div>

          {/* Row 2: Scope, Badge Label & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
                Access Scope
              </label>
              <select
                value={formData.scope}
                onChange={(e) => handleInputChange('scope', e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal font-medium focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand cursor-pointer"
              >
                <option value="admin">System Administration</option>
                <option value="commercial">Commercial & Trading</option>
                <option value="operations">Support & Disputes</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
                Badge Category Label
              </label>
              <input
                type="text"
                placeholder="e.g. OPERATIONS"
                value={formData.badgeType}
                onChange={(e) => handleInputChange('badgeType', e.target.value)}
                className="w-full h-10 px-3.5 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
              >
              </input>
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
                Theme Accent Color
              </label>
              <select
                value={formData.badgeColor}
                onChange={(e) => handleInputChange('badgeColor', e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal font-medium focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand cursor-pointer"
              >
                <option value="purple">Purple (Core)</option>
                <option value="blue">Blue (Commercial)</option>
                <option value="emerald">Emerald (Client)</option>
                <option value="amber">Amber (Operations)</option>
                <option value="teal">Teal (Compliance)</option>
                <option value="orange">Orange (Service/Brand)</option>
              </select>
            </div>
          </div>

          {/* Row 3: Subtitle */}
          <div>
            <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
              Short Role Headline
            </label>
            <input
              type="text"
              placeholder="e.g. Escrow claims, payout freezes, arbitration rulings"
              value={formData.subtitle}
              onChange={(e) => handleInputChange('subtitle', e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
            />
          </div>

          {/* Row 4: Description */}
          <div>
            <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider mb-1.5">
              Comprehensive Role Description
            </label>
            <textarea
              rows={3}
              placeholder="Provide a detailed explanation of security scopes and operations governed by this role..."
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              className="w-full p-3 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
            />
          </div>

          {/* Module-wise Permissions Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-charcoal uppercase tracking-wider">
                Module Privilege Assignments ({formData.permissions.length} selected)
              </label>
              <span className="text-xs text-muted-text">
                SOC-2 Least-Privilege Standard Enforced
              </span>
            </div>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {SYSTEM_PERMISSION_MODULES.map((module) => {
                const moduleCodes = module.permissions.map((p) => p.code)
                const allSelected = moduleCodes.every((c) =>
                  formData.permissions.includes(c)
                )

                return (
                  <div
                    key={module.id}
                    className="p-3.5 rounded-xl bg-surface-warm border border-border-subtle"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-border-subtle/60 mb-2">
                      <div>
                        <span className="font-bold text-xs text-charcoal">{module.name}</span>
                        <p className="text-[11px] text-muted-text">{module.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAll(module)}
                        className="text-xs font-medium text-brand hover:underline cursor-pointer shrink-0 ml-3"
                      >
                        {allSelected ? 'Deselect Module' : 'Select All'}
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
                                ? 'bg-brand/5 border-brand/30 text-charcoal'
                                : 'bg-surface-card border-border-subtle/80 text-muted-text hover:bg-surface-tinted'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleTogglePermission(perm.code)}
                              className="rounded border-border-subtle text-brand focus:ring-brand mt-0.5 cursor-pointer"
                            />
                            <div>
                              <span className="font-semibold block text-charcoal">
                                {perm.label}
                              </span>
                              <span className="font-mono text-[10px] text-muted-text block">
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
          <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-border-subtle bg-surface-card hover:bg-surface-tinted text-muted-text hover:text-charcoal text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSubmitting ? 'sync' : isEditing ? 'save' : 'add'}
              </span>
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Role Changes'
                    : 'Create System Role'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

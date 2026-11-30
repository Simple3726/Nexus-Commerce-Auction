import { formatVND } from './currency'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ACTION_LABELS = {
  WALLET_ESCROW_CREDIT_SELLER: 'Cộng tiền ký quỹ người bán',
  WALLET_ESCROW_HOLD_BUYER: 'Tạm giữ tiền ký quỹ người mua',
  WALLET_ESCROW_RELEASE_BUYER: 'Giải phóng tiền ký quỹ người mua',
  WALLET_ESCROW_REFUND_BUYER: 'Hoàn tiền ký quỹ người mua',
  WALLET_ESCROW_CREDIT: 'Cộng tiền vào ví ký quỹ',
  WALLET_ESCROW_DEBIT: 'Trừ tiền từ ví ký quỹ',
  WALLET_ESCROW_HOLD: 'Tạm giữ số dư ký quỹ',
  WALLET_ESCROW_RELEASE: 'Giải ngân số dư ký quỹ',
  WALLET_ESCROW_SYNC: 'Đồng bộ sổ cái ví ký quỹ',
  WALLET_ESCROW_LEDGER_SYNC: 'Đồng bộ sổ cái ví ký quỹ',
  ESCROW_RELEASE: 'Giải ngân ký quỹ',
  ADMIN_USER_CREATED: 'Tạo tài khoản người dùng',
  ADMIN_USER_UPDATED: 'Cập nhật tài khoản người dùng',
  ADMIN_USER_SOFT_DELETED: 'Xóa mềm tài khoản người dùng',
  ADMIN_USER_BAN: 'Khóa tài khoản người dùng',
  USER_STATUS_CHANGED: 'Thay đổi trạng thái tài khoản',
  ADMIN_PERMISSION_GRANTED: 'Cấp quyền quản trị viên',
  ADMIN_PERMISSION_REVOKED: 'Thu hồi quyền quản trị viên',
  ADMIN_PERMISSION_BOOTSTRAPPED: 'Khởi tạo phân quyền hệ thống',
  ADMIN_SECURITY_POLICY_INITIALIZED: 'Khởi tạo chính sách bảo mật',
  STORE_KYC_COMPLIANCE_VERIFIED: 'Xác minh hồ sơ KYC gian hàng',
  SUPPORT_TICKET_CREATED: 'Tạo phiếu hỗ trợ mới',
  SUPPORT_TICKET_STATUS_CHANGED: 'Cập nhật trạng thái phiếu hỗ trợ',
  SUPPORT_TICKET_ASSIGNED: 'Phân công xử lý phiếu hỗ trợ',
  ADMIN_MANUAL_AUDIT: 'Ghi nhận kiểm toán thủ công',
}

const CATEGORY_META = {
  auth: { label: 'Tài khoản & Quyền', variant: 'secondary' },
  rbac: { label: 'Phân quyền quản trị', variant: 'secondary' },
  financial: { label: 'Tài chính & Ký quỹ', variant: 'warm' },
  payment: { label: 'Tài chính & Ký quỹ', variant: 'warm' },
  compliance: { label: 'Hỗ trợ & Tuân thủ', variant: 'outline' },
  order: { label: 'Đơn hàng', variant: 'secondary' },
  auction: { label: 'Đấu giá', variant: 'warm' },
}

const SERVICE_LABELS = {
  'user-service': 'Quản lý người dùng & Ví',
  'commerce-service': 'Đơn hàng & Giao dịch',
  'auction-service': 'Sàn đấu giá',
  'catalog-service': 'Danh mục & Sản phẩm',
  'fulfillment-service': 'Vận chuyển & Kho vận',
  'nexus-core': 'Hệ thống lõi',
}

const ROLE_META = {
  ADMIN: { label: 'Quản trị viên', className: 'bg-[#1b1c1a] text-white' },
  SUPERUSER: { label: 'Quản trị viên', className: 'bg-[#1b1c1a] text-white' },
  SELLER: { label: 'Người bán', className: 'bg-amber-50 text-amber-900 border border-amber-200' },
  MERCHANT: { label: 'Người bán', className: 'bg-amber-50 text-amber-900 border border-amber-200' },
  BUYER: { label: 'Người mua', className: 'bg-sky-50 text-sky-900 border border-sky-200' },
  COLLECTOR: { label: 'Người mua', className: 'bg-sky-50 text-sky-900 border border-sky-200' },
  SYSTEM: { label: 'Hệ thống', className: 'bg-[#efeeea] text-[#434343] border border-[#e3e2df]' },
  'SYSTEM DAEMON': { label: 'Hệ thống', className: 'bg-[#efeeea] text-[#434343] border border-[#e3e2df]' },
}

const OPERATION_LABELS = {
  CREDIT_SELLER: 'Cộng tiền ví người bán',
  HOLD_BUYER: 'Tạm giữ tiền ví người mua',
  RELEASE_BUYER: 'Giải phóng tiền tạm giữ',
  REFUND_BUYER: 'Hoàn tiền cho người mua',
  CREDIT: 'Cộng số dư',
  DEBIT: 'Trừ số dư',
  HOLD: 'Tạm giữ số dư',
  RELEASE: 'Giải ngân số dư',
}

const STATUS_LABELS = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  SUSPENDED: 'Tạm khóa',
  BANNED: 'Đã khóa',
  DELETED: 'Đã xóa mềm',
  OPEN: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
  GRANTED: 'Đã cấp quyền',
  REVOKED: 'Đã thu hồi',
  APPROVED: 'Đã phê duyệt',
}

const PRIORITY_LABELS = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  NORMAL: 'Bình thường',
  HIGH: 'Cao',
  URGENT: 'Khẩn cấp',
}

export function isUuidString(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

export function isValidSha256Hash(hash) {
  if (typeof hash !== 'string') return false
  const cleaned = hash.trim().replace(/^0x/i, '')
  return /^[a-f0-9]{64}$/i.test(cleaned)
}

export function getAuditActionLabel(action) {
  if (!action) return 'Hoạt động hệ thống'
  const key = String(action).trim().toUpperCase()
  if (ACTION_LABELS[key]) return ACTION_LABELS[key]
  if (key.startsWith('WALLET_ESCROW_')) {
    return 'Giao dịch ví ký quỹ'
  }
  return key
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function getAuditCategoryMeta(category) {
  const key = String(category || 'auth').trim().toLowerCase()
  return CATEGORY_META[key] || { label: 'Hệ thống', variant: 'secondary' }
}

export function getAuditServiceLabel(service) {
  if (!service) return 'Hệ thống'
  const key = String(service).trim().toLowerCase()
  return SERVICE_LABELS[key] || service
}

export function getAuditRoleMeta(role) {
  const key = String(role || 'SYSTEM').trim().toUpperCase()
  return ROLE_META[key] || { label: role || 'Hệ thống', className: 'bg-[#efeeea] text-[#434343]' }
}

export function localizeAuditLocation(location) {
  if (!location) return 'Việt Nam'
  const trimmed = String(location).trim()
  const lower = trimmed.toLowerCase()
  if (lower === 'ho chi minh city, vn' || lower === 'hcmc') return 'TP. Hồ Chí Minh, VN'
  if (lower === 'hanoi, vn' || lower === 'ha noi, vn') return 'Hà Nội, VN'
  if (lower === 'singapore (ap-southeast-1)') return 'Singapore'
  return trimmed
}

export function resolveAuditActorName(actor) {
  const rawName = String(actor?.name || '').trim()
  const roleKey = String(actor?.role || '').trim().toUpperCase()

  if (!rawName || isUuidString(rawName)) {
    if (roleKey === 'SELLER') return 'Chủ ví Người bán'
    if (roleKey === 'BUYER') return 'Chủ ví Người mua'
    if (roleKey === 'SYSTEM') return 'Hệ thống tự động'
    return 'Quản trị viên hệ thống'
  }

  const lower = rawName.toLowerCase()
  if (lower === 'system administrator' || lower === 'system admin') return 'Quản trị viên hệ thống'
  if (lower === 'seller wallet owner') return 'Chủ ví Người bán'
  if (lower === 'buyer wallet owner') return 'Chủ ví Người mua'
  if (lower === 'flyway v15 migration') return 'Khởi tạo hệ thống'
  return rawName
}

export function formatAuditTimestamp(timestamp) {
  if (!timestamp) {
    return { dateTime: '—', relative: '' }
  }
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) {
    return { dateTime: String(timestamp), relative: '' }
  }

  const pad = (n) => String(n).padStart(2, '0')
  const day = pad(date.getDate())
  const month = pad(date.getMonth() + 1)
  const year = date.getFullYear()
  const hours = pad(date.getHours())
  const minutes = pad(date.getMinutes())
  const seconds = pad(date.getSeconds())
  const dateTime = `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`

  const diffMs = Date.now() - date.getTime()
  let relative
  if (diffMs < 0) {
    relative = 'Vừa ghi nhận'
  } else {
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHours = Math.floor(diffMin / 60)
    const diffDays = Math.floor(diffHours / 24)
    if (diffSec < 60) relative = 'Vừa xong'
    else if (diffMin < 60) relative = `${diffMin} phút trước`
    else if (diffHours < 24) relative = `${diffHours} giờ trước`
    else if (diffDays === 1) relative = 'Hôm qua'
    else if (diffDays < 30) relative = `${diffDays} ngày trước`
    else relative = `${day}/${month}/${year}`
  }

  return { dateTime, relative }
}

function translateStatusOrValue(key, value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'

  const str = String(value)
  if (key === 'amount' || key === 'balanceBefore' || key === 'balanceAfter') {
    const num = Number(value)
    if (!Number.isNaN(num)) return formatVND(num)
  }
  if (key === 'operation') {
    return OPERATION_LABELS[str.toUpperCase()] || str
  }
  if (key === 'status' || key === 'newStatus' || key === 'event' || key === 'verificationResult') {
    return STATUS_LABELS[str.toUpperCase()] || str
  }
  if (key === 'priority') {
    return PRIORITY_LABELS[str.toUpperCase()] || str
  }
  if (key === 'role') {
    return getAuditRoleMeta(str).label
  }
  if (key === 'occurredAt') {
    return formatAuditTimestamp(str).dateTime
  }
  return str
}

export function summarizeAuditPayload(log) {
  const payload = log?.payload && typeof log.payload === 'object' ? log.payload : {}
  const parts = []

  if (payload.targetName) {
    parts.push(`Đối tượng: ${payload.targetName}`)
  } else if (payload.email) {
    parts.push(`Email: ${payload.email}`)
  } else if (payload.ticketNumber) {
    parts.push(`Phiếu: ${payload.ticketNumber}`)
  }

  if (payload.amount !== undefined && payload.amount !== null) {
    const num = Number(payload.amount)
    if (!Number.isNaN(num)) {
      parts.push(`Số tiền: ${formatVND(num)}`)
    }
  }

  if (payload.referenceId && !isUuidString(String(payload.referenceId))) {
    parts.push(`Tham chiếu: ${payload.referenceId}`)
  } else if (payload.orderId) {
    parts.push(`Đơn hàng: ${payload.orderId}`)
  }

  if (payload.permissionCode) {
    parts.push(`Quyền: ${payload.permissionCode}`)
  }

  if (payload.newStatus || payload.status) {
    const st = payload.newStatus || payload.status
    parts.push(`Trạng thái: ${STATUS_LABELS[String(st).toUpperCase()] || st}`)
  }

  if (payload.reason) {
    parts.push(`Lý do: ${payload.reason}`)
  }

  if (payload.assignedTo) {
    parts.push(`Giao cho: ${payload.assignedTo}`)
  }

  if (parts.length === 0 && log?.targetId && !isUuidString(String(log.targetId))) {
    parts.push(`Mã đối tượng: ${log.targetId}`)
  }

  return parts.slice(0, 2).join(' • ')
}

const PAYLOAD_FIELD_LABELS = {
  targetName: 'Tên đối tượng',
  email: 'Email tài khoản',
  role: 'Vai trò',
  status: 'Trạng thái',
  newStatus: 'Trạng thái mới',
  operation: 'Nghiệp vụ',
  amount: 'Số tiền',
  balanceBefore: 'Số dư trước',
  balanceAfter: 'Số dư sau',
  referenceType: 'Loại tham chiếu',
  referenceId: 'Mã tham chiếu',
  orderId: 'Mã đơn hàng',
  ticketNumber: 'Mã phiếu hỗ trợ',
  subject: 'Tiêu đề phiếu',
  priority: 'Mức độ ưu tiên',
  assignedTo: 'Người phụ trách',
  permissionCode: 'Mã quyền',
  event: 'Trạng thái xử lý',
  reason: 'Lý do thực hiện',
  deletedByName: 'Người xóa',
  kycTier: 'Cấp độ KYC',
  verificationResult: 'Kết quả xác minh',
  currency: 'Đơn vị tiền tệ',
  reconciliation: 'Đối soát',
  occurredAt: 'Thời điểm thực hiện',
}

export function getAuditPayloadFields(log) {
  const payload = log?.payload && typeof log.payload === 'object' ? log.payload : {}
  const fields = []
  const hiddenInternalKeys = new Set(['actorId', 'targetUserId', 'userId', 'walletId', 'permissionId', 'deletedBy'])

  for (const [key, val] of Object.entries(payload)) {
    if (val === null || val === undefined || val === '') continue
    if (hiddenInternalKeys.has(key) && isUuidString(String(val))) continue
    const label = PAYLOAD_FIELD_LABELS[key] || key
    fields.push({
      key,
      label,
      value: translateStatusOrValue(key, val),
    })
  }
  return fields
}

import { request } from './client'

/**
 * Normalizes an audit log item into standard frontend UI representation.
 * Handles mapping from backend AuditLogResponse DTO.
 */
export function normalizeAdminAuditLog(item, index = 0) {
  if (!item) return null

  const hashFull =
    item.hashFull ||
    item.sha256 ||
    item.hash ||
    ''

  return {
    id: String(item.id || `AUD-${index + 1}`),
    timestamp: item.timestamp || item.createdAt || new Date().toISOString(),
    relativeTime: item.relativeTime || 'Đã ghi sổ bất biến',
    action: item.action || 'SYSTEM_AUDIT',
    service: item.service || 'nexus-core',
    category: item.category || 'auth',
    actor: {
      id: item.actor?.id || item.actorId || 'SYS-000',
      name: item.actor?.name || item.actorName || 'Hệ thống',
      role: item.actor?.role || item.actorRole || 'Quản trị viên',
      type: item.actor?.type || item.actorRole || 'Quản trị viên',
    },
    ip: item.ip || item.ipAddress || '127.0.0.1',
    location: item.location || 'Việt Nam',
    targetType: item.targetType || 'SYSTEM',
    targetId: item.targetId || null,
    hashFull,
    hashShort: item.hashShort || (hashFull.length > 14 ? `${hashFull.slice(0, 10)}...${hashFull.slice(-4)}` : hashFull),
    payload: item.payload !== undefined ? item.payload : item,
  }
}

/**
 * Normalizes an event log item into standard frontend UI representation.
 * Handles mapping from backend EventLogResponse DTO.
 */
export function normalizeAdminEventLog(item, index = 0) {
  if (!item) return null

  const rawSeverity = (item.severity || 'INFO').toUpperCase()
  const validSeverities = ['INFO', 'WARN', 'CRITICAL', 'SUCCESS', 'AUDIT']
  const severity = validSeverities.includes(rawSeverity) ? rawSeverity : 'INFO'

  return {
    id: String(item.id || item.eventId || `EVT-${index + 1}`),
    eventId: item.eventId || item.id || `EVT-${index + 1}`,
    timestamp: item.timestamp || item.createdAt || new Date().toISOString(),
    relativeTime: item.relativeTime || 'Vừa ghi nhận',
    action: item.action || item.eventType || 'SystemEvent',
    service: item.service || 'nexus-platform',
    severity,
    message: item.message || item.description || 'Sự kiện hệ thống đã được ghi nhận.',
    operator: {
      id: item.operator?.id || item.operatorId || 'SYS-001',
      name: item.operator?.name || item.operatorName || 'Hệ thống tự động',
      type: item.operator?.type || item.operatorType || 'Hệ thống',
    },
    payload: item.payload !== undefined ? item.payload : item,
  }
}

/**
 * Fetches administrative audit logs with optional filters.
 *
 * @param {Object} [params]
 * @param {string} [params.category] - Filter by category (e.g. 'auth', 'order', 'payment', 'auction', 'rbac')
 * @param {string} [params.action]   - Filter by action
 * @param {string} [params.actor]    - Filter by actor name or ID
 * @param {string} [params.keyword]  - Keyword search
 * @param {number} [params.limit=100]
 * @returns {Promise<Array>} List of raw or normalized audit log items
 */
export async function fetchAdminAuditLogs(params = {}) {
  const queryParams = {}
  if (params.category && params.category !== 'all') queryParams.category = params.category
  if (params.action && params.action !== 'all') queryParams.action = params.action
  if (params.actor && params.actor !== 'all') queryParams.actor = params.actor
  if (params.keyword && params.keyword.trim()) queryParams.keyword = params.keyword.trim()
  queryParams.limit = params.limit || 100

  const res = await request('/admin/audit-logs', { params: queryParams })
  const items = Array.isArray(res) ? res : res?.items || res?.content || []
  return items.map(normalizeAdminAuditLog)
}

/**
 * Appends a new immutable SHA-256 signed audit entry to the ledger.
 *
 * @param {Object} data
 * @returns {Promise<Object>} The appended audit log item
 */
export async function createAdminAuditLog(data) {
  const res = await request('/admin/audit-logs', {
    method: 'POST',
    body: JSON.stringify(data),
  })
  return normalizeAdminAuditLog(res)
}

/**
 * Fetches distributed platform event logs with optional filters.
 *
 * @param {Object} [params]
 * @param {string} [params.service]  - Filter by originating service
 * @param {string} [params.severity] - Filter by severity (INFO, WARN, CRITICAL, SUCCESS, AUDIT)
 * @param {string} [params.action]   - Filter by event action / type
 * @param {string} [params.keyword]  - Keyword search
 * @param {number} [params.limit=100]
 * @returns {Promise<Array>} List of normalized event log items
 */
export async function fetchAdminEventLogs(params = {}) {
  const queryParams = {}
  if (params.service && params.service !== 'all') queryParams.service = params.service
  if (params.severity && params.severity !== 'all') queryParams.severity = params.severity
  if (params.action && params.action !== 'all') queryParams.action = params.action
  if (params.keyword && params.keyword.trim()) queryParams.keyword = params.keyword.trim()
  queryParams.limit = params.limit || 100

  const res = await request('/admin/event-logs', { params: queryParams })
  const items = Array.isArray(res) ? res : res?.items || res?.content || []
  return items.map(normalizeAdminEventLog)
}

export const adminLogsApi = {
  fetchAuditLogs: fetchAdminAuditLogs,
  createAuditLog: createAdminAuditLog,
  fetchEventLogs: fetchAdminEventLogs,
  normalizeAuditLog: normalizeAdminAuditLog,
  normalizeEventLog: normalizeAdminEventLog,
}

export default adminLogsApi


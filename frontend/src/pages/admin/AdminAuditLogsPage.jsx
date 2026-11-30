import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AuditMetricsOverview from '../../components/admin/audit/AuditMetricsOverview'
import AuditToolbar from '../../components/admin/audit/AuditToolbar'
import AuditLogTable from '../../components/admin/audit/AuditLogTable'
import { Button, Select } from '../../components/ui'
import { fetchAdminAuditLogs } from '../../api/adminLogs'
import { isWithinDateRange, verifyLedgerIntegrity } from '../../utils/cryptoAudit'
import {
  formatAuditTimestamp,
  getAuditActionLabel,
  getAuditCategoryMeta,
  getAuditRoleMeta,
  isValidSha256Hash,
  localizeAuditLocation,
  resolveAuditActorName,
  summarizeAuditPayload,
} from '../../utils/auditFormatters'

const AuditPayloadInspectorModal = lazy(() =>
  import('../../components/admin/audit/AuditPayloadInspectorModal')
)
const AuditIntegrityModal = lazy(() =>
  import('../../components/admin/audit/AuditIntegrityModal')
)

const ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '20', label: '20' },
  { value: '50', label: '50' },
]

function readAuditCategoryFromUrl() {
  if (typeof window === 'undefined') return 'all'
  const params = new URLSearchParams(window.location.search)
  const raw = (params.get('category') || '').toLowerCase()
  const mapped = raw === 'payment' ? 'financial' : raw === 'rbac' ? 'auth' : raw
  const allowed = ['all', 'auth', 'financial', 'compliance', 'order', 'auction']
  return allowed.includes(mapped) ? mapped : 'all'
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(() => readAuditCategoryFromUrl())
  const [actorFilter, setActorFilter] = useState('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [selectedLogForInspect, setSelectedLogForInspect] = useState(null)
  const [integrityReport, setIntegrityReport] = useState(null)
  const [isVerifyingIntegrity, setIsVerifyingIntegrity] = useState(false)
  const [isIntegrityModalOpen, setIsIntegrityModalOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  useEffect(() => {
    const handlePopState = () => {
      setCategoryFilter(readAuditCategoryFromUrl())
      setCurrentPage(1)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }, [])

  const loadAuditLogs = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setIsRefreshing(true)
      } else {
        setIsLoading(true)
      }
      setErrorMessage(null)

      try {
        const data = await fetchAdminAuditLogs({
          limit: 200,
        })
        setLogs(Array.isArray(data) ? data : [])
        if (isRefresh) {
          showToast('Đã đồng bộ nhật ký kiểm toán mới nhất từ máy chủ')
        }
      } catch (err) {
        const msg =
          err?.message ||
          'Không thể kết nối đến máy chủ nhật ký kiểm toán. Vui lòng kiểm tra lại dịch vụ.'
        setErrorMessage(msg)
        if (isRefresh) {
          showToast('Không thể đồng bộ nhật ký kiểm toán')
        }
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    let isMounted = true
    fetchAdminAuditLogs({ limit: 200 })
      .then((data) => {
        if (isMounted) {
          setLogs(Array.isArray(data) ? data : [])
        }
      })
      .catch((err) => {
        if (isMounted) {
          setErrorMessage(
            err?.message ||
              'Không thể kết nối đến máy chủ nhật ký kiểm toán. Vui lòng kiểm tra lại dịch vụ.'
          )
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })
    return () => {
      isMounted = false
    }
  }, [])

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const actionRaw = (item.action || '').toLowerCase()
        const actionLabel = getAuditActionLabel(item.action).toLowerCase()
        const actorName = resolveAuditActorName(item.actor).toLowerCase()
        const actorId = (item.actor?.id || '').toLowerCase()
        const ip = (item.ip || '').toLowerCase()
        const location = localizeAuditLocation(item.location).toLowerCase()
        const summary = summarizeAuditPayload(item).toLowerCase()
        const recordId = (item.id || '').toLowerCase()

        if (
          !actionRaw.includes(query) &&
          !actionLabel.includes(query) &&
          !actorName.includes(query) &&
          !actorId.includes(query) &&
          !ip.includes(query) &&
          !location.includes(query) &&
          !summary.includes(query) &&
          !recordId.includes(query)
        ) {
          return false
        }
      }

      if (categoryFilter !== 'all') {
        const cat = String(item.category || '').toLowerCase()
        if (categoryFilter === 'financial') {
          if (cat !== 'financial' && cat !== 'payment') return false
        } else if (categoryFilter === 'auth') {
          if (cat !== 'auth' && cat !== 'rbac') return false
        } else if (cat !== categoryFilter) {
          return false
        }
      }

      if (actorFilter !== 'all') {
        const role = String(item.actor?.role || item.actor?.type || '').toUpperCase()
        if (role !== actorFilter.toUpperCase()) {
          return false
        }
      }

      if (!isWithinDateRange(item.timestamp, dateRangeFilter)) {
        return false
      }

      return true
    })
  }, [logs, searchQuery, categoryFilter, actorFilter, dateRangeFilter])

  const metrics = useMemo(() => {
    const totalCount = logs.length
    const authCount = logs.filter((l) => {
      const c = String(l.category || '').toLowerCase()
      return c === 'auth' || c === 'rbac'
    }).length
    const financialCount = logs.filter((l) => {
      const c = String(l.category || '').toLowerCase()
      return c === 'financial' || c === 'payment'
    }).length
    const validHashCount = logs.filter((l) => isValidSha256Hash(l.hashFull)).length
    const invalidHashCount = totalCount - validHashCount

    let integrityCard
    if (totalCount === 0) {
      integrityCard = {
        count: '0',
        badge: null,
        note: 'Chưa có bản ghi kiểm toán',
        isWarning: false,
      }
    } else if (invalidHashCount === 0) {
      integrityCard = {
        count: `${validHashCount.toLocaleString('vi-VN')}/${totalCount.toLocaleString('vi-VN')}`,
        badge: 'Hợp lệ',
        note: 'Tất cả bản ghi đều có mã băm SHA-256',
        isWarning: false,
      }
    } else {
      integrityCard = {
        count: `${invalidHashCount.toLocaleString('vi-VN')} lỗi`,
        badge: 'Cảnh báo',
        note: `${validHashCount.toLocaleString('vi-VN')}/${totalCount.toLocaleString('vi-VN')} bản ghi đạt chuẩn SHA-256`,
        isWarning: true,
      }
    }

    return {
      overview: {
        totalAuditTrails: {
          count: totalCount.toLocaleString('vi-VN'),
          note:
            filteredLogs.length === totalCount
              ? 'Tổng số bản ghi đã tải từ máy chủ'
              : `Đang lọc ${filteredLogs.length.toLocaleString('vi-VN')}/${totalCount.toLocaleString('vi-VN')} bản ghi`,
        },
        securityAuthAudits: {
          count: authCount.toLocaleString('vi-VN'),
          note: 'Quản trị người dùng & phân quyền',
        },
        financialSettlement: {
          count: financialCount.toLocaleString('vi-VN'),
          note: 'Biến động ví & giao dịch ký quỹ',
        },
        integrityTamper: integrityCard,
      },
    }
  }, [logs, filteredLogs.length])

  const totalItems = filteredLogs.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedLogs = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage
    return filteredLogs.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredLogs, safeCurrentPage, rowsPerPage])

  const handleToggleSelectAll = () => {
    if (selectedIds.length === paginatedLogs.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(paginatedLogs.map((l) => l.id))
    }
  }

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleVerifyIntegrity = async () => {
    setIsVerifyingIntegrity(true)
    try {
      const report = await verifyLedgerIntegrity(logs)
      setIntegrityReport(report)
      setIsIntegrityModalOpen(true)
      if (report.isValid) {
        showToast(
          `Kiểm tra hoàn tất: ${report.validCount}/${report.totalChecked} bản ghi hợp lệ`
        )
      } else {
        showToast(`Cảnh báo: Phát hiện ${report.invalidCount} bản ghi có mã băm bất thường`)
      }
    } catch {
      showToast('Không thể hoàn tất kiểm tra toàn vẹn nhật ký')
    } finally {
      setIsVerifyingIntegrity(false)
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Mã bản ghi',
      'Thời gian',
      'Hoạt động',
      'Mã hành động',
      'Danh mục',
      'Người thực hiện',
      'Vai trò',
      'Địa chỉ IP',
      'Vị trí',
      'Chi tiết',
      'Mã băm SHA-256',
    ]
    const rows = filteredLogs.map((l) => [
      `"${String(l.id || '').replace(/"/g, '""')}"`,
      `"${String(formatAuditTimestamp(l.timestamp).dateTime || '').replace(/"/g, '""')}"`,
      `"${String(getAuditActionLabel(l.action)).replace(/"/g, '""')}"`,
      `"${String(l.action || '').replace(/"/g, '""')}"`,
      `"${String(getAuditCategoryMeta(l.category).label).replace(/"/g, '""')}"`,
      `"${String(resolveAuditActorName(l.actor)).replace(/"/g, '""')}"`,
      `"${String(getAuditRoleMeta(l.actor?.role).label).replace(/"/g, '""')}"`,
      `"${String(l.ip || '').replace(/"/g, '""')}"`,
      `"${String(localizeAuditLocation(l.location)).replace(/"/g, '""')}"`,
      `"${String(summarizeAuditPayload(l) || '').replace(/"/g, '""')}"`,
      `"${String(l.hashFull || '').replace(/"/g, '""')}"`,
    ])

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `nhat_ky_kiem_toan_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast('Đã xuất nhật ký kiểm toán ra tệp CSV thành công')
  }

  const handleDownloadCertificate = (log) => {
    if (!log) return
    const cert = {
      recordId: log.id,
      timestamp: log.timestamp,
      action: log.action,
      actionLabel: getAuditActionLabel(log.action),
      service: log.service,
      actor: {
        ...log.actor,
        displayName: resolveAuditActorName(log.actor),
        roleLabel: getAuditRoleMeta(log.actor?.role).label,
      },
      ip: log.ip,
      location: localizeAuditLocation(log.location),
      sha256Hash: log.hashFull,
      exportedAt: new Date().toISOString(),
      payload: log.payload,
    }
    const blob = new Blob([JSON.stringify(cert, null, 2)], {
      type: 'application/json;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ban_ghi_kiem_toan_${log.id}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast('Đã tải bản sao kiểm toán (JSON)')
  }

  const handleRefresh = () => {
    loadAuditLogs(true)
  }

  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endItem = Math.min(safeCurrentPage * rowsPerPage, totalItems)

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-nimbus admin-system-nimbus antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      <AdminHeader activeNav="audit-logs" />

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5] space-y-5">
        <AuditMetricsOverview metrics={metrics} />

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="material-symbols-outlined text-red-600 text-[20px]">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => loadAuditLogs(false)}
              className="bg-red-600 text-white hover:bg-red-700 border-red-600"
            >
              Thử lại
            </Button>
          </div>
        )}

        <AuditToolbar
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={(v) => {
            setCategoryFilter(v)
            setCurrentPage(1)
          }}
          actorFilter={actorFilter}
          onActorFilterChange={(v) => {
            setActorFilter(v)
            setCurrentPage(1)
          }}
          dateRangeFilter={dateRangeFilter}
          onDateRangeFilterChange={(v) => {
            setDateRangeFilter(v)
            setCurrentPage(1)
          }}
          onVerifyIntegrity={handleVerifyIntegrity}
          isVerifyingIntegrity={isVerifyingIntegrity}
          onExportCsv={handleExportCsv}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />

        <AuditLogTable
          logs={paginatedLogs}
          selectedIds={selectedIds}
          isLoading={isLoading}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelectRow={handleToggleSelectRow}
          onInspect={(log) => setSelectedLogForInspect(log)}
          onCopyHash={() => showToast('Đã sao chép mã băm SHA-256 vào bộ nhớ tạm')}
        />

        <nav
          aria-label="Điều hướng phân trang nhật ký kiểm toán"
          className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
            <span>
              Hiển thị{' '}
              <strong className="text-[#1b1c1a] tabular-nums">
                {startItem} đến {endItem}
              </strong>{' '}
              trong tổng số{' '}
              <strong className="text-[#1b1c1a] tabular-nums">
                {totalItems.toLocaleString('vi-VN')}
              </strong>{' '}
              bản ghi kiểm toán
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-2">
              <label htmlFor="audit-rows-per-page" className="text-[#434343]">
                Số dòng mỗi trang:
              </label>
              <Select
                id="audit-rows-per-page"
                ariaLabel="Số dòng nhật ký kiểm toán mỗi trang"
                value={String(rowsPerPage)}
                onValueChange={(val) => {
                  setRowsPerPage(Number(val))
                  setCurrentPage(1)
                }}
                options={ROWS_PER_PAGE_OPTIONS}
                searchable={false}
                size="sm"
                className="w-20"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={safeCurrentPage <= 1 || isLoading}
              aria-label="Trang trước"
              className="h-8 px-3 text-xs"
            >
              Trang trước
            </Button>
            <span className="text-xs text-[#434343] px-2 tabular-nums">
              Trang <strong className="text-[#1b1c1a]">{safeCurrentPage}</strong> / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={safeCurrentPage >= totalPages || isLoading}
              aria-label="Trang sau"
              className="h-8 px-3 text-xs"
            >
              Trang sau
            </Button>
          </div>
        </nav>
      </main>

      <AdminFooter />

      <Suspense fallback={null}>
        {selectedLogForInspect && (
          <AuditPayloadInspectorModal
            isOpen={Boolean(selectedLogForInspect)}
            log={selectedLogForInspect}
            onClose={() => setSelectedLogForInspect(null)}
            onDownloadCertificate={handleDownloadCertificate}
          />
        )}

        {integrityReport && (
          <AuditIntegrityModal
            isOpen={isIntegrityModalOpen}
            report={integrityReport}
            onClose={() => setIsIntegrityModalOpen(false)}
          />
        )}
      </Suspense>
    </div>
  )
}

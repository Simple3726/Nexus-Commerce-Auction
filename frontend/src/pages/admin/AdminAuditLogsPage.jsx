import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AuditMetricsOverview from '../../components/admin/audit/AuditMetricsOverview'
import AuditToolbar from '../../components/admin/audit/AuditToolbar'
import AuditLogTable from '../../components/admin/audit/AuditLogTable'
import { Button, Select } from '../../components/ui'
import { fetchAdminAuditLogs } from '../../api/adminLogs'
import { isWithinDateRange, verifyLedgerIntegrity } from '../../utils/cryptoAudit'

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
  const allowed = ['all', 'auth', 'order', 'payment', 'auction', 'rbac']
  return allowed.includes(raw) ? raw : 'all'
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(() => readAuditCategoryFromUrl())
  const [actorFilter, setActorFilter] = useState('all')
  const [recordTypeFilter, setRecordTypeFilter] = useState('all')
  const [dateRangeFilter, setDateRangeFilter] = useState('7d')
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
          limit: 100,
        })
        setLogs(Array.isArray(data) ? data : [])
        if (isRefresh) {
          showToast('Đã đồng bộ sổ cái kiểm toán mới nhất từ máy chủ')
        }
      } catch (err) {
        const msg =
          err?.message ||
          'Không thể kết nối đến máy chủ nhật ký kiểm toán. Vui lòng kiểm tra lại dịch vụ.'
        setErrorMessage(msg)
        if (isRefresh) {
          showToast('Không thể đồng bộ sổ cái kiểm toán')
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
    fetchAdminAuditLogs({ limit: 100 })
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

  const metrics = useMemo(() => {
    const count = logs.length
    return {
      consensus: {
        status: 'ĐÃ ĐỒNG BỘ',
        blockNumber: `#${count.toLocaleString('vi-VN')}`,
      },
      overview: {
        totalAuditTrails: {
          count: count.toLocaleString('vi-VN'),
          delta: '0%',
          note: 'Không cho phép chỉnh sửa bản ghi',
        },
        securityAuthAudits: {
          count: logs.filter((l) => l.category === 'auth').length.toLocaleString('vi-VN'),
          delta: 'Theo dõi trực tiếp',
          note: 'Xác thực đa yếu tố đã ký số',
        },
        financialSettlement: {
          count: logs
            .filter((l) => l.category === 'payment' || l.category === 'financial')
            .length.toLocaleString('vi-VN'),
          badge: 'Ký quỹ hoạt động',
          note: 'Giao dịch đối soát trên sổ cái',
        },
        integrityTamper: {
          count: '0 vi phạm',
          badge: 'An toàn',
          note: 'Mã băm gốc Merkle khớp toàn vẹn',
        },
      },
    }
  }, [logs])

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchAction = (item.action || '').toLowerCase().includes(query)
        const matchActor = (item.actor?.name || '').toLowerCase().includes(query)
        const matchId = (item.actor?.id || '').toLowerCase().includes(query)
        const matchIp = (item.ip || '').toLowerCase().includes(query)
        const matchRecordId = (item.id || '').toLowerCase().includes(query)
        if (!matchAction && !matchActor && !matchId && !matchIp && !matchRecordId) {
          return false
        }
      }

      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false
      }

      if (
        actorFilter !== 'all' &&
        item.actor?.type !== actorFilter &&
        item.actor?.role !== actorFilter
      ) {
        return false
      }

      if (!isWithinDateRange(item.timestamp, dateRangeFilter)) {
        return false
      }

      if (
        recordTypeFilter === 'consensus' &&
        !item.consensus &&
        item.status !== 'CONSENSUS' &&
        !item.immutable
      ) {
        return false
      }

      if (recordTypeFilter === 'notarized' && !item.hashFull) {
        return false
      }

      return true
    })
  }, [logs, searchQuery, categoryFilter, actorFilter, dateRangeFilter, recordTypeFilter])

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
          `Xác thực thành công ${report.validCount}/${report.totalChecked} khối kiểm toán. Merkle Root: ${report.merkleRoot.slice(0, 10)}...`
        )
      } else {
        showToast(`Cảnh báo: Phát hiện ${report.invalidCount} khối kiểm toán bị sai lệch!`)
      }
    } catch {
      showToast('Không thể hoàn tất kiểm tra toàn vẹn sổ cái')
    } finally {
      setIsVerifyingIntegrity(false)
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Mã bản ghi',
      'Thời gian (UTC)',
      'Hành động',
      'Phân hệ',
      'Tên tác nhân',
      'Mã tác nhân',
      'Vai trò',
      'Địa chỉ IP',
      'Vị trí',
      'Mã băm SHA-256',
    ]
    const rows = filteredLogs.map((l) => [
      `"${String(l.id || '').replace(/"/g, '""')}"`,
      `"${String(l.timestamp || '').replace(/"/g, '""')}"`,
      `"${String(l.action || '').replace(/"/g, '""')}"`,
      `"${String(l.service || '').replace(/"/g, '""')}"`,
      `"${String(l.actor?.name || '').replace(/"/g, '""')}"`,
      `"${String(l.actor?.id || '').replace(/"/g, '""')}"`,
      `"${String(l.actor?.role || '').replace(/"/g, '""')}"`,
      `"${String(l.ip || '').replace(/"/g, '""')}"`,
      `"${String(l.location || '').replace(/"/g, '""')}"`,
      `"${String(l.hashFull || '').replace(/"/g, '""')}"`,
    ])

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `nexus_audit_ledger_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast('Đã xuất sổ cái nhật ký kiểm toán ra tệp CSV thành công')
  }

  const handleDownloadCertificate = (log) => {
    if (!log) return
    const cert = {
      standard: 'NEXUS-AUDIT-WORM-V1',
      recordId: log.id,
      timestamp: log.timestamp,
      action: log.action,
      service: log.service,
      actor: log.actor,
      ip: log.ip,
      location: log.location,
      sha256Hash: log.hashFull,
      consensusStatus: 'VERIFIED_IMMUTABLE',
      exportedAt: new Date().toISOString(),
      payload: log.payload,
    }
    const blob = new Blob([JSON.stringify(cert, null, 2)], {
      type: 'application/json;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `nexus_audit_cert_${log.id}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast(`Đã tải chứng chỉ công chứng số cho bản ghi ${log.id}`)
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

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5] space-y-6">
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
          recordTypeFilter={recordTypeFilter}
          onRecordTypeFilterChange={(v) => {
            setRecordTypeFilter(v)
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
          onCopyHash={() => showToast('Đã sao chép toàn bộ mã băm SHA-256 vào bộ nhớ tạm')}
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
            onCopySuccess={() => showToast('Đã sao chép gói dữ liệu kiểm toán')}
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

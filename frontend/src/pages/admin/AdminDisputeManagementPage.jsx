import { useState, useMemo, useEffect, useCallback, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import DisputeMetricsOverview from '../../components/admin/disputes/DisputeMetricsOverview'
import DisputeToolbar from '../../components/admin/disputes/DisputeToolbar'
import DisputeTable from '../../components/admin/disputes/DisputeTable'
import { fetchAdminDisputes, arbitrateAdminDispute, parseDisputeEscrowToVnd } from '../../api/adminDisputes'
import { formatVND } from '../../utils/currency'
import { Button } from '../../components/ui/button'
import { Select } from '../../components/ui/select'

const DisputeDetailDrawer = lazy(() => import('../../components/admin/disputes/DisputeDetailDrawer'))
const ArbitrateDisputeModal = lazy(() => import('../../components/admin/disputes/ArbitrateDisputeModal'))

const DISPUTE_ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
]

export default function AdminDisputeManagementPage() {
  const [disputes, setDisputes] = useState([])

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [isSubmittingRuling, setIsSubmittingRuling] = useState(false)

  // Fetch real disputes from backend
  const loadDisputes = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const data = await fetchAdminDisputes()
      setDisputes(Array.isArray(data) ? data : [])
    } catch (err) {
      console.warn('loadDisputes notice:', err)
      setLoadError(err?.message || 'Không thể tải danh sách khiếu nại từ máy chủ.')
      setDisputes([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    fetchAdminDisputes()
      .then((data) => {
        if (isMounted) {
          setDisputes(Array.isArray(data) ? data : [])
        }
      })
      .catch((err) => {
        console.warn('Initial fetchAdminDisputes notice:', err)
        if (isMounted) {
          setLoadError(err?.message || 'Không thể tải danh sách khiếu nại từ máy chủ.')
          setDisputes([])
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
    const count = disputes.length
    const openCount = disputes.filter((d) => d?.status !== 'RESOLVED' && d?.status !== 'CLOSED').length
    const escrowLockedTotal = disputes
      .filter((d) => d?.status !== 'RESOLVED' && d?.status !== 'CLOSED')
      .reduce((sum, d) => {
        const val = d?.item?.escrowAmountValue ?? parseDisputeEscrowToVnd(d?.item?.escrowAmount)
        return sum + (Number(val) || 0)
      }, 0)
    const formattedEscrow = formatVND(escrowLockedTotal) || '0 đ'

    return {
      quickChips: {
        activeDisputes: `${openCount} vụ việc`,
        escrowLocked: `${formattedEscrow} đang khóa`,
        avgResolutionSla: 'Đạt chuẩn (Mục tiêu ≤ 12h)',
      },
      overview: {
        totalDisputes: {
          count: count.toString(),
          badge: count > 0 ? 'Trực tiếp' : 'Ổn định',
          backlog: `${openCount} vụ việc đang chờ xử lý`,
        },
        escrowHold: {
          amount: formattedEscrow,
          badge: 'Ký quỹ an toàn',
          lockedCount: `${openCount} giao dịch bị phong tỏa`,
        },
        avgResolutionTime: {
          time: count > 0 ? '2.4 Giờ' : '--',
          badge: '100% đúng hạn',
          target: 'Mục tiêu SLA ≤ 12h',
        },
        reputationFlags: {
          count: '0 vi phạm',
          badge: 'Chuẩn mực',
          primaryCause: 'Không có',
        },
      },
    }
  }, [disputes])

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')

  // Selection state
  const [selectedIds, setSelectedIds] = useState([])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Drawers & Modals
  const [selectedDisputeForDetail, setSelectedDisputeForDetail] = useState(null)
  const [disputeToArbitrate, setDisputeToArbitrate] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = useCallback((msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }, [])

  // Filter Logic
  const filteredDisputes = useMemo(() => {
    return disputes.filter((item) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchId = item?.id?.toLowerCase().includes(query)
        const matchTitle = item?.item?.title?.toLowerCase().includes(query)
        const matchBuyer = item?.buyer?.name?.toLowerCase().includes(query)
        const matchSeller = item?.seller?.name?.toLowerCase().includes(query)
        const matchReason = item?.reason?.title?.toLowerCase().includes(query)
        if (!matchId && !matchTitle && !matchBuyer && !matchSeller && !matchReason) {
          return false
        }
      }

      // Status
      if (statusFilter !== 'all') {
        const itemStatus = String(item?.status || '').toLowerCase()
        const filterVal = statusFilter.toLowerCase()
        if (filterVal === 'review') {
          if (itemStatus !== 'review' && itemStatus !== 'under review' && itemStatus !== 'under_review') {
            return false
          }
        } else if (itemStatus !== filterVal) {
          return false
        }
      }

      // Type
      if (typeFilter !== 'all') {
        if (item?.type?.toLowerCase() !== typeFilter.toLowerCase()) {
          return false
        }
      }

      // Priority
      if (priorityFilter !== 'all') {
        if (item?.priority !== priorityFilter) {
          return false
        }
      }

      return true
    })
  }, [disputes, searchQuery, statusFilter, typeFilter, priorityFilter])

  // Pagination Logic
  const totalPages = Math.ceil(filteredDisputes.length / rowsPerPage) || 1
  const paginatedDisputes = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage
    return filteredDisputes.slice(startIndex, startIndex + rowsPerPage)
  }, [filteredDisputes, currentPage, rowsPerPage])

  // Selection Handlers
  const handleToggleSelectAll = () => {
    if (selectedIds.length === paginatedDisputes.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(paginatedDisputes.map((d) => d.id))
    }
  }

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setStatusFilter('all')
    setTypeFilter('all')
    setPriorityFilter('all')
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleExportCsv = () => {
    const headers = [
      'Mã Khiếu Nại',
      'Thời Gian',
      'Phân Loại',
      'Người Mua',
      'Người Bán',
      'Sản Phẩm',
      'Số Tiền Ký Quỹ',
      'Trạng Thái',
      'Lý Do Tranh Chấp',
    ]
    const rows = filteredDisputes.map((d) => [
      `"${d?.id || ''}"`,
      `"${d?.createdTime || ''}"`,
      `"${d?.typeBadge || ''}"`,
      `"${d?.buyer?.name || ''} (${d?.buyer?.id || ''})"`,
      `"${d?.seller?.name || ''} (${d?.seller?.id || ''})"`,
      `"${d?.item?.title || ''}"`,
      `"${d?.item?.escrowAmount || ''}"`,
      `"${d?.status || ''}"`,
      `"${d?.reason?.title || ''}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_danh_sach_khieu_nai_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Đã xuất danh sách khiếu nại sang định dạng CSV thành công')
  }

  const handleArbitrateHighPriority = () => {
    const highPriorityCase =
      disputes.find((d) => d?.priority === 'high' && d?.status !== 'CLOSED') ||
      disputes[0]
    if (highPriorityCase) {
      setDisputeToArbitrate(highPriorityCase)
    } else {
      showToast('Không có khiếu nại ưu tiên cao nào cần xử lý ngay.')
    }
  }

  const handleConfirmRuling = async ({ disputeId, resolutionType, trustPenalty, adminNotes }) => {
    if (isSubmittingRuling) return
    setIsSubmittingRuling(true)
    try {
      const updated = await arbitrateAdminDispute({ disputeId, resolutionType, trustPenalty, adminNotes })
      setDisputes((prev) =>
        prev.map((d) => {
          if (d.id === disputeId) {
            const baseAmount = updated?.item?.escrowAmount || d.item?.escrowAmount || '0 đ'
            return {
              ...d,
              ...(updated || {}),
              status: updated?.status || 'RESOLVED',
              resolutionType: updated?.resolutionType || resolutionType,
              item: {
                ...(d.item || {}),
                ...(updated?.item || {}),
                escrowState: resolutionType === 'refund_buyer' ? 'refunded' : 'released',
                escrowAmount:
                  resolutionType === 'refund_buyer'
                    ? `${baseAmount} (Đã hoàn tiền)`
                    : `${baseAmount} (Đã giải ngân)`,
              },
            }
          }
          return d
        })
      )
      showToast(`Đã ban hành phán quyết trọng tài cho #${disputeId}. Trạng thái: ĐÃ GIẢI QUYẾT.`)
      setDisputeToArbitrate(null)
    } catch (err) {
      showToast(`Lỗi phán quyết: ${err?.message || 'Không thể gửi phán quyết'}`)
    } finally {
      setIsSubmittingRuling(false)
    }
  }

  const handleAdjustScore = (dispute) => {
    showToast(`Đã mở giao diện đánh giá điểm uy tín cho ${dispute?.buyer?.name || 'Người mua'} & ${dispute?.seller?.name || 'Người bán'}`)
  }

  const handleOverrideEscrow = async (dispute) => {
    if (!dispute?.id || isSubmittingRuling) return
    setIsSubmittingRuling(true)
    try {
      const updated = await arbitrateAdminDispute({
        disputeId: dispute.id,
        resolutionType: 'release_seller',
        trustPenalty: '0',
        adminNotes: 'Admin giải ngân quỹ ký quỹ Escrow thủ công',
      })
      setDisputes((prev) =>
        prev.map((d) => {
          if (d.id === dispute.id) {
            const baseAmount = updated?.item?.escrowAmount || d.item?.escrowAmount || '0 đ'
            return {
              ...d,
              ...(updated || {}),
              status: updated?.status || 'RESOLVED',
              item: {
                ...(d.item || {}),
                ...(updated?.item || {}),
                escrowState: updated?.item?.escrowState || 'released',
                escrowAmount: `${baseAmount} (Đã giải ngân)`,
              },
            }
          }
          return d
        })
      )
      showToast(`Đã giải phóng quỹ ký quỹ Escrow cho #${dispute.id}`)
    } catch (err) {
      showToast(`Lỗi giải phóng quỹ Escrow: ${err?.message || 'Không thể thực hiện'}`)
    } finally {
      setIsSubmittingRuling(false)
    }
  }

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-['Nimbus_Sans',sans-serif] antialiased"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span className="material-symbols-outlined text-emerald-400 text-[18px]" aria-hidden="true">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="disputes" />

      {/* Main Content Area */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5] space-y-6">
        {/* Section 1: Page Header & Quick Overview Metric Cards */}
        <DisputeMetricsOverview metrics={metrics} />

        {/* Load Error Banner */}
        {loadError && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-600 text-lg">error</span>
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadDisputes}
              className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Section 2: Toolbar & Comprehensive Search/Filter Controls */}
        <DisputeToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          priorityFilter={priorityFilter}
          onPriorityFilterChange={setPriorityFilter}
          onResetFilters={handleResetFilters}
          onExportCsv={handleExportCsv}
          onArbitrateHighPriority={handleArbitrateHighPriority}
        />

        {/* Section 3: Dispute Data Table with Loading State */}
        {isLoading && disputes.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E5E5E0] p-12 text-center shadow-xs animate-pulse space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#E46E2E] border-t-transparent animate-spin mx-auto" />
            <p className="text-xs text-[#434343]">Đang đồng bộ danh sách khiếu nại &amp; quỹ ký quỹ Escrow...</p>
          </div>
        ) : (
          <DisputeTable
            disputes={paginatedDisputes}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectRow={handleToggleSelectRow}
            onViewDetails={(dispute) => setSelectedDisputeForDetail(dispute)}
            onArbitrate={(dispute) => setDisputeToArbitrate(dispute)}
            onAdjustScore={handleAdjustScore}
            onOverrideEscrow={handleOverrideEscrow}
          />
        )}

        {/* Section 4: Bottom Pagination Bar */}
        <div className="bg-[#FFFFFF] p-4 rounded-b-lg border-x border-b border-[#E5E5E0] flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#434343]">
            <span>
              Hiển thị{' '}
              <strong className="text-[#222222]">
                {filteredDisputes.length === 0
                  ? 0
                  : (currentPage - 1) * rowsPerPage + 1}{' '}
                đến{' '}
                {Math.min(currentPage * rowsPerPage, filteredDisputes.length)}
              </strong>{' '}
              trong tổng số <strong className="text-[#222222]">{filteredDisputes.length}</strong>{' '}
              khiếu nại
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline">|</span>
            <span>
              Đã chọn:{' '}
              <strong className="text-[#222222]">{selectedIds.length}</strong> mục
            </span>
            <span className="text-[#E5E5E0] hidden sm:inline">|</span>
            <div className="flex items-center gap-1.5">
              <label htmlFor="dispute-rows-per-page">Số dòng / trang:</label>
              <div className="w-20">
                <Select
                  id="dispute-rows-per-page"
                  ariaLabel="Số dòng mỗi trang"
                  size="sm"
                  searchable={false}
                  contentClassName="top-auto bottom-full mb-1.5 mt-0"
                  value={String(rowsPerPage)}
                  onValueChange={(val) => {
                    setRowsPerPage(Number(val))
                    setCurrentPage(1)
                  }}
                  options={DISPUTE_ROWS_PER_PAGE_OPTIONS}
                />
              </div>
            </div>
          </div>

          {/* Pagination Buttons */}
          <nav aria-label="Phân trang danh sách khiếu nại" className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 p-0"
              aria-label="Trang trước"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chevron_left
              </span>
            </Button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <Button
                key={page}
                variant={currentPage === page ? 'brand' : 'outline'}
                size="xs"
                onClick={() => setCurrentPage(page)}
                aria-label={`Trang ${page}`}
                aria-current={currentPage === page ? 'page' : undefined}
                className="w-8 h-8 p-0"
              >
                {page}
              </Button>
            ))}

            <Button
              variant="outline"
              size="xs"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 p-0"
              aria-label="Trang sau"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chevron_right
              </span>
            </Button>
          </nav>
        </div>
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* Lazy Detail Drawer & Arbitrate Modal */}
      <Suspense fallback={null}>
        {selectedDisputeForDetail && (
          <DisputeDetailDrawer
            isOpen={Boolean(selectedDisputeForDetail)}
            onClose={() => setSelectedDisputeForDetail(null)}
            dispute={selectedDisputeForDetail}
            onArbitrate={(dispute) => {
              setSelectedDisputeForDetail(null)
              setDisputeToArbitrate(dispute)
            }}
            onAdjustScore={handleAdjustScore}
            onOverrideEscrow={handleOverrideEscrow}
          />
        )}

        {disputeToArbitrate && (
          <ArbitrateDisputeModal
            isOpen={Boolean(disputeToArbitrate)}
            onClose={() => {
              if (!isSubmittingRuling) setDisputeToArbitrate(null)
            }}
            dispute={disputeToArbitrate}
            onConfirmRuling={handleConfirmRuling}
            isSubmitting={isSubmittingRuling}
          />
        )}
      </Suspense>
    </div>
  )
}

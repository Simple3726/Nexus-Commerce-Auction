import { useState, useEffect } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import SellerPromotionMetrics from '../../components/seller/promotions/SellerPromotionMetrics'
import SellerPromotionTable from '../../components/seller/promotions/SellerPromotionTable'
import CreateSellerPromotionModal from '../../components/seller/promotions/CreateSellerPromotionModal'
import SellerPromotionDetailDrawer from '../../components/seller/promotions/SellerPromotionDetailDrawer'
import Icon from '../../components/common/Icon'
import {
  fetchSellerPromotions,
  createSellerPromotion,
  updateSellerPromotion,
  deleteSellerPromotion,
  toggleSellerPromotionStatus,
} from '../../api/sellerPromotions'
import { useNotifications } from '../../context/NotificationContext'

export default function SellerPromotionManagementPage() {
  const { addNotification } = useNotifications()
  const [promotions, setPromotions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [promoToEdit, setPromoToEdit] = useState(null)
  const [selectedPromoForDetail, setSelectedPromoForDetail] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }

  // Load promotions on mount
  useEffect(() => {
    let isMounted = true
    fetchSellerPromotions()
      .then((data) => {
        if (isMounted && Array.isArray(data)) {
          setPromotions(data)
        }
      })
      .catch((err) => {
        console.warn('Failed to load seller promotions:', err)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Create or Update promotion
  const handleSavePromotion = async (promoData, isEdit) => {
    let saved = promoData
    if (isEdit) {
      try {
        saved = await updateSellerPromotion(promoData.id, promoData)
      } catch (err) {
        console.warn('updateSellerPromotion failed:', err)
      }
      setPromotions((prev) => prev.map((p) => (p.id === promoData.id ? { ...p, ...saved } : p)))
      showToast(`Đã cập nhật voucher: ${saved.code}`)
      addNotification?.({
        type: 'VOUCHER_UPDATED',
        category: 'SYSTEM',
        title: `Đã cập nhật mã voucher ${saved.code}`,
        content: `Chương trình khuyến mãi "${saved.name || saved.code}" của gian hàng đã được cập nhật.`,
        targetUrl: '/seller/promotions',
        targetLabel: 'Quản lý khuyến mãi →',
      })
    } else {
      try {
        saved = await createSellerPromotion(promoData)
      } catch (err) {
        console.warn('createSellerPromotion failed:', err)
      }
      setPromotions((prev) => [saved, ...prev])
      showToast(`Đã tạo mới voucher: ${saved.code}`)
      addNotification?.({
        type: 'VOUCHER_CREATED',
        category: 'SYSTEM',
        title: `Đã tạo mã voucher ${saved.code}`,
        content: `Mã giảm giá "${saved.name || saved.code}" đã được kích hoạt trên gian hàng của bạn.`,
        targetUrl: '/seller/promotions',
        targetLabel: 'Quản lý khuyến mãi →',
      })
    }
    setPromoToEdit(null)
    setIsModalOpen(false)
  }

  // Toggle status (Active <-> Paused)
  const handleToggleStatus = async (id, newStatus) => {
    const targetPromo = promotions.find((p) => p.id === id)
    try {
      await toggleSellerPromotionStatus(id, newStatus)
    } catch (err) {
      console.warn('toggleSellerPromotionStatus failed:', err)
    }
    setPromotions((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
    )
    if (selectedPromoForDetail && selectedPromoForDetail.id === id) {
      setSelectedPromoForDetail((prev) => ({ ...prev, status: newStatus }))
    }
    const statusLabel = newStatus === 'ACTIVE' ? 'Hoạt động' : 'Tạm dừng'
    showToast(`Đã chuyển trạng thái voucher sang: ${statusLabel}`)
    addNotification?.({
      type: 'VOUCHER_UPDATED',
      category: 'SYSTEM',
      title: `Cập nhật trạng thái voucher ${targetPromo?.code || ''}`,
      content: `Mã giảm giá ${targetPromo?.code || ''} đã được chuyển sang trạng thái ${statusLabel}.`,
      targetUrl: '/seller/promotions',
      targetLabel: 'Quản lý khuyến mãi →',
    })
  }

  // Delete promotion
  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa mã voucher này khỏi gian hàng?')) {
      return
    }
    const targetPromo = promotions.find((p) => p.id === id)
    try {
      await deleteSellerPromotion(id)
    } catch (err) {
      console.warn('deleteSellerPromotion failed:', err)
    }
    setPromotions((prev) => prev.filter((p) => p.id !== id))
    if (selectedPromoForDetail && selectedPromoForDetail.id === id) {
      setSelectedPromoForDetail(null)
    }
    showToast('Đã xóa voucher thành công')
    addNotification?.({
      type: 'VOUCHER_DELETED',
      category: 'SYSTEM',
      title: `Đã xóa mã voucher ${targetPromo?.code || ''}`,
      content: `Mã giảm giá "${targetPromo?.name || targetPromo?.code || id}" đã được xóa khỏi gian hàng.`,
      targetUrl: '/seller/promotions',
      targetLabel: 'Quản lý khuyến mãi →',
    })
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans">
      <SellerHeader activeTab="promotions" />

      {/* Main Container */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-sm font-medium border border-gray-700 animate-in fade-in duration-150">
            <Icon name="check_circle" className="size-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Heading & Action Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-sm text-[#737373] mb-1">
              <span>Kênh Người Bán</span>
              <span>/</span>
              <span className="text-[#222222] font-semibold">Khuyến Mãi &amp; Voucher</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#222222] tracking-tight flex items-center gap-2.5">
              <span>Quản Lý Voucher Gian Hàng</span>
              <span className="text-base font-semibold px-2.5 py-0.5 rounded-full bg-orange-100 text-[#CE5E20] border border-orange-200">
                Voucher gian hàng
              </span>
            </h1>
            <p className="text-sm text-[#737373] mt-0.5">
              Tạo và quản lý các mã giảm giá cho toàn bộ Shop hoặc cho sản phẩm cụ thể, do Shop tự tài trợ
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setPromoToEdit(null)
              setIsModalOpen(true)
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-base font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Icon name="add" className="size-4" />
            <span>Tạo Voucher Mới</span>
          </button>
        </div>

        {/* Metrics Overview */}
        <SellerPromotionMetrics promotions={promotions} />

        {/* Promotion Table */}
        {isLoading ? (
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-12 text-center text-sm text-[#737373]">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#E46E2E] border-t-transparent mb-3" />
            <p className="font-semibold text-[#222222]">Đang tải danh sách voucher gian hàng...</p>
          </div>
        ) : (
          <SellerPromotionTable
            promotions={promotions}
            onEdit={(promo) => {
              setPromoToEdit(promo)
              setIsModalOpen(true)
            }}
            onView={(promo) => {
              setSelectedPromoForDetail(promo)
            }}
            onToggleStatus={handleToggleStatus}
            onDelete={handleDelete}
          />
        )}
      </main>

      {/* Create / Edit Modal */}
      <CreateSellerPromotionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setPromoToEdit(null)
        }}
        promoToEdit={promoToEdit}
        onSavePromotion={handleSavePromotion}
      />

      {/* Detail Drawer */}
      <SellerPromotionDetailDrawer
        isOpen={Boolean(selectedPromoForDetail)}
        onClose={() => setSelectedPromoForDetail(null)}
        promotion={selectedPromoForDetail}
        onEdit={(promo) => {
          setSelectedPromoForDetail(null)
          setPromoToEdit(promo)
          setIsModalOpen(true)
        }}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
      />

      <SellerFooter />
    </div>
  )
}

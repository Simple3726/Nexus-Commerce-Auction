import { useState, useMemo, useEffect, useCallback } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { InventorySummaryHero } from '../../components/seller/inventory/InventorySummaryHero'
import { InventoryFilterToolbar } from '../../components/seller/inventory/InventoryFilterToolbar'
import { InventoryTable } from '../../components/seller/inventory/InventoryTable'
import { AdjustStockModal } from '../../components/seller/inventory/AdjustStockModal'
import { BatchRestockModal } from '../../components/seller/inventory/BatchRestockModal'
import { InventoryAuditModal } from '../../components/seller/inventory/InventoryAuditModal'
import {
  getSellerInventory,
  adjustInventoryStock,
  batchAdjustInventoryStock,
  getInventoryAuditLogs,
} from '../../api/seller/inventory'
import { navigate } from '../../utils/navigation'

export const ALL_INVENTORY_CATEGORIES = 'ALL_CATEGORIES'

export function SellerInventoryPage() {
  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [auditState, setAuditState] = useState({
    items: [],
    page: 1,
    totalPages: 1,
    totalElements: 0,
    loading: false,
    error: null,
  })
  const [auditPage, setAuditPage] = useState(1)
  const [auditType, setAuditType] = useState('ALL')
  const [auditSearch, setAuditSearch] = useState('')

  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const tabParam = params.get('tab')
      if (
        tabParam &&
        ['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'].includes(tabParam.toUpperCase())
      ) {
        return tabParam.toUpperCase()
      }
    }
    return 'ALL'
  })

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState(ALL_INVENTORY_CATEGORIES)
  const [sortBy, setSortBy] = useState('LOWEST_STOCK')
  const [selectedIds, setSelectedIds] = useState([])
  const [toastMessage, setToastMessage] = useState(null)

  // Modals state
  const [adjustTargetProduct, setAdjustTargetProduct] = useState(null)
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false)
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false)

  const showToast = useCallback((message) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }, [])

  const loadInventory = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true)
    }
    setLoadError(null)
    try {
      const res = await getSellerInventory()
      setProducts(Array.isArray(res?.items) ? res.items : [])
    } catch (err) {
      setLoadError(err?.message || 'Không thể tải danh sách tồn kho từ máy chủ.')
    } finally {
      if (!silent) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    getSellerInventory()
      .then((res) => {
        if (!active) return
        setProducts(Array.isArray(res?.items) ? res.items : [])
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err?.message || 'Không thể tải danh sách tồn kho từ máy chủ.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isAuditModalOpen) return
    let active = true

    Promise.resolve().then(() => {
      if (active) {
        setAuditState((prev) => ({ ...prev, loading: true, error: null }))
      }
    })

    getInventoryAuditLogs({
      page: auditPage,
      size: 10,
      type: auditType,
      search: auditSearch,
    })
      .then((res) => {
        if (!active) return
        setAuditState({
          items: res.items || [],
          page: res.page || auditPage,
          totalPages: res.totalPages || 1,
          totalElements: res.totalElements ?? (res.items?.length || 0),
          loading: false,
          error: null,
        })
      })
      .catch((err) => {
        if (!active) return
        setAuditState((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || 'Không thể tải lịch sử biến động kho.',
        }))
      })

    return () => {
      active = false
    }
  }, [isAuditModalOpen, auditPage, auditType, auditSearch])

  // Calculate live KPI statistics from quantityOnHand & lowStockThreshold
  const stats = useMemo(() => {
    const total = products.length
    const lowStock = products.filter((p) => {
      const onHand = Number(p.quantityOnHand ?? p.stock) || 0
      const threshold = Number(p.lowStockThreshold) || 5
      return onHand > 0 && onHand <= threshold
    }).length
    const outOfStock = products.filter(
      (p) => (Number(p.quantityOnHand ?? p.stock) || 0) === 0
    ).length
    const inStock = products.filter((p) => {
      const onHand = Number(p.quantityOnHand ?? p.stock) || 0
      const threshold = Number(p.lowStockThreshold) || 5
      return onHand > threshold
    }).length

    const totalUnits = products.reduce(
      (acc, p) => acc + (Number(p.quantityOnHand ?? p.stock) || 0),
      0
    )
    const totalValuation = products.reduce(
      (acc, p) =>
        acc +
        (Number(p.quantityOnHand ?? p.stock) || 0) * (Number(p.displayPrice || p.price) || 0),
      0
    )

    return { total, inStock, lowStock, outOfStock, totalUnits, totalValuation }
  }, [products])

  // Extract unique categories
  const categories = useMemo(() => {
    const set = new Set()
    products.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return Array.from(set).sort()
  }, [products])

  // Filter & sort products
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const onHand = Number(p.quantityOnHand ?? p.stock) || 0
        const threshold = Number(p.lowStockThreshold) || 5

        if (activeTab === 'IN_STOCK' && onHand <= threshold) return false
        if (activeTab === 'LOW_STOCK' && !(onHand > 0 && onHand <= threshold)) return false
        if (activeTab === 'OUT_OF_STOCK' && onHand !== 0) return false

        if (selectedCategory !== ALL_INVENTORY_CATEGORIES && p.category !== selectedCategory) {
          return false
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim()
          const matchName = p.name?.toLowerCase().includes(q)
          const matchSku = p.sku?.toLowerCase().includes(q)
          const matchCat = p.category?.toLowerCase().includes(q)
          if (!matchName && !matchSku && !matchCat) return false
        }

        return true
      })
      .sort((a, b) => {
        const stockA = Number(a.quantityOnHand ?? a.stock) || 0
        const stockB = Number(b.quantityOnHand ?? b.stock) || 0
        const priceA = Number(a.displayPrice || a.price) || 0
        const priceB = Number(b.displayPrice || b.price) || 0

        if (sortBy === 'LOWEST_STOCK') return stockA - stockB
        if (sortBy === 'HIGHEST_STOCK') return stockB - stockA
        if (sortBy === 'HIGHEST_VALUE') return stockB * priceB - stockA * priceA
        if (sortBy === 'NAME_ASC') return (a.name || '').localeCompare(b.name || '')
        if (sortBy === 'SKU_ASC') return (a.sku || '').localeCompare(b.sku || '')
        return 0
      })
  }, [products, activeTab, selectedCategory, searchQuery, sortBy])

  // Multi-select handlers
  const handleToggleSelect = (skuId) => {
    setSelectedIds((prev) =>
      prev.includes(skuId) ? prev.filter((item) => item !== skuId) : [...prev, skuId]
    )
  }

  const handleSelectAll = (ids) => {
    setSelectedIds(ids)
  }

  // Inline stock stepper change -> POST /api/v1/seller/inventory/adjust
  const handleInlineStockChange = async (skuId, newStock) => {
    const target = products.find((p) => (p.skuId || p.id) === skuId)
    const prevStock = Number(target?.quantityOnHand ?? target?.stock) || 0
    setProducts((prev) =>
      prev.map((p) =>
        (p.skuId || p.id) === skuId
          ? { ...p, quantityOnHand: newStock, stock: newStock }
          : p
      )
    )
    try {
      const result = await adjustInventoryStock({
        skuId,
        newStock,
        reason: 'Điều chỉnh nhanh trực tiếp trên bảng',
        notes: `Cập nhật tồn kho cho mã ${target?.sku || skuId}`,
      })
      const confirmed = result?.newStock ?? newStock
      setProducts((prev) =>
        prev.map((p) =>
          (p.skuId || p.id) === skuId
            ? {
                ...(result?.item ? { ...p, ...result.item } : p),
                quantityOnHand: confirmed,
                stock: confirmed,
              }
            : p
        )
      )
      showToast(`Đã cập nhật tồn kho "${target?.name || 'sản phẩm'}" thành ${confirmed} sản phẩm`)
    } catch (err) {
      setProducts((prev) =>
        prev.map((p) =>
          (p.skuId || p.id) === skuId
            ? { ...p, quantityOnHand: prevStock, stock: prevStock }
            : p
        )
      )
      showToast(err?.message || 'Không thể cập nhật tồn kho')
    }
  }

  // Confirm single adjust modal -> POST /api/v1/seller/inventory/adjust
  const handleConfirmAdjust = async ({ skuId, newStock, reason, notes }) => {
    const target = products.find((p) => (p.skuId || p.id) === skuId)
    const prevStock = Number(target?.quantityOnHand ?? target?.stock) || 0
    const result = await adjustInventoryStock({ skuId, newStock, reason, notes })
    const confirmed = result?.newStock ?? newStock
    setProducts((prev) =>
      prev.map((p) =>
        (p.skuId || p.id) === skuId
          ? {
              ...(result?.item ? { ...p, ...result.item } : p),
              quantityOnHand: confirmed,
              stock: confirmed,
            }
          : p
      )
    )
    showToast(
      `Đã cập nhật tồn kho "${target?.name || result?.item?.name || 'SKU'}": ${
        result?.previousStock ?? prevStock
      } → ${confirmed} sản phẩm`
    )
  }

  // Confirm batch restock modal -> POST /api/v1/seller/inventory/batch-adjust
  const handleConfirmBatch = async ({ items }) => {
    if (!Array.isArray(items) || items.length === 0) return
    await batchAdjustInventoryStock(items)
    await loadInventory({ silent: true })
    showToast(`Đã áp dụng điều chỉnh tồn kho cho ${items.length} mã SKU`)
    setSelectedIds([])
  }

  // Quick add stock buttons (+10 / +50) -> POST /api/v1/seller/inventory/batch-adjust
  const handleQuickAddStock = async (delta) => {
    if (selectedIds.length === 0) return
    try {
      const items = selectedIds.map((skuId) => ({
        skuId,
        delta,
        reason: `Nhập nhanh +${delta} đơn vị`,
      }))
      await batchAdjustInventoryStock(items)
      await loadInventory({ silent: true })
      showToast(`Đã cộng +${delta} đơn vị cho ${selectedIds.length} mã SKU đã chọn`)
      setSelectedIds([])
    } catch (err) {
      showToast(err?.message || 'Không thể bổ sung tồn kho')
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    if (products.length === 0) {
      showToast('Chưa có dữ liệu tồn kho để xuất tệp')
      return
    }

    const headers = [
      'Mã SKU',
      'Tên sản phẩm',
      'Danh mục',
      'Đơn giá (VNĐ)',
      'Tồn thực tế (On-hand)',
      'Đang giữ (Reserved)',
      'Ngưỡng cảnh báo',
      'Trạng thái',
      'Giá trị tồn kho (VNĐ)',
    ]
    const rows = products.map((p) => {
      const onHand = Number(p.quantityOnHand ?? p.stock) || 0
      const reserved = Number(p.quantityReserved) || 0
      const threshold = Number(p.lowStockThreshold) || 5
      const price = Number(p.displayPrice || p.price) || 0
      const status = onHand === 0 ? 'Hết hàng' : onHand <= threshold ? 'Sắp hết hàng' : 'Còn hàng'
      return [
        `"${p.sku || ''}"`,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${p.category || 'Chung'}"`,
        price,
        onHand,
        reserved,
        threshold,
        status,
        onHand * price,
      ].join(',')
    })

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `bao_cao_ton_kho_nexus_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Đã xuất báo cáo tồn kho CSV thành công')
  }

  const selectedProducts = useMemo(() => {
    return products.filter((p) => selectedIds.includes(p.skuId || p.id))
  }, [products, selectedIds])

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-[#1A1A1A]">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-[#1A1A1A] text-white text-xs font-semibold rounded-xl shadow-lg animate-in fade-in slide-in-from-top-2 duration-150">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Seller Hub Header - activeTab is 'inventory' */}
      <SellerHeader
        activeTab="inventory"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'inventory') navigate('/seller/inventory')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'auctions') navigate('/seller/auctions')
        }}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* KPI Hero Section */}
        <InventorySummaryHero
          stats={stats}
          onRefresh={() => {
            loadInventory()
            showToast('Đang đồng bộ số liệu tồn kho mới nhất')
          }}
          onOpenAuditLogs={() => {
            setAuditPage(1)
            setIsAuditModalOpen(true)
          }}
          onOpenBatchRestock={() => {
            if (selectedIds.length === 0) {
              const needy = products.filter(
                (p) =>
                  (Number(p.quantityOnHand ?? p.stock) || 0) <=
                  (Number(p.lowStockThreshold) || 5)
              )
              setSelectedIds(needy.map((p) => p.skuId || p.id))
            }
            setIsBatchModalOpen(true)
          }}
          onExportCsv={handleExportCsv}
          selectedCount={selectedIds.length}
        />

        {/* Filter and Search Toolbar */}
        <InventoryFilterToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          stats={stats}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          categories={categories}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
          selectedCount={selectedIds.length}
          onClearSelection={() => setSelectedIds([])}
          onQuickAddStock={handleQuickAddStock}
          onOpenBatchRestock={() => setIsBatchModalOpen(true)}
        />

        {/* Inventory SKUs Table */}
        <InventoryTable
          products={filteredProducts}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onSelectAll={handleSelectAll}
          onInlineStockChange={handleInlineStockChange}
          onOpenAdjustModal={(p) => setAdjustTargetProduct(p)}
          onClearFilters={() => {
            setActiveTab('ALL')
            setSearchQuery('')
            setSelectedCategory(ALL_INVENTORY_CATEGORIES)
            setSortBy('LOWEST_STOCK')
          }}
          isLoading={isLoading}
          error={loadError}
          onRetry={() => loadInventory()}
        />
      </main>

      {/* Single SKU Stock Adjustment Modal */}
      {adjustTargetProduct && (
        <AdjustStockModal
          key={adjustTargetProduct.skuId || adjustTargetProduct.id}
          isOpen={Boolean(adjustTargetProduct)}
          onClose={() => setAdjustTargetProduct(null)}
          product={adjustTargetProduct}
          onConfirm={handleConfirmAdjust}
        />
      )}

      {/* Batch Restock Modal */}
      <BatchRestockModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        selectedProducts={selectedProducts}
        onConfirmBatch={handleConfirmBatch}
      />

      {/* Inventory Audit History Modal (Paginated Server Logs) */}
      <InventoryAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        logs={auditState.items}
        page={auditState.page}
        totalPages={auditState.totalPages}
        totalElements={auditState.totalElements}
        movementType={auditType}
        search={auditSearch}
        isLoading={auditState.loading}
        error={auditState.error}
        onPageChange={(nextPage) => setAuditPage(nextPage)}
        onMovementTypeChange={(nextType) => {
          setAuditType(nextType)
          setAuditPage(1)
        }}
        onSearchChange={(q) => {
          setAuditSearch(q)
          setAuditPage(1)
        }}
      />

      {/* Seller Portal Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerInventoryPage

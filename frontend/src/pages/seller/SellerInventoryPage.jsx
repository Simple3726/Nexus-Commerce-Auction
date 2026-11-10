import { useState, useMemo, useEffect } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { InventorySummaryHero } from '../../components/seller/inventory/InventorySummaryHero'
import { InventoryFilterToolbar } from '../../components/seller/inventory/InventoryFilterToolbar'
import { InventoryTable } from '../../components/seller/inventory/InventoryTable'
import { AdjustStockModal } from '../../components/seller/inventory/AdjustStockModal'
import { BatchRestockModal } from '../../components/seller/inventory/BatchRestockModal'
import { InventoryAuditModal } from '../../components/seller/inventory/InventoryAuditModal'
import {
  getStoredSellerProducts,
  getSellerProducts,
} from '../../api/seller/products'
import {
  adjustProductStock,
  batchAdjustProductStock,
  getStoredInventoryAuditLogs,
} from '../../api/seller/inventory'
import { navigate } from '../../utils/navigation'

export const ALL_INVENTORY_CATEGORIES = 'ALL_CATEGORIES'

export function SellerInventoryPage() {
  const [products, setProducts] = useState(() => getStoredSellerProducts())
  const [auditLogs, setAuditLogs] = useState(() => getStoredInventoryAuditLogs())

  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const tabParam = params.get('tab')
      if (tabParam && ['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'].includes(tabParam.toUpperCase())) {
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

  const showToast = (message) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }

  useEffect(() => {
    let isCancelled = false

    const loadLiveProducts = async () => {
      try {
        const live = await getSellerProducts()
        if (!isCancelled && Array.isArray(live) && live.length > 0) {
          setProducts((prev) => {
            const prevMap = new Map(prev.map((p) => [p.id, p]))
            return live.map((p) => {
              const current = prevMap.get(p.id)
              return {
                ...p,
                stock:
                  current?.stock !== undefined
                    ? current.stock
                    : p.stock !== undefined
                    ? p.stock
                    : 10,
                lowStockThreshold:
                  current?.lowStockThreshold !== undefined
                    ? current.lowStockThreshold
                    : p.lowStockThreshold !== undefined
                    ? p.lowStockThreshold
                    : 5,
              }
            })
          })
        }
      } catch (err) {
        console.warn('Failed to load seller products for inventory:', err)
      }
    }

    loadLiveProducts()

    const handleProductsUpdate = (e) => {
      if (Array.isArray(e?.detail)) {
        setProducts(e.detail)
      }
    }

    const handleAuditUpdate = (e) => {
      if (Array.isArray(e?.detail)) {
        setAuditLogs(e.detail)
      }
    }

    window.addEventListener('nexus_seller_products_updated', handleProductsUpdate)
    window.addEventListener('nexus_inventory_audit_updated', handleAuditUpdate)

    return () => {
      isCancelled = true
      window.removeEventListener('nexus_seller_products_updated', handleProductsUpdate)
      window.removeEventListener('nexus_inventory_audit_updated', handleAuditUpdate)
    }
  }, [])

  // Calculate live KPI statistics
  const stats = useMemo(() => {
    const total = products.length
    const lowStock = products.filter(
      (p) => Number(p.stock) > 0 && Number(p.stock) <= (Number(p.lowStockThreshold) || 5)
    ).length
    const outOfStock = products.filter((p) => Number(p.stock) === 0).length
    const inStock = products.filter(
      (p) => Number(p.stock) > (Number(p.lowStockThreshold) || 5)
    ).length

    const totalUnits = products.reduce((acc, p) => acc + (Number(p.stock) || 0), 0)
    const totalValuation = products.reduce(
      (acc, p) => acc + (Number(p.stock) || 0) * (Number(p.displayPrice || p.price) || 0),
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
        const stock = Number(p.stock) || 0
        const threshold = Number(p.lowStockThreshold) || 5

        // Status tab filter
        if (activeTab === 'IN_STOCK' && stock <= threshold) return false
        if (activeTab === 'LOW_STOCK' && !(stock > 0 && stock <= threshold)) return false
        if (activeTab === 'OUT_OF_STOCK' && stock !== 0) return false

        // Category filter
        if (selectedCategory !== ALL_INVENTORY_CATEGORIES && p.category !== selectedCategory) {
          return false
        }

        // Search filter (name, sku, category)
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
        const stockA = Number(a.stock) || 0
        const stockB = Number(b.stock) || 0
        const priceA = Number(a.displayPrice || a.price) || 0
        const priceB = Number(b.displayPrice || b.price) || 0

        if (sortBy === 'LOWEST_STOCK') {
          return stockA - stockB
        }
        if (sortBy === 'HIGHEST_STOCK') {
          return stockB - stockA
        }
        if (sortBy === 'HIGHEST_VALUE') {
          return stockB * priceB - stockA * priceA
        }
        if (sortBy === 'NAME_ASC') {
          return (a.name || '').localeCompare(b.name || '')
        }
        if (sortBy === 'SKU_ASC') {
          return (a.sku || '').localeCompare(b.sku || '')
        }
        return 0
      })
  }, [products, activeTab, selectedCategory, searchQuery, sortBy])

  // Multi-select handlers
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSelectAll = (ids) => {
    setSelectedIds(ids)
  }

  // Inline stock stepper change
  const handleInlineStockChange = async (productId, newStock) => {
    try {
      const product = products.find((p) => p.id === productId)
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, stock: newStock } : p))
      )
      await adjustProductStock(productId, {
        newStock,
        reason: 'Điều chỉnh nhanh trực tiếp trên bảng',
        notes: `Cập nhật tồn kho cho mã ${product?.sku || productId}`,
      })
      showToast(`Đã cập nhật tồn kho "${product?.name || 'sản phẩm'}" thành ${newStock} sản phẩm`)
    } catch (err) {
      showToast(err?.message || 'Không thể cập nhật tồn kho')
    }
  }

  // Confirm single adjust modal
  const handleConfirmAdjust = async (payload) => {
    try {
      const result = await adjustProductStock(payload.productId, payload)
      setProducts((prev) =>
        prev.map((p) =>
          p.id === payload.productId
            ? {
                ...p,
                stock: result.newStock,
                lowStockThreshold:
                  payload.lowStockThreshold !== undefined
                    ? payload.lowStockThreshold
                    : p.lowStockThreshold,
              }
            : p
        )
      )
      showToast(
        `Đã cập nhật tồn kho "${result.product.name}": ${result.previousStock} → ${result.newStock} sản phẩm`
      )
    } catch (err) {
      showToast(err?.message || 'Không thể điều chỉnh tồn kho')
    }
  }

  // Confirm batch restock
  const handleConfirmBatch = async ({ delta, newThreshold, reason, notes }) => {
    if (selectedIds.length === 0) return
    try {
      await batchAdjustProductStock(selectedIds, { delta, newThreshold, reason, notes })
      showToast(`Đã áp dụng điều chỉnh tồn kho cho ${selectedIds.length} mã SKU`)
      setSelectedIds([])
    } catch (err) {
      showToast(err?.message || 'Không thể áp dụng điều chỉnh hàng loạt')
    }
  }

  // Quick add stock buttons (+10 / +50)
  const handleQuickAddStock = async (delta) => {
    if (selectedIds.length === 0) return
    try {
      await batchAdjustProductStock(selectedIds, {
        delta,
        reason: `Nhập nhanh +${delta} đơn vị`,
        notes: 'Bổ sung tồn kho hàng loạt từ thanh công cụ',
      })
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

    const headers = ['Mã SKU', 'Tên sản phẩm', 'Danh mục', 'Đơn giá (VNĐ)', 'Tồn kho khả dụng', 'Ngưỡng cảnh báo', 'Trạng thái', 'Giá trị tồn kho (VNĐ)']
    const rows = products.map((p) => {
      const stock = Number(p.stock) || 0
      const threshold = Number(p.lowStockThreshold) || 5
      const price = Number(p.displayPrice || p.price) || 0
      const status = stock === 0 ? 'Hết hàng' : stock <= threshold ? 'Sắp hết hàng' : 'Còn hàng'
      return [
        `"${p.sku || ''}"`,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${p.category || 'Chung'}"`,
        price,
        stock,
        threshold,
        status,
        stock * price,
      ].join(',')
    })

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n')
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
    return products.filter((p) => selectedIds.includes(p.id))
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
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* KPI Hero Section */}
        <InventorySummaryHero
          stats={stats}
          onRefresh={() => {
            setProducts(getStoredSellerProducts())
            setAuditLogs(getStoredInventoryAuditLogs())
            showToast('Đã làm mới số liệu tồn kho')
          }}
          onOpenAuditLogs={() => setIsAuditModalOpen(true)}
          onOpenBatchRestock={() => {
            if (selectedIds.length === 0) {
              const needy = products.filter(
                (p) => Number(p.stock) <= (Number(p.lowStockThreshold) || 5)
              )
              setSelectedIds(needy.map((p) => p.id))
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
        />
      </main>

      {/* Single SKU Stock Adjustment Modal */}
      {adjustTargetProduct && (
        <AdjustStockModal
          key={adjustTargetProduct.id}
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

      {/* Inventory Audit History Modal */}
      <InventoryAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        logs={auditLogs}
      />

      {/* Seller Portal Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerInventoryPage

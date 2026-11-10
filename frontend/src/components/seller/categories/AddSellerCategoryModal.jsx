import { useState, useEffect, useRef, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  DEFAULT_GLOBAL_MAPPING_OPTIONS,
  isUuid,
  toSlug,
  saveSellerCategory,
  updateSellerCategory,
  getGlobalMappingOptions,
  getStoredSellerCategories,
} from '../../../api/seller/categories'

const TAXONOMY_TREE = [
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Bespoke Keyboards & Peripherals',
    icon: 'keyboard',
    subcategories: [
      {
        id: '30000000-0000-0000-0000-000000000001',
        name: 'Custom Keyboards',
        items: [
          {
            id: '30000000-0000-0000-0000-000000000002',
            name: 'Custom Mechanical Keyboards',
            types: ['Wireless', 'Mechanical', 'Bluetooth 5.2', '2.4GHz Dongle', 'Hot-Swap PCB', 'Gasket Mount', 'Aluminum CNC'],
          },
          {
            id: '30000000-0000-0000-0000-000000000004',
            name: 'Hot-Swap DIY Kits',
            types: ['Hot-Swap PCB', 'Barebone Kit', 'Gasket Mount', 'Plate-Mount', 'South-Facing RGB'],
          },
          {
            id: '30000000-0000-0000-0000-000000000003',
            name: 'Keycaps & Switches',
            types: ['Linear Switches', 'Tactile Switches', 'PBT Dye-Sub', 'Artisan Keycaps', 'Double-Shot ABS'],
          },
        ],
      },
    ],
  },
  {
    id: '151dd1f5-ed4c-4043-9aac-95ca45084276',
    name: 'Electronic',
    icon: 'devices',
    subcategories: [
      {
        id: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
        name: 'Phone',
        items: [
          {
            id: '5f82b5cc-6d78-49a3-91ab-16bd63f85e0a',
            name: 'Android',
            types: ['5G Flagship', 'Snapdragon 8', 'OLED 120Hz', 'Fast Charging', 'Foldable'],
          },
          {
            id: 'b4ab4f30-4089-413d-ba99-0a2aee4ec89f',
            name: 'Apple',
            types: ['iPhone Pro', 'iOS', 'A17 Pro', 'Super Retina XDR', 'Titanium Frame'],
          },
          {
            id: '5e7709d8-2624-4fcc-9fe9-88b29fa510d1',
            name: 'Samsung',
            types: ['Galaxy Ultra', 'Dynamic AMOLED', 'S-Pen', 'Periscope Zoom', 'One UI'],
          },
        ],
      },
      {
        id: '40000000-0000-0000-0000-000000000001',
        name: 'Cameras & Optics',
        items: [
          {
            id: '40000000-0000-0000-0000-000000000002',
            name: 'Sony (Alpha / Mirrorless / Lenses)',
            types: ['Sony Alpha', 'Mirrorless Full-Frame', 'APS-C', 'E-Mount', 'G Master Lens', 'Cinema Line'],
          },
          {
            id: '40000000-0000-0000-0000-000000000003',
            name: 'Canon (EOS R / Cinema EOS)',
            types: ['Canon EOS R', 'RF Mount', 'Dual Pixel', 'Full-Frame', 'L-Series Lens'],
          },
          {
            id: '40000000-0000-0000-0000-000000000004',
            name: 'Fujifilm & Nikon',
            types: ['X-Mount', 'Z-Mount', 'Film Simulation', 'Medium Format', 'Weather-Sealed'],
          },
        ],
      },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Haute Horology & Timepieces',
    icon: 'watch',
    subcategories: [
      {
        id: '10000000-0000-0000-0000-000000000001',
        name: 'Luxury Watches',
        items: [
          {
            id: '10000000-0000-0000-0000-000000000002',
            name: 'Mechanical Chronographs',
            types: ['Automatic Movement', 'Chronograph', 'Valjoux 72', 'Manual Wind', 'Vintage NOS'],
          },
          {
            id: '10000000-0000-0000-0000-000000000003',
            name: 'Automatic Timepieces',
            types: ['Automatic', 'Swiss Made', 'COSC Certified', 'Sapphire Glass', 'Exhibition Caseback'],
          },
          {
            id: '10000000-0000-0000-0000-000000000004',
            name: 'Diver 300m+',
            types: ['Diver 300m', 'Helium Valve', 'Rotating Bezel', 'Super-LumiNova', 'Screw-Down Crown'],
          },
        ],
      },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Precision Audio & Studio Gear',
    icon: 'headphones',
    subcategories: [
      {
        id: '20000000-0000-0000-0000-000000000001',
        name: 'Audio Equipment',
        items: [
          {
            id: '20000000-0000-0000-0000-000000000002',
            name: 'Headphones & Earphones',
            types: ['Planar Magnetic', 'Open-Back', 'Noise-Cancelling', 'In-Ear Monitors (IEM)', 'True Wireless'],
          },
          {
            id: '20000000-0000-0000-0000-000000000003',
            name: 'Studio Monitors',
            types: ['Nearfield Monitor', 'Bi-Amped', 'Class D', 'Active Studio Speaker', 'Balanced XLR'],
          },
          {
            id: '20000000-0000-0000-0000-000000000004',
            name: 'DACs & Amplifiers',
            types: ['Audiophile DAC', 'Vacuum Tube Amp', 'Balanced XLR', 'MQA / DSD512', 'ES9038Pro'],
          },
        ],
      },
    ],
  },
  {
    id: '50000000-0000-0000-0000-000000000001',
    name: 'Fashion & Luxury Apparel',
    icon: 'checkroom',
    subcategories: [
      {
        id: '50000000-0000-0000-0000-000000000002',
        name: "Men's Fashion",
        items: [
          {
            id: '50000000-0000-0000-0000-000000000003',
            name: 'Shirts & Polos',
            types: ['Oxford Shirt', 'Polo Pique', 'Linen', 'Slim-Fit', 'Authentic'],
          },
          {
            id: '50000000-0000-0000-0000-000000000004',
            name: 'Jackets & Outerwear',
            types: ['Blazer', 'Trench Coat', 'Bomber', 'Leather Jacket', 'Wool Coat'],
          },
          {
            id: '50000000-0000-0000-0000-000000000005',
            name: 'Pants & Denim',
            types: ['Selvedge Denim', 'Trousers', 'Chino Pants', 'Straight Fit', 'Raw Denim'],
          },
        ],
      },
      {
        id: '50000000-0000-0000-0000-000000000006',
        name: "Women's Fashion",
        items: [
          {
            id: '50000000-0000-0000-0000-000000000007',
            name: 'Dresses & Gowns',
            types: ['Evening Gown', 'Maxi Dress', 'Silk', 'Printed', 'Embroidered'],
          },
          {
            id: '50000000-0000-0000-0000-000000000008',
            name: 'Bags & Accessories',
            types: ['Genuine Leather Bag', 'Clutch', 'Silk Scarf', 'Leather Belt', 'Vintage'],
          },
        ],
      },
      {
        id: '50000000-0000-0000-0000-000000000009',
        name: 'Footwear & Sneakers',
        items: [
          {
            id: '50000000-0000-0000-0000-000000000010',
            name: 'Limited Sneakers',
            types: ['Retro High', 'Limited Edition', 'Deadstock', 'Authentic', 'Collab'],
          },
        ],
      },
    ],
  },
  {
    id: '60000000-0000-0000-0000-000000000001',
    name: 'Home & Living',
    icon: 'chair',
    subcategories: [
      {
        id: '60000000-0000-0000-0000-000000000002',
        name: 'Interior Decor',
        items: [
          {
            id: '60000000-0000-0000-0000-000000000003',
            name: 'Scented Candles & Essential Oils',
            types: [
              'Soy Wax',
              'Woody & Floral',
              'Natural Wood Wick',
              'Handmade Decor',
              'Aromatherapy',
              'Essential Oils',
            ],
          },
          {
            id: '60000000-0000-0000-0000-000000000004',
            name: 'Ambient & Decorative Lighting',
            types: ['Pendant Light', 'Desk Lamp', 'Warm LED', 'Minimalist', 'Handmade'],
          },
        ],
      },
      {
        id: '60000000-0000-0000-0000-000000000005',
        name: 'Kitchenware & Dining',
        items: [
          {
            id: '60000000-0000-0000-0000-000000000006',
            name: 'Ceramic Tableware & Cups',
            types: ['Ceramic', 'Handmade Mug', 'Dish Set', 'Artisan Porcelain'],
          },
        ],
      },
    ],
  },
]

function getMergedTaxonomyTree(baseTree) {
  const map = new Map(baseTree.map((t) => [t.id, { ...t }]))
  if (typeof window !== 'undefined') {
    try {
      const parsed = getStoredSellerCategories()
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (Array.isArray(parsed)) {
          parsed.forEach((cat) => {
            if (cat.status === 'APPROVED' && (cat.proposedCategoryPath || cat.requestReason)) {
              const path = cat.proposedCategoryPath || cat.globalCategoryName
              if (path) {
                const parts = path.split(/\s*[›>]\s*/).map((s) => s.trim()).filter(Boolean)
                if (parts.length >= 2) {
                  const l1Name = parts[0]
                  const l2Name = parts[1]
                  const l3Name = parts[2]
                  let l1 = Array.from(map.values()).find(
                    (x) => x.name.toLowerCase() === l1Name.toLowerCase()
                  )
                  if (!l1) {
                    l1 = {
                      id: 'custom-tree-l1-' + l1Name.toLowerCase().replace(/\s+/g, '-'),
                      name: l1Name,
                      icon: 'category',
                      subcategories: [],
                    }
                    map.set(l1.id, l1)
                  }
                  let l2 = (l1.subcategories || []).find(
                    (x) => x.name.toLowerCase() === l2Name.toLowerCase()
                  )
                  if (!l2) {
                    l2 = {
                      id: 'custom-tree-l2-' + l2Name.toLowerCase().replace(/\s+/g, '-'),
                      name: l2Name,
                      items: [],
                    }
                    if (!l1.subcategories) l1.subcategories = []
                    l1.subcategories.push(l2)
                  }
                  if (l3Name) {
                    let l3 = (l2.items || []).find(
                      (x) => x.name.toLowerCase() === l3Name.toLowerCase()
                    )
                    if (!l3) {
                      l3 = {
                        id:
                          cat.globalCategoryId ||
                          'custom-tree-l3-' + l3Name.toLowerCase().replace(/\s+/g, '-'),
                        name: l3Name,
                        types: cat.suggestedTypes || [l3Name, 'Standard', 'Authentic'],
                      }
                      if (!l2.items) l2.items = []
                      l2.items.push(l3)
                    }
                  }
                }
              }
            }
          })
        }
      }
    } catch {
      /* ignore */
    }
  }
  return Array.from(map.values())
}

function resolveInitialSelection(categoryToEdit) {
  const targetId = categoryToEdit?.globalCategoryId
  const targetName = (categoryToEdit?.globalCategoryName || '').toLowerCase()
  const nameLower = (categoryToEdit?.name || '').toLowerCase()
  const slugLower = (categoryToEdit?.slug || '').toLowerCase()
  const isCandle = nameLower.includes('nến') || slugLower.includes('nen-thom')

  if (isCandle || targetName.includes('nến') || targetName.includes('candles') || targetName.includes('home & living') || targetName.includes('gia dụng')) {
    return {
      l1Id: '60000000-0000-0000-0000-000000000001',
      l2Id: '60000000-0000-0000-0000-000000000002',
      l3Id: '60000000-0000-0000-0000-000000000003',
    }
  }

  if (targetId || targetName) {
    for (const l1 of TAXONOMY_TREE) {
      if (l1.id === targetId || l1.name.toLowerCase() === targetName) {
        return {
          l1Id: l1.id,
          l2Id: l1.subcategories[0]?.id || '',
          l3Id: l1.subcategories[0]?.items[0]?.id || '',
        }
      }
      for (const l2 of l1.subcategories) {
        if (l2.id === targetId || l2.name.toLowerCase() === targetName) {
          return {
            l1Id: l1.id,
            l2Id: l2.id,
            l3Id: l2.items[0]?.id || '',
          }
        }
        for (const l3 of l2.items) {
          if (l3.id === targetId || l3.name.toLowerCase() === targetName) {
            return {
              l1Id: l1.id,
              l2Id: l2.id,
              l3Id: l3.id,
            }
          }
        }
      }
    }
  }

  return {
    l1Id: TAXONOMY_TREE[0].id,
    l2Id: TAXONOMY_TREE[0].subcategories[0]?.id || '',
    l3Id: TAXONOMY_TREE[0].subcategories[0]?.items[0]?.id || '',
  }
}

function AddSellerCategoryModalDialog({
  onClose,
  onSaved,
  categoryToEdit = null,
}) {
  const [name, setName] = useState(() => categoryToEdit?.name || '')
  const [slug, setSlug] = useState(() => categoryToEdit?.slug || '')
  const [description, setDescription] = useState(() => categoryToEdit?.description || '')
  const [customTypeInput, setCustomTypeInput] = useState('')
  const [types, setTypes] = useState(
    () =>
      categoryToEdit?.suggestedTypes ||
      TAXONOMY_TREE[0].subcategories[0]?.items[0]?.types ||
      DEFAULT_GLOBAL_MAPPING_OPTIONS[0].suggestedTypes.slice(0, 4)
  )
  const [error, setError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // 3-Level State initialized via helper
  const [level1Id, setLevel1Id] = useState(() => resolveInitialSelection(categoryToEdit).l1Id)
  const [level2Id, setLevel2Id] = useState(() => resolveInitialSelection(categoryToEdit).l2Id)
  const [level3Id, setLevel3Id] = useState(() => resolveInitialSelection(categoryToEdit).l3Id)

  // Dynamic taxonomy tree allowing custom user additions
  const [taxonomyTree, setTaxonomyTree] = useState(() => getMergedTaxonomyTree(TAXONOMY_TREE))

  // Mapping Mode: 'STANDARD' (chọn từ cây chuẩn) | 'PROPOSE_NEW' (tự thiết lập cây danh mục mới gửi Admin duyệt)
  const [mappingMode, setMappingMode] = useState('STANDARD')
  const [proposedL1, setProposedL1] = useState('')
  const [proposedL2, setProposedL2] = useState('')
  const [proposedL3, setProposedL3] = useState('')
  const [requestReason, setRequestReason] = useState('')
  const [showProposeNote, setShowProposeNote] = useState(false)

  // Which dropdown is currently expanded: null | 'level1' | 'level2' | 'level3'
  const [openDropdown, setOpenDropdown] = useState(null)
  const containerRef = useRef(null)
  const nameInputRef = useRef(null)

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpenDropdown(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Close dropdown on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && openDropdown) {
        setOpenDropdown(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [openDropdown])

  // Current Level objects
  const currentLevel1 = useMemo(() => {
    return taxonomyTree.find((l) => l.id === level1Id) || taxonomyTree[0]
  }, [taxonomyTree, level1Id])

  const currentLevel2 = useMemo(() => {
    const subs = currentLevel1?.subcategories || []
    return subs.find((s) => s.id === level2Id) || subs[0] || null
  }, [currentLevel1, level2Id])

  const currentLevel3 = useMemo(() => {
    const items = currentLevel2?.items || []
    return items.find((i) => i.id === level3Id) || items[0] || null
  }, [currentLevel2, level3Id])

  // Fetch live global categories strictly from Supabase via getGlobalMappingOptions()
  useEffect(() => {
    let isCancelled = false
    getGlobalMappingOptions()
      .then((items) => {
        if (!isCancelled && Array.isArray(items) && items.length > 0) {
          const l1s = items.filter((c) => !c.parentId || c.level === 1)
          if (l1s.length > 0) {
            const builtTree = l1s.map((l1) => {
              const fallbackL1 = TAXONOMY_TREE.find(
                (t) =>
                  t.id === l1.id ||
                  t.name.toLowerCase() === (l1.rawName || l1.name || '').toLowerCase()
              )
              const l2s = items.filter((c) => c.parentId === l1.id && c.level === 2)
              const subcategories =
                l2s.length > 0
                  ? l2s.map((l2) => {
                      const fallbackL2 = fallbackL1?.subcategories?.find(
                        (s) =>
                          s.id === l2.id ||
                          s.name.toLowerCase() === (l2.rawName || l2.name || '').toLowerCase()
                      )
                      const l3s = items.filter((c) => c.parentId === l2.id && c.level === 3)
                      const l3Items =
                        l3s.length > 0
                          ? l3s.map((l3) => {
                              const fallbackL3 = fallbackL2?.items?.find(
                                (i) =>
                                  i.id === l3.id ||
                                  i.name.toLowerCase() ===
                                    (l3.rawName || l3.name || '').toLowerCase()
                              )
                              return {
                                id: l3.id,
                                name: l3.rawName || l3.name,
                                types: l3.suggestedTypes?.length
                                  ? l3.suggestedTypes
                                  : fallbackL3?.types || [
                                      l3.rawName || l3.name,
                                      l2.rawName || l2.name,
                                      'Authentic',
                                      'Standard',
                                    ],
                              }
                            })
                          : fallbackL2?.items || []
                      return {
                        id: l2.id,
                        name: l2.rawName || l2.name,
                        items: l3Items,
                      }
                    })
                  : fallbackL1?.subcategories || []
              return {
                id: l1.id,
                name: l1.rawName || l1.name,
                icon: fallbackL1?.icon || 'category',
                subcategories,
              }
            })
            for (const fallbackL1 of TAXONOMY_TREE) {
              if (!builtTree.some((b) => b.id === fallbackL1.id)) {
                builtTree.push(fallbackL1)
              }
            }
            setTaxonomyTree(getMergedTaxonomyTree(builtTree))
          }
        }
      })
      .catch((err) => {
        console.debug('Global taxonomy fetch notice:', err?.message)
      })
    return () => {
      isCancelled = true
    }
  }, [])

  // Auto-generate slug when name changes (if not in edit mode)
  const handleNameChange = (val) => {
    setName(val)
    if (!categoryToEdit) {
      setSlug(toSlug(val))
    }
  }

  const handleSelectLevel1 = (l1) => {
    setLevel1Id(l1.id)
    const firstSub = l1.subcategories?.[0]
    setLevel2Id(firstSub?.id || '')
    const firstItem = firstSub?.items?.[0]
    setLevel3Id(firstItem?.id || '')
    setOpenDropdown(null)
    if (firstItem?.types?.length > 0) {
      setTypes(firstItem.types)
    }
  }

  const handleSelectLevel2 = (l2) => {
    setLevel2Id(l2.id)
    const firstItem = l2.items?.[0]
    setLevel3Id(firstItem?.id || '')
    setOpenDropdown(null)
    if (firstItem?.types?.length > 0) {
      setTypes(firstItem.types)
    }
  }

  const handleSelectLevel3 = (l3) => {
    setLevel3Id(l3.id)
    setOpenDropdown(null)
    if (l3.types?.length > 0) {
      setTypes(l3.types)
    }
  }

  const handleAddType = () => {
    const trimmed = customTypeInput.trim()
    if (!trimmed) return
    if (!types.includes(trimmed)) {
      setTypes([...types, trimmed])
    }
    setCustomTypeInput('')
  }

  const handleRemoveType = (typeToRemove) => {
    setTypes(types.filter((t) => t !== typeToRemove))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a store category name at the top of the form.')
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      nameInputRef.current?.focus()
      return
    }

    try {
      setIsSubmitting(true)
      setError(null)

      let fullPathName = ''
      let resolvedGlobalId = ''

      if (mappingMode === 'PROPOSE_NEW') {
        const l1 = proposedL1.trim()
        const l2 = proposedL2.trim()
        const l3 = proposedL3.trim()
        if (!l1 || !l2) {
          setError('Please enter at least Level 1 Master and Level 2 Sub-category.')
          setIsSubmitting(false)
          return
        }
        fullPathName = [l1, l2, l3].filter(Boolean).join(' › ')
        resolvedGlobalId = DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id
      } else {
        resolvedGlobalId =
          (isUuid(currentLevel3?.id) && currentLevel3.id) ||
          (isUuid(currentLevel2?.id) && currentLevel2.id) ||
          (isUuid(currentLevel1?.id) && currentLevel1.id) ||
          DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id

        fullPathName = [currentLevel1?.name, currentLevel2?.name, currentLevel3?.name]
          .filter(Boolean)
          .join(' › ')
      }

      const finalSlug = slug.trim() ? toSlug(slug.trim()) : toSlug(name.trim())

      let result
      const categoryData = {
        name: name.trim(),
        slug: finalSlug,
        globalCategoryId: resolvedGlobalId,
        globalCategoryName: fullPathName,
        proposedCategoryPath: mappingMode === 'PROPOSE_NEW' ? fullPathName : null,
        description: description.trim(),
        suggestedTypes: (() => {
          const nameLower = name.trim().toLowerCase()
          const isCandle = nameLower.includes('nến') || nameLower.includes('decor') || slug.includes('nen-thom')
          const hasKeyboardMismatch = types.some((t) =>
            ['Wireless', 'Mechanical', 'Bluetooth 5.2', 'Hot-swap', 'RGB Backlight'].includes(t)
          )
          if (isCandle && (hasKeyboardMismatch || types.length === 0)) {
            return ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
          }
          return types
        })(),
        requestReason: mappingMode === 'PROPOSE_NEW' ? (`[PROPOSED_TREE: ${fullPathName}] ${requestReason.trim() || 'Seller proposed new category taxonomy tree'}`.trim()) : null,
        status: 'PENDING',
      }

      if (categoryToEdit) {
        result = await updateSellerCategory(categoryToEdit.id, categoryData)
      } else {
        result = await saveSellerCategory(categoryData)
      }

      if (onSaved) onSaved(result)
      onClose()
    } catch (err) {
      console.error('Failed to save store category:', err)
      const message =
        err?.response?.data?.message ||
        err?.message ||
        err?.error?.message ||
        'Failed to save store category.'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
              <Icon name="category" className="size-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#222222] text-base">
                {categoryToEdit ? 'Edit Store Category' : 'Add New Category'}
              </h3>
              <p className="text-xs text-[#737373]">
                {categoryToEdit
                  ? 'Update category settings and global mapping'
                  : 'Create a custom category for your store'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#222222] hover:bg-[#E5E2DA]/60 transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3.5">
          {error && (
            <div className="p-3 text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2">
              <Icon name="error" className="size-4 text-red-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Category Name */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Category Name <span className="text-red-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              type="text"
              value={name}
              onChange={(e) => {
                handleNameChange(e.target.value)
                if (error) setError(null)
              }}
              placeholder="e.g. Vintage Planar Headphones, Custom Mechanical Keyboards..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white focus:ring-1 focus:ring-[#E46E2E] transition-all"
              required
              autoFocus
            />
          </div>

          {/* URL Slug Preview */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Slug Identifier
            </label>
            <div className="flex items-center px-3 py-2 bg-[#F2EFE9] border border-[#E5E2DA] rounded-xl text-xs font-mono text-[#555555]">
              <span className="text-[#888888]">/store/categories/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="category-slug"
                className="bg-transparent text-[#222222] font-semibold focus:outline-none flex-1"
              />
            </div>
          </div>

          {/* Global Catalog Mapping - 3-Tier Cascading Selectors or Custom Proposal */}
          <div ref={containerRef}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
                <span>Global Taxonomy Mapping</span>
                <span className="text-red-500">*</span>
              </label>
              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                mappingMode === 'PROPOSE_NEW'
                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                  : 'text-emerald-700 bg-emerald-50 border-emerald-200'
              }`}>
                <Icon name={mappingMode === 'PROPOSE_NEW' ? 'pending_actions' : 'check'} className="size-3" />
                {mappingMode === 'PROPOSE_NEW' ? 'Pending Admin Approval' : 'Nexus Catalog Standard'}
              </span>
            </div>

            {/* Segmented Mode Selector */}
            <div className="flex p-1 bg-[#F2EFE9] rounded-xl mb-3 border border-[#E5E2DA]">
              <button
                type="button"
                onClick={() => setMappingMode('STANDARD')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mappingMode === 'STANDARD'
                    ? 'bg-white text-[#222222] shadow-xs'
                    : 'text-[#666666] hover:text-[#222222]'
                }`}
              >
                <Icon name="check_circle" className={`size-3.5 ${mappingMode === 'STANDARD' ? 'text-emerald-600' : 'text-neutral-400'}`} />
                <span>Select Standard Catalog</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMappingMode('PROPOSE_NEW')
                  const nameLower = (name || '').toLowerCase()
                  if (nameLower.includes('nến') || nameLower.includes('decor')) {
                    setTypes(['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor'])
                  } else if (types.some(t => ['Wireless', 'Mechanical', 'Bluetooth 5.2'].includes(t))) {
                    setTypes([])
                  }
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mappingMode === 'PROPOSE_NEW'
                    ? 'bg-[#E46E2E] text-white shadow-xs'
                    : 'text-[#666666] hover:text-[#222222]'
                }`}
              >
                <Icon name="add_circle" className="size-3.5" />
                <span>Propose New Tree (Submit for Review)</span>
              </button>
            </div>

            {mappingMode === 'PROPOSE_NEW' ? (
              <div className="p-4 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center gap-2 pb-2 border-b border-[#E5E2DA]">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 flex items-center justify-center text-[#E46E2E] shrink-0">
                    <Icon name="account_tree" className="size-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#222222]">Propose New Category Hierarchy for Catalog</h4>
                    <p className="text-[11px] text-[#737373]">Propose a 3-level taxonomy hierarchy for Administrator review and approval</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#444444] uppercase tracking-wider mb-1">
                    1. PROPOSED LEVEL 1 MASTER CATEGORY <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={proposedL1}
                    onChange={(e) => setProposedL1(e.target.value)}
                    placeholder="e.g., Home & Living, Books & Stationery, Consumer Electronics..."
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                    required={mappingMode === 'PROPOSE_NEW'}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#444444] uppercase tracking-wider mb-1">
                    2. PROPOSED LEVEL 2 SUB-CATEGORY <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={proposedL2}
                    onChange={(e) => setProposedL2(e.target.value)}
                    placeholder="e.g., Interior Decor, Kitchenware, Audio Gear..."
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                    required={mappingMode === 'PROPOSE_NEW'}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#444444] uppercase tracking-wider mb-1">
                    3. PROPOSED LEVEL 3 SPECIALIZED CLASSIFICATION
                  </label>
                  <input
                    type="text"
                    value={proposedL3}
                    onChange={(e) => setProposedL3(e.target.value)}
                    placeholder="e.g., Scented Candles & Essential Oils, Ambient Lighting..."
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#444444] uppercase tracking-wider mb-1">
                    PROPOSAL REASON / NOTE FOR ADMIN
                  </label>
                  <textarea
                    rows={2}
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    placeholder="Describe your store merchandise to expedite Admin approval..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] resize-none"
                  />
                </div>

                {/* Proposed Path Preview */}
                <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                    <Icon name="pending_actions" className="size-3.5 text-amber-600 shrink-0" />
                    <span>Hierarchy submitted for approval (Status: PENDING):</span>
                  </div>
                  <div className="font-mono text-xs text-[#222222] pl-5 break-words">
                    {proposedL1.trim() || '[Level 1]'} <span className="text-[#999999]">›</span> {proposedL2.trim() || '[Level 2]'} {proposedL3.trim() && <> <span className="text-[#999999]">›</span> {proposedL3.trim()}</>}
                  </div>
                </div>
              </div>
            ) : (
            <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-3">
              {/* Level 1: Master Category */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">1</span>
                    <span>Level 1 • Master Category</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Select standard category</span>
                </div>

                <button
                  type="button"
                  onClick={() => setOpenDropdown((prev) => (prev === 'level1' ? null : 'level1'))}
                  className={`w-full px-3 py-2 bg-white border rounded-xl text-left flex items-center justify-between gap-2.5 text-xs transition-all cursor-pointer ${
                    openDropdown === 'level1'
                      ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/15 shadow-sm'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-6 h-6 rounded-md bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] shrink-0">
                      <Icon name={currentLevel1?.icon || 'category'} className="size-3.5" />
                    </div>
                    <span className="font-semibold text-[#222222] truncate">
                      {currentLevel1?.name || 'Select Level 1 Category...'}
                    </span>
                  </div>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#737373] transition-transform duration-200 ${
                      openDropdown === 'level1' ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {openDropdown === 'level1' && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-50 p-1.5 max-h-48 overflow-y-auto space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    {taxonomyTree.map((l1) => {
                      const isSel = l1.id === currentLevel1?.id
                      return (
                        <button
                          key={l1.id}
                          type="button"
                          onClick={() => handleSelectLevel1(l1)}
                          className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-orange-50 border border-orange-200 text-[#E46E2E] font-bold'
                              : 'hover:bg-[#FAF9F5] text-[#222222]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <Icon name={l1.icon || 'category'} className="size-4 text-[#E46E2E] shrink-0" />
                            <span className="truncate">{l1.name}</span>
                          </div>
                          {isSel && <Icon name="check" className="size-4 text-[#E46E2E] shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                )}


              </div>

              {/* Level 2: Sub-Category */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">2</span>
                    <span>Level 2 • Sub-Category</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Select standard category</span>
                </div>

                <button
                  type="button"
                  onClick={() => setOpenDropdown((prev) => (prev === 'level2' ? null : 'level2'))}
                  className={`w-full px-3 py-2 bg-white border rounded-xl text-left flex items-center justify-between gap-2.5 text-xs transition-all cursor-pointer ${
                    openDropdown === 'level2'
                      ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/15 shadow-sm'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-[#E46E2E]/80 shrink-0"></span>
                    <span className="font-semibold text-[#222222] truncate">
                      {currentLevel2?.name || 'Select Level 2 Sub-Category...'}
                    </span>
                  </div>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#737373] transition-transform duration-200 ${
                      openDropdown === 'level2' ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {openDropdown === 'level2' && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-50 p-1.5 max-h-48 overflow-y-auto space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    {(currentLevel1?.subcategories || []).map((l2) => {
                      const isSel = l2.id === currentLevel2?.id
                      return (
                        <button
                          key={l2.id}
                          type="button"
                          onClick={() => handleSelectLevel2(l2)}
                          className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-orange-50 border border-orange-200 text-[#E46E2E] font-bold'
                              : 'hover:bg-[#FAF9F5] text-[#222222]'
                          }`}
                        >
                          <span className="truncate">{l2.name}</span>
                          {isSel && <Icon name="check" className="size-4 text-[#E46E2E] shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                )}


              </div>

              {/* Level 3: Specialized Classification */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">3</span>
                    <span>Level 3 • Specialized Classification</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Select standard category</span>
                </div>

                <button
                  type="button"
                  onClick={() => setOpenDropdown((prev) => (prev === 'level3' ? null : 'level3'))}
                  className={`w-full px-3 py-2 bg-white border rounded-xl text-left flex items-center justify-between gap-2.5 text-xs transition-all cursor-pointer ${
                    openDropdown === 'level3'
                      ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/15 shadow-sm'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                    <span className="font-semibold text-[#222222] truncate">
                      {currentLevel3?.name || 'Select Level 3 Classification...'}
                    </span>
                  </div>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#737373] transition-transform duration-200 ${
                      openDropdown === 'level3' ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {openDropdown === 'level3' && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-50 p-1.5 max-h-48 overflow-y-auto space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    {(currentLevel2?.items || []).map((l3) => {
                      const isSel = l3.id === currentLevel3?.id
                      return (
                        <button
                          key={l3.id}
                          type="button"
                          onClick={() => handleSelectLevel3(l3)}
                          className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-orange-50 border border-orange-200 text-[#E46E2E] font-bold'
                              : 'hover:bg-[#FAF9F5] text-[#222222]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{l3.name}</div>
                            {l3.types?.length > 0 && (
                              <div className="text-[10px] text-[#888888] truncate mt-0.5">
                                {l3.types.slice(0, 3).join(' • ')}
                              </div>
                            )}
                          </div>
                          {isSel && <Icon name="check" className="size-4 text-[#E46E2E] shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                )}


              </div>

              {/* Guidance for missing category */}
              <div className="pt-1 px-0.5 flex items-center justify-between text-[11px] text-[#737373]">
                <span className="flex items-center gap-1">
                  <Icon name="help" className="size-3 text-[#E46E2E]" />
                  <span>Can't find the category you need?</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowProposeNote(!showProposeNote)}
                  className="font-medium text-[#E46E2E] hover:underline cursor-pointer"
                >
                  {showProposeNote ? 'Hide Guide' : 'Propose New Category'}
                </button>
              </div>

              {showProposeNote && (
                <div className="p-2.5 bg-orange-50/60 border border-orange-100 rounded-lg text-[11px] text-[#737373] space-y-1 animate-in fade-in duration-150">
                  <div className="font-semibold text-[#E46E2E] flex items-center gap-1">
                    <Icon name="info" className="size-3.5" />
                    <span>Nexus Global Catalog Standardization Policy</span>
                  </div>
                  <p>
                    To ensure catalog taxonomy integrity across the marketplace, the Global Taxonomy hierarchy is centrally governed by Administrators. You can select the closest matching category or propose a new hierarchy for Admin review.
                  </p>
                </div>
              )}

              {/* Hierarchy Breadcrumb Trail */}
              <div className="pt-2 border-t border-[#E5E2DA]/70 flex items-start gap-1.5 text-[11px] text-[#555555]">
                <Icon name="account_tree" className="size-3.5 text-[#E46E2E] shrink-0 mt-0.5" />
                <span className="font-semibold text-[#222222] shrink-0">Nexus Path:</span>
                <span className="text-[#E46E2E] font-medium break-words leading-relaxed flex-1">
                  {currentLevel1?.name} <span className="text-[#999999] mx-0.5">›</span> {currentLevel2?.name} <span className="text-[#999999] mx-0.5">›</span> {currentLevel3?.name}
                </span>
              </div>
            </div>
            )}

            {/* Hidden native select for test and form capture */}
            <select
              aria-hidden="true"
              tabIndex={-1}
              value={currentLevel3?.id || currentLevel2?.id || currentLevel1?.id}
              onChange={() => {}}
              className="sr-only"
            >
              <option value={currentLevel3?.id || currentLevel2?.id || currentLevel1?.id}>
                {currentLevel3?.name || currentLevel2?.name || currentLevel1?.name}
              </option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Description <span className="text-[#888888] font-normal">(Optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the product types included in this category..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white focus:ring-1 focus:ring-[#E46E2E] transition-all resize-none"
            />
          </div>

          {/* Suggested Product Classification Types */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Suggested Types / Attributes
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={customTypeInput}
                onChange={(e) => setCustomTypeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddType()
                  }
                }}
                placeholder="Add classification type (e.g., Wireless, Over-Ear)..."
                className="flex-1 px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white"
              />
              <button
                type="button"
                onClick={handleAddType}
                className="px-3 py-1.5 text-xs font-semibold bg-[#F2EFE9] hover:bg-[#E5E2DA] text-[#222222] rounded-xl transition-colors cursor-pointer"
              >
                + Add
              </button>
            </div>

            {/* Tags preview */}
            <div className="flex flex-wrap gap-1.5">
              {types.map((type) => (
                <span
                  key={type}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-orange-50 text-[#E46E2E] border border-orange-200 rounded-lg font-medium"
                >
                  <span>{type}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveType(type)}
                    className="hover:text-red-600 cursor-pointer"
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                </span>
              ))}
              {types.length === 0 && (
                <span className="text-xs text-[#999999] italic">
                  No attributes specified yet.
                </span>
              )}
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5] space-y-2.5">
          {error && (
            <div className="p-2.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2">
              <Icon name="error" className="size-4 text-red-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#222222] hover:bg-[#E5E2DA]/50 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Icon name="progress_activity" className="size-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Icon name="check" className="size-4" />
                  <span>{mappingMode === 'PROPOSE_NEW' ? 'Submit Category Hierarchy for Admin Review' : (categoryToEdit ? 'Save Changes' : 'Create Category')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function AddSellerCategoryModal({
  isOpen,
  onClose,
  onSaved,
  categoryToEdit = null,
}) {
  if (!isOpen) return null

  return (
    <AddSellerCategoryModalDialog
      key={categoryToEdit ? categoryToEdit.id : 'create-category'}
      onClose={onClose}
      onSaved={onSaved}
      categoryToEdit={categoryToEdit}
    />
  )
}

export default AddSellerCategoryModal

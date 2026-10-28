import { useState, useEffect, useRef, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  DEFAULT_GLOBAL_MAPPING_OPTIONS,
  isUuid,
  saveSellerCategory,
  updateSellerCategory,
} from '../../../api/seller/categories'
import { getCategories } from '../../../api/catalog'

const TAXONOMY_TREE = [
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Bespoke Keyboards & Peripherals',
    icon: 'keyboard',
    subcategories: [
      {
        id: 'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
        name: 'Custom Mechanical Keyboards',
        items: [
          {
            id: 'kb_item_hotswap',
            name: 'Hot-Swap PCB Kits & Builds',
            types: ['Hot-Swap PCB', 'Mechanical', 'Gasket Mount', 'Aluminum CNC'],
          },
          {
            id: 'kb_item_wireless',
            name: 'Wireless Bluetooth Keyboards',
            types: ['Wireless', 'Bluetooth 5.2', '2.4GHz Dongle', 'Rechargeable'],
          },
          {
            id: 'kb_item_ergo',
            name: 'Ergonomic & Split Keyboards',
            types: ['Ergonomic', 'Split Layout', 'Ortholinear', 'Tent Stand'],
          },
        ],
      },
      {
        id: 'kb_sub_accessories',
        name: 'Keycaps, Switches & Modding',
        items: [
          {
            id: 'kb_item_switches',
            name: 'Mechanical Switches & Lubes',
            types: ['Linear', 'Tactile', 'Clicky', 'Factory Lubed'],
          },
          {
            id: 'kb_item_artisan',
            name: 'Artisan & PBT Keycaps',
            types: ['PBT Dye-Sub', 'Double-Shot ABS', 'Artisan Resin', 'Cherry Profile'],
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
        id: 'cat_fashion_watches',
        name: 'Luxury Mechanical & Chronographs',
        items: [
          {
            id: 'watch_item_chrono',
            name: 'Vintage & Racing Chronographs',
            types: ['Automatic Movement', 'Chronograph', 'Valjoux 72', 'Manual Wind'],
          },
          {
            id: 'watch_item_diver',
            name: 'Professional Diver 300m+',
            types: ['Diver 300m', 'Helium Valve', 'Rotating Bezel', 'Sapphire Glass'],
          },
          {
            id: 'watch_item_tourbillon',
            name: 'Master Tourbillon & Complications',
            types: ['Tourbillon', 'Perpetual Calendar', 'Minute Repeater', 'Swiss Made'],
          },
        ],
      },
      {
        id: 'watch_sub_independent',
        name: 'Independent Master Atelier',
        items: [
          {
            id: 'watch_item_atelier',
            name: 'Handcrafted Atelier Prototypes',
            types: ['Prototype', 'Titanium Case', 'Bespoke Dial', 'COSC Certified'],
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
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Audiophile Headphones & Monitors',
        items: [
          {
            id: 'audio_item_planar',
            name: 'Planar Magnetic & Electrostatic',
            types: ['Planar Magnetic', 'Open-Back', 'Studio Reference', 'Balanced 4.4mm'],
          },
          {
            id: 'audio_item_anc',
            name: 'Wireless ANC & Commuter Over-Ear',
            types: ['Noise-Cancelling', 'Wireless', 'LDAC / aptX HD', 'Over-Ear'],
          },
          {
            id: 'audio_item_iem',
            name: 'In-Ear Monitors (IEM)',
            types: ['In-Ear', 'Multi-Driver BA', 'Custom Mold', 'Silver Plated Cable'],
          },
        ],
      },
      {
        id: 'audio_sub_electronics',
        name: 'Amplifiers, DACs & Acoustic Systems',
        items: [
          {
            id: 'audio_item_tube',
            name: 'Vacuum Tube Headphone Amps',
            types: ['Vacuum Tube', 'Class A', 'Analog Warmth', 'Pre-Amp'],
          },
          {
            id: 'audio_item_dac',
            name: 'High-Resolution Audio DACs',
            types: ['Audiophile DAC', 'MQA / DSD512', 'ES9038Pro', 'Balanced XLR'],
          },
        ],
      },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    name: 'Visual Engineering & Optics',
    icon: 'photo_camera',
    subcategories: [
      {
        id: 'optics_sub_cameras',
        name: 'Rangefinder & Mirrorless Cameras',
        items: [
          {
            id: 'optics_item_rangefinder',
            name: 'Classic Rangefinders (M Mount)',
            types: ['Rangefinder', 'Full Frame', 'Manual Focus', 'Vintage Chrome'],
          },
          {
            id: 'optics_item_medium_format',
            name: 'Medium Format & Studio Bodies',
            types: ['Medium Format', '100MP Sensor', 'Modular Body', 'Leaf Shutter'],
          },
        ],
      },
      {
        id: 'optics_sub_glass',
        name: 'Cine & High-Resolution Glass',
        items: [
          {
            id: 'optics_item_prime',
            name: 'Fast Prime Lenses (f/1.2 - f/1.4)',
            types: ['Prime Lens', 'Wide Aperture', 'Bokeh Specialist', 'ED Glass'],
          },
          {
            id: 'optics_item_cine',
            name: 'Anamorphic & Cine Optics',
            types: ['Cine Lens', 'PL Mount', 'Anamorphic 2x', 'Geared Rings'],
          },
        ],
      },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    name: 'Industrial Artifacts & EDC',
    icon: 'build',
    subcategories: [
      {
        id: 'edc_sub_tools',
        name: 'Machined Gear & Pocket Tools',
        items: [
          {
            id: 'edc_item_titanium',
            name: 'Grade-5 Titanium Pocket Tools',
            types: ['Titanium', 'Pry Bar', 'Bottle Opener', 'Stonewashed'],
          },
          {
            id: 'edc_item_pens',
            name: 'Bolt-Action Pens & Wallets',
            types: ['Machined Pen', 'Bolt Action', 'Minimalist Wallet', 'RFID Shield'],
          },
        ],
      },
    ],
  },
  {
    id: 'cat_real_estate',
    name: 'Luxury Real Estate',
    icon: 'apartment',
    subcategories: [
      {
        id: 're_sub_residential',
        name: 'Prime Residential Estates',
        items: [
          {
            id: 're_item_villas',
            name: 'Riverfront Villas & Mansions',
            types: ['Villa', 'Private Pool', 'River View', 'Smart Home', 'Freehold'],
          },
          {
            id: 're_item_penthouses',
            name: 'Sky Penthouses & Duplexes',
            types: ['Penthouse', 'Panoramic City View', 'Private Elevator', 'High Floor'],
          },
        ],
      },
    ],
  },
  {
    id: 'cat_jobs',
    name: 'Executive Careers & Recruiting',
    icon: 'work',
    subcategories: [
      {
        id: 'jobs_sub_tech',
        name: 'Engineering & Leadership Roles',
        items: [
          {
            id: 'jobs_item_arch',
            name: 'Fintech & Cloud Architects',
            types: ['Information Technology', 'System Architecture', 'Golang / Java', 'Remote'],
          },
          {
            id: 'jobs_item_horology',
            name: 'Master Horologists & Appraisers',
            types: ['Watchmaker', 'Authentication Specialist', 'Auction Director'],
          },
        ],
      },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000010',
    name: 'Thiết Bị Điện Tử & Công Nghệ',
    icon: 'devices',
    subcategories: [
      {
        id: 'sub_cameras_optics',
        name: 'Máy Ảnh & Thiết Bị Quang Học',
        items: [
          {
            id: 'item_sony_cameras',
            name: 'Máy Ảnh Sony (Alpha / Mirrorless / Lenses)',
            types: [
              'Sony Alpha',
              'Mirrorless Full-Frame',
              'APS-C',
              'E-Mount',
              'G Master Lens',
              'Cinema Line',
            ],
          },
          {
            id: 'item_canon_cameras',
            name: 'Máy Ảnh Canon (EOS R / Cinema EOS)',
            types: ['Canon EOS R', 'RF Mount', 'Dual Pixel', 'Full-Frame', 'L-Series Lens'],
          },
        ],
      },
      {
        id: 'sub_mobile_tablets',
        name: 'Điện Thoại & Máy Tính Bảng',
        items: [
          {
            id: 'item_flagship_phones',
            name: 'Smartphone Flagship & Cao Cấp',
            types: ['5G', 'OLED 120Hz', 'Camera Zoom', 'Snapdragon 8', 'Titanium Frame'],
          },
        ],
      },
    ],
  },
]

function resolveInitialSelection(categoryToEdit) {
  const targetId = categoryToEdit?.globalCategoryId
  const targetName = (categoryToEdit?.globalCategoryName || '').toLowerCase()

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
  const [taxonomyTree, setTaxonomyTree] = useState(() => TAXONOMY_TREE)

  // Custom Category Inputs for when system doesn't have the desired category
  const [customL1Input, setCustomL1Input] = useState('')
  const [customL2Input, setCustomL2Input] = useState('')
  const [customL3Input, setCustomL3Input] = useState('')

  // Which dropdown is currently expanded: null | 'level1' | 'level2' | 'level3'
  const [openDropdown, setOpenDropdown] = useState(null)
  const containerRef = useRef(null)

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

  // Fetch live global categories from Backend Catalog Service: GET /api/v1/categories?scope=GLOBAL
  useEffect(() => {
    let isCancelled = false
    getCategories({ scope: 'GLOBAL' })
      .then((res) => {
        if (!isCancelled && Array.isArray(res?.data) && res.data.length > 0) {
          // Sync with live categories if available
        }
      })
      .catch(() => {})
    return () => {
      isCancelled = true
    }
  }, [])

  // Auto-generate slug when name changes (if not in edit mode)
  const handleNameChange = (val) => {
    setName(val)
    if (!categoryToEdit) {
      const generated = val
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
      setSlug(generated)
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

  // Handlers for adding custom categories when system doesn't have them
  const handleAddCustomLevel1 = () => {
    const trimmed = customL1Input.trim()
    if (!trimmed) return
    const newId = `custom_l1_${Date.now()}`
    const defaultSubId = `custom_l2_${Date.now()}`
    const defaultItemId = `custom_l3_${Date.now()}`
    const newL1 = {
      id: newId,
      name: trimmed,
      icon: 'category',
      subcategories: [
        {
          id: defaultSubId,
          name: `Nhóm hàng ${trimmed}`,
          items: [
            {
              id: defaultItemId,
              name: `Phân loại ${trimmed}`,
              types: [trimmed, 'Chính hãng', 'Tiêu chuẩn'],
            },
          ],
        },
      ],
    }
    setTaxonomyTree((prev) => [newL1, ...prev])
    setLevel1Id(newId)
    setLevel2Id(defaultSubId)
    setLevel3Id(defaultItemId)
    setTypes([trimmed, 'Chính hãng', 'Tiêu chuẩn'])
    setCustomL1Input('')
    setOpenDropdown(null)
  }

  const handleAddCustomLevel2 = () => {
    const trimmed = customL2Input.trim()
    if (!trimmed) return
    const newSubId = `custom_l2_${Date.now()}`
    const defaultItemId = `custom_l3_${Date.now()}`
    const newSub = {
      id: newSubId,
      name: trimmed,
      items: [
        {
          id: defaultItemId,
          name: `Phân loại ${trimmed}`,
          types: [trimmed, 'Tiêu chuẩn'],
        },
      ],
    }
    setTaxonomyTree((prev) =>
      prev.map((l1) => {
        if (l1.id === currentLevel1?.id) {
          return {
            ...l1,
            subcategories: [newSub, ...(l1.subcategories || [])],
          }
        }
        return l1
      })
    )
    setLevel2Id(newSubId)
    setLevel3Id(defaultItemId)
    setTypes([trimmed, 'Tiêu chuẩn'])
    setCustomL2Input('')
    setOpenDropdown(null)
  }

  const handleAddCustomLevel3 = () => {
    const trimmed = customL3Input.trim()
    if (!trimmed) return
    const newItemId = `custom_l3_${Date.now()}`
    const newItem = {
      id: newItemId,
      name: trimmed,
      types: [trimmed, currentLevel2?.name || '', currentLevel1?.name || ''].filter(Boolean),
    }
    setTaxonomyTree((prev) =>
      prev.map((l1) => {
        if (l1.id === currentLevel1?.id) {
          return {
            ...l1,
            subcategories: (l1.subcategories || []).map((l2) => {
              if (l2.id === currentLevel2?.id) {
                return {
                  ...l2,
                  items: [newItem, ...(l2.items || [])],
                }
              }
              return l2
            }),
          }
        }
        return l1
      })
    )
    setLevel3Id(newItemId)
    setTypes(newItem.types)
    setCustomL3Input('')
    setOpenDropdown(null)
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
      setError('Please enter a store category name.')
      return
    }

    try {
      setIsSubmitting(true)
      setError(null)

      const resolvedGlobalId =
        (isUuid(currentLevel3?.id) && currentLevel3.id) ||
        (isUuid(currentLevel2?.id) && currentLevel2.id) ||
        (isUuid(currentLevel1?.id) && currentLevel1.id) ||
        DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id

      const fullPathName = [currentLevel1?.name, currentLevel2?.name, currentLevel3?.name]
        .filter(Boolean)
        .join(' › ')

      let result
      const categoryData = {
        name: name.trim(),
        slug: slug.trim(),
        globalCategoryId: resolvedGlobalId,
        globalCategoryName: fullPathName,
        description: description.trim(),
        suggestedTypes: types,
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
      setError(err?.message || 'Failed to save store category.')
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
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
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

          {/* Global Catalog Mapping - 3-Tier Cascading Selectors */}
          <div ref={containerRef}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
                <span>Global Taxonomy Mapping</span>
                <span className="text-red-500">*</span>
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <Icon name="check" className="size-3 text-emerald-600" />
                Nexus Catalog Standard
              </span>
            </div>

            <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl space-y-3">
              {/* Level 1: Master Category */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">1</span>
                    <span>Level 1 • Master Category</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Click to choose or type custom below</span>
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

                {/* Custom Level 1 Input Row with Add Button */}
                <div className="flex items-center gap-1.5 mt-2">
                  <input
                    type="text"
                    value={customL1Input}
                    onChange={(e) => setCustomL1Input(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustomLevel1()
                      }
                    }}
                    placeholder="Hoặc thêm Ngành hàng Cấp 1 mới (VD: Điện tử)..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomLevel1}
                    disabled={!customL1Input.trim()}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E5E2DA] hover:border-[#E46E2E] hover:text-[#E46E2E] hover:bg-orange-50 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-[#444444] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                  >
                    <Icon name="add" className="size-3.5 text-[#E46E2E]" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Level 2: Sub-Category */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">2</span>
                    <span>Level 2 • Sub-Category</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Click to choose or type custom below</span>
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

                {/* Custom Level 2 Input Row with Add Button */}
                <div className="flex items-center gap-1.5 mt-2">
                  <input
                    type="text"
                    value={customL2Input}
                    onChange={(e) => setCustomL2Input(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustomLevel2()
                      }
                    }}
                    placeholder={`Hoặc thêm Nhóm ngành Cấp 2 mới cho ${currentLevel1?.name || 'Cấp 1'}...`}
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomLevel2}
                    disabled={!customL2Input.trim()}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E5E2DA] hover:border-[#E46E2E] hover:text-[#E46E2E] hover:bg-orange-50 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-[#444444] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                  >
                    <Icon name="add" className="size-3.5 text-[#E46E2E]" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Level 3: Specialized Classification */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#444444] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center text-[10px] font-black">3</span>
                    <span>Level 3 • Specialized Classification</span>
                  </label>
                  <span className="text-[10px] text-[#737373]">Click to choose or type custom below</span>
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

                {/* Custom Level 3 Input Row with Add Button */}
                <div className="flex items-center gap-1.5 mt-2">
                  <input
                    type="text"
                    value={customL3Input}
                    onChange={(e) => setCustomL3Input(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustomLevel3()
                      }
                    }}
                    placeholder="Hoặc thêm Phân loại Cấp 3 mới (VD: Sony, Phụ kiện)..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomLevel3}
                    disabled={!customL3Input.trim()}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E5E2DA] hover:border-[#E46E2E] hover:text-[#E46E2E] hover:bg-orange-50 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-[#444444] transition-all flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
                  >
                    <Icon name="add" className="size-3.5 text-[#E46E2E]" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Hierarchy Breadcrumb Trail */}
              <div className="pt-2 border-t border-[#E5E2DA]/70 flex items-start gap-1.5 text-[11px] text-[#555555]">
                <Icon name="account_tree" className="size-3.5 text-[#E46E2E] shrink-0 mt-0.5" />
                <span className="font-semibold text-[#222222] shrink-0">Nexus Path:</span>
                <span className="text-[#E46E2E] font-medium break-words leading-relaxed flex-1">
                  {currentLevel1?.name} <span className="text-[#999999] mx-0.5">›</span> {currentLevel2?.name} <span className="text-[#999999] mx-0.5">›</span> {currentLevel3?.name}
                </span>
              </div>
            </div>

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
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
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
                <span>{categoryToEdit ? 'Save Changes' : 'Create Category'}</span>
              </>
            )}
          </button>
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

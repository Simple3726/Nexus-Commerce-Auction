import Icon from '../../common/Icon'

function ProductStatusCard({ formData, onChange, isRealEstate, isJob }) {
  const isRE = isRealEstate ?? (formData.category_id === 'cat_real_estate')
  const isJB = isJob ?? (formData.category_id === 'cat_jobs')

  const cardTitle = isRE
    ? 'Listing Status'
    : isJB
    ? 'Job Posting Status'
    : 'Product Status'

  const statusOptions = [
    {
      value: 'ACTIVE',
      label: 'Active',
      hint: isRE
        ? 'Live on property market — visible to buyers & investors'
        : isJB
        ? 'Accepting applications — visible to candidates'
        : 'Live in catalog — visible to buyers',
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      dot: 'bg-emerald-500',
    },
    {
      value: 'DRAFT',
      label: 'Draft',
      hint: isRE
        ? 'Internal draft — unlisted from public view'
        : isJB
        ? 'Internal draft — pending recruiter review'
        : 'Internal only — not visible to buyers',
      color: 'text-amber-700 bg-amber-50 border-amber-200',
      dot: 'bg-amber-500',
    },
    {
      value: 'INACTIVE',
      label: 'Inactive',
      hint: isRE
        ? 'Archived / Sold — removed from marketplace'
        : isJB
        ? 'Closed / Filled — applications disabled'
        : 'Archived — removed from all listings',
      color: 'text-[#434343] bg-[#FAF9F5] border-[#E5E2DA]',
      dot: 'bg-[#737373]',
    },
  ]

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs">
      <h2 className="text-base font-bold text-[#222222] border-b border-[#E5E2DA] pb-3 mb-4">
        {cardTitle}
      </h2>

      <div className="space-y-2.5">
        {statusOptions.map((opt) => {
          const isSelected = formData.status === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange('status', opt.value)}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer shadow-2xs ${
                isSelected
                  ? `${opt.color} ring-1 ring-inset ring-current`
                  : 'bg-[#FAF9F5]/70 border-[#DDD8CE] text-[#434343] hover:border-[#E46E2E]/50 hover:bg-[#FAF9F5]'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isSelected ? opt.dot : 'bg-[#D1D5DB]'}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold leading-tight text-[#222222]">{opt.label}</div>
                <div className="text-[10px] text-[#737373] mt-0.5">{opt.hint}</div>
              </div>
              {isSelected && <Icon name="check_circle" className="size-4 shrink-0 text-current" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default ProductStatusCard


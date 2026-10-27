import Icon from '../../common/Icon'

const QUICK_ACTIONS = [
  { id: 'add-product', label: '+ Add Product', primary: true },
  { id: 'inventory', label: 'Manage Products', primary: false },
  { id: 'orders', label: 'Process Orders', primary: false },
  { id: 'auction', label: 'Create Auction', primary: false },
]

function getActionIcon(actionId) {
  switch (actionId) {
    case 'add-product':
      return 'add'
    case 'inventory':
      return 'inventory'
    case 'orders':
      return 'receipt_long'
    case 'auction':
      return 'gavel'
    default:
      return 'touch_app'
  }
}

function getCleanLabel(label) {
  return label.replace(/^(\+|[^\w\s])+\s*/, '')
}

function QuickActionsBar({ onAction }) {
  return (
    <section
      className="bg-white border border-[#E5E2DA] rounded-lg p-4 shadow-sm"
      data-purpose="quick-actions-bar"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-[#737373]">
          Seller Quick Actions
        </span>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          {QUICK_ACTIONS.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => onAction && onAction(act.id)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs transition cursor-pointer ${
                act.primary
                  ? 'bg-[#E46E2E] text-white font-semibold hover:bg-[#CE5E20] shadow-sm'
                  : 'bg-white text-[#222222] border border-[#E5E2DA] font-medium hover:bg-neutral-50'
              }`}
            >
              <Icon name={getActionIcon(act.id)} className="size-4" />
              <span>{getCleanLabel(act.label)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

export default QuickActionsBar

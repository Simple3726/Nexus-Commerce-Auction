/**
 * Google Material Symbols Outlined Icon Component
 * Maps semantic domain names (like 'auctions' -> 'gavel') to valid Material Symbols
 *
 * @param {string} name - Material Symbols icon identifier
 * @param {string} className - Tailwind CSS utility classes
 * @param {boolean} fill - Filled glyph variation (true/false)
 * @param {object} style - Custom inline styles
 */

const ICON_ALIASES = {
  // Auction aliases
  auction: 'gavel',
  auctions: 'gavel',

  // Navigation & dashboard aliases
  products: 'inventory_2',
  product: 'inventory_2',
  inventory: 'inventory',
  orders: 'receipt_long',
  order: 'receipt_long',
  promotions: 'local_offer',
  promotion: 'local_offer',
  reviews: 'star',
  review: 'star',
  analytics: 'monitoring',
  revenue: 'payments',
  'pending-orders': 'schedule',
  rating: 'shield',

  // Activities aliases
  check: 'check_circle',
  plus: 'add_circle',
  dollar: 'payments',
  lightning: 'bolt',

  // Auth / Security aliases
  shield_with_heart: 'verified_user',
  encrypted: 'lock',
}

function extractArbitrarySize(className = '') {
  if (typeof className !== 'string') return null
  if (/\btext-\[[^\]]+\]/.test(className)) return null
  const match = className.match(/\bsize-\[([^\]]+)\]/)
  return match ? match[1] : null
}

function Icon({ name, className = 'size-5', fill = false, style, ...props }) {
  const iconName = ICON_ALIASES[name] || name
  const arbitrarySize = extractArbitrarySize(className)
  const mergedStyle =
    arbitrarySize && !style?.fontSize
      ? { fontSize: arbitrarySize, ...style }
      : style

  return (
    <span
      className={`material-symbols-outlined select-none shrink-0 ${fill ? 'fill-icon' : ''} ${className}`}
      data-fill={fill ? 'true' : 'false'}
      style={mergedStyle}
      aria-hidden="true"
      {...props}
    >
      {iconName}
    </span>
  )
}

export default Icon

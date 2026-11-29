const UUID_ORDER_RE =
  /^#?([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Formats an internal order UUID or raw order code into a concise, seller-friendly display code.
 * Example: "e702cee7-24d3-4a59-8018-9a45f44d4cf9" -> "#NX-E702CEE7"
 */
export function formatFriendlyOrderCode(codeOrId) {
  const raw = String(codeOrId || '').trim()
  if (!raw) return '#NX-DONHANG'

  const uuidMatch = raw.match(UUID_ORDER_RE)
  if (uuidMatch) {
    return `#NX-${uuidMatch[1].toUpperCase()}`
  }

  return raw
}

/**
 * SPA Navigation helper using browser History API and popstate events.
 * Compatible with App.jsx custom popstate router.
 */
export function navigate(path) {
  if (typeof window !== 'undefined' && window.nexusNavigate) {
    window.nexusNavigate(path)
    return
  }
  const currentFull = window.location.pathname + window.location.search + window.location.hash
  if (currentFull !== path) {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

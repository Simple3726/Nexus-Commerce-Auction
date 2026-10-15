/**
 * SPA Navigation helper using browser History API and popstate events.
 * Compatible with App.jsx custom popstate router.
 */
export function navigate(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

/**
 * Reads the browser-restricted Google Maps JavaScript API key.
 * Prefers container runtime injection (window.__NEXUS_RUNTIME_CONFIG__) so Kubernetes
 * deployments can inject/rotate the key without rebuilding the Docker image, then
 * falls back to Vite build-time import.meta.env.VITE_GOOGLE_MAPS_API_KEY.
 */
export function getBrowserGoogleMapsApiKey() {
  const runtimeKey =
    typeof window !== 'undefined' &&
    window.__NEXUS_RUNTIME_CONFIG__ &&
    typeof window.__NEXUS_RUNTIME_CONFIG__.VITE_GOOGLE_MAPS_API_KEY === 'string'
      ? window.__NEXUS_RUNTIME_CONFIG__.VITE_GOOGLE_MAPS_API_KEY.trim()
      : '';
  if (runtimeKey) {
    return runtimeKey;
  }

  const buildTimeKey =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_GOOGLE_MAPS_API_KEY === 'string'
      ? import.meta.env.VITE_GOOGLE_MAPS_API_KEY.trim()
      : '';
  return buildTimeKey;
}

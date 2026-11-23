// Runtime configuration fallback for local Vite dev/preview.
// In Kubernetes/Docker nginx deployments, /docker-entrypoint.d/40-nexus-runtime-config.sh
// overwrites /usr/share/nginx/html/nexus-runtime-config.js from container env vars.
window.__NEXUS_RUNTIME_CONFIG__ = window.__NEXUS_RUNTIME_CONFIG__ || {};

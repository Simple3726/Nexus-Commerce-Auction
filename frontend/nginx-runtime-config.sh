#!/bin/sh
set -eu

OUTPUT_PATH="/usr/share/nginx/html/nexus-runtime-config.js"
KEY="${VITE_GOOGLE_MAPS_API_KEY:-}"
# Escape characters unsafe inside a JS double-quoted string literal
ESCAPED_KEY=$(printf '%s' "$KEY" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr -d '\r\n')

cat <<EOF > "$OUTPUT_PATH"
window.__NEXUS_RUNTIME_CONFIG__ = {
  VITE_GOOGLE_MAPS_API_KEY: "${ESCAPED_KEY}"
};
EOF

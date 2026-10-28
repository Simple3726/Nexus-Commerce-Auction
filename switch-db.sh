#!/usr/bin/env bash
# ==============================================================================
# Switch database profile giữa LOCAL (Docker Postgres) và SUPABASE
# Usage:
#   ./switch-db.sh local     # Chuyển sang dùng Local Docker Postgres
#   ./switch-db.sh supabase  # Chuyển sang dùng Supabase Remote DB
#   ./switch-db.sh           # Kiểm tra profile hiện tại
# ==============================================================================
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"

get_current() {
  if [ ! -f "$ROOT/.env" ]; then
    echo "chua_co_file_.env"
    return
  fi
  if grep -q "PROFILE: LOCAL" "$ROOT/.env"; then
    echo "local"
  elif grep -q "PROFILE: SUPABASE" "$ROOT/.env"; then
    echo "supabase"
  elif grep -q "supabase\.com" "$ROOT/.env"; then
    echo "supabase"
  elif grep -q "localhost:5432" "$ROOT/.env"; then
    echo "local"
  else
    echo "unknown"
  fi
}

CURRENT=$(get_current)
PROFILE="${1:-}"

if [ -z "$PROFILE" ]; then
  echo "========================================="
  echo -n "  Current DB Profile: "
  if [ "$CURRENT" = "local" ]; then
    echo "LOCAL (Postgres Docker @ localhost:5432)"
  elif [ "$CURRENT" = "supabase" ]; then
    echo "SUPABASE (Remote Pooler @ aws-0-ap-northeast-1)"
  else
    echo "$CURRENT"
  fi
  echo "========================================="
  echo "Usage: ./switch-db.sh [local|supabase]"
  exit 0
fi

PROFILE=$(echo "$PROFILE" | tr '[:upper:]' '[:lower:]')

if [ "$PROFILE" != "local" ] && [ "$PROFILE" != "supabase" ]; then
  echo "[ERROR] Profile không hợp lệ: '$PROFILE'. Chỉ chấp nhận 'local' hoặc 'supabase'."
  exit 1
fi

if [ "$PROFILE" = "$CURRENT" ]; then
  echo "[INFO] Project đang sử dụng sẵn profile '$PROFILE'."
else
  SOURCE=".env.$PROFILE"
  if [ ! -f "$ROOT/$SOURCE" ]; then
    echo "[ERROR] File profile '$SOURCE' không tồn tại!"
    exit 1
  fi
  cp "$ROOT/$SOURCE" "$ROOT/.env"
  echo "========================================="
  echo "  [OK] Đã chuyển sang profile: $PROFILE"
  echo "  -> File .env đã được cập nhật từ $SOURCE"
  echo "========================================="
fi

if [ "$PROFILE" = "local" ]; then
  if docker ps --filter "name=nexus-postgres" --format "{{.Status}}" 2>/dev/null | grep -q "Up"; then
    echo "  Container 'nexus-postgres' đang hoạt động sẵn sàng."
  else
    echo "  [CHÚ Ý] Container 'nexus-postgres' chưa chạy!"
    echo "  Chạy lệnh sau để khởi động:"
    echo "    docker compose -f infra/docker-compose.local.yml up -d"
  fi
fi

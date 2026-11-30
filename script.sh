#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

COMPOSE=(docker compose -f compose.yaml)

usage() {
  cat <<'EOF'
===================================================================
 Nexus E-Commerce Auction - Local Workflow Testing CLI
===================================================================
Usage:
  ./script.sh list
  ./script.sh up <workflow>
  ./script.sh test <workflow>
  ./script.sh logs <workflow>
  ./script.sh ps <workflow>
  ./script.sh down <workflow>

Available Workflows:
  catalog           (Catalog Service + Postgres schema catalog_svc)
  user-auth         (User Service + Postgres schema user_svc + Redis)
  auction-bidding   (User Service + Auction Service + Postgres + Redis)
  notification      (Notification Service + User Service + Postgres + Redis)
  full-system       (All 6 services + Postgres + Redis)
===================================================================
EOF
}

# Workflow -> required Compose services
services_for() {
  case "${1:-}" in
    catalog)
      printf '%s\n' \
        nexus-postgres \
        catalog-service
      ;;
    user-auth)
      printf '%s\n' \
        nexus-postgres \
        nexus-redis \
        user-service
      ;;
    auction-bidding)
      printf '%s\n' \
        nexus-postgres \
        nexus-redis \
        user-service \
        auction-service
      ;;
    notification)
      printf '%s\n' \
        nexus-postgres \
        nexus-redis \
        user-service \
        notification-service
      ;;
    full-system)
      printf '%s\n' \
        nexus-postgres \
        nexus-redis \
        user-service \
        catalog-service \
        auction-service \
        commerce-service \
        fulfillment-service \
        notification-service
      ;;
    *)
      echo "Error: Unknown workflow '${1:-}'" >&2
      echo "Run './script.sh list' to see available workflows." >&2
      return 1
      ;;
  esac
}

# Workflow -> E2E runner service
runner_for() {
  case "${1:-}" in
    catalog)         echo "e2e-catalog" ;;
    user-auth)       echo "e2e-user-auth" ;;
    auction-bidding) echo "e2e-auction-bidding" ;;
    notification)    echo "e2e-notification" ;;
    full-system)     echo "e2e-full-system" ;;
    *)
      echo "Error: Unknown workflow runner for '${1:-}'" >&2
      return 1
      ;;
  esac
}

load_services() {
  local services
  services="$(services_for "$1")" || return 1
  mapfile -t SERVICES <<< "$services"
}

pull_test_images() {
  local attempt delay
  for attempt in 1 2 3 4; do
    if "${COMPOSE[@]}" pull --ignore-buildable --policy missing "$@"; then
      return 0
    fi
    if [[ "$attempt" -eq 4 ]]; then
      echo "!!! Failed to pull workflow images after $attempt attempts." >&2
      return 1
    fi
    delay=$((5 * 2 ** (attempt - 1)))
    echo "--> Image pull failed (attempt $attempt/4). Retrying in ${delay}s..." >&2
    sleep "$delay"
  done
}

cleanup() {
  local workflow="$1"
  local exit_code="${2:-$?}"
  load_services "$workflow"
  if [[ "$exit_code" -ne 0 ]]; then
    echo "!!! Workflow [$workflow] failed. Showing container logs before cleanup:"
    "${COMPOSE[@]}" logs --tail 80 "${SERVICES[@]}" || true
  fi
  echo "--> Stopping and cleaning up containers for workflow: $workflow"
  "${COMPOSE[@]}" rm -sf "${SERVICES[@]}" >/dev/null 2>&1 || true
}

case "${1:-}" in
  list)
    printf '%s\n' \
      catalog \
      user-auth \
      auction-bidding \
      notification \
      full-system
    ;;

  up|test|logs|ps|down)
    workflow="${2:-}"
    if [[ -z "$workflow" ]]; then
      usage
      exit 1
    fi

    load_services "$workflow"

    case "$1" in
      up)
        echo "--> Starting workflow [$workflow] (services: ${SERVICES[*]}):"
        "${COMPOSE[@]}" up -d --build "${SERVICES[@]}"
        "${COMPOSE[@]}" ps "${SERVICES[@]}"
        ;;

      test)
        runner="$(runner_for "$workflow")"
        echo "--> [1/3] Pulling workflow images: [$workflow]"
        pull_test_images "${SERVICES[@]}" "$runner"

        trap 'code=$?; cleanup "$workflow" "$code"' EXIT
        echo "--> [2/3] Building and waiting for healthy services: [${SERVICES[*]}]"
        "${COMPOSE[@]}" up -d --build --wait "${SERVICES[@]}"

        echo "--> [3/3] Running E2E test runner: [$runner]"
        "${COMPOSE[@]}" run --rm --no-deps "$runner"

        echo ">>> PASS: Workflow [$workflow] test succeeded! <<<"
        ;;

      logs)
        "${COMPOSE[@]}" logs -f "${SERVICES[@]}"
        ;;

      ps)
        "${COMPOSE[@]}" ps "${SERVICES[@]}"
        ;;

      down)
        cleanup "$workflow"
        trap - EXIT
        echo "--> Workflow [$workflow] has been stopped."
        ;;
    esac
    ;;

  *)
    usage
    exit 1
    ;;
esac

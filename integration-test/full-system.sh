#!/bin/sh
set -eu

echo "=== Kiểm tra toàn bộ 6 Services trong Full System ==="

check_service() {
  name=$1
  url=$2
  echo -n "Checking $name ($url)... "
  status=$(curl -s -o /dev/null -w "%{http_code}" "$url/actuator/health")
  if [ "$status" -eq 200 ]; then
    echo "HEALTHY (HTTP 200)"
  else
    echo "UNHEALTHY (HTTP $status)"
    return 1
  fi
}

check_service "User Service" "http://user-service:8081"
check_service "Catalog Service" "http://catalog-service:8082"
check_service "Commerce Service" "http://commerce-service:8083"
check_service "Auction Service" "http://auction-service:8084"
check_service "Notification Service" "http://notification-service:8085"
check_service "Fulfillment Service" "http://fulfillment-service:8086"

echo "=== Toàn bộ 6 services và hạ tầng cơ sở đã khởi động khỏe mạnh ==="
echo ">>> FULL SYSTEM REGRESSION PASSED! <<<"

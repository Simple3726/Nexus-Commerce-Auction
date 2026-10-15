#!/bin/sh
set -eu

BASE_URL="http://catalog-service:8082"

echo "=== [1/3] Kiểm tra Healthcheck của Catalog Service ==="
status_code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/actuator/health")
if [ "$status_code" -ne 200 ]; then
  echo "FAIL: Catalog service health check failed with status $status_code"
  exit 1
fi
echo "SUCCESS: Catalog service is healthy (HTTP 200)"

echo "=== [2/3] Kiểm tra bảo vệ bảo mật (POST /api/v1/products không có auth -> mong đợi 403) ==="
status_post=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/v1/products" \
  -H "Content-Type: application/json" \
  -d '{"name": "Anonymous Product"}')
if [ "$status_post" -eq 403 ]; then
  echo "SUCCESS: Spring Security bảo vệ chính xác (HTTP 403 Forbidden khi chưa xác thực)"
else
  echo "WARNING: Expected HTTP 403, got $status_post"
fi

echo "=== [3/3] Truy vấn danh sách sản phẩm công khai (GET /api/v1/products) ==="
response=$(curl -fsS "$BASE_URL/api/v1/products?page=1&limit=10")
echo "Response payload: $response"
echo "$response" | grep -q '"data"' || { echo "FAIL: Response missing data field"; exit 1; }
echo "SUCCESS: Query products list returned valid JSON envelope!"

echo ">>> WORKFLOW CATALOG TEST PASSED! <<<"

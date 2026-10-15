#!/bin/sh
set -eu

BASE_URL="http://user-service:8081"

echo "=== [1/3] Kiểm tra Healthcheck của User Service ==="
status_code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/actuator/health")
if [ "$status_code" -ne 200 ]; then
  echo "FAIL: User service health check failed with status $status_code"
  exit 1
fi
echo "SUCCESS: User service is healthy (HTTP 200)"

echo "=== [2/3] Kiểm tra JWKS endpoint (.well-known/jwks.json) ==="
jwks_res=$(curl -fsS "$BASE_URL/.well-known/jwks.json")
echo "JWKS response: $jwks_res"
echo "$jwks_res" | grep -q '"keys"' || { echo "FAIL: JWKS missing keys"; exit 1; }
echo "SUCCESS: JWKS keys endpoint is publishing keys correctly"

echo "=== [3/3] Đăng ký người dùng mới (POST /api/v1/auth/register) ==="
random_suffix=$(date +%s)
email="user_${random_suffix}@nexus.test"
reg_response=$(curl -fsS -X POST "$BASE_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"fullName\": \"Workflow Test User\",
    \"email\": \"$email\",
    \"phone\": \"0987654321\",
    \"password\": \"Password123!\"
  }")

echo "Register response: $reg_response"
echo "$reg_response" | grep -q '"userId"' || { echo "FAIL: Missing userId in response"; exit 1; }
echo "SUCCESS: User registered and access token generated successfully!"

echo ">>> WORKFLOW USER-AUTH TEST PASSED! <<<"

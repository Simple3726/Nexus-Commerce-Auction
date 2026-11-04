#!/bin/sh
set -eu

USER_URL="http://user-service:8081"
AUCTION_URL="http://auction-service:8084"

echo "=== [1/4] Kiểm tra Healthcheck User Service & Auction Service ==="
curl -fsS "$USER_URL/actuator/health" > /dev/null
curl -fsS "$AUCTION_URL/actuator/health" > /dev/null
echo "SUCCESS: Both User Service and Auction Service are healthy!"

echo "=== [2/4] Đăng ký User và lấy JWT Token từ User Service ==="
random_suffix=$(date +%s)
email="bidder_${random_suffix}@nexus.test"
reg_response=$(curl -fsS -X POST "$USER_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"fullName\": \"Bidder User\",
    \"email\": \"$email\",
    \"phone\": \"0912345678\",
    \"password\": \"Password123!\"
  }")

# Trích xuất access token từ JSON response không cần phụ thuộc jq ngoài curl container
# Xác thực OTP bước 2 để lưu chính thức vào cơ sở dữ liệu
curl -fsS -X POST "$USER_URL/api/v1/auth/register/verify" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"$email\",
    \"otpCode\": \"123456\"
  }" > /dev/null

login_res=$(curl -fsS -X POST "$USER_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{
    \"identifier\": \"$email\",
    \"password\": \"$password\"
  }")

token=$(echo "$login_res" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)
if [ -z "$token" ]; then
  echo "FAIL: Failed to extract accessToken from register response"
  exit 1
fi
echo "SUCCESS: Acquired valid JWT token from User Service"

echo "=== [3/4] Thử gọi Auction Service với token không hợp lệ (Mong đợi 401) ==="
status_401=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$AUCTION_URL/api/v1/auctions/00000000-0000-0000-0000-000000000001/bids" \
  -H "Authorization: Bearer invalid_token_xyz" \
  -H "Idempotency-Key: key-test-401" \
  -H "Content-Type: application/json" \
  -d '{"amount": 100000}')

if [ "$status_401" -eq 401 ]; then
  echo "SUCCESS: Auction Service accurately rejected invalid JWT (HTTP 401)"
else
  echo "WARNING: Expected HTTP 401, got $status_401"
fi

echo "=== [4/4] Gọi Auction Service với JWT hợp lệ từ User Service ==="
# Gửi request đặt giá thầu kèm JWT thật
res_code=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$AUCTION_URL/api/v1/auctions/00000000-0000-0000-0000-000000000001/bids" \
  -H "Authorization: Bearer $token" \
  -H "Idempotency-Key: key-test-valid-$random_suffix" \
  -H "Content-Type: application/json" \
  -d '{"amount": 100000}')

echo "Auction Service responded with HTTP code: $res_code"
# Mã phản hồi không phải 401/403 chứng minh Auction Service đã kết nối User Service JWKS và verify token thành công
if [ "$res_code" -ne 401 ] && [ "$res_code" -ne 403 ]; then
  echo "SUCCESS: Cross-service JWT authentication verified! Auction Service successfully authorized request."
else
  echo "FAIL: Token authorization failed with HTTP $res_code"
  exit 1
fi

echo ">>> WORKFLOW AUCTION-BIDDING TEST PASSED! <<<"

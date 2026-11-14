#!/bin/sh
set -eu

USER_URL="${USER_URL:-http://user-service:8081}"
NOTIF_URL="${NOTIF_URL:-http://notification-service:8085}"
INTERNAL_TOKEN="nexus-internal-secret-token"

echo "=== [1/10] Kiểm tra Healthcheck Notification Service & User Service ==="
status_user=$(curl -s -o /dev/null -w "%{http_code}" "$USER_URL/actuator/health")
status_notif=$(curl -s -o /dev/null -w "%{http_code}" "$NOTIF_URL/actuator/health")

if [ "$status_user" -ne 200 ] || [ "$status_notif" -ne 200 ]; then
  echo "FAIL: Healthcheck failed! User: $status_user, Notification: $status_notif"
  exit 1
fi
echo "SUCCESS: Both User Service and Notification Service are healthy (HTTP 200)"

echo "=== [2/10] Đăng ký User mới và lấy Bearer Token từ User Service ==="
random_suffix=$(date +%s)
email="notif_user_${random_suffix}@nexus.test"
password="Password123!"

reg_response=$(curl -fsS -X POST "$USER_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"fullName\": \"Notification Test User\",
    \"email\": \"$email\",
    \"phone\": \"0981112233\",
    \"password\": \"$password\"
  }")

userId=$(echo "$reg_response" | grep -o '"userId":"[^"]*' | cut -d'"' -f4)
if [ -z "$userId" ]; then
  echo "FAIL: Failed to extract userId from registration"
  echo "Response: $reg_response"
  exit 1
fi

# Xác thực OTP bước 2 để lưu người dùng chính thức vào cơ sở dữ liệu
verify_res=$(curl -fsS -X POST "$USER_URL/api/v1/auth/register/verify" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"$email\",
    \"otpCode\": \"123456\"
  }")
echo "Verify registration response: $verify_res"

# Cập nhật userId chính thức từ kết quả xác thực bước 2 (DB chính thức)
verified_userId=$(echo "$verify_res" | grep -o '"userId":"[^"]*' | cut -d'"' -f4)
if [ -n "$verified_userId" ]; then
  userId="$verified_userId"
fi

login_res=$(curl -fsS -X POST "$USER_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{
    \"identifier\": \"$email\",
    \"password\": \"$password\"
  }")

token=$(echo "$login_res" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)
if [ -z "$token" ]; then
  echo "FAIL: Failed to extract token from login"
  echo "Response: $login_res"
  exit 1
fi
echo "SUCCESS: User registered and authenticated [userId: $userId]"

echo "=== [3/10] Xin cấp WebSocket Ticket 1 lần (POST /api/v1/notifications/ws-ticket) ==="
ticket_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/notifications/ws-ticket" \
  -H "Authorization: Bearer $token")

echo "Ticket response: $ticket_res"
ticket=$(echo "$ticket_res" | grep -o '"ticket":"[^"]*' | cut -d'"' -f4)
if [ -z "$ticket" ]; then
  echo "FAIL: Failed to acquire WS ticket"
  exit 1
fi
ticket_prefix=$(echo "$ticket" | cut -c 1-16)
echo "SUCCESS: Acquired valid WebSocket ticket: ${ticket_prefix}..."

echo "=== [4/10] Gửi Domain Event vào Internal Ingestion Endpoint (POST /api/v1/internal/events) ==="
event_id=$(printf "00000000-0000-0000-0000-%012d" "$random_suffix")
auction_id="00000000-0000-0000-0000-111111111111"
ingest_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$event_id\",
    \"eventType\": \"auction.bid.placed.v1\",
    \"sourceService\": \"auction-service\",
    \"payload\": {
      \"auctionId\": \"$auction_id\",
      \"bidderId\": \"00000000-0000-0000-0000-222222222222\",
      \"previousBidderId\": \"$userId\",
      \"amount\": 2500000
    }
  }")

echo "Event ingestion response: $ingest_res"
echo "$ingest_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }
echo "SUCCESS: Domain event ingested and processed into inbox_event!"

echo "=== [5/10] Kiểm tra chống lặp Event (Idempotent Deduplication) ==="
dup_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$event_id\",
    \"eventType\": \"auction.bid.placed.v1\",
    \"sourceService\": \"auction-service\",
    \"payload\": {}
  }")

echo "Duplicate event response: $dup_res"
echo "$dup_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Duplicate ingestion failed"; exit 1; }
echo "SUCCESS: Duplicate event safely handled with idempotency!"

echo "=== [6/10] Kiểm tra Unread Count và danh sách thông báo ==="
unread_res=$(curl -fsS "$NOTIF_URL/api/v1/notifications/unread-count" \
  -H "Authorization: Bearer $token")

echo "Unread count response: $unread_res"
echo "$unread_res" | grep -q '"unreadCount":1' || { echo "FAIL: Expected unreadCount: 1"; exit 1; }

list_res=$(curl -fsS "$NOTIF_URL/api/v1/notifications" \
  -H "Authorization: Bearer $token")

echo "Notification list response: $list_res"
echo "$list_res" | grep -q 'OUTBID' || { echo "FAIL: Expected OUTBID notification in list"; exit 1; }
echo "SUCCESS: Outbid notification verified in user inbox!"

echo "=== [7/10] Đánh dấu tất cả thông báo đã đọc (PUT /api/v1/notifications/read-all) ==="
read_all_res=$(curl -fsS -X PUT "$NOTIF_URL/api/v1/notifications/read-all" \
  -H "Authorization: Bearer $token")

unread_after=$(curl -fsS "$NOTIF_URL/api/v1/notifications/unread-count" \
  -H "Authorization: Bearer $token")

echo "Unread count after mark all read: $unread_after"
echo "$unread_after" | grep -q '"unreadCount":0' || { echo "FAIL: Expected unreadCount: 0 after mark read"; exit 1; }
echo "SUCCESS: Notifications successfully marked as read!"

echo "=== [8/10] Gửi Domain Event user.password-reset-requested.v1 (Forgot Password OTP) ==="
pwd_reset_event_id=$(printf "10000000-0000-0000-0000-%012d" "$random_suffix")
ingest_pwd_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$pwd_reset_event_id\",
    \"eventType\": \"user.password-reset-requested.v1\",
    \"sourceService\": \"user-service\",
    \"payload\": {
      \"userId\": \"$userId\",
      \"email\": \"$email\",
      \"resetCode\": \"654321\"
    }
  }")
echo "Password reset event ingestion response: $ingest_pwd_res"
echo "$ingest_pwd_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }

echo "=== [9/10] Gửi Domain Event user.password-changed.v1 (Security Alert) ==="
pwd_changed_event_id=$(printf "20000000-0000-0000-0000-%012d" "$random_suffix")
ingest_changed_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$pwd_changed_event_id\",
    \"eventType\": \"user.password-changed.v1\",
    \"sourceService\": \"user-service\",
    \"payload\": {
      \"userId\": \"$userId\",
      \"email\": \"$email\"
    }
  }")
echo "Password changed event ingestion response: $ingest_changed_res"
echo "$ingest_changed_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }

echo "=== [10/12] Gửi Domain Event auction.settled.v1 (Auction Settlement Winner & Seller Alert) ==="
auction_won_event_id=$(printf "30000000-0000-0000-0000-%012d" "$random_suffix")
ingest_won_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$auction_won_event_id\",
    \"eventType\": \"auction.settled.v1\",
    \"sourceService\": \"auction-service\",
    \"payload\": {
      \"auctionId\": \"$auction_id\",
      \"winnerId\": \"$userId\",
      \"productNameSnapshot\": \"Rare Collectible Watch\",
      \"finalPrice\": 12000000
    }
  }")
echo "Auction settled event ingestion response: $ingest_won_res"
echo "$ingest_won_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }

echo "=== [11/12] Gửi Domain Event order.cancelled.v1 (Order Cancellation Alert) ==="
order_cancel_event_id=$(printf "40000000-0000-0000-0000-%012d" "$random_suffix")
ingest_cancel_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$order_cancel_event_id\",
    \"eventType\": \"order.cancelled.v1\",
    \"sourceService\": \"commerce-service\",
    \"payload\": {
      \"buyerId\": \"$userId\",
      \"orderNumber\": \"ORD-E2E-001\",
      \"reason\": \"Buyer requested cancellation\"
    }
  }")
echo "Order cancelled event ingestion response: $ingest_cancel_res"
echo "$ingest_cancel_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }

echo "=== [12/12] Gửi Domain Event order.refunded.v1 (Order Refund Alert) ==="
order_refund_event_id=$(printf "50000000-0000-0000-0000-%012d" "$random_suffix")
ingest_refund_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/internal/events" \
  -H "X-Internal-Token: $INTERNAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"eventId\": \"$order_refund_event_id\",
    \"eventType\": \"order.refunded.v1\",
    \"sourceService\": \"commerce-service\",
    \"payload\": {
      \"buyerId\": \"$userId\",
      \"orderNumber\": \"ORD-E2E-001\",
      \"refundAmount\": 2500000,
      \"reason\": \"Refund processed to wallet\"
    }
  }")
echo "Order refund event ingestion response: $ingest_refund_res"
echo "$ingest_refund_res" | grep -q '"status":"ACCEPTED"' || { echo "FAIL: Expected status ACCEPTED"; exit 1; }

final_list=$(curl -fsS "$NOTIF_URL/api/v1/notifications" \
  -H "Authorization: Bearer $token")
echo "Final notification list response: $final_list"
echo "$final_list" | grep -q 'PASSWORD_RESET' || { echo "FAIL: Expected PASSWORD_RESET in list"; exit 1; }
echo "$final_list" | grep -q 'PASSWORD_CHANGED' || { echo "FAIL: Expected PASSWORD_CHANGED in list"; exit 1; }
echo "$final_list" | grep -q 'AUCTION_WON' || { echo "FAIL: Expected AUCTION_WON in list"; exit 1; }
echo "$final_list" | grep -q 'ORDER_CANCELLED' || { echo "FAIL: Expected ORDER_CANCELLED in list"; exit 1; }
echo "$final_list" | grep -q 'ORDER_REFUND' || { echo "FAIL: Expected ORDER_REFUND in list"; exit 1; }

echo "SUCCESS: All domain events (forgot password, password changed, auction settled, order cancelled, order refund) verified in notification inbox!"
echo ">>> WORKFLOW NOTIFICATION TEST PASSED! <<<"


#!/bin/sh
set -eu

USER_URL="http://user-service:8081"
NOTIF_URL="http://notification-service:8085"
INTERNAL_TOKEN="nexus-internal-secret-token"

echo "=== [1/7] Kiểm tra Healthcheck Notification Service & User Service ==="
status_user=$(curl -s -o /dev/null -w "%{http_code}" "$USER_URL/actuator/health")
status_notif=$(curl -s -o /dev/null -w "%{http_code}" "$NOTIF_URL/actuator/health")

if [ "$status_user" -ne 200 ] || [ "$status_notif" -ne 200 ]; then
  echo "FAIL: Healthcheck failed! User: $status_user, Notification: $status_notif"
  exit 1
fi
echo "SUCCESS: Both User Service and Notification Service are healthy (HTTP 200)"

echo "=== [2/7] Đăng ký User mới và lấy Bearer Token từ User Service ==="
random_suffix=$(date +%s)
email="notif_user_${random_suffix}@nexus.test"
reg_response=$(curl -fsS -X POST "$USER_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"fullName\": \"Notification Test User\",
    \"email\": \"$email\",
    \"phone\": \"0981112233\",
    \"password\": \"Password123!\"
  }")

token=$(echo "$reg_response" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)
userId=$(echo "$reg_response" | grep -o '"userId":"[^"]*' | cut -d'"' -f4)

if [ -z "$token" ] || [ -z "$userId" ]; then
  echo "FAIL: Failed to extract token or userId from registration"
  exit 1
fi
echo "SUCCESS: User registered [userId: $userId]"

echo "=== [3/7] Xin cấp WebSocket Ticket 1 lần (POST /api/v1/notifications/ws-ticket) ==="
ticket_res=$(curl -fsS -X POST "$NOTIF_URL/api/v1/notifications/ws-ticket" \
  -H "Authorization: Bearer $token")

echo "Ticket response: $ticket_res"
ticket=$(echo "$ticket_res" | grep -o '"ticket":"[^"]*' | cut -d'"' -f4)
if [ -z "$ticket" ]; then
  echo "FAIL: Failed to acquire WS ticket"
  exit 1
fi
echo "SUCCESS: Acquired valid WebSocket ticket: ${ticket:0:16}..."

echo "=== [4/7] Gửi Domain Event vào Internal Ingestion Endpoint (POST /api/v1/internal/events) ==="
event_id="00000000-0000-0000-0000-00000000${random_suffix: -4}"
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

echo "=== [5/7] Kiểm tra chống lặp Event (Idempotent Deduplication) ==="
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

echo "=== [6/7] Kiểm tra Unread Count và danh sách thông báo ==="
unread_res=$(curl -fsS "$NOTIF_URL/api/v1/notifications/unread-count" \
  -H "Authorization: Bearer $token")

echo "Unread count response: $unread_res"
echo "$unread_res" | grep -q '"unreadCount":1' || { echo "FAIL: Expected unreadCount: 1"; exit 1; }

list_res=$(curl -fsS "$NOTIF_URL/api/v1/notifications" \
  -H "Authorization: Bearer $token")

echo "Notification list response: $list_res"
echo "$list_res" | grep -q 'OUTBID' || { echo "FAIL: Expected OUTBID notification in list"; exit 1; }
echo "SUCCESS: Outbid notification verified in user inbox!"

echo "=== [7/7] Đánh dấu tất cả thông báo đã đọc (PUT /api/v1/notifications/read-all) ==="
read_all_res=$(curl -fsS -X PUT "$NOTIF_URL/api/v1/notifications/read-all" \
  -H "Authorization: Bearer $token")

unread_after=$(curl -fsS "$NOTIF_URL/api/v1/notifications/unread-count" \
  -H "Authorization: Bearer $token")

echo "Unread count after mark all read: $unread_after"
echo "$unread_after" | grep -q '"unreadCount":0' || { echo "FAIL: Expected unreadCount: 0 after mark read"; exit 1; }
echo "SUCCESS: Notifications successfully marked as read!"

echo ">>> WORKFLOW NOTIFICATION TEST PASSED! <<<"

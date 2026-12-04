# Physical ERD — `auction-service` (Schema: `auction_svc`)

- **Số bảng:** 7 bảng
- **Số quan hệ khóa ngoại (nội schema):** 4
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

```mermaid
erDiagram
    auctions {
        uuid id PK
        uuid product_id
        uuid sku_id
        uuid seller_id
        varchar product_name_snapshot
        text image_url_snapshot
        numeric starting_price
        numeric bid_increment
        visibility_type visibility
        numeric current_price
        uuid highest_bidder_id
        int bid_count
        timestamptz start_time
        timestamptz end_time
        timestamptz original_end_time
        int extension_count
        int max_extensions
        auction_status status
        timestamptz cancelled_at
        uuid cancelled_by
        varchar cancel_reason
        boolean cancelled_by_admin
        uuid winner_id
        numeric final_price
        timestamptz settled_at
        timestamptz payment_deadline_at
        payment_status payment_status
        int version
        timestamptz created_at
        timestamptz updated_at
        varchar reservation_id
        numeric buy_now_price
        numeric reserve_price
        boolean deposit_required
        numeric deposit_amount
        boolean ended_by_buy_now
        varchar fail_reason
        varchar certificate_code
        varchar certificate_inspector
        date certificate_inspection_date
        varchar certificate_status_badge
        text certificate_summary
        jsonb certificate_findings
    }
    bids {
        uuid id PK
        uuid auction_id FK
        uuid bidder_id
        numeric bid_amount
        timestamptz bid_time
        bid_status status
        varchar idempotency_key
        varchar masked_bidder_name
    }
    auction_allowed_bidders {
        uuid auction_id PK "FK"
        uuid user_id PK
        timestamptz created_at
    }
    outbox_event {
        uuid id PK
        varchar event_type
        varchar aggregate_type
        uuid aggregate_id
        jsonb payload
        varchar trace_id
        int retry_count
        text last_error
        timestamptz created_at
        timestamptz published_at
    }
    inbox_event {
        uuid event_id PK
        varchar event_type
        varchar source_service
        jsonb payload
        varchar trace_id
        varchar status
        int retry_count
        text last_error
        timestamptz received_at
        timestamptz processed_at
    }
    auction_deposits {
        uuid id PK
        uuid auction_id FK
        uuid bidder_id
        numeric amount
        varchar status
        uuid wallet_tx_id
        timestamptz created_at
        timestamptz updated_at
    }
    auction_inquiries {
        uuid id PK
        uuid auction_id FK
        uuid sender_id
        text question
        text answer
        uuid answered_by
        timestamptz answered_at
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    auctions ||--o{ bids : "auction_id"
    auctions ||--o{ auction_allowed_bidders : "auction_id"
    auctions ||--o{ auction_deposits : "auction_id"
    auctions ||--o{ auction_inquiries : "auction_id"
```

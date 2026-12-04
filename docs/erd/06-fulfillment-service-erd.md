# Physical ERD — `fulfillment-service` (Schema: `fulfillment_svc`)

- **Số bảng:** 13 bảng
- **Số quan hệ khóa ngoại (nội schema):** 13
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

```mermaid
erDiagram
    warehouse {
        uuid warehouse_id PK
        varchar warehouse_code
        varchar warehouse_name
        text address
        varchar province
        varchar district
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    inventory {
        uuid inventory_id PK
        uuid sku_id
        uuid warehouse_id FK
        int quantity_on_hand
        int quantity_reserved
        int quantity_unavailable
        int quantity_available
        timestamptz created_at
        timestamptz updated_at
        int low_stock_threshold
        uuid seller_id
    }
    inventory_reservation {
        uuid reservation_id PK
        uuid sku_id
        uuid warehouse_id FK
        int quantity
        varchar reference_type
        uuid reference_id
        varchar idempotency_key
        varchar status
        timestamptz expires_at
        timestamptz released_at
        timestamptz committed_at
        timestamptz created_at
        timestamptz updated_at
    }
    stock_movement {
        uuid movement_id PK
        uuid sku_id
        uuid warehouse_id FK
        varchar movement_type
        int quantity
        int quantity_before
        int quantity_after
        varchar reference_type
        uuid reference_id
        varchar idempotency_key
        uuid created_by_user_id
        text note
        timestamptz created_at
        uuid seller_id
        varchar reason
        varchar actor_name
    }
    stock_allocation {
        uuid allocation_id PK
        uuid reservation_id FK
        uuid order_id
        uuid sku_id
        uuid warehouse_id FK
        int quantity
        varchar status
        timestamptz created_at
        timestamptz updated_at
        timestamptz released_at
    }
    carrier {
        uuid carrier_id PK
        varchar carrier_code
        varchar carrier_name
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    carrier_service {
        uuid carrier_service_id PK
        uuid carrier_id FK
        varchar service_code
        varchar service_name
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    shipment {
        uuid shipment_id PK
        uuid order_id
        uuid warehouse_id FK
        uuid carrier_id FK
        uuid carrier_service_id FK
        varchar shipment_code
        varchar tracking_number
        varchar shipment_status
        numeric shipping_fee
        varchar receiver_name
        varchar receiver_phone
        text shipping_address
        timestamptz estimated_delivery_at
        timestamptz shipped_at
        timestamptz delivered_at
        varchar idempotency_key
        int version
        timestamptz created_at
        timestamptz updated_at
    }
    shipment_item {
        uuid shipment_item_id PK
        uuid shipment_id FK
        uuid sku_id
        int quantity
        numeric weight_grams
        numeric length_cm
        numeric width_cm
        numeric height_cm
        timestamptz created_at
        timestamptz updated_at
    }
    shipment_tracking {
        uuid tracking_id PK
        uuid shipment_id FK
        varchar external_event_id
        varchar external_status
        varchar internal_status
        varchar location
        text description
        timestamptz occurred_at
        timestamptz created_at
    }
    carrier_performance {
        uuid performance_id PK
        uuid carrier_id FK
        uuid shipment_id FK
        boolean delivery_success
        int delivery_time_minutes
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
    warehouse ||--o{ inventory : "warehouse_id"
    warehouse ||--o{ inventory_reservation : "warehouse_id"
    warehouse ||--o{ stock_movement : "warehouse_id"
    inventory_reservation ||--o{ stock_allocation : "reservation_id"
    warehouse ||--o{ stock_allocation : "warehouse_id"
    carrier ||--o{ carrier_service : "carrier_id"
    carrier ||--o{ shipment : "carrier_id"
    carrier_service ||--o{ shipment : "carrier_service_id"
    warehouse ||--o{ shipment : "warehouse_id"
    shipment ||--o{ shipment_item : "shipment_id"
    shipment ||--o{ shipment_tracking : "shipment_id"
    carrier ||--o{ carrier_performance : "carrier_id"
    shipment ||--o{ carrier_performance : "shipment_id"
```

# Physical ERD — `commerce-service` (Schema: `commerce_svc`)

- **Số bảng:** 28 bảng
- **Số quan hệ khóa ngoại (nội schema):** 25
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

```mermaid
erDiagram
    coupon {
        uuid coupon_id PK
        varchar code
        varchar discount_type
        numeric discount_value
        numeric max_discount
        numeric min_order_amount
        int usage_limit
        int used_count
        timestamptz starts_at
        timestamptz ends_at
        varchar status
        timestamptz created_at
        timestamptz updated_at
        varchar name
        varchar discount_label
        numeric min_spend
        numeric max_cap
        varchar date_range
        varchar scope
        varchar target_audience
        text categories
        text description
        varchar creator_role
        uuid seller_id
        uuid store_id
        int usage_limit_per_user
        boolean is_public
        text target_products_json
        text category_ids_json
        text shipping_options_json
    }
    cart {
        uuid cart_id PK
        uuid user_id
        varchar guest_token
        varchar status
        timestamptz expires_at
        char currency
        numeric subtotal
        numeric tax_amount
        numeric discount_amount
        numeric shipping_fee
        numeric total_amount
        uuid merged_into_cart_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    cart_item {
        uuid cart_item_id PK
        uuid cart_id FK
        uuid product_id
        uuid sku_id
        uuid seller_id
        int quantity
        numeric unit_price
        numeric subtotal
        timestamptz created_at
        timestamptz updated_at
    }
    checkout {
        uuid checkout_id PK
        uuid cart_id FK
        uuid user_id
        uuid coupon_id FK
        varchar idempotency_key
        varchar status
        timestamptz expires_at
        char currency
        numeric subtotal
        numeric tax_amount
        numeric discount_amount
        numeric shipping_fee
        numeric total_amount
        jsonb shipping_address
        varchar payment_method
        varchar carrier_code
        varchar carrier_service_code
        timestamptz estimated_delivery_at
        varchar inventory_reservation_ref
        timestamptz created_at
        timestamptz updated_at
        varchar shipping_quote_id
        numeric carrier_cost
        jsonb available_shipping_quotes
    }
    checkout_item {
        uuid checkout_item_id PK
        uuid checkout_id FK
        uuid product_id
        uuid sku_id
        uuid seller_id
        varchar product_name
        varchar sku_code
        varchar variant_name
        int quantity
        numeric unit_price
        numeric subtotal
    }
    orders {
        uuid order_id PK
        varchar order_number
        varchar idempotency_key
        varchar source
        uuid checkout_id FK
        uuid user_id
        uuid auction_id
        varchar status
        char currency
        numeric subtotal
        numeric tax_amount
        numeric discount_amount
        numeric shipping_fee
        numeric total_amount
        jsonb shipping_address
        timestamptz payment_deadline_at
        timestamptz paid_at
        timestamptz cancelled_at
        text cancel_reason
        timestamptz completed_at
        int version
        timestamptz created_at
        timestamptz updated_at
        varchar shipping_quote_id
        varchar carrier_code
        varchar carrier_service_code
        numeric carrier_cost
        timestamptz estimated_delivery_at
        varchar tracking_number
        boolean status_locked_by_admin
        boolean is_demo_seed
    }
    order_item {
        uuid order_item_id PK
        uuid order_id FK
        uuid product_id
        uuid sku_id
        uuid seller_id
        varchar product_name
        varchar sku_code
        varchar variant_name
        text product_image_url
        int quantity
        numeric unit_price
        numeric discount_amount
        numeric subtotal
        timestamptz created_at
        timestamptz updated_at
        uuid category_id
        varchar category_name
    }
    order_discount {
        uuid order_discount_id PK
        uuid order_id FK
        uuid coupon_id FK
        varchar code
        numeric amount
        timestamptz created_at
        uuid user_id
    }
    order_status_history {
        uuid history_id PK
        uuid order_id FK
        varchar old_status
        varchar new_status
        uuid changed_by
        timestamptz changed_at
        text note
        varchar actor_role
    }
    invoice {
        uuid invoice_id PK
        uuid order_id FK
        varchar invoice_number
        numeric amount
        char currency
        numeric tax_amount
        jsonb billing_info
        varchar status
        text document_url
        timestamptz issued_at
        timestamptz created_at
        timestamptz updated_at
    }
    payment {
        uuid payment_id PK
        uuid order_id FK
        varchar provider
        varchar method
        int attempt_no
        varchar status
        numeric amount
        char currency
        varchar provider_ref
        varchar idempotency_key
        timestamptz expires_at
        timestamptz paid_at
        varchar failure_code
        text failure_reason
        varchar reconciliation_status
        timestamptz created_at
        timestamptz updated_at
    }
    payment_callback {
        uuid callback_id PK
        uuid payment_id FK
        varchar provider
        varchar provider_event_id
        varchar event_type
        jsonb payload
        timestamptz received_at
        timestamptz processed_at
        text process_error
    }
    refund {
        uuid refund_id PK
        uuid payment_id FK
        uuid order_id FK
        numeric amount
        char currency
        text reason
        varchar status
        varchar provider_ref
        varchar idempotency_key
        uuid requested_by
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }
    audit_log {
        uuid audit_id PK
        uuid actor_id
        varchar actor_type
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb old_value
        jsonb new_value
        varchar trace_id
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
    dispute {
        uuid dispute_id PK
        varchar dispute_code "UK"
        uuid order_id
        varchar buyer_id
        varchar buyer_name
        int buyer_trust_score
        varchar seller_id
        varchar seller_name
        int seller_trust_score
        varchar item_title
        numeric escrow_amount
        varchar escrow_state
        varchar priority
        varchar dispute_type
        varchar type_badge
        varchar status
        varchar reason_title
        text reason_desc
        varchar resolution_type
        int trust_penalty
        text admin_notes
        timestamptz resolved_at
        timestamptz created_at
        timestamptz updated_at
    }
    re_property_offer {
        varchar offer_id PK
        varchar property_id
        varchar property_title
        numeric listed_price
        uuid buyer_id
        uuid seller_id
        varchar seller_name
        numeric current_offered_price
        numeric last_counter_price
        numeric final_agreed_price
        varchar payment_plan
        text contingencies
        date valid_until
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    re_offer_negotiation_log {
        uuid log_id PK
        varchar offer_id FK
        varchar actor_role
        numeric proposed_price
        text message
        timestamptz created_at
    }
    re_property_deposit {
        varchar deposit_id PK
        varchar offer_id FK
        varchar property_id
        varchar property_title
        uuid buyer_id
        numeric agreed_price
        numeric deposit_amount
        varchar payment_method
        uuid order_id
        uuid payment_id
        varchar transfer_code
        text payment_url
        boolean agreed_terms
        varchar status
        varchar transaction_ref
        text receipt_qr_url
        varchar transaction_id
        timestamptz expires_at
        timestamptz paid_at
        timestamptz created_at
        timestamptz updated_at
    }
    re_property_transaction {
        varchar transaction_id PK
        varchar deposit_id FK
        varchar offer_id FK
        varchar property_id
        varchar property_title
        varchar legal_status
        numeric total_value
        numeric deposit_paid
        varchar current_stage
        uuid buyer_id
        varchar buyer_name
        uuid seller_id
        varchar seller_name
        timestamptz created_at
        timestamptz updated_at
    }
    re_transaction_document {
        varchar doc_id PK
        varchar transaction_id FK
        varchar title
        varchar doc_type
        text file_url
        varchar verification_status
        boolean is_signed_by_buyer
        boolean is_signed_by_seller
        varchar signature_hash
        varchar certificate_id
        timestamptz signed_at
        timestamptz uploaded_at
    }
    re_favorite_property {
        varchar favorite_id PK
        uuid buyer_id
        varchar property_id
        timestamptz created_at
    }
    re_property_viewing_slot {
        uuid slot_id PK
        varchar property_id
        varchar time_slot
        time start_time
        time end_time
        boolean is_active
        timestamptz created_at
    }
    re_property_appointment {
        varchar appointment_id PK
        uuid buyer_id
        varchar property_id
        varchar property_title
        uuid agent_id
        varchar agent_name
        varchar agent_phone
        date scheduled_date
        varchar time_slot
        varchar visit_type
        text note
        varchar status
        text reschedule_reason
        timestamptz rescheduled_at
        text cancel_reason
        timestamptz cancelled_at
        timestamptz created_at
        timestamptz updated_at
    }
    product_reviews {
        uuid review_id PK
        uuid order_id FK
        uuid order_item_id FK
        uuid product_id
        uuid sku_id
        uuid seller_id
        uuid buyer_id
        smallint rating
        text comment
        jsonb image_urls
        timestamptz created_at
        text seller_reply
        timestamptz seller_replied_at
    }
    dispute_assignments {
        uuid assignment_id PK
        uuid dispute_id FK
        uuid admin_id
        varchar assignment_role
        varchar status
        uuid assigned_by
        timestamptz assigned_at
        uuid revoked_by
        timestamptz revoked_at
        varchar revoke_reason
        bigint version
    }
    dispute_assignment_audit_logs {
        uuid audit_id PK
        uuid assignment_id FK
        uuid dispute_id FK
        uuid admin_id
        varchar action
        uuid actor_id
        varchar reason
        varchar trace_id
        timestamptz occurred_at
    }
    cart ||--o{ cart : "merged_into_cart_id"
    cart ||--o{ cart_item : "cart_id"
    cart ||--o{ checkout : "cart_id"
    coupon ||--o{ checkout : "coupon_id"
    checkout ||--o{ checkout_item : "checkout_id"
    checkout ||--o{ orders : "checkout_id"
    orders ||--o{ order_item : "order_id"
    coupon ||--o{ order_discount : "coupon_id"
    orders ||--o{ order_discount : "order_id"
    orders ||--o{ order_status_history : "order_id"
    orders ||--o{ invoice : "order_id"
    orders ||--o{ payment : "order_id"
    payment ||--o{ payment_callback : "payment_id"
    payment ||--o{ refund : "order_id"
    payment ||--o{ refund : "payment_id"
    re_property_offer ||--o{ re_offer_negotiation_log : "offer_id"
    re_property_offer ||--o{ re_property_deposit : "offer_id"
    re_property_deposit ||--o{ re_property_transaction : "deposit_id"
    re_property_offer ||--o{ re_property_transaction : "offer_id"
    re_property_transaction ||--o{ re_transaction_document : "transaction_id"
    orders ||--o{ product_reviews : "order_id"
    order_item ||--o{ product_reviews : "order_item_id"
    dispute ||--o{ dispute_assignments : "dispute_id"
    dispute_assignments ||--o{ dispute_assignment_audit_logs : "assignment_id"
    dispute ||--o{ dispute_assignment_audit_logs : "dispute_id"
```

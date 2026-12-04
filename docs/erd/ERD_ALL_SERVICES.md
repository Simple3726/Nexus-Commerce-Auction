# Physical ERD (Mermaid) — Toàn Bộ 6 Microservices

> Tự động tổng hợp từ **76 file Flyway Migration (`V*__*.sql`)** hiện hành. Tương thích với **Mermaid Live (`mermaid.live`), VS Code Markdown Preview và GitHub**.

## Danh sách 6 file Mermaid ERD tách riêng theo Service

| STT | Service | Schema | Số bảng | Khóa ngoại | File Mermaid ERD riêng |
| :-: | :--- | :--- | :-: | :-: | :--- |
| 1 | `user-service` | `user_svc` | **29** | 34 | [`01-user-service-erd.md`](./01-user-service-erd.md) |
| 2 | `catalog-service` | `catalog_svc` | **22** | 24 | [`02-catalog-service-erd.md`](./02-catalog-service-erd.md) |
| 3 | `commerce-service` | `commerce_svc` | **28** | 25 | [`03-commerce-service-erd.md`](./03-commerce-service-erd.md) |
| 4 | `auction-service` | `auction_svc` | **7** | 4 | [`04-auction-service-erd.md`](./04-auction-service-erd.md) |
| 5 | `notification-service` | `notification_svc` | **16** | 9 | [`05-notification-service-erd.md`](./05-notification-service-erd.md) |
| 6 | `fulfillment-service` | `fulfillment_svc` | **13** | 13 | [`06-fulfillment-service-erd.md`](./06-fulfillment-service-erd.md) |

---

## 1. `user-service` (Schema: `user_svc` — 29 bảng)

- File Mermaid ERD riêng: [`docs/erd/01-user-service-erd.md`](./01-user-service-erd.md)

```mermaid
erDiagram
    users {
        uuid id PK
        varchar full_name
        varchar email
        varchar phone
        varchar password_hash
        varchar role
        int reputation_score
        int auctions_won
        int total_tx
        varchar gender
        boolean active
        timestamptz created_at
        timestamptz updated_at
        varchar identification_number
        varchar address
        date dob
        varchar status
        timestamptz deleted_at
        text avatar_url
        text bio
        varchar alias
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
    roles {
        uuid id PK
        varchar name
        varchar role_code "UK"
        varchar description
        timestamptz created_at
        timestamptz updated_at
    }
    role_permissions {
        uuid id PK
        uuid role_id FK
        varchar permission
    }
    user_reviews {
        uuid id PK
        uuid reviewer_id FK
        uuid target_user_id FK
        uuid transaction_id
        varchar transaction_type
        int score
        text comment
        timestamptz created_at
    }
    reputation_history {
        uuid id PK
        uuid user_id FK
        uuid adjusted_by FK
        int delta_score
        int previous_score
        int new_score
        text reason
        timestamptz created_at
    }
    user_social_accounts {
        uuid id PK
        uuid user_id FK
        varchar provider
        varchar provider_user_id
        varchar email
        varchar avatar_url
        timestamptz created_at
        timestamptz updated_at
    }
    support_ticket {
        uuid ticket_id PK
        varchar ticket_number "UK"
        varchar subject
        varchar category
        varchar priority
        varchar status
        varchar assigned_to
        varchar user_name
        varchar user_email
        text description
        text attachments
        timestamptz created_at
        timestamptz updated_at
        uuid user_id
        varchar user_role
        varchar user_phone
        varchar reference_code
        uuid assignee_id
    }
    user_addresses {
        uuid id PK
        uuid user_id FK
        varchar label
        varchar recipient_name
        varchar phone_number
        varchar province
        varchar ward
        varchar street_address
        varchar full_address
        varchar country
        varchar delivery_notes
        numeric latitude
        numeric longitude
        varchar provider_place_id
        varchar map_provider
        boolean is_default
        timestamptz created_at
        timestamptz updated_at
        varchar address_type
        varchar province_code
        varchar ward_code
        bigint ghn_province_id
        bigint ghn_ward_id
        varchar ghn_mapping_status
        varchar admin_catalog_version
        varchar verified_street_address
        varchar address_detail
        varchar formatted_address
        varchar verification_status
        varchar verification_provider
        varchar location_precision
        varchar spatial_verification_status
        timestamptz verified_at
        varchar verification_failure_reason
        text verification_metadata
    }
    user_payment_methods {
        uuid id PK
        uuid user_id FK
        varchar payment_type
        varchar label
        varchar bank_code
        varchar bank_name
        varchar account_number
        varchar account_holder_name
        varchar branch_name
        boolean is_default
        boolean is_verified
        timestamptz created_at
        timestamptz updated_at
    }
    stores {
        uuid id PK
        uuid seller_id FK
        varchar name
        varchar slug "UK"
        text bio
        text logo_url
        text banner_url
        varchar contact_email
        varchar contact_phone
        varchar pickup_address
        varchar pickup_ward
        varchar pickup_district
        varchar pickup_city
        varchar status
        numeric rating
        int total_sales
        timestamptz created_at
        timestamptz updated_at
        varchar pickup_province_code
        varchar pickup_ward_code
        bigint ghn_province_id
        bigint ghn_ward_id
        varchar ghn_mapping_status
        varchar admin_catalog_version
        varchar verified_pickup_address
        varchar pickup_address_detail
        varchar pickup_formatted_address
        numeric pickup_latitude
        numeric pickup_longitude
        varchar pickup_provider_place_id
        varchar address_verification_status
        varchar address_verification_provider
        varchar pickup_location_precision
        varchar spatial_verification_status
        timestamptz address_verified_at
        varchar address_verification_failure_reason
    }
    seller_registrations {
        uuid id PK
        uuid user_id FK
        varchar store_name
        varchar store_slug
        text store_bio
        text store_logo_url
        text store_banner_url
        varchar contact_email
        varchar contact_phone
        varchar pickup_address
        varchar pickup_city
        varchar pickup_district
        varchar pickup_ward
        varchar identity_full_name
        varchar identity_number
        date identity_issue_date
        varchar identity_issue_place
        text cccd_front_url
        text cccd_back_url
        text portrait_url
        varchar business_type
        varchar tax_code
        varchar tax_registered_name
        text tax_registered_address
        text business_license_url
        varchar bank_code
        varchar bank_account_number
        varchar bank_account_holder
        varchar status
        text rejection_reason
        text admin_note
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz vietqr_verified_at
        boolean vietqr_tax_matched
        varchar vietqr_lookup_status
        text vietqr_business_name
        text vietqr_business_address
        boolean terms_accepted
        bigint version
        timestamptz created_at
        timestamptz updated_at
        varchar pickup_province_code
        varchar pickup_ward_code
        bigint ghn_province_id
        bigint ghn_ward_id
        varchar ghn_mapping_status
        varchar admin_catalog_version
        varchar verified_pickup_address
        varchar pickup_address_detail
        varchar pickup_formatted_address
        numeric pickup_latitude
        numeric pickup_longitude
        varchar pickup_provider_place_id
        varchar address_verification_status
        varchar address_verification_provider
        varchar pickup_location_precision
        varchar spatial_verification_status
        timestamptz address_verified_at
        varchar address_verification_failure_reason
    }
    wallets {
        uuid id PK
        uuid user_id FK
        uuid store_id FK
        varchar type
        varchar currency
        numeric balance
        numeric hold_balance
        varchar status
        bigint version
        timestamptz created_at
        timestamptz updated_at
    }
    wallet_topup_payments {
        uuid id PK
        uuid wallet_id FK
        uuid user_id FK
        varchar provider
        varchar txn_ref "UK"
        numeric amount
        varchar currency
        varchar bank_code
        text payment_url
        varchar vnp_transaction_no
        varchar vnp_response_code
        varchar status
        timestamptz paid_at
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }
    wallet_transactions {
        uuid id PK
        uuid wallet_id FK
        varchar reference_id
        varchar reference_type
        numeric amount
        numeric balance_before
        numeric balance_after
        varchar direction
        varchar status
        text description
        timestamptz created_at
        numeric hold_balance_before
        numeric hold_balance_after
        numeric available_balance_after
        varchar hold_reference_id
    }
    payout_requests {
        uuid id PK
        uuid wallet_id FK
        uuid user_id FK
        varchar wallet_type
        numeric amount
        numeric fee
        numeric net_amount
        varchar bank_code
        varchar bank_account_number
        varchar bank_account_holder
        varchar status
        varchar provider_payout_ref
        text note
        text rejection_reason
        uuid processed_by FK
        timestamptz processed_at
        timestamptz created_at
        timestamptz updated_at
    }
    store_registrations {
        uuid id PK
        uuid user_id FK
        varchar store_name
        varchar phone
        varchar email
        varchar business_type
        varchar identification_number
        varchar pickup_address
        varchar city
        varchar ward
        text description
        varchar status
        text rejection_reason
        uuid reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
        timestamptz updated_at
        varchar bank_name
        varchar bank_account_number
        varchar bank_account_holder
        text cccd_front_url
        text cccd_back_url
        text tax_document_url
        varchar pickup_province_code
        varchar pickup_ward_code
        bigint ghn_province_id
        bigint ghn_ward_id
        varchar ghn_mapping_status
        varchar admin_catalog_version
        varchar verified_pickup_address
        varchar pickup_address_detail
        varchar pickup_formatted_address
        numeric pickup_latitude
        numeric pickup_longitude
        varchar pickup_provider_place_id
        varchar address_verification_status
        varchar address_verification_provider
        varchar pickup_location_precision
        varchar spatial_verification_status
        timestamptz address_verified_at
        varchar address_verification_failure_reason
    }
    admin_audit_logs {
        uuid id PK
        varchar action
        varchar service
        varchar category
        varchar actor_id
        varchar actor_name
        varchar actor_role
        varchar ip_address
        varchar location
        varchar target_type
        varchar target_id
        text payload
        varchar sha256_hash
        timestamptz created_at
    }
    user_compliance_logs {
        uuid id PK
        uuid user_id
        varchar incident
        varchar classification
        varchar outcome
        varchar auditor
        varchar icon
        boolean is_primary
        varchar reference_id
        timestamptz created_at
    }
    user_activity_logs {
        uuid id PK
        uuid user_id
        varchar action
        varchar sub_text
        varchar telemetry
        varchar environment
        varchar icon
        boolean icon_primary
        timestamptz created_at
    }
    support_ticket_messages {
        uuid message_id PK
        uuid ticket_id FK
        uuid sender_id
        varchar sender_name
        varchar sender_role
        varchar mode
        text message
        text attachments
        timestamptz created_at
    }
    user_permissions {
        uuid id PK
        uuid user_id FK
        varchar permission_code
        varchar status
        varchar grant_source
        uuid granted_by FK
        timestamptz granted_at
        varchar grant_reason
        uuid revoked_by FK
        timestamptz revoked_at
        varchar revoke_reason
        bigint version
    }
    address_verification_audit_log {
        uuid id PK
        varchar target_type
        uuid target_id
        uuid user_id
        varchar rollout_mode
        varchar action_type
        varchar verification_status
        varchar failure_reason
        varchar provider
        varchar location_precision
        varchar spatial_verification_status
        varchar province_code
        varchar ward_code
        boolean blocked
        timestamptz created_at
    }
    admin_catalog_releases {
        varchar version PK
        date effective_from
        boolean is_active
        varchar source_name
        varchar legal_basis
        varchar checksum
        integer province_count
        integer ward_count
        boolean spatial_boundary_available
        text note
        timestamptz created_at
    }
    admin_provinces {
        bigserial id PK
        varchar release_version FK
        varchar nexus_code
        varchar official_code
        varchar name
        varchar short_name
        varchar division_type
        varchar codename
        jsonb aliases_json
        timestamptz created_at
    }
    admin_wards {
        bigserial id PK
        varchar release_version FK
        bigint province_id FK
        varchar province_nexus_code FK
        varchar nexus_code
        varchar official_code
        varchar name
        varchar short_name
        varchar division_type
        varchar codename
        jsonb aliases_json
        timestamptz created_at
    }
    admin_carrier_mappings {
        bigserial id PK
        varchar release_version FK
        varchar carrier_code
        varchar division_type
        varchar nexus_code
        bigint carrier_unit_id
        varchar carrier_unit_name
        varchar mapping_status
        timestamptz updated_at
    }
    admin_division_mergers {
        bigserial id PK
        varchar release_version FK
        varchar division_type
        varchar old_nexus_code
        varchar old_official_code
        varchar old_name
        varchar new_nexus_code FK
        varchar new_official_code
        varchar new_name
        varchar legal_basis
        date effective_from
        varchar notes
    }
    consumed_address_tokens {
        varchar jti PK
        uuid user_id
        varchar purpose
        timestamptz expires_at
        timestamptz consumed_at
    }
    roles ||--o{ role_permissions : "role_id"
    users ||--o{ user_reviews : "reviewer_id"
    users ||--o{ user_reviews : "target_user_id"
    users ||--o{ reputation_history : "adjusted_by"
    users ||--o{ reputation_history : "user_id"
    users ||--o{ user_social_accounts : "user_id"
    users ||--o{ user_addresses : "user_id"
    users ||--o{ user_payment_methods : "user_id"
    users ||--o{ stores : "seller_id"
    users ||--o{ seller_registrations : "reviewed_by"
    users ||--o{ seller_registrations : "user_id"
    stores ||--o{ wallets : "store_id"
    users ||--o{ wallets : "user_id"
    users ||--o{ wallet_topup_payments : "user_id"
    wallets ||--o{ wallet_topup_payments : "wallet_id"
    wallets ||--o{ wallet_transactions : "wallet_id"
    users ||--o{ payout_requests : "processed_by"
    users ||--o{ payout_requests : "user_id"
    wallets ||--o{ payout_requests : "wallet_id"
    users ||--o{ store_registrations : "reviewed_by"
    users ||--o{ store_registrations : "user_id"
    support_ticket ||--o{ support_ticket_messages : "ticket_id"
    users ||--o{ user_permissions : "granted_by"
    users ||--o{ user_permissions : "revoked_by"
    users ||--o{ user_permissions : "user_id"
    admin_catalog_releases ||--o{ admin_provinces : "release_version"
    admin_provinces ||--o{ admin_wards : "province_id"
    admin_provinces ||--o{ admin_wards : "province_nexus_code"
    admin_catalog_releases ||--o{ admin_wards : "release_version"
    admin_provinces ||--o{ admin_wards : "release_version"
    admin_catalog_releases ||--o{ admin_carrier_mappings : "release_version"
    admin_provinces ||--o{ admin_division_mergers : "new_nexus_code"
    admin_catalog_releases ||--o{ admin_division_mergers : "release_version"
    admin_provinces ||--o{ admin_division_mergers : "release_version"
```

---

## 2. `catalog-service` (Schema: `catalog_svc` — 22 bảng)

- File Mermaid ERD riêng: [`docs/erd/02-catalog-service-erd.md`](./02-catalog-service-erd.md)

```mermaid
erDiagram
    categories {
        uuid id PK
        uuid parent_id FK
        varchar name
        int level
        varchar status
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
        uuid created_by
        uuid updated_by
        varchar scope
        uuid seller_id
        text description
        varchar domain_type
    }
    category_attributes {
        uuid id PK
        uuid category_id FK
        varchar code
        varchar name
        varchar scope
        varchar data_type
        jsonb allowed_values
        varchar unit
        boolean is_required
        timestamptz created_at
        timestamptz updated_at
    }
    products {
        uuid id PK
        uuid category_id FK
        uuid seller_id
        varchar name
        text description
        varchar condition
        numeric display_price
        varchar currency
        boolean is_auction_enabled
        varchar status
        bigint version
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
        uuid created_by
        uuid updated_by
    }
    product_images {
        uuid id PK
        uuid product_id FK
        text image_url
        boolean is_primary
        int sort_order
        timestamptz created_at
    }
    product_variants {
        uuid id PK
        uuid product_id FK
        varchar sku
        varchar variant_name
        numeric price
        varchar status
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
        int stock_quantity
    }
    product_attribute_values {
        uuid id PK
        uuid product_id FK
        uuid attribute_id FK
        text value
        timestamptz created_at
        timestamptz updated_at
    }
    variant_attribute_values {
        uuid id PK
        uuid variant_id FK
        uuid attribute_id FK
        varchar value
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
    product_category_memberships {
        uuid product_id PK "FK"
        uuid category_id PK "FK"
        timestamptz created_at
        uuid created_by
    }
    category_legacy_scope_backlog {
        uuid category_id PK "FK"
        timestamptz detected_at
    }
    store_category_mapping_legacy_backlog {
        uuid store_category_id PK "FK"
        timestamptz detected_at
    }
    store_category_global_mappings {
        uuid store_category_id PK "FK"
        uuid global_category_id FK
        varchar status
        uuid requested_by
        timestamptz requested_at
        text request_reason
        uuid reviewed_by
        timestamptz reviewed_at
        text review_reason
        bigint version
        timestamptz created_at
        timestamptz updated_at
        uuid current_request_id FK
    }
    store_category_global_mapping_audit {
        uuid audit_id PK
        uuid store_category_id
        uuid global_category_id
        varchar status
        varchar event_type
        uuid requested_by
        timestamptz requested_at
        text request_reason
        uuid reviewed_by
        timestamptz reviewed_at
        text review_reason
        bigint version
        timestamptz changed_at
    }
    product_hide_states {
        uuid product_id PK "FK"
        boolean is_hidden
        uuid hidden_by
        timestamptz hidden_at
        text hide_reason
        uuid unhidden_by
        timestamptz unhidden_at
        text unhide_reason
        bigint version
        timestamptz created_at
        timestamptz updated_at
    }
    product_hide_audit {
        uuid audit_id PK
        uuid product_id FK
        varchar event_type
        uuid actor_id
        text reason
        timestamptz occurred_at
        bigint state_version
    }
    category_mapping_requests {
        uuid id PK
        uuid store_category_id FK
        uuid global_category_id FK
        varchar status
        uuid requested_by
        timestamptz requested_at
        text request_reason
        uuid reviewed_by
        timestamptz reviewed_at
        text review_reason
        bigint version
        timestamptz created_at
        timestamptz updated_at
    }
    job_applications {
        uuid id PK
        uuid product_id FK
        uuid applicant_id
        varchar full_name
        varchar email
        varchar phone
        text cv_url
        text cover_letter
        varchar status
        timestamptz created_at
        timestamptz updated_at
        uuid cv_file_id FK
        varchar cv_file_name
    }
    private_concierge_requests {
        uuid id PK
        varchar inquiry_code
        uuid product_id FK
        uuid requester_id
        varchar contact_name
        varchar contact_phone
        varchar contact_email
        varchar preferred_contact_method
        varchar consultation_topic
        varchar appointment_window
        boolean nda_accepted
        text message
        varchar status
        timestamptz created_at
        timestamptz updated_at
        varchar budget_range
    }
    job_application_cv_files {
        uuid id PK
        uuid applicant_id
        varchar object_key
        varchar original_filename
        varchar content_type
        bigint file_size
        varchar sha256_checksum
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    ai_assistant_sessions {
        uuid id PK
        uuid user_id
        varchar title
        varchar preview
        text messages_json
        text requirement_state_json
        timestamptz created_at
        timestamptz updated_at
    }
    user_interest_profiles {
        uuid user_id PK
        varchar top_domain
        varchar top_domain_label
        varchar top_query_keyword
        text domain_scores_json
        text keyword_counts_json
        text preferred_brands_json
        numeric last_max_price
        boolean policy_accepted
        varchar policy_version
        timestamptz policy_accepted_at
        timestamptz updated_at
    }
    categories ||--o{ categories : "parent_id"
    categories ||--o{ category_attributes : "category_id"
    categories ||--o{ products : "category_id"
    products ||--o{ product_images : "product_id"
    products ||--o{ product_variants : "product_id"
    category_attributes ||--o{ product_attribute_values : "attribute_id"
    products ||--o{ product_attribute_values : "product_id"
    category_attributes ||--o{ variant_attribute_values : "attribute_id"
    product_variants ||--o{ variant_attribute_values : "variant_id"
    categories ||--o{ product_category_memberships : "category_id"
    products ||--o{ product_category_memberships : "product_id"
    categories ||--o{ category_legacy_scope_backlog : "category_id"
    categories ||--o{ store_category_mapping_legacy_backlog : "store_category_id"
    category_mapping_requests ||--o{ store_category_global_mappings : "current_request_id"
    categories ||--o{ store_category_global_mappings : "global_category_id"
    categories ||--o{ store_category_global_mappings : "store_category_id"
    category_mapping_requests ||--o{ store_category_global_mappings : "store_category_id"
    products ||--o{ product_hide_states : "product_id"
    products ||--o{ product_hide_audit : "product_id"
    categories ||--o{ category_mapping_requests : "global_category_id"
    categories ||--o{ category_mapping_requests : "store_category_id"
    job_application_cv_files ||--o{ job_applications : "cv_file_id"
    products ||--o{ job_applications : "product_id"
    products ||--o{ private_concierge_requests : "product_id"
```

---

## 3. `commerce-service` (Schema: `commerce_svc` — 28 bảng)

- File Mermaid ERD riêng: [`docs/erd/03-commerce-service-erd.md`](./03-commerce-service-erd.md)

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

---

## 4. `auction-service` (Schema: `auction_svc` — 7 bảng)

- File Mermaid ERD riêng: [`docs/erd/04-auction-service-erd.md`](./04-auction-service-erd.md)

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

---

## 5. `notification-service` (Schema: `notification_svc` — 16 bảng)

- File Mermaid ERD riêng: [`docs/erd/05-notification-service-erd.md`](./05-notification-service-erd.md)

```mermaid
erDiagram
    device_token {
        uuid id PK
        uuid user_id
        text token
        varchar platform
        boolean is_active
        timestamptz last_used_at
        timestamptz created_at
        timestamptz updated_at
    }
    notification_preference {
        uuid id PK
        uuid user_id
        varchar notification_type
        boolean email_enabled
        boolean push_enabled
        boolean in_app_enabled
        timestamptz created_at
        timestamptz updated_at
    }
    notification {
        uuid id PK
        uuid user_id
        varchar type
        varchar title
        text content
        uuid source_event_id
        boolean is_mandatory
        boolean is_read
        timestamptz created_at
        timestamptz read_at
        varchar audience
    }
    notification_channel {
        uuid id PK
        uuid notification_id FK
        uuid device_token_id FK
        varchar channel
        varchar recipient
        varchar status
        timestamptz sent_at
        timestamptz failed_at
        text error_message
        int retry_count
        timestamptz next_retry_at
        boolean is_retryable
        int retry_limit
        timestamptz created_at
        timestamptz updated_at
        varchar template_name
        text template_vars
        varchar rendered_subject
    }
    notification_delivery_attempt {
        uuid id PK
        uuid notification_channel_id FK
        int attempt_no
        varchar status
        timestamptz started_at
        timestamptz finished_at
        varchar error_code
        text error_message
        varchar provider_message_id
    }
    event_log {
        uuid id PK
        uuid event_id
        varchar event_type
        varchar source
        varchar trace_id
        varchar action
        text message
        uuid operator_id
        varchar operator
        timestamptz occurred_at
        jsonb payload
        uuid notification_id FK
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
    notification_template {
        uuid id PK
        varchar type
        varchar channel
        varchar locale
        varchar subject
        text body_format
        int version
        timestamptz created_at
        timestamptz updated_at
    }
    user_contact {
        uuid user_id PK
        varchar email
        varchar full_name
        varchar locale
        varchar email_status
        timestamptz updated_at
    }
    chat_conversations {
        uuid conversation_id PK
        varchar channel_type
        varchar status
        uuid buyer_id
        uuid seller_id
        uuid dispute_id
        varchar dispute_code
        uuid order_id
        varchar complaint_item_title
        varchar complaint_reason
        varchar complaint_status
        uuid last_message_id
        varchar last_message_preview
        timestamptz last_message_at
        timestamptz created_at
        timestamptz updated_at
        bigint last_message_seq
    }
    chat_conversation_participants {
        uuid id PK
        uuid conversation_id FK
        uuid user_id
        varchar participant_role
        varchar display_name
        text avatar_url
        timestamptz joined_at
        timestamptz last_read_at
        uuid last_read_message_id
        int unread_count
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    chat_messages {
        uuid message_id PK
        uuid conversation_id FK
        uuid sender_id
        varchar sender_role
        varchar message_type
        text content
        varchar client_message_id
        varchar attached_item_type
        uuid attached_item_id
        uuid attached_variant_id
        jsonb attached_item_snapshot
        boolean is_deleted
        timestamptz created_at
        bigint seq
    }
    chat_message_attachments {
        uuid attachment_id PK
        uuid message_id FK
        uuid conversation_id FK
        varchar media_id
        varchar file_name
        text file_url
        varchar content_type
        bigint file_size_bytes
        int sort_order
        timestamptz created_at
    }
    chat_conversation_items {
        uuid id PK
        uuid conversation_id FK
        varchar item_type
        uuid item_id
        uuid variant_id
        uuid normalized_variant_id
        varchar item_title
        jsonb item_snapshot
        timestamptz first_shared_at
        timestamptz last_shared_at
        uuid first_shared_by
        uuid last_shared_by
        int share_count
    }
    chat_outbox_events {
        uuid event_id PK
        uuid conversation_id
        uuid message_id
        varchar event_type
        jsonb payload
        varchar status
        varchar claim_owner
        timestamptz lease_until
        int retry_count
        timestamptz next_retry_at
        text last_error
        timestamptz created_at
        timestamptz published_at
    }
    device_token ||--o{ notification_channel : "device_token_id"
    notification ||--o{ notification_channel : "notification_id"
    notification_channel ||--o{ notification_delivery_attempt : "notification_channel_id"
    notification ||--o{ event_log : "notification_id"
    chat_conversations ||--o{ chat_conversation_participants : "conversation_id"
    chat_conversations ||--o{ chat_messages : "conversation_id"
    chat_conversations ||--o{ chat_message_attachments : "conversation_id"
    chat_messages ||--o{ chat_message_attachments : "message_id"
    chat_conversations ||--o{ chat_conversation_items : "conversation_id"
```

---

## 6. `fulfillment-service` (Schema: `fulfillment_svc` — 13 bảng)

- File Mermaid ERD riêng: [`docs/erd/06-fulfillment-service-erd.md`](./06-fulfillment-service-erd.md)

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

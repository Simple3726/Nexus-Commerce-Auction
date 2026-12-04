# Physical ERD — `user-service` (Schema: `user_svc`)

- **Số bảng:** 29 bảng
- **Số quan hệ khóa ngoại (nội schema):** 34
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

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

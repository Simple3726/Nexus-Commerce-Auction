# Physical ERD — `catalog-service` (Schema: `catalog_svc`)

- **Số bảng:** 22 bảng
- **Số quan hệ khóa ngoại (nội schema):** 24
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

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

# Physical ERD — `notification-service` (Schema: `notification_svc`)

- **Số bảng:** 16 bảng
- **Số quan hệ khóa ngoại (nội schema):** 9
- **Cách dùng:** Xem trực tiếp bằng Mermaid Preview trong VS Code / GitHub, hoặc copy phần `erDiagram` bên dưới dán vào **[mermaid.live](https://mermaid.live)** để xuất PNG/SVG.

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

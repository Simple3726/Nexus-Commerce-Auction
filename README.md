# Nexus E-Commerce Auction Platform

> **Microservices** · **Spring Boot 3.3** · **PostgreSQL 16** · **Redis 7** · **JWT (OAuth2 Authorization Server)**

Nền tảng thương mại điện tử đấu giá trực tuyến, xây dựng theo kiến trúc microservices với Hexagonal/Clean Architecture.

---

## Kiến trúc tổng quan

```
nexus-ecommerce-auction/
├── services/
│   ├── nexus-common/          # Shared library: response envelope, exceptions, JWT helper
│   ├── user-service/          # Auth (JWT issuer), profile, reputation  → :8081
│   ├── catalog-service/       # Product catalog, search                 → :8082
│   ├── commerce-service/      # Orders, payments                        → :8083
│   ├── auction-service/       # Auction rooms, bidding                  → :8084
│   ├── notification-service/  # Email, push, WebSocket                  → :8085
│   └── fulfillment-service/   # Shipping, delivery tracking             → :8086
├── infra/
│   ├── docker-compose.local.yml   # Local dev: Postgres 16 + Redis 7
│   └── db-init/
│       └── 00_local_override.sql  # Tạo schema + role cho tất cả service
├── frontend/
├── api-contracts/             # OpenAPI specs
└── docs/
```

Mỗi service sở hữu **schema riêng** (`user_svc`, `catalog_svc`, ...) và **role riêng** (`user_app`, `catalog_app`, ...) trong cùng một Postgres instance.

---

## Yêu cầu môi trường

| Tool | Phiên bản |
|------|-----------|
| JDK  | 21        |
| Maven | 3.9+     |
| Docker Desktop | Latest |

---

## Chạy local (dev)

### 1. Bật infrastructure

```bash
docker compose -f infra/docker-compose.local.yml up -d
```

Lệnh này khởi động:
- `nexus-postgres` — PostgreSQL 16 tại `localhost:5432`
- `nexus-redis` — Redis 7 tại `localhost:6379`

Script `infra/db-init/00_local_override.sql` tự động tạo 6 schema và 6 role khi container khởi động lần đầu.

### 2. Cấu hình file `.env`

Mỗi service đọc cấu hình từ file `.env` trong thư mục của nó (`services/<name>-service/.env`).

**Với local dev**, file `.env` mẫu như sau (xem thêm `infra/.env.local.example`):

```properties
# services/user-service/.env
DB_HOST=localhost
USER_DB_USER=user_app
USER_DB_PASSWORD=local_user_pw
USER_DB_URL=jdbc:postgresql://localhost:5432/postgres?currentSchema=user_svc&options=-c%20TimeZone%3DUTC
```

> ⚠️ **Không commit file `.env`**. File này đã được `.gitignore`.

### 3. Chạy service

```bash
# Từ thư mục services/<name>-service/
mvn spring-boot:run
```

Hoặc mở từ IntelliJ IDEA → chạy `<ServiceName>Application.java`.

**Lưu ý**: IntelliJ phải được cấu hình dùng **JDK 21** (File → Project Structure → SDK).

---

## Cấu hình Supabase (production / staging)

Khi deploy lên Supabase, cập nhật file `.env` theo format Connection Pooler:

```properties
DB_HOST=aws-0-ap-northeast-1.pooler.supabase.com
USER_DB_USER=user_app.<project_ref>
USER_DB_PASSWORD=<mật_khẩu_role>
USER_DB_URL=jdbc:postgresql://aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?sslmode=require&prepareThreshold=0
```

Script khởi tạo Supabase: `infra/db-init/01_supabase_setup.sql` (chạy tay một lần trong SQL Editor với quyền `postgres`).

---

## Test API

Sau khi service chạy, truy cập Swagger UI:

| Service | URL |
|---------|-----|
| user-service | http://localhost:8081/swagger-ui.html |
| catalog-service | http://localhost:8082/swagger-ui.html |
| auction-service | http://localhost:8084/swagger-ui.html |

Actuator health check:

```bash
curl http://localhost:8081/actuator/health
```

---

## Database migrations

Flyway tự động chạy migration khi service khởi động. Files migration nằm tại:

```
services/<name>-service/src/main/resources/db/migration/
└── V1__<description>.sql
```

---

## Tắt infrastructure

```bash
docker compose -f infra/docker-compose.local.yml down        # giữ data
docker compose -f infra/docker-compose.local.yml down -v     # xóa data
```

---

## Cấu trúc mã nguồn (Hexagonal Architecture)

```
src/main/java/com/nexus/<service>/
├── domain/           # Entities, Value Objects, Domain Events (không phụ thuộc framework)
├── application/      # Use cases, Service interfaces, DTOs
├── infrastructure/   # JPA adapters, Redis, external API clients
└── web/              # Controllers, Request/Response models
```

---

## Liên kết

- GitLab repo: https://git.fsoft-academy.edu.vn/hcm26_cpl_java_12_nhom1/nexus-ecommerce-auction
- API Contracts: `api-contracts/`

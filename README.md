# Nexus E-Commerce & Real-Time Auction Platform

[![CI/CD Pipeline](https://github.com/Simple3726/Nexus-Commerce-Auction/actions/workflows/ci.yml/badge.svg)](https://github.com/Simple3726/Nexus-Commerce-Auction/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot 3](https://img.shields.io/badge/Spring_Boot-3.4-6DB33F?logo=springboot&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-K3s_%2B_ArgoCD-326CE5?logo=kubernetes&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**Nexus** là nền tảng **Thương mại điện tử kết hợp Đấu giá trực tuyến thời gian thực (Real-Time Live Auction)** được xây dựng theo kiến trúc **Microservices** và **Hexagonal / Clean Architecture**. Hệ thống giải quyết trọn vẹn các bài toán phức tạp trong giao dịch trực tuyến: đấu giá độ trễ thấp có chống giật giá phút chót (*Anti-Sniping*), ký quỹ đặt cọc tự động (*Escrow Deposit*), ví điện tử kép (*Dual-Wallet Ledger*), trọng tài tranh chấp và đồng bộ sự kiện phân tán qua *Transactional Outbox*.

---

## Điểm nhấn Kiến trúc & Kỹ thuật (Engineering Highlights)

* **Hexagonal / Clean Architecture (6 Microservices · 91 Controllers):** Mỗi service phân tách nghiêm ngặt 4 tầng `domain` (thuần Java, không phụ thuộc framework), `application`, `infrastructure`, và `web`. Dữ liệu cô lập hoàn toàn trên **6 PostgreSQL schemas riêng biệt** (115 bảng, quản lý qua 76 bản Flyway migrations).
* **Transactional Outbox + Idempotent Inbox ([ADR-0001](./docs/adr/0001-clean-architecture-and-outbox.md)):** Đảm bảo *Eventual Consistency* và xử lý *At-least-once $\rightarrow$ Exactly-once* thông qua bảng `outbox_event` (ghi chung ACID transaction với nghiệp vụ) và `inbox_event(event_id)` chống trùng lặp, loại bỏ chi phí vận hành Message Broker ngoài.
* **Real-Time Live Auction Engine:**
  * Phát sóng giá thầu trực tiếp qua **STOMP WebSocket + Redis Pub/Sub** kết hợp **Redis Read-Cache** giảm tải DB.
  * **10% Mandatory Escrow Deposit:** Tự động phong tỏa tiền cọc trước khi đặt giá, hoàn cọc tức thì cho người thua và khấu trừ vào hóa đơn cho người thắng.
  * **Anti-Sniping & Concurrency Control:** Tự động gia hạn thêm `+5 phút` nếu có lượt trả giá trong `30 giây` cuối (tối đa 2 lần), hỗ trợ *Buy Now* và *Secret Reserve Price*, kiểm soát tranh chấp đồng thời bằng Optimistic Locking / CAS.
* **Dual-Wallet, Escrow & Thanh toán Đa kênh:** Hệ thống ví đôi (`BUYER` / `SELLER`) kèm sổ cái bất biến (*Immutable Ledger*), tích hợp cổng thanh toán **VNPay (HMAC-SHA512)**, rút tiền bảo mật qua **Email OTP**, quy trình xử lý khiếu nại/tranh chấp (*Dispute Escrow Arbitration*) và nhật ký kiểm toán băm chuỗi (`SHA-256 Audit Trail`).
* **Bảo mật & Tích hợp Thực tế:**
  * **OAuth2 / OIDC Resource Server (RS256 JWT + JWKS):** `user-service` phát hành JWT bất đối xứng và công bố khóa công khai tại `/.well-known/jwks.json`; xác thực WebSocket bằng vé dùng một lần (`WsTicket` lưu Redis TTL 60s, không truyền raw JWT trên URL).
  * **Vận chuyển GHN (Giao Hàng Nhanh):** Tính phí vận chuyển tự động, tạo vận đơn, in nhãn nhiệt (`A5`/`80x80`) và đồng bộ trạng thái giao hàng.
  * **Lưu trữ & AI:** Lưu trữ ảnh/hồ sơ/đính kèm chat trên **MinIO (S3-compatible)** có kiểm tra magic-byte & chữ ký HMAC; tích hợp **AI Shopping Assistant** (*Google Gemini 2.5 Flash* kèm cơ chế fallback).

---

## Sơ đồ Kiến trúc Tổng quan

```mermaid
flowchart TB
    Client["React 19 + Vite 8 + Tailwind v4 SPA<br/>(REST + STOMP WebSocket)"]
    GW["Nginx API Gateway (:80)"]

    subgraph Services["Spring Boot 3.4 / Java 21 Microservices"]
        US["user-service (:8081)<br/>Auth, JWKS, Dual-Wallet, KYC, Audit"]
        CS["catalog-service (:8082)<br/>Products, Search, Media, AI Assistant"]
        CMS["commerce-service (:8083)<br/>Cart, Orders, VNPay, Escrow, Disputes"]
        AS["auction-service (:8084)<br/>Live Bidding, Deposit, Anti-Sniping"]
        NS["notification-service (:8085)<br/>WebSocket, Real-Time Chat, SMTP"]
        FS["fulfillment-service (:8086)<br/>Inventory, Reservations, GHN Shipping"]
    end

    subgraph Data["Data & Infrastructure Layer"]
        PG[("PostgreSQL 16<br/>6 Isolated Schemas · 115 Tables")]
        RD[("Redis 7<br/>Cache · Pub/Sub · WsTicket")]
        S3[("MinIO / S3<br/>Product Media · CVs · Chat Files")]
    end

    subgraph External["External Integrations"]
        EXT["VNPay · GHN Express · Google/Facebook OAuth · Gemini AI · Gmail SMTP"]
    end

    Client --> GW
    GW --> US & CS & CMS & AS & NS & FS
    US & CS & CMS & AS & NS & FS --> PG
    US & CS & AS & NS & FS --> RD
    CS & NS --> S3
    US & CS & CMS & NS & FS --> EXT
```

### Danh mục Microservices

| Service | Port | DB Schema | Số bảng | Trách nhiệm chính | OpenAPI / Swagger |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **`user-service`** | `8081` | `user_svc` | 29 | Xác thực RS256 JWT & JWKS, OAuth2 Social Login, Ví đôi (`BUYER`/`SELLER`), KYC Cửa hàng, RBAC, Support Tickets, Audit Logs | `http://localhost:8081/swagger-ui.html` |
| **`catalog-service`** | `8082` | `catalog_svc` | 22 | Danh mục & Sản phẩm đa biến thể, Full-Text Search + `pg_trgm`, Upload MinIO, AI Shopping Assistant | `http://localhost:8082/swagger-ui.html` |
| **`commerce-service`** | `8083` | `commerce_svc` | 28 | Giỏ hàng đa shop, Đặt hàng, Thanh toán VNPay & Ví, Voucher, Đánh giá, Khiếu nại & Giải ngân Escrow | `http://localhost:8083/swagger-ui.html` |
| **`auction-service`** | `8084` | `auction_svc` | 7 | Phòng đấu giá trực tuyến, Ký quỹ 10%, Đấu giá WebSocket thời gian thực, Anti-Sniping, Buy Now | `http://localhost:8084/swagger-ui.html` |
| **`notification-service`** | `8085` | `notification_svc` | 16 | Thông báo đa kênh (In-App WebSocket + Email Thymeleaf), Retry Backoff, Hệ thống Chat thời gian thực | `http://localhost:8085/swagger-ui.html` |
| **`fulfillment-service`** | `8086` | `fulfillment_svc` | 13 | Quản lý tồn kho SKU, Giữ chỗ tồn kho (*Inventory Reservation*), Tích hợp vận chuyển GHN | `http://localhost:8086/swagger-ui.html` |

---

## Hình ảnh Giao diện & Quản trị Hệ thống

| Quản lý Phiên đấu giá & Luồng giá thầu trực tiếp | Trọng tài Tranh chấp & Giải ngân Ký quỹ (Escrow) |
| :---: | :---: |
| ![Auctions Management](./docs/admin-demo-assets/04_auctions_management.png) | ![Disputes Escrow Dashboard](./docs/admin-demo-assets/06_disputes_escrow_dashboard.png) |
| ![Live Bids Stream](./docs/admin-demo-assets/05_auction_live_bids_stream.png) | ![Arbitrate Modal](./docs/admin-demo-assets/07_dispute_arbitrate_modal.png) |
| **Phân quyền RBAC Chi tiết (Role-Permission Matrix)** | **Nhật ký Kiểm toán Bảo mật (Immutable Audit Trail)** |
| ![Role Permission Matrix](./docs/admin-demo-assets/09_role_permission_matrix.png) | ![Security Audit Logs](./docs/admin-demo-assets/12_audit_logs_security.png) |

---

## Cấu trúc Thư mục

```text
nexus-ecommerce-auction/
├── services/                  # Monorepo Backend (Maven Multi-module · Java 21)
│   ├── nexus-common/          # Thư viện dùng chung: Response envelope, Exceptions, Security utils
│   ├── user-service/          # Auth, JWKS, Dual-Wallet, Store KYC, RBAC, Audit
│   ├── catalog-service/       # Products, Categories, Search, MinIO Media, AI Assistant
│   ├── commerce-service/      # Cart, Checkout, VNPay, Vouchers, Reviews, Disputes
│   ├── auction-service/       # Live Auction Rooms, Bidding, Escrow Deposit, Anti-Sniping
│   ├── notification-service/  # In-App WebSocket, Email Worker, Real-Time Chat
│   └── fulfillment-service/   # Warehouse Stock, Reservations, GHN Carrier Adapter
├── frontend/                  # SPA Frontend (React 19 · Vite 8 · Tailwind CSS v4 · STOMP)
├── infra/                     # Docker Compose local, Nginx API Gateway, DB init scripts, ArgoCD
├── k8s/                       # Kubernetes (K3s) manifests & Kustomize configuration
├── integration-test/          # Kịch bản kiểm thử tích hợp E2E tự động (Bash + Docker)
├── api-contracts/             # Đặc tả OpenAPI 3.0 cho các dịch vụ
└── docs/                      # Tài liệu Kiến trúc (ADR), Sơ đồ ERD (115 bảng), Use Case Specs
```

Cấu trúc bên trong mỗi microservice tuân thủ **Hexagonal Architecture**:

```text
src/main/java/com/nexus/<service>/
├── domain/           # Entities, Aggregates, Value Objects, Domain Events (Framework-agnostic)
├── application/      # Use Cases, Ports (Input/Output Interfaces), DTOs
├── infrastructure/   # JPA Repositories, Outbox/Inbox Relay, Redis, External API Adapters
└── web/              # REST Controllers, WebSocket Endpoints, Request/Response Validation
```

---

## Hướng dẫn Khởi chạy Local (Quick Start)

### Yêu cầu môi trường
* **JDK 21** (Eclipse Temurin khuyến nghị) & **Maven 3.9+**
* **Node.js 22+** & **npm**
* **Docker Desktop** (để chạy PostgreSQL 16, Redis 7 và MinIO)

### Bước 1: Khởi động hạ tầng cơ sở (PostgreSQL + Redis + MinIO)

```bash
docker compose -f infra/docker-compose.local.yml up -d
```

> Script `infra/db-init/00_local_override.sql` sẽ tự động khởi tạo đầy đủ **6 schemas** và **6 database roles** ngay lần chạy đầu tiên.

### Bước 2: Cấu hình biến môi trường `.env`

```powershell
# Tạo file .env từ mẫu có sẵn
cp .env.example .env

# Hoặc dùng tiện ích chuyển đổi nhanh giữa Local Docker Postgres và Supabase Cloud:
.\switch-db.ps1 local      # Windows PowerShell
./switch-db.sh local       # macOS / Linux / Git Bash
```

### Bước 3: Khởi chạy 6 Microservices & Frontend

**Cách 1 — Khởi chạy nhanh toàn bộ bằng PowerShell script (Windows):**
```powershell
.\run-services.ps1 -WithFrontend   # Mở đồng thời 6 microservices + Vite dev server
.\run-services.ps1 status          # Kiểm tra trạng thái health trên các port 8081-8086
.\run-services.ps1 stop            # Dừng toàn bộ service
```

**Cách 2 — Chạy từng phần thủ công:**
```bash
# 1. Build và chạy một Backend service bất kỳ (từ thư mục services/)
cd services
mvn clean install -DskipTests
mvn -pl user-service spring-boot:run

# 2. Chạy giao diện Frontend (từ thư mục frontend/ -> http://localhost:5173)
cd ../frontend
npm install
npm run dev
```

---

## Kiểm thử Tự động & CI/CD (GitHub Actions)

Dự án tích hợp quy trình kiểm thử tự động đa tầng qua [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) với cơ chế lọc đường dẫn thay đổi (`dorny/paths-filter`) để tối ưu thời gian phản hồi trên mỗi Pull Request:

```bash
# 1. Chạy Unit & Integration Tests Backend (JUnit 5 + Mockito + PostgreSQL Testcontainers)
cd services
mvn test

# 2. Chạy Lint, Unit Tests (Vitest + React Testing Library) & Build Frontend
cd frontend
npm run lint
npm run test
npm run build

# 3. Chạy E2E Workflow Tests trên container thực (xem chi tiết tại docs/workflow-testing.md)
./script.sh test user-auth
./script.sh test catalog
./script.sh test auction-bidding
./script.sh test notification
```

---

## Tài liệu Thiết kế Hệ thống (System Design Documentation)

* **Architecture Decision Record:** [ADR-0001 — Clean Architecture & Transactional Outbox](./docs/adr/0001-clean-architecture-and-outbox.md)
* **Physical ERD (115 bảng / 6 Schemas):** [Tổng hợp ERD toàn hệ thống (Mermaid & DBML)](./docs/erd/ERD_ALL_SERVICES.md)
* **Đặc tả Use Case chi tiết (As-Built Baseline):** [Overall System Use Case Specification](./docs/use-case-specifications/00-OVERALL-USE-CASE-SPECIFICATION.md)
* **OpenAPI Contracts:** [`api-contracts/`](./api-contracts/)
* **Khung kiểm thử E2E cục bộ & CI:** [Local Workflow Testing Framework](./docs/workflow-testing.md)
* **Triển khai Kubernetes (K3s):** [`k8s/`](./k8s/) & [`infra/argocd/`](./infra/argocd/)

---

## Giấy phép (License)

Dự án được phân phối dưới giấy phép [MIT License](./LICENSE).

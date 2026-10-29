# 🔄 Hướng Dẫn Chuyển Đổi Database: Local Docker ↔ Supabase (Dành Cho Toàn Team)

> **Dự án:** Nexus E-commerce & Real-Time Auction Platform  
> **Áp dụng cho:** Tất cả các thành viên phát triển backend microservices (`user-service`, `catalog-service`, `auction-service`, `commerce-service`, `fulfillment-service`, `notification-service`).

---

## 📌 1. Mục đích & Tại sao cần chuyển đổi DB?

Trong quá trình phát triển, việc phụ thuộc hoàn toàn vào Database Supabase từ xa (cloud) gặp các hạn chế:
- **Tốc độ mạng & độ trễ:** Chạy test hoặc debug nhiều query qua internet sẽ chậm hơn so với DB local.
- **Xung đột dữ liệu (Data collision):** Khi nhiều thành viên cùng test tính năng (xóa/sửa danh mục, đặt giá auction, tạo đơn), dữ liệu trên Supabase dễ bị ghi đè hoặc sai lệch.
- **Rủi ro khi test edge cases:** Test dữ liệu rác, reset schema hoặc test lỗi outbox event mà không sợ làm hỏng dữ liệu chung.

Do đó, dự án đã thiết lập cơ chế **Dual Profile**:
- **Profile `local`:** Dùng PostgreSQL 16 + Redis 7 + MinIO chạy container Docker ngay trên máy dev.
- **Profile `supabase`:** Kết nối lên Supabase Cloud Pooler khi cần test tích hợp toàn diện.

---

## 🏗️ 2. Cơ chế hoạt động (Kiến trúc Dual-Profile)

```
nexus-ecommerce-auction/
├── .env                  ← File config Spring Boot đọc vào lúc runtime (tự động cập nhật)
├── .env.local            ← Profile Local Docker (đã được git ignore)
├── .env.supabase         ← Profile Supabase Cloud (đã được git ignore)
├── switch-db.ps1         ← Script chuyển đổi dành cho Windows PowerShell
├── switch-db.sh          ← Script chuyển đổi dành cho macOS / Linux / Git Bash
└── infra/
    ├── docker-compose.local.yml  ← Docker Compose chạy Postgres 16, Redis 7, MinIO
    └── db-init/
        └── 00_local_override.sql ← Khởi tạo 6 schema và role cho 6 microservices
```

### Cách Spring Boot nạp cấu hình:
Các microservice tự động load file `.env` tại thư mục gốc. Khi chạy script switch, file `.env` sẽ được ghi đè bằng cấu hình tương ứng (`.env.local` hoặc `.env.supabase`). **Bạn không cần chỉnh sửa bất kỳ dòng code Java hay file `application.yml` nào!**

---

## 🚀 3. Hướng dẫn sử dụng nhanh (Quick Start)

### 3.1. Kiểm tra môi trường DB hiện tại

Mở terminal tại thư mục gốc project và gõ:

- **Windows (PowerShell):**
  ```powershell
  .\switch-db.ps1
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  ./switch-db.sh
  ```

*Kết quả hiển thị ví dụ:*
```text
=========================================
  Current DB Profile: LOCAL (Postgres Docker @ localhost:5432)
=========================================
Usage: .\switch-db.ps1 [local|supabase]
```

---

### 3.2. Chuyển sang LOCAL DB để phát triển & test offline

#### Bước 1: Khởi động hạ tầng Docker Local (nếu chưa chạy)
```powershell
docker compose -f infra/docker-compose.local.yml up -d
```
Lệnh này sẽ khởi động:
- **Postgres 16:** Cổng `5432` (đã nạp sẵn 6 schema: `user_svc`, `catalog_svc`, `auction_svc`, `commerce_svc`, `fulfillment_svc`, `notification_svc`).
- **Redis 7:** Cổng `6379`.
- **MinIO (S3-compatible):** API cổng `9000`, Web Console `http://localhost:9001` (`minioadmin` / `minioadmin`).

#### Bước 2: Kích hoạt profile `local`
- **Windows (PowerShell):**
  ```powershell
  .\switch-db.ps1 local
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  ./switch-db.sh local
  ```

#### Bước 3: Chạy service bình thường
Bạn có thể khởi động service từ **IntelliJ IDEA** (nhấn Run Service) hoặc qua terminal:
```bash
cd services
mvn spring-boot:run -pl catalog-service
```
Flyway sẽ tự động kết nối vào Postgres local và migrate toàn bộ bảng dữ liệu.

---

### 3.3. Chuyển lại SUPABASE Cloud

Khi muốn chuyển lại Supabase để test đồng bộ với frontend hoặc các service khác:

- **Windows (PowerShell):**
  ```powershell
  .\switch-db.ps1 supabase
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  ./switch-db.sh supabase
  ```

Sau đó restart service của bạn trong IDE.

---

## 📋 4. Bảng thông tin kết nối chi tiết (Local vs Supabase)

| Thông số | LOCAL Docker Profile | SUPABASE Profile |
| :--- | :--- | :--- |
| **Host** | `localhost` | `aws-0-ap-northeast-1.pooler.supabase.com` |
| **Port Runtime (JPA)** | `5432` | `6543` (Transaction Pooler) |
| **Port Flyway Migration** | `5432` | `5432` (Session Pooler) |
| **Database Name** | `postgres` | `postgres` |
| **SSL Mode** | `disable` | `require` |
| **Redis Host/Port** | `localhost:6379` | `localhost:6379` |
| **S3 / Media Upload** | MinIO (`http://localhost:9000`) | MinIO / AWS S3 |

### Danh sách Role & Password trên Local:
*(Đã được thiết lập sẵn trong `infra/db-init/00_local_override.sql`)*:
- **user-service:** `user_app` / `local_user_pw` (Schema: `user_svc`)
- **catalog-service:** `catalog_app` / `local_catalog_pw` (Schema: `catalog_svc`)
- **auction-service:** `auction_app` / `local_auction_pw` (Schema: `auction_svc`)
- **commerce-service:** `commerce_app` / `local_commerce_pw` (Schema: `commerce_svc`)
- **fulfillment-service:** `fulfillment_app` / `local_fulfillment_pw` (Schema: `fulfillment_svc`)
- **notification-service:** `notification_app` / `local_notification_pw` (Schema: `notification_svc`)
- **Superuser:** `postgres` / `postgres`

---

## 🧹 5. Quản lý & Reset dữ liệu Local

Nếu dữ liệu local bị bẩn sau nhiều lần test và bạn muốn làm mới lại từ đầu:

```powershell
# 1. Dừng và xóa toàn bộ volume dữ liệu cũ
docker compose -f infra/docker-compose.local.yml down -v

# 2. Khởi động lại container (script 00_local_override.sql sẽ tự chạy lại)
docker compose -f infra/docker-compose.local.yml up -d

# 3. Khi khởi động service, Flyway sẽ tự động chạy lại các file V1, V2... migration từ đầu
```

---

## ❓ 6. Xử lý sự cố thường gặp (Troubleshooting)

### Q1: Lỗi `Port 5432 is already in use` khi bật docker compose?
**Nguyên nhân:** Máy bạn đang có một PostgreSQL cài trực tiếp (Windows Service) đang chiếm port 5432.  
**Cách khắc phục:**
1. Mở `Services.msc` trên Windows.
2. Tìm service có tên `postgresql-x64-XX`, click chuột phải chọn **Stop**.
3. Chạy lại: `docker compose -f infra/docker-compose.local.yml up -d`.

### Q2: Chạy `.\switch-db.ps1` trên PowerShell báo lỗi `Execution_Policies`?
**Nguyên nhân:** PowerShell trên Windows mặc định chặn chạy script `.ps1`.  
**Cách khắc phục:** Chạy kèm cờ Bypass:
```powershell
powershell -ExecutionPolicy Bypass -File .\switch-db.ps1 local
```
Hoặc mở PowerShell với quyền Admin và chạy 1 lần:
```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### Q3: File `.env.local` hoặc `.env.supabase` có bị lộ lên Git không?
**Hoàn toàn không.** File `.gitignore` ở gốc dự án đã cấu hình rule:
```gitignore
.env
.env.*
```
Do đó, cả `.env.local` lẫn `.env.supabase` đều nằm trong danh sách ignore an toàn.

---

> [!TIP]
> **Khuyến nghị cho cả team:**
> - Trong ngày làm việc bình thường, hãy ưu tiên dùng **`local`** để viết code, chạy unit tests, debug logic.
> - Trước khi push code / tạo Merge Request, hãy chuyển sang **`supabase`** để test kiểm chứng lần cuối cùng toàn bộ hệ thống.

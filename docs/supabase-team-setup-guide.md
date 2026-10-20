# 🚀 Hướng Dẫn Setup Local Dev Kết Nối Supabase (Dành Cho Toàn Team)

> **Dự án:** Nexus E-commerce & Real-Time Auction Platform  
> **Áp dụng cho:** Tất cả các thành viên phát triển backend microservices (User, Catalog, Auction, Commerce, Fulfillment, Notification)

---

## 📌 1. Tổng quan Kiến trúc Database

Dự án Nexus sử dụng mô hình **Shared Database, Isolated Schemas** (Một cơ sở dữ liệu Postgres dùng chung, phân tách các service qua các Schema độc lập):

| Service | Schema | Port Service | Chức năng chính |
| :--- | :--- | :--- | :--- |
| **user-service** | `user_svc` | `8081` | Authentication, Profile, Reputation, Social |
| **catalog-service** | `catalog_svc` | `8082` | Categories, Items, Attributes |
| **commerce-service** | `commerce_svc` | `8083` | Orders, Invoices, Payment tracking |
| **auction-service** | `auction_svc` | `8084` | Auctions, Bids, Outbox event relay |
| **notification-service** | `notification_svc` | `8085` | Thông báo real-time, Email/WebPush |
| **fulfillment-service** | `fulfillment_svc` | `8086` | Shipments, Đơn vị vận chuyển, Tracking |

Flyway sẽ tự động quản lý version và khởi tạo tables cho từng service vào chính schema của service đó (`flyway_schema_history` riêng biệt cho từng schema).

---

## 🛠️ 2. Chuẩn bị trên Supabase Dashboard (Admin làm 1 lần)

Nếu dự án dùng Database Supabase mới tinh, cần mở **Supabase Dashboard** -> **SQL Editor** và chạy đoạn script khởi tạo schemas và extensions dưới đây:

```sql
-- 1. Bật extensions cần thiết
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Tạo 6 schema cho 6 services
CREATE SCHEMA IF NOT EXISTS user_svc;
CREATE SCHEMA IF NOT EXISTS catalog_svc;
CREATE SCHEMA IF NOT EXISTS auction_svc;
CREATE SCHEMA IF NOT EXISTS commerce_svc;
CREATE SCHEMA IF NOT EXISTS fulfillment_svc;
CREATE SCHEMA IF NOT EXISTS notification_svc;
```

---

## 🌐 3. Cách lấy Connection String Supabase chính xác

> [!IMPORTANT]
> **TẠI SAO PHẢI DÙNG SESSION POOLER (PORT 5432)?**
> 1. Hầu hết mạng cáp quang tại VN (FPT, Viettel, VNPT) ưu tiên IPv4, trong khi kết nối Direct tới Supabase (`db.[project-ref].supabase.co`) dùng IPv6 dẫn đến lỗi `The connection attempt failed` (SQL State 08001).
> 2. Connection Pooler (`aws-0-[region].pooler.supabase.com`) hỗ trợ đầy đủ IPv4.
> 3. **Bắt buộc chọn Session Mode (Port 5432)** thay vì Transaction Mode (Port 6543) vì **Flyway và Spring Boot JPA cần giữ session** để tạo bảng và chạy prepared statements. Transaction Mode (6543) sẽ làm Flyway văng lỗi.

### Lấy thông tin từ Dashboard:
1. Vào **Project Settings** -> **Database**
2. Cuộn xuống phần **Connection string** -> chọn tab **Connection pooling**
3. Chọn Mode: **Session** (Port `5432`)
4. Bạn sẽ nhận được chuỗi dạng:
   ```text
   postgresql://postgres.[PROJECT_REF]:[YOUR_PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
   ```
5. Trong đó:
   - **Host:** `aws-0-[REGION].pooler.supabase.com`
   - **Port:** `5432`
   - **Database:** `postgres`
   - **Username:** `postgres.[PROJECT_REF]` (Ví dụ: `postgres.zxxapddrmwygyqthokzy`)
   - **Password:** Mật khẩu DB được cung cấp khi tạo project (Ví dụ: `your_password_here`)

---

## 📁 4. Hướng dẫn thiết lập `.env` cho toàn bộ dự án

Dự án sử dụng mô hình **1 Database chung, phân tách qua Isolated Schemas** và cấu hình kế thừa thông minh: **Cả team chỉ cần tạo đúng 1 file `.env` duy nhất tại thư mục gốc của project**.

Bạn chỉ cần tạo file `.env` ngay tại thư mục gốc repository (`nexus-ecommerce-auction/.env`) từ file template mẫu `.env.example`:

```properties
# ==============================================================================
# CẤU HÌNH DATABASE CHUNG (SUPABASE SESSION POOLER)
# ==============================================================================
DB_HOST=aws-0-ap-northeast-1.pooler.supabase.com
DB_PORT=5432
DB_NAME=postgres
DB_USER=postgres.zxxapddrmwygyqthokzy
DB_PASSWORD=your_password_here
DB_SSLMODE=require
```

> [!TIP]
> **Hệ thống tự động phân tách Schema như thế nào?**  
> Bạn **không cần** tạo 6 file `.env` riêng hay đổi tiền tố biến cho từng service! Mỗi microservice trong thư mục `services/` đã được cấu hình tự động kế thừa `DB_HOST`, `DB_USER`, `DB_PASSWORD` và tự động gắn đúng schema của chính nó:
> - `user-service` $\rightarrow$ tự kết nối `currentSchema=user_svc`
> - `catalog-service` $\rightarrow$ tự kết nối `currentSchema=catalog_svc`
> - `auction-service` $\rightarrow$ tự kết nối `currentSchema=auction_svc`
> - `commerce-service` $\rightarrow$ tự kết nối `currentSchema=commerce_svc`
> - `fulfillment-service` $\rightarrow$ tự kết nối `currentSchema=fulfillment_svc`
> - `notification-service` $\rightarrow$ tự kết nối `currentSchema=notification_svc`

---

## 💻 5. Cấu hình Chạy trên IntelliJ IDEA

Tất cả các service đã được cấu hình tự động nhận diện file `.env` từ thư mục gốc repository:

1. Mở cửa sổ **Run/Debug Configurations** trong IntelliJ IDEA (hoặc mở trực tiếp file `...Application.java`).
2. Chọn Service bạn muốn chạy (ví dụ `UserServiceApplication`, `CatalogServiceApplication`, `AuctionServiceApplication`,...).
3. Bấm nút **Run** ▶️ hoặc **Debug** 🪲.
4. Ứng dụng sẽ tự động nạp file `.env` chung, kết nối vào đúng Schema và chạy Flyway migration. Không cần cài thêm plugin hay cấu hình thêm tham số nào!

---

## ✅ 6. Cách kiểm tra Flyway đã chạy thành công

1. **Quan sát Console Log:**
   Khi khởi động, console sẽ hiển thị:
   ```text
   o.f.c.i.database.base.DatabaseType       : Database: PostgreSQL ...
   o.f.core.internal.command.DbMigrate      : Current version of schema "user_svc": << Empty Schema >>
   o.f.core.internal.command.DbMigrate      : Migrating schema "user_svc" to version "1 - create users table"
   ...
   o.f.core.internal.command.DbMigrate      : Successfully applied 4 migration(s) to schema "user_svc"
   ```
2. **Kiểm tra trên Supabase Table Editor:**
   - Vào Supabase Dashboard -> **Table Editor**.
   - **QUAN TRỌNG:** Mặc định Supabase hiển thị schema `public` (sẽ rỗng hoặc không có bảng của service).
   - Bấm vào menu **Schema dropdown** (góc trên bên trái bảng) -> chọn schema tương ứng (ví dụ `user_svc` hoặc `catalog_svc`).
   - Bạn sẽ thấy bảng `flyway_schema_history` và toàn bộ các bảng nghiệp vụ (`users`, `outbox`, `categories`, `items`,...).

---

## ⚠️ 7. Troubleshooting (Xử lý lỗi thường gặp)

| Hiện tượng | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| `SQL State: 08001 - The connection attempt failed` | Dùng link Direct IPv6 hoặc sai Host/Port | Đổi sang Host Pooler: `aws-0-[region].pooler.supabase.com`, Port `5432` |
| `FATAL: Tenant or user not found` | Username chỉ ghi `postgres` thay vì `postgres.[PROJECT_REF]` | Sửa Username thành `postgres.<mã-dự-án>` |
| `schema "user_svc" does not exist` | Chưa chạy SQL tạo schema trên Supabase | Chạy `CREATE SCHEMA IF NOT EXISTS <schema_name>;` trong Supabase SQL Editor |
| `Unable to obtain connection: sslmode require` | Thiếu cờ SSL | Thêm `?sslmode=require` vào đuôi JDBC URL |
| Bảng bay vào schema `public` thay vì `user_svc` | Thiếu `currentSchema=...` | Đảm bảo JDBC URL có `?sslmode=require&currentSchema=user_svc` |
| `Prepared statement already exists` | Dùng nhầm Port `6543` (Transaction Pooler) | Đổi sang Port `5432` (Session Mode) |

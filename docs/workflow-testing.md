# Local Workflow Testing Framework

> **Nexus E-Commerce Auction Platform**  
> Hướng dẫn kiểm thử workflow cục bộ cho developer và quy trình CI/CD tự động trên GitHub Actions.

---

## 1. Giới thiệu & Mục tiêu

Trong kiến trúc monorepo microservices (6 services: `user`, `catalog`, `auction`, `commerce`, `fulfillment`, `notification`), việc khởi động toàn bộ hệ thống mỗi khi kiểm thử tính năng gây tốn nhiều RAM, CPU và làm chậm vòng lặp phát triển (feedback loop).

**Local Workflow Testing Framework** cho phép:
- Developer chỉ cần khởi chạy **nhóm service cần thiết cho nghiệp vụ đang phát triển** + hạ tầng phụ thuộc.
- Kiểm thử tích hợp thực tế (Real Services, Real Database schemas, Real Redis) không dùng mock giả tạo.
- Dùng **cùng 1 CLI duy nhất** trên máy cá nhân (`script.ps1` / `script.sh`) và trên **GitHub Actions**.
- Tự động dọn dẹp môi trường (cleanup container) sau khi test xong.

---

## 2. Ma trận Workflow (Workflow Matrix)

| Tên Workflow | Các Service Nghiệp vụ | Hạ tầng phụ thuộc | Nghiệp vụ kiểm thử chính |
|---|---|---|---|
| **`catalog`** | `catalog-service` | `nexus-postgres` (`catalog_svc`) | Actuator healthcheck, tạo sản phẩm mới (`POST /api/v1/products`), xác thực danh mục hợp lệ, truy vấn danh sách phân trang. |
| **`user-auth`** | `user-service` | `nexus-postgres` (`user_svc`), `nexus-redis` | Actuator healthcheck, cấp khóa công khai JWKS (`/.well-known/jwks.json`), đăng ký người dùng mới, cấp JWT token. |
| **`auction-bidding`** | `user-service`, `auction-service` | `nexus-postgres` (`user_svc`, `auction_svc`), `nexus-redis` | Cross-service JWT auth: `user-service` cấp token -> `auction-service` tải JWKS để verify token -> thực hiện đặt giá thầu (`POST /api/v1/auctions/{id}/bids`) với Idempotency Key. |
| **`full-system`** | Cả 6 services | `nexus-postgres` (cả 6 schemas), `nexus-redis` | Regression testing toàn hệ thống: đảm bảo tất cả service boot healthy, không bị xung đột port, schema và tài nguyên. |

---

## 3. Hướng dẫn sử dụng cho Developer

### Trên Windows (PowerShell / Terminal trong VS Code, IntelliJ)

Sử dụng trực tiếp script PowerShell `script.ps1`:

```powershell
# 1. Liệt kê các workflow khả dụng
.\script.ps1 list

# 2. Chạy E2E test tự động (tự động bật service -> chờ healthy -> chạy test -> tự cleanup)
.\script.ps1 test catalog
.\script.ps1 test user-auth
.\script.ps1 test auction-bidding
.\script.ps1 test full-system

# 3. Bật service ở chế độ nền để tự gọi API / test Postman / debug:
.\script.ps1 up catalog

# 4. Xem log thời gian thực của workflow:
.\script.ps1 logs catalog

# 5. Kiểm tra trạng thái container của workflow:
.\script.ps1 ps catalog

# 6. Dừng và dọn dẹp workflow:
.\script.ps1 down catalog
```

### Trên Linux / macOS hoặc Git Bash trên Windows

Sử dụng script Bash `script.sh`:

```bash
chmod +x script.sh integration-test/*.sh

# Chạy test
./script.sh test catalog
./script.sh test user-auth
./script.sh test auction-bidding
./script.sh test full-system

# Bật service / xem log / dừng
./script.sh up catalog
./script.sh logs catalog
./script.sh down catalog
```

---

## 4. Tích hợp GitHub Actions CI/CD

Framework được tích hợp trực tiếp vào [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

- **Tối ưu thời gian chạy (Selective Execution):** GitHub Actions sử dụng `dorny/paths-filter` để chỉ kích hoạt workflow liên quan đến mã nguồn thay đổi:
  - Sửa `catalog-service` hoặc `nexus-common` -> Kích hoạt job `e2e-catalog`.
  - Sửa `user-service` -> Kích hoạt job `e2e-user-auth`.
  - Sửa `auction-service` hoặc `user-service` -> Kích hoạt job `e2e-auction-bidding`.
- **Full System:** Job `e2e-full-system` có thể kích hoạt thủ công qua `workflow_dispatch` trên GitHub Actions để kiểm tra toàn diện trước khi release.

---

## 5. Hướng dẫn thêm một Workflow mới trong tương lai

Khi team triển khai logic cho `commerce-service` hoặc `notification-service`, chỉ cần 3 bước đơn giản:

1. **Bước 1: Viết script test kịch bản mới**
   Tạo file `integration-test/<ten-workflow>.sh` (ví dụ `integration-test/auction-commerce.sh`).
2. **Bước 2: Khai báo Runner trong [`compose.yaml`](../compose.yaml)**
   ```yaml
   e2e-auction-commerce:
     image: curlimages/curl:8.12.1
     networks: [nexus-net]
     volumes: [./integration-test:/tests:ro]
     entrypoint: ["/bin/sh", "/tests/auction-commerce.sh"]
   ```
3. **Bước 3: Đăng ký workflow vào `services_for` và `runner_for` trong [`script.sh`](../script.sh) & [`script.ps1`](../script.ps1).**

---

## 6. Xử lý sự cố (Troubleshooting)

- **Port bị chiếm dụng:**
  Các service được map port ra ngoài máy host theo dải `18081` - `18086`. Nếu gặp lỗi bind port, kiểm tra xem có ứng dụng khác đang chiếm port không:
  ```powershell
  netstat -ano | findstr 1808
  ```
- **Lỗi tràn RAM trên Docker Desktop:**
  Mỗi service Spring Boot đã được tối ưu tham số JVM `JAVA_TOOL_OPTIONS: "-Xms128m -Xmx256m"`. Đảm bảo Docker Desktop được cấp tối thiểu 4GB-6GB RAM trong file `.wslconfig` trên Windows.
- **Dọn dẹp triệt để nếu bị kẹt container:**
  ```powershell
  docker compose -f compose.yaml down -v --remove-orphans
  ```

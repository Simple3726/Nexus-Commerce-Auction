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

### 2. Cấu hình file `.env` & Chuyển đổi Database (Local ↔ Supabase)

Dự án hỗ trợ chuyển đổi linh hoạt giữa **Local Docker Postgres** và **Supabase Cloud** chỉ với 1 câu lệnh:

```powershell
# Windows PowerShell:
.\switch-db.ps1 local      # Chuyển sang Local Docker Postgres
.\switch-db.ps1 supabase   # Chuyển sang Supabase
.\switch-db.ps1            # Xem profile đang active

# macOS / Linux / Git Bash:
./switch-db.sh local
./switch-db.sh supabase
```

> 📖 **Xem hướng dẫn chi tiết**: [docs/database-switching-guide.md](docs/database-switching-guide.md)
> ⚠️ **Không commit file `.env`, `.env.local`, `.env.supabase`**. Các file này đã được `.gitignore`.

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

## CI/CD & Hướng dẫn viết Unit Test (Pull Request)

Dự án áp dụng quy trình kiểm thử tự động qua **GitHub Actions** (`.github/workflows/ci.yml`) cho mỗi Pull Request (PR) và khi push vào nhánh chính. Nhờ bộ lọc đường dẫn (`dorny/paths-filter`), workflow chỉ kích hoạt test cho khu vực có thay đổi mã nguồn.

### 1. Quy tắc chất lượng khi tạo Pull Request (PR)
- **Tự chuẩn bị test**: Mỗi tính năng / bugfix mới trên PR phải đi kèm Unit Test tương ứng trong package `src/test/` (BE) hoặc file `.test.jsx` (FE).
- **Quality Gate**: Pipeline GitHub Actions phải **PASS** (xanh) trước khi PR được merge.
- **Branch Protection**: Khuyến nghị bật *Require status checks to pass before merging* trong GitHub Repository Settings.

---

### 2. Backend Unit Test (Java 21 / Spring Boot)

* **Vị trí file test**: `services/<service-name>/src/test/java/com/nexus/<service>/...`
* **Công nghệ**: JUnit 5 (`org.junit.jupiter.api.*`), Assertions, Mockito (`@ExtendWith(MockitoExtension.class)`).
* **Quy ước đặt tên**: `<ClassName>Test.java`.

#### Ví dụ: Test Domain Model
```java
package com.nexus.auction.domain;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class AuctionTest {
    @Test
    void sellerCannotBidOnOwnAuction() {
        var auction = createSampleAuction();
        assertThrows(BusinessException.class, () -> 
            auction.placeBid(auction.getSellerId(), new BigDecimal("200"), Instant.now())
        );
    }
}
```

#### Ví dụ: Test Application Service (dùng Mockito)
```java
@ExtendWith(MockitoExtension.class)
class AuthServiceImplTest {
    @Mock
    private UserRepository userRepository;
    
    @InjectMocks
    private AuthServiceImpl authService;

    @Test
    void loginWithWrongPassword_ShouldThrowException() {
        when(userRepository.findByEmail("test@example.com"))
            .thenReturn(Optional.of(sampleUser));
            
        assertThrows(BadCredentialsException.class, () -> 
            authService.login(new LoginRequest("test@example.com", "wrong-pw"))
        );
    }
}
```

#### Lệnh chạy test Backend local:
```bash
# Từ thư mục services/
mvn test                          # Chạy toàn bộ test của tất cả service
mvn test -pl auction-service      # Chỉ chạy test của 1 service cụ thể
mvn test -Dtest=AuctionTest       # Chạy 1 test class cụ thể
```

---

### 3. Frontend Unit Test (React 19 / Vite)

* **Vị trí file test**: Đặt cùng thư mục với component/helper: `<ComponentName>.test.jsx` hoặc `src/utils/<name>.test.js`.
* **Công nghệ**: **Vitest** + **React Testing Library** (`@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`).
* **Quy ước đặt tên**: `*.test.jsx` hoặc `*.test.js`.

#### Ví dụ: Test Component tương tác giao diện
```jsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import TextField from './TextField'

describe('TextField component', () => {
  it('renders label and handles typing', async () => {
    const handleChange = vi.fn()
    const user = userEvent.setup()

    render(<TextField id="email" label="Email" onChange={handleChange} />)

    const input = screen.getByLabelText('Email')
    await user.type(input, 'admin@nexus.com')

    expect(input).toHaveValue('admin@nexus.com')
    expect(handleChange).toHaveBeenCalled()
  })
})
```

#### Lệnh chạy test Frontend local:
```bash
# Từ thư mục frontend/
npm run test           # Chạy unit test 1 lần (Vitest run)
npm run test:watch     # Chạy watch mode tự động re-test khi sửa file
npm run lint           # Kiểm tra quy chuẩn code (ESLint)
npm run build          # Kiểm tra biên dịch / build bundle
```

---

## Liên kết

- GitHub repo: https://github.com/Simple3726/Nexus-Commerce-Auction
- API Contracts: `api-contracts/`

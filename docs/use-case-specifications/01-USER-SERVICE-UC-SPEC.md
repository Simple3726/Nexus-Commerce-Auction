# NEXUS USER SERVICE — USE CASE SPECIFICATION

| Document Metadata | Details |
| :--- | :--- |
| **Document ID** | `NEXUS-UC-SPEC-01-USER` |
| **Version** | `2.0 (As-Built Production Baseline)` |
| **Supersedes** | `Nexus User Service Use Case Specification v1.3 (08 Oct 2026)` |
| **Service Scope** | `services/user-service` (Port `8081`, Schema `user_svc`, 22 REST Controllers, 29 Tables) |
| **Date Revised** | `2026-11-27` |

---

## 1. Revision & Traceability Summary (v1.3 Oct 2026 → v2.0 Nov 2026 As-Built)

All `BLOCKED` open questions (`Q1–Q21`) from v1.3 have been resolved against the actual production implementation, outdated assumptions corrected, and **11 major implemented modules** added (`UC-US-25` – `UC-US-35`).

| Old UC ID (v1.3) | Status | Revised / Mapped UC ID | Key Corrections / As-Built Alignment |
| :--- | :---: | :--- | :--- |
| `UC-US-01` (Self-Registration Entry) | **Revised** | `UC-US-01` | Implemented as **2-Step Email OTP Registration** (`/register`, `/register/verify`, `/register/resend-otp`, Redis 10m TTL, 60s cooldown, 5 max attempts); default role is `BUYER` (not `USER`). |
| `UC-US-02` (Create User) | **Revised** | `UC-US-02` | Implemented via `POST /api/v1/admin/users` (Admin only); creates account, wallet & reputation profile. |
| `UC-US-03` (View Profile) | **Revised** | `UC-US-03` | `GET /api/v1/users/profile`, `/me` (own profile) and `GET /api/v1/users/{id}` (public profile). |
| `UC-US-04` (Update Profile) | **Revised** | `UC-US-04` | `PUT /api/v1/users/profile`, `/me`; emits `user.profile_updated.v1` via Outbox to sync `notification-service`. |
| `UC-US-05` (Admin Manage/Delete User) | **Revised** | `UC-US-05` | Consolidated Admin User CRUD: `GET /api/v1/admin/users`, `/{id}`, `PUT /{id}`, `DELETE /{id}` (soft delete). |
| `UC-US-06` (Change Password) | **Revised** | `UC-US-06` | `POST /api/v1/users/change-password`; revokes active refresh tokens and emits `user.password_changed.v1`. |
| `UC-US-07..10` & `CR-ROLE-01` (Role Mgmt) | **Consolidated** | `UC-US-07` | Top-level `UserRole` enum is fixed to `BUYER`, `SELLER`, `ADMIN` (DB CHECK constraint). `AdminRoleController` supports `GET/POST /api/v1/admin/roles`; role changes occur via `AdminUserController` / Store KYC approval, while granular privileges (`DISPUTE_ASSIGN`, `USER_PERMISSION_MANAGE`) are managed in `UC-US-35`. |
| `UC-US-11` (Login) | **Revised** | `UC-US-11` | Login uses **Email + Password** (not username); issues **RS256 JWT** (Access TTL 1800s / 30m + Refresh Token); **5 failed attempts → 15m Redis lockout**. |
| `UC-US-12` (Logout) | **Revised** | `UC-US-12` | `POST /api/v1/auth/logout` revokes refresh token in DB/Redis. |
| `UC-US-13` (Reset Password) | **Revised** | `UC-US-13` | 2-step **Email OTP** flow (`POST /forgot-password` → 15m TTL Redis code → `POST /reset-password`); OTP sent via Email only. |
| `UC-US-14` (Refresh Token) | **Revised** | `UC-US-14` | `POST /api/v1/auth/refresh` + RS256 public key endpoint `GET /.well-known/jwks.json`. |
| `UC-US-15` (Rate Partner) | **Revised** | `UC-US-15` | `POST /api/v1/users/reputation/rate` + `GET /api/v1/seller/reviews`. |
| `UC-US-16` (Calculate Reputation) | **Revised** | `UC-US-16` | Implemented `TrustLevel` enum: `LEVEL_1 (<50)`, `LEVEL_2 (50–69)`, `LEVEL_3 (70–84)`, `LEVEL_4 (85–94)`, `LEVEL_5 (>=95)`. |
| `UC-US-17` (View Reputation Summary) | **Revised** | `UC-US-17` | `GET /api/v1/users/{id}/reputation` (and internal batch seller profile query). |
| `UC-US-18` (Participation Eligibility) | **Revised** | `UC-US-18` | Served via `GET /api/v1/internal/users/{userId}/authorization` & reputation checks. |
| `UC-US-19` (Auction Timeout Penalty) | **Revised** | `UC-US-19` | Consumes `auction.payment.timeout.v1` via `POST /api/v1/internal/events`; deducts **`BR14_TIMEOUT_PENALTY_POINTS = 10`**. |
| `UC-US-20..24` (Reputation View/Adjust/Dispute) | **Consolidated** | `UC-US-20` | Admin manual adjustment via `POST /api/v1/admin/users/{id}/reputation/adjust` with immutable audit log; dispute arbitration resides in `commerce-service` (`UC-CS-27`). |
| — | **NEW** | `UC-US-25` | **Social Login (Google & Facebook OAuth 2.0)** (`POST /api/v1/auth/social-login`). |
| — | **NEW** | `UC-US-26` | **Dual-Wallet Balances & Transaction Ledger** (`BUYER` & `SELLER` wallets). |
| — | **NEW** | `UC-US-27` | **Buyer Wallet Top-Up via VNPay** (Initiate, IPN, Return & Direct Verify). |
| — | **NEW** | `UC-US-28` | **Wallet Withdrawal with Email OTP & Admin Payout Review** (5m OTP TTL, 60s cooldown, 5 attempts). |
| — | **NEW** | `UC-US-29` | **Internal Wallet Escrow Settlement Engine & Direct Wallet Order Payment** (7 escrow actions). |
| — | **NEW** | `UC-US-30` | **Seller & Store KYC Registration, Update & Resubmission** (Slug check, Business Type). |
| — | **NEW** | `UC-US-31` | **Admin Review Seller/Store KYC & Tax Code Verification** (Auto-provisions `SELLER` wallet). |
| — | **NEW** | `UC-US-32` | **User Address Book, Vietnam 2-Level Admin Divisions & Google Places Geocoding** (Max 20 addresses, polygon/pin verification). |
| — | **NEW** | `UC-US-33` | **Saved User Payment Methods Management** (Max 10 methods: `BANK_ACCOUNT`, `CREDIT_CARD`, `E_WALLET`). |
| — | **NEW** | `UC-US-34` | **2-Way Customer Support Ticket System** (User & Admin workflows). |
| — | **NEW** | `UC-US-35` | **Admin Audit Logs, System Event Logs, Activity Trail, Compliance Logs & `DISPUTE_ASSIGN` Permissions**. |

---

## 2. Revised Core Use Cases (`UC-US-01` – `UC-US-20`)

### UC-US-01 – Self-Registration with 2-Step Email OTP Verification

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-01` – Self-Registration with 2-Step Email OTP Verification |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Guest |
| **Secondary Actors** | `notification-service` (Gmail SMTP), Redis |
| **Trigger** | Guest submits the registration form on the Nexus web storefront. |
| **Description** | Registers a new Buyer account using a two-step email OTP verification workflow, preventing fake/unverified accounts while automatically provisioning a `BUYER` wallet and initial reputation profile. |
| **Preconditions** | `PRE-1`: Email address is not already registered in `user_svc.users`.<br>`PRE-2`: Password satisfies security complexity requirements. |
| **Post-conditions** | `POST-1`: Pending registration is verified and persisted with role `BUYER` and status `ACTIVE`.<br>`POST-2`: Default `BUYER` wallet (`0 VND`) and Reputation record are initialized.<br>`POST-3`: RS256 Access Token (30m) + Refresh Token are returned and `user.registered.v1` is emitted. |
| **Normal Flow** | 1. Guest submits email, password, full name, and optional phone to `POST /api/v1/auth/register`.<br>2. System validates input uniqueness, hashes password (BCrypt), generates a 6-digit OTP, stores pending registration payload in Redis (`reg:pending:{email}`, TTL 10 min) and cooldown key (`reg:cooldown:{email}`, 60s), and writes `user.registration_otp.v1` to `outbox_event`.<br>3. `notification-service` delivers the 6-digit OTP via Gmail SMTP (email-only; never persisted in In-App notifications).<br>4. Guest enters the 6-digit OTP and submits `POST /api/v1/auth/register/verify` `[see 1-AF]`.<br>5. System validates the OTP against Redis, creates the `users` record (`role = BUYER`), initializes `BUYER` wallet & reputation profile, deletes Redis pending keys, emits `user.registered.v1`, and returns Access + Refresh JWT tokens. |
| **Alternative Flows** | `1-AF`: **Resend OTP** — Guest calls `POST /api/v1/auth/register/resend-otp`; if 60s cooldown has elapsed, system rotates the 6-digit OTP, resets 10-min TTL, and emits a new `user.registration_otp.v1`. |
| **Exceptions** | `1-EF`: **Email Already Exists** — Returns `409 Conflict`.<br>`2-EF`: **Invalid / Expired OTP** — Increments `reg:attempts:{email}`; after 5 failed attempts or 10-min expiration, rejects with `400/429` and requires restarting registration.<br>`3-EF`: **Cooldown Active** — Resend within 60s returns `429 Too Many Requests`. |
| **Priority** | High |
| **Frequency of Use** | High — Executed for every organic user sign-up. |
| **Business Rules** | `BR-1`: `REGISTRATION_OTP_TTL = 10 minutes`, `RESEND_OTP_COOLDOWN = 60 seconds`, `MAX_OTP_ATTEMPTS = 5`.<br>`BR-2`: Self-registered accounts always start with `UserRole.BUYER`.<br>`BR-3`: OTP codes must never be written to In-App notification tables. |
| **Other Information** | Endpoints: `POST /api/v1/auth/register`, `POST /api/v1/auth/register/verify`, `POST /api/v1/auth/register/resend-otp`. Resolves v1.3 Q1–Q4. |
| **Assumptions** | `AS-1`: Redis and Outbox Relay to `notification-service` are healthy. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Guest["Guest"]
        G1([Start]) --> G2[Submit Email, Password, Full Name]
        G2 --> G3[Receive 6-Digit Email OTP]
        G3 --> G4[Submit OTP Verification]
        G4 --> G5([Logged In as BUYER])
    end
    subgraph UserSvc["user-service + Redis"]
        U1{Email Unique?}
        U2[Store reg:pending 10m & Emit OTP Outbox]
        U3{OTP Valid & Attempts <= 5?}
        U4[Create User + BUYER Wallet + Reputation + Issue RS256 JWT]
        U5[Return 400/409/429 Error]
    end

    G2 --> U1
    U1 -->|No| U5
    U1 -->|Yes| U2 --> G3
    G4 --> U3
    U3 -->|No| U5
    U3 -->|Yes| U4 --> G5
```

---

### UC-US-02 – Admin Create User Account

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-02` – Admin Create User Account |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | Administrator creates a user account directly from the Admin User Management console. |
| **Description** | Enables an Administrator to provision an account with a specified `UserRole` (`BUYER`, `SELLER`, or `ADMIN`) bypassing email OTP verification, with automatic audit trail recording. |
| **Preconditions** | `PRE-1`: Caller holds a valid JWT with `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: User account is created with BCrypt password hash, default wallet(s), and immutable `audit_logs` entry. |
| **Normal Flow** | 1. Admin submits email, password, full name, phone, and role (`BUYER`/`SELLER`/`ADMIN`) to `POST /api/v1/admin/users`.<br>2. System validates role enum and email uniqueness.<br>3. System persists user, initializes corresponding wallet(s) (`BUYER`, plus `SELLER` if role is `SELLER`), writes SHA-256 `audit_logs` record, and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Initial Status Suspended/Inactive** — Admin specifies initial status other than `ACTIVE` to stage an account prior to activation. |
| **Exceptions** | `1-EF`: **Duplicate Email** — Returns `409 Conflict`.<br>`2-EF`: **Forbidden Role** — Non-admin caller receives `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Used for operational onboarding and internal admin accounts. |
| **Business Rules** | `BR-1`: Role must match `UserRole` (`BUYER`, `SELLER`, `ADMIN`).<br>`BR-2`: Admin user creation is logged in immutable `audit_logs`. |
| **Other Information** | Endpoint: `POST /api/v1/admin/users`. |
| **Assumptions** | `AS-1`: Admin account has been bootstrapped in `user_svc`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1([Start]) --> A2[POST /api/v1/admin/users]
        A2 --> A3([Receive Created User])
    end
    subgraph UserSvc["user-service"]
        U1{ROLE_ADMIN & Unique Email?}
        U2[Create User + Wallet + Audit Log]
        U3[Return 403/409]
    end
    A2 --> U1
    U1 -->|Yes| U2 --> A3
    U1 -->|No| U3
```

---

### UC-US-03 – View Own & Public User Profile

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-03` – View Own & Public User Profile |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator / Guest (for public profile) |
| **Secondary Actors** | `user-service` |
| **Trigger** | User opens Account Profile page or views another user's/seller's public storefront profile. |
| **Description** | Retrieves full private profile details (including role, verification status, avatar, phone, email) for the authenticated user, or sanitized public profile fields for any target `userId`. |
| **Preconditions** | `PRE-1`: For private profile, caller holds valid Access JWT.<br>`PRE-2`: For public profile, target `userId` exists and is not deleted. |
| **Post-conditions** | `POST-1`: Profile DTO is returned without exposing sensitive credential fields (`passwordHash`). |
| **Normal Flow** | 1. Authenticated user calls `GET /api/v1/users/profile` or `GET /api/v1/users/me` `[see 1-AF]`.<br>2. System resolves `userId` from JWT `sub` claim, fetches user & store summary, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Public Profile Lookup** — Caller requests `GET /api/v1/users/{id}`; system returns only public-safe attributes (display name, avatar, store info, trust level, joined date).<br>`2-AF`: **Internal Seller Batch Lookup** — Downstream services call `GET /api/v1/internal/users/sellers/batch` using `X-Internal-Token`. |
| **Exceptions** | `1-EF`: **User Not Found** — Returns `404 Not Found`.<br>`2-EF`: **Expired JWT** — Returns `401 Unauthorized`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Loaded on SPA bootstrap and product/auction views. |
| **Business Rules** | `BR-1`: Private fields (email, phone, internal permissions) are omitted from public profile responses. |
| **Other Information** | Endpoints: `GET /api/v1/users/profile`, `GET /api/v1/users/me`, `GET /api/v1/users/{id}`, `GET /api/v1/internal/users/sellers/batch`. |
| **Assumptions** | `AS-1`: Avatar URLs point to MinIO/S3 public object paths. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User / Guest"]
        U1([Request Profile]) --> U2{Own or Public?}
    end
    subgraph UserSvc["user-service"]
        S1[Resolve JWT sub -> Return Full Private Profile]
        S2[Load Target User -> Return Sanitized Public DTO]
    end
    U2 -->|Own /me| S1
    U2 -->|Public /id| S2
```

---

### UC-US-04 – Update Own User Profile

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-04` – Update Own User Profile |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `catalog-service` (Avatar Upload), `notification-service` |
| **Trigger** | Authenticated user edits profile details (full name, phone, avatar URL, date of birth, bio) and clicks Save. |
| **Description** | Updates the authenticated user's mutable profile fields and emits a profile update event so `notification-service` keeps cached user contact metadata synchronized. |
| **Preconditions** | `PRE-1`: User is authenticated (`ACTIVE` status). |
| **Post-conditions** | `POST-1`: Updated fields are persisted in `user_svc.users`.<br>`POST-2`: `user.profile_updated.v1` is written to `outbox_event`. |
| **Normal Flow** | 1. User optionally uploads a new avatar via `POST /api/v1/media/avatar` (`catalog-service`, max 5MB).<br>2. User submits updated profile fields to `PUT /api/v1/users/profile` (or `PUT /api/v1/users/me`).<br>3. System validates phone format and field lengths, updates entity, writes `user.profile_updated.v1` to `outbox_event`, and returns updated profile. |
| **Alternative Flows** | `1-AF`: **No-Op Update** — Submitting unchanged fields returns `200 OK` without unnecessary side effects. |
| **Exceptions** | `1-EF`: **Invalid Input** — Returns `400 Bad Request` with field validation details.<br>`2-EF`: **Immutable Field Attempt** — Attempts to alter `role` or `email` via self-update are ignored or rejected. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Occasional user account maintenance. |
| **Business Rules** | `BR-1`: Users cannot self-modify `role`, `status`, or `reputationScore`. |
| **Other Information** | Endpoints: `PUT /api/v1/users/profile`, `PUT /api/v1/users/me`. Event: `user.profile_updated.v1`. |
| **Assumptions** | `AS-1`: Avatar upload completes prior to submitting profile form. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Authenticated User"]
        U1[Edit Profile / Upload Avatar] --> U2[PUT /api/v1/users/me]
    end
    subgraph UserSvc["user-service"]
        S1{Input Valid?}
        S2[Persist Profile + Emit user.profile_updated.v1]
        S3[Return 400 Validation Error]
    end
    U2 --> S1
    S1 -->|Yes| S2
    S1 -->|No| S3
```

---

### UC-US-05 – Admin Manage Users (List, Detail, Update, Soft Delete)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-05` – Admin Manage Users (List, Detail, Update, Soft Delete) |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | Administrator searches, inspects, updates status/role, or soft-deletes a user from the Admin Console. |
| **Description** | Provides comprehensive administrative lifecycle management over user accounts with filtering, detail inspection, status moderation (`ACTIVE`, `SUSPENDED`, `LOCKED`, `BLOCKED`, `INACTIVE`, `DELETED`), role updates, and soft deletion. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: Target user changes are persisted and recorded in immutable `audit_logs`.<br>`POST-2`: Suspended/deleted users are rejected on subsequent token refresh and internal authorization checks. |
| **Normal Flow** | 1. Admin queries paginated users (`GET /api/v1/admin/users?search=&role=&status=`).<br>2. Admin opens a user detail view (`GET /api/v1/admin/users/{id}`).<br>3. Admin updates profile/role/status (`PUT /api/v1/admin/users/{id}`) or soft-deletes user (`DELETE /api/v1/admin/users/{id}`) `[see 1-AF]`.<br>4. System validates admin cannot delete/lock themselves, updates user state, revokes active refresh tokens if suspended/deleted, records SHA-256 `audit_logs` entry, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Inspect Activity & Compliance Logs** — Admin calls `GET /api/v1/admin/users/{id}/activity-trail` or `/compliance-logs` (detailed in `UC-US-35`). |
| **Exceptions** | `1-EF`: **Self-Deletion / Self-Suspension** — Returns `400 Bad Request`.<br>`2-EF`: **User Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Regular moderation and governance operations. |
| **Business Rules** | `BR-1`: User deletion is strictly soft-delete (`status = DELETED` / `deleted_at`) to preserve order, wallet, and auction referential integrity.<br>`BR-2`: All write operations append to immutable `audit_logs`. |
| **Other Information** | Endpoints: `GET /api/v1/admin/users`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}`. |
| **Assumptions** | `AS-1`: Downstream services query `/api/v1/internal/users/{userId}/authorization` for real-time status checks on sensitive flows. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[Filter Users List] --> A2[Inspect User Detail]
        A2 --> A3[Update Status/Role or Soft Delete]
    end
    subgraph UserSvc["user-service"]
        S1{Self-Lock / Invalid?}
        S2[Update User + Revoke Tokens + Write Audit Log]
        S3[Return 400/404]
    end
    A3 --> S1
    S1 -->|No| S2
    S1 -->|Yes| S3
```

---

### UC-US-06 – Change Account Password

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-06` – Change Account Password |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `notification-service` |
| **Trigger** | Authenticated user selects "Change Password" in Security Settings. |
| **Description** | Verifies the user's current password, replaces it with a new BCrypt-hashed password, invalidates active refresh sessions, and sends a mandatory security alert email. |
| **Preconditions** | `PRE-1`: User is authenticated and possesses a password-based account. |
| **Post-conditions** | `POST-1`: New password hash is persisted and existing refresh tokens are revoked.<br>`POST-2`: Mandatory `PASSWORD_CHANGED` notification is dispatched via `notification-service`. |
| **Normal Flow** | 1. User submits `currentPassword`, `newPassword`, and confirmation to `POST /api/v1/users/change-password`.<br>2. System verifies `currentPassword` against stored BCrypt hash.<br>3. System validates `newPassword` policy and ensures it differs from `currentPassword`.<br>4. System updates hash, revokes active refresh tokens, emits `user.password_changed.v1`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Social-Only Account** — User without a prior local password uses Forgot Password (`UC-US-13`) to set one via email OTP. |
| **Exceptions** | `1-EF`: **Wrong Current Password** — Returns `400/401`.<br>`2-EF`: **Weak or Reused Password** — Returns `400 Bad Request`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Periodic user security hygiene. |
| **Business Rules** | `BR-1`: `PASSWORD_CHANGED` is a mandatory notification type (`MANDATORY_TYPES`) and cannot be muted by preferences. |
| **Other Information** | Endpoint: `POST /api/v1/users/change-password`. |
| **Assumptions** | `AS-1`: Password complexity is validated on both frontend and backend. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[Submit Current & New Password] --> U2([Password Updated])
    end
    subgraph UserSvc["user-service"]
        S1{Current Password Valid & Policy Met?}
        S2[Save BCrypt Hash + Revoke Refresh Tokens + Emit PASSWORD_CHANGED]
        S3[Return 400/401 Error]
    end
    U1 --> S1
    S1 -->|Yes| S2 --> U2
    S1 -->|No| S3
```

---

### UC-US-07 – Manage System Roles (`CR-ROLE-01` Consolidated)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-07` – Manage System Roles (Consolidates v1.3 `UC-US-07`–`UC-US-10` & `CR-ROLE-01`) |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | Administrator views or registers role metadata in the Role Management section. |
| **Description** | Lists configured RBAC roles and allows creating supplementary role metadata records, while preserving the fixed core platform `UserRole` enum (`BUYER`, `SELLER`, `ADMIN`) enforced by JWT claims and DB constraints. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`. |
| **Post-conditions** | `POST-1`: Role catalog is retrieved or new role record persisted with audit logging. |
| **Normal Flow** | 1. Admin calls `GET /api/v1/admin/roles` to retrieve all defined roles and descriptions.<br>2. Admin submits a new role definition to `POST /api/v1/admin/roles` `[see 1-AF]`.<br>3. System validates unique role name, persists record, logs audit trail, and returns `201 Created`. |
| **Alternative Flows** | `1-AF`: **Assign User Role / Permission** — To promote a Buyer to Seller, Admin approves Store KYC (`UC-US-31`) or edits user via `PUT /api/v1/admin/users/{id}` (`UC-US-05`); to delegate dispute assignment rights, Admin uses `AdminUserPermissionController` (`UC-US-35`). |
| **Exceptions** | `1-EF`: **Duplicate Role Name** — Returns `409 Conflict`.<br>`2-EF`: **Unauthorized Access** — Non-admin returns `403 Forbidden`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Administrative configuration. |
| **Business Rules** | `BR-1`: Core authorization roles on `users.role` are strictly constrained to `BUYER`, `SELLER`, and `ADMIN`.<br>`BR-2`: Granular admin capabilities use `user_permissions` (`DISPUTE_ASSIGN`, `USER_PERMISSION_MANAGE`) instead of proliferating top-level roles. |
| **Other Information** | Endpoints: `GET /api/v1/admin/roles`, `POST /api/v1/admin/roles`. Supersedes v1.3 `UC-US-07`–`UC-US-10`. |
| **Assumptions** | `AS-1`: Default roles (`BUYER`, `SELLER`, `ADMIN`) are seeded via Flyway migrations. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[GET /api/v1/admin/roles] --> A2[POST /api/v1/admin/roles]
    end
    subgraph UserSvc["user-service"]
        S1[Return Seeded Roles]
        S2{Name Unique?}
        S3[Persist Role & Audit Log]
        S4[Return 409 Conflict]
    end
    A1 --> S1
    A2 --> S2
    S2 -->|Yes| S3
    S2 -->|No| S4
```

---

### UC-US-11 – User Login with Email & Password

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-11` – User Login with Email & Password |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Guest (Registered User) |
| **Secondary Actors** | Redis, `user-service` |
| **Trigger** | User submits email and password on the Login page. |
| **Description** | Authenticates a user via email and password with brute-force lockout protection in Redis and issues an RS256-signed Access Token (30 min) and Refresh Token. |
| **Preconditions** | `PRE-1`: Account exists with `status = ACTIVE` and is not locked in Redis (`login:fail:{email}`). |
| **Post-conditions** | `POST-1`: Failed login counter is cleared.<br>`POST-2`: Signed RS256 Access Token (TTL `1800s`) and persisted Refresh Token are returned. |
| **Normal Flow** | 1. User submits `email` and `password` to `POST /api/v1/auth/login`.<br>2. System checks Redis `login:fail:{email}`; verifies lockout threshold (`< 5`) has not been breached.<br>3. System fetches user by email, checks `status == ACTIVE`, and verifies password using BCrypt.<br>4. System clears Redis failure counter, generates RS256 Access JWT (claims: `sub`, `role`, `email`, `exp = +1800s`) and Refresh Token, records login activity, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Social Login** — User chooses Google or Facebook OAuth (`UC-US-25`). |
| **Exceptions** | `1-EF`: **Invalid Credentials** — Increments `login:fail:{email}`; on the **5th consecutive failure**, sets a **15-minute lockout** (`LOCKOUT_DURATION = 15m`) and returns `401/423`.<br>`2-EF`: **Account Suspended / Locked / Deleted** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Daily authentication across all roles. |
| **Business Rules** | `BR-1`: `MAX_LOGIN_ATTEMPTS = 5`; `LOCKOUT_DURATION = 15 minutes`.<br>`BR-2`: `access-token-ttl-seconds = 1800` (30 minutes), signed with RSA private key (RS256).<br>`BR-3`: Login identifier is **email** (case-normalized), resolving v1.3 Q5. |
| **Other Information** | Endpoint: `POST /api/v1/auth/login`. |
| **Assumptions** | `AS-1`: RSA keypair is initialized in `user-service` and exposed at `/.well-known/jwks.json`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[Submit Email & Password] --> U2([Receive Access + Refresh JWT])
    end
    subgraph UserSvc["user-service + Redis"]
        S1{Locked in Redis >= 5 fails?}
        S2{Account ACTIVE & BCrypt Match?}
        S3[Increment login:fail; Lock 15m at 5]
        S4[Clear Counter + Issue RS256 JWT 30m + Refresh Token]
        S5[Return 401/403/423]
    end
    U1 --> S1
    S1 -->|Yes| S5
    S1 -->|No| S2
    S2 -->|No| S3 --> S5
    S2 -->|Yes| S4 --> U2
```

---

### UC-US-12 – User Logout & Token Revocation

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-12` – User Logout & Token Revocation |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | User clicks "Sign Out" in the navigation menu. |
| **Description** | Invalidates the user's active Refresh Token so no new Access Tokens can be minted from the logged-out session. |
| **Preconditions** | `PRE-1`: User holds a valid session with Refresh Token. |
| **Post-conditions** | `POST-1`: Refresh Token is revoked/deleted; client clears stored tokens and disconnects WebSockets. |
| **Normal Flow** | 1. Client submits `POST /api/v1/auth/logout` with the current refresh token.<br>2. System marks the refresh token revoked/expired in persistence.<br>3. System returns `200 OK`; frontend clears local storage and redirects to storefront/login. |
| **Alternative Flows** | `1-AF`: **Already Expired Token** — System handles idempotently and returns `200 OK`. |
| **Exceptions** | `1-EF`: **Malformed Token** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | High — Standard session termination. |
| **Business Rules** | `BR-1`: Revoked refresh tokens cannot be reused (`401 Unauthorized` on subsequent refresh attempts). |
| **Other Information** | Endpoint: `POST /api/v1/auth/logout`. |
| **Assumptions** | `AS-1`: Short-lived Access Tokens (30m) expire naturally on stateless downstream resource servers. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User / SPA"]
        U1[Click Logout] --> U2[Clear Tokens & Close STOMP]
    end
    subgraph UserSvc["user-service"]
        S1[POST /api/v1/auth/logout -> Revoke Refresh Token]
    end
    U1 --> S1 --> U2
```

---

### UC-US-13 – Forgot & Reset Password via Email OTP

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-13` – Forgot & Reset Password via Email OTP |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Guest (Account Owner) |
| **Secondary Actors** | Redis, `notification-service` (Gmail SMTP) |
| **Trigger** | User clicks "Forgot Password" on the login screen. |
| **Description** | Allows a user to recover account access via a time-limited 6-digit Email OTP stored in Redis (`15m` TTL) without leaking account enumeration details. |
| **Preconditions** | `PRE-1`: User has access to the registered email inbox. |
| **Post-conditions** | `POST-1`: Password hash is updated, OTP is consumed, all active refresh tokens are revoked, and `PASSWORD_CHANGED` alert is sent. |
| **Normal Flow** | 1. User submits registered email to `POST /api/v1/auth/forgot-password`.<br>2. If account exists, system generates a 6-digit OTP, stores `pwd:reset:{email}` in Redis (`PASSWORD_RESET_TTL = 15m`), and emits `user.password_reset.v1` via Outbox.<br>3. `notification-service` emails the OTP via Gmail SMTP (email-only; never exposed in In-App notifications).<br>4. User submits `email`, `otp`, and `newPassword` to `POST /api/v1/auth/reset-password`.<br>5. System verifies OTP, updates BCrypt password hash, deletes Redis OTP key, clears any login lockout, revokes existing refresh tokens, emits `user.password_changed.v1`, and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Unregistered Email Submitted** — System returns generic `200 OK` message to prevent email enumeration. |
| **Exceptions** | `1-EF`: **Expired or Wrong OTP** — Returns `400 Bad Request`.<br>`2-EF`: **Weak New Password** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Common account recovery flow. |
| **Business Rules** | `BR-1`: `PASSWORD_RESET_TTL = 15 minutes`; OTP is single-use.<br>`BR-2`: `PASSWORD_RESET` and `PASSWORD_CHANGED` are mandatory notifications; OTP value is strictly email-only. |
| **Other Information** | Endpoints: `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`. |
| **Assumptions** | `AS-1`: Gmail SMTP is operational. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[Request Forgot Password] --> U2[Receive 6-Digit OTP Email]
        U2 --> U3[Submit Email + OTP + New Password]
    end
    subgraph UserSvc["user-service + Redis"]
        S1[Store pwd:reset 15m & Emit OTP Outbox]
        S2{OTP Valid?}
        S3[Update Password + Clear Lockout + Revoke Tokens]
        S4[Return 400 Invalid/Expired OTP]
    end
    U1 --> S1 --> U2
    U3 --> S2
    S2 -->|Yes| S3
    S2 -->|No| S4
```

---

### UC-US-14 – Refresh Access Token & JWKS Public Key Discovery

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-14` – Refresh Access Token & JWKS Public Key Discovery |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Frontend SPA / Downstream Microservices |
| **Secondary Actors** | `user-service` |
| **Trigger** | Client Access Token nears/reaches 30-minute expiry, or a downstream Spring Resource Server fetches RSA public keys to verify JWT signatures. |
| **Description** | Issues a fresh RS256 Access Token using a valid Refresh Token and serves the JWK Set (`/.well-known/jwks.json`) for stateless JWT verification across all microservices. |
| **Preconditions** | `PRE-1`: Refresh token is valid, unexpired, unrevoked, and belongs to an `ACTIVE` user. |
| **Post-conditions** | `POST-1`: New RS256 Access Token (30m TTL) is returned with current user role claims. |
| **Normal Flow** | 1. Client sends `POST /api/v1/auth/refresh` with its Refresh Token `[see 1-AF]`.<br>2. System validates token signature/persistence and confirms user status is `ACTIVE`.<br>3. System mints a fresh RS256 Access Token reflecting the user's latest `role` (e.g., upgraded `SELLER`) and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **JWKS Discovery** — Any microservice (`catalog`, `commerce`, `auction`, `notification`, `fulfillment`) calls `GET /.well-known/jwks.json` to cache RSA public keys. |
| **Exceptions** | `1-EF`: **Revoked/Expired Refresh Token or Suspended User** — Returns `401 Unauthorized`, prompting full re-login. |
| **Priority** | High |
| **Frequency of Use** | Very High — Executes silently every ~30 minutes per active session. |
| **Business Rules** | `BR-1`: Access Token TTL = `1800s`; JWTs always carry up-to-date `role` from DB on refresh. |
| **Other Information** | Endpoints: `POST /api/v1/auth/refresh`, `GET /.well-known/jwks.json`. |
| **Assumptions** | `AS-1`: All downstream services point `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` to `user-service`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Client["SPA / Microservices"]
        C1[POST /api/v1/auth/refresh]
        C2[GET /.well-known/jwks.json]
    end
    subgraph UserSvc["user-service"]
        S1{Refresh Valid & User ACTIVE?}
        S2[Issue New RS256 Access Token 30m]
        S3[Return 401 Unauthorized]
        S4[Return RSA Public JWK Set]
    end
    C1 --> S1
    S1 -->|Yes| S2
    S1 -->|No| S3
    C2 --> S4
```

---

### UC-US-15 – Rate Transaction Partner & View Seller Reviews

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-15` – Rate Transaction Partner & View Seller Reviews |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | `user-service` |
| **Trigger** | Buyer/Seller submits a partner rating after a completed order/auction, or Seller views accumulated partner reviews. |
| **Description** | Captures transaction-scoped peer ratings (1–5 stars + comment) that feed directly into the target user's Reputation Score and Trust Level calculation. |
| **Preconditions** | `PRE-1`: Authenticated user participated in the referenced completed transaction and has not already rated this partner for that transaction. |
| **Post-conditions** | `POST-1`: Rating is persisted and target user's Reputation Score & Trust Level are recalculated (`UC-US-16`). |
| **Normal Flow** | 1. Authenticated user submits `targetUserId`, `orderId`/`transactionId`, `score` (1–5), and `comment` to `POST /api/v1/users/reputation/rate` `[see 1-AF]`.<br>2. System verifies caller is not self-rating and no duplicate rating exists for that transaction.<br>3. System saves rating, triggers Reputation Score recalculation (`UC-US-16`), and returns updated summary. |
| **Alternative Flows** | `1-AF`: **Seller Views Reviews** — Authenticated Seller calls `GET /api/v1/seller/reviews` to inspect paginated ratings and comments received from buyers. |
| **Exceptions** | `1-EF`: **Self-Rating Attempt** — Returns `400 Bad Request`.<br>`2-EF`: **Duplicate Rating** — Returns `409 Conflict`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Post-order & post-auction trust feedback loop. |
| **Business Rules** | `BR-1`: Users cannot rate themselves; one rating per transaction per direction. |
| **Other Information** | Endpoints: `POST /api/v1/users/reputation/rate`, `GET /api/v1/seller/reviews`. |
| **Assumptions** | `AS-1`: Product-level reviews are separately managed in `commerce-service` (`UC-CS-26`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller"]
        U1[Submit Partner Rating 1-5]
    end
    subgraph UserSvc["user-service"]
        S1{Not Self & Not Duplicate?}
        S2[Persist Rating & Recalculate Reputation/TrustLevel]
        S3[Return 400/409]
    end
    U1 --> S1
    S1 -->|Yes| S2
    S1 -->|No| S3
```

---

### UC-US-16 – Calculate Reputation Score & Trust Level

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-16` – Calculate Reputation Score & Trust Level |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | System (`user-service`) |
| **Secondary Actors** | `notification-service` |
| **Trigger** | Triggered whenever a new partner rating (`UC-US-15`), automated auction timeout penalty (`UC-US-19`), or admin adjustment (`UC-US-20`) occurs. |
| **Description** | Computes the user's normalized Reputation Score (`0–100`) and maps it deterministically to one of five `TrustLevel` tiers (`LEVEL_1` through `LEVEL_5`). |
| **Preconditions** | `PRE-1`: User reputation record exists in `user_svc`. |
| **Post-conditions** | `POST-1`: Reputation score and `TrustLevel` are updated.<br>`POST-2`: If `TrustLevel` changed, `trust_level.changed.v1` is emitted via Outbox. |
| **Normal Flow** | 1. System aggregates ratings, penalties, and manual adjustments, clamping score within `[0, 100]`.<br>2. System resolves `TrustLevel` via `TrustLevel.fromScore(score)`: `>= 95 → LEVEL_5`, `>= 85 → LEVEL_4`, `>= 70 → LEVEL_3`, `>= 50 → LEVEL_2`, `< 50 → LEVEL_1`.<br>3. System persists new score & tier; if tier changed, emits `trust_level.changed.v1` to `notification-service`. |
| **Alternative Flows** | `1-AF`: **No Tier Change** — Score persists silently without emitting a tier-change notification. |
| **Exceptions** | `1-EF`: **Concurrent Score Update** — Optimistic locking/retry resolves race cleanly. |
| **Priority** | High |
| **Frequency of Use** | High — Invoked on every rating, penalty, or admin override. |
| **Business Rules** | `BR-1`: Exact implemented `TrustLevel` thresholds: `LEVEL_5 >= 95`, `LEVEL_4 >= 85`, `LEVEL_3 >= 70`, `LEVEL_2 >= 50`, `LEVEL_1 < 50`. |
| **Other Information** | Implemented in `TrustLevel.java` and `ReputationServiceImpl.java`. Resolves v1.3 Q16–Q18. |
| **Assumptions** | `AS-1`: Score is persisted as bounded numeric value `0–100`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph UserSvc["user-service"]
        S1([Rating / Penalty / Adjust Trigger]) --> S2[Recompute Score 0..100]
        S2 --> S3[Map to LEVEL_1..LEVEL_5]
        S3 --> S4{Tier Changed?}
        S4 -->|Yes| S5[Persist & Emit trust_level.changed.v1]
        S4 -->|No| S6[Persist Score Only]
    end
```

---

### UC-US-17 – View User Reputation Summary

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-17` – View User Reputation Summary |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Guest / Buyer / Seller / Administrator |
| **Secondary Actors** | `user-service` |
| **Trigger** | User views a seller/bidder profile or their own account trust badge. |
| **Description** | Returns the target user's current Reputation Score, `TrustLevel` badge (`LEVEL_1..LEVEL_5`), total rating count, and penalty summary. |
| **Preconditions** | `PRE-1`: Target user exists. |
| **Post-conditions** | `POST-1`: Reputation summary JSON returned. |
| **Normal Flow** | 1. Client calls `GET /api/v1/users/{id}/reputation`.<br>2. System loads reputation record and returns score, `trustLevel`, total ratings, and breakdown. |
| **Alternative Flows** | `1-AF`: **New User Without Ratings** — Returns baseline default score and tier. |
| **Exceptions** | `1-EF`: **User Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | High — Displayed on product, store, and auction pages. |
| **Business Rules** | `BR-1`: Publicly readable without exposing private reviewer PII. |
| **Other Information** | Endpoint: `GET /api/v1/users/{id}/reputation` (`ReputationController`). |
| **Assumptions** | `AS-1`: Reputation record is initialized at registration. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Client["User / SPA"]
        C1[GET /api/v1/users/id/reputation]
    end
    subgraph UserSvc["user-service"]
        S1[Fetch Reputation + TrustLevel -> 200 OK]
    end
    C1 --> S1
```

---

### UC-US-18 – Evaluate Account Authorization & Participation Eligibility

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-18` – Evaluate Account Authorization & Participation Eligibility |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Downstream Microservices (`auction-service`, `commerce-service`, `notification-service`) |
| **Secondary Actors** | `user-service` |
| **Trigger** | A downstream service verifies whether a user is active, holds required roles/permissions (e.g., `DISPUTE_ASSIGN`), or meets trust eligibility before allowing sensitive actions. |
| **Description** | Exposes an authoritative internal API providing live user status (`ACTIVE`/`SUSPENDED`/`LOCKED`/`BLOCKED`/`DELETED`), role, granted permissions, and contact/address info so downstream services enforce real-time security beyond cached JWT claims. |
| **Preconditions** | `PRE-1`: Request carries valid `X-Internal-Token` header. |
| **Post-conditions** | `POST-1`: Authoritative authorization snapshot is returned to the caller. |
| **Normal Flow** | 1. Downstream service calls `GET /api/v1/internal/users/{userId}/authorization` with `X-Internal-Token`.<br>2. `user-service` queries live user status, role, and active `user_permissions`.<br>3. System returns authorization response; caller allows or denies the target operation (bidding, dispute assignment, chat access). |
| **Alternative Flows** | `1-AF`: **Contact / Address Lookup** — Services call `GET /api/v1/internal/users/{userId}/contact`, `/addresses/default`, or `/addresses/{addressId}`. |
| **Exceptions** | `1-EF`: **Invalid Internal Token** — Returns `401/403`.<br>`2-EF`: **User Not Found** — Returns `404 Not Found`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Called on dispute assignment, chat authentication, checkout, and auction actions. |
| **Business Rules** | `BR-1`: Suspended, locked, blocked, or deleted accounts fail eligibility checks immediately even if their 30m Access JWT has not expired. |
| **Other Information** | Endpoints: `GET /api/v1/internal/users/{userId}/authorization`, `/contact`, `/addresses/default`, `/addresses/{addressId}`. |
| **Assumptions** | `AS-1`: Internal network latency between services is `< 200ms`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Downstream["Downstream Microservice"]
        D1[GET /internal/users/id/authorization]
        D2{Status ACTIVE & Eligible?}
    end
    subgraph UserSvc["user-service"]
        S1[Verify X-Internal-Token & Load Live Role/Status/Permissions]
    end
    D1 --> S1 --> D2
```

---

### UC-US-19 – Apply Automated Auction Payment Timeout Penalty (`BR-14`)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-19` – Apply Automated Auction Payment Timeout Penalty (`BR-14`) |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | System (`auction-service` via Outbox Relay) |
| **Secondary Actors** | `user-service`, `notification-service` |
| **Trigger** | `user-service` receives `auction.payment.timeout.v1` at `POST /api/v1/internal/events`. |
| **Description** | Automatically deducts `10` reputation points (`BR14_TIMEOUT_PENALTY_POINTS = 10`) from an auction winner who failed to pay within the 24-hour payment window, idempotently via `inbox_event`. |
| **Preconditions** | `PRE-1`: Event `auction.payment.timeout.v1` has a valid `X-Internal-Token` and unique `eventId`. |
| **Post-conditions** | `POST-1`: `eventId` is recorded in `user_svc.inbox_event`.<br>`POST-2`: Winner's reputation score decreases by 10 points (clamped at 0), `TrustLevel` recalculates, and `reputation.penalty.v1` is emitted to `notification-service`. |
| **Normal Flow** | 1. `auction-service` Outbox Relay posts `auction.payment.timeout.v1` (with `winnerId`, `auctionId`, `eventId`) to `POST /api/v1/internal/events`.<br>2. `user-service` checks `inbox_event` for `eventId` to ensure idempotency `[see 1-AF]`.<br>3. `ReputationServiceImpl` deducts `10` points (`BR14_TIMEOUT_PENALTY_POINTS`), records penalty ledger entry, recalculates `TrustLevel` (`UC-US-16`), and emits `reputation.penalty.v1`. |
| **Alternative Flows** | `1-AF`: **Duplicate Event** — If `eventId` already exists in `inbox_event`, system returns `200 OK` without double-penalizing. |
| **Exceptions** | `1-EF`: **Invalid Token / Malformed Payload** — Returns `401/400`. |
| **Priority** | High |
| **Frequency of Use** | Low — Fires only when auction winners default past 24 hours. |
| **Business Rules** | `BR-1`: `BR14_TIMEOUT_PENALTY_POINTS = 10` per defaulted auction.<br>`BR-2`: Strictly idempotent per `eventId`. |
| **Other Information** | Endpoint: `POST /api/v1/internal/events`. Consumes `auction.payment.timeout.v1`. |
| **Assumptions** | `AS-1`: Deposit forfeiture to Seller is executed concurrently via `UC-US-29`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph AuctionSvc["auction-service"]
        A1[Emit auction.payment.timeout.v1]
    end
    subgraph UserSvc["user-service"]
        S1{eventId in inbox_event?}
        S2[Deduct 10 Pts + Recalc TrustLevel + Emit reputation.penalty.v1]
        S3[No-Op 200 OK]
    end
    A1 --> S1
    S1 -->|No| S2
    S1 -->|Yes| S3
```

---

### UC-US-20 – Admin Manual Reputation Adjustment & Audit

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-20` – Admin Manual Reputation Adjustment & Audit (Consolidates v1.3 `UC-US-20`–`UC-US-24`) |
| **Created By** | User Service Team (Revised by Nexus Engineering) |
| **Date Created** | 2026-10-08 (Revised: 2026-11-27) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service`, `notification-service` |
| **Trigger** | Administrator adjusts a user's reputation score following a compliance investigation or dispute appeal. |
| **Description** | Allows an Administrator to apply a positive or negative delta to a user's Reputation Score with a mandatory justification reason, automatically recalculating `TrustLevel` and recording an immutable audit entry. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`.<br>`PRE-2`: Target user exists. |
| **Post-conditions** | `POST-1`: Reputation score & `TrustLevel` are updated.<br>`POST-2`: Reason and admin ID are recorded in `audit_logs` and reputation history. |
| **Normal Flow** | 1. Admin submits `delta` (or target score) and `reason` to `POST /api/v1/admin/users/{id}/reputation/adjust`.<br>2. System validates non-empty reason, adjusts score (clamped `[0, 100]`), recalculates `TrustLevel`, writes immutable `audit_logs`, emits notification event, and returns updated summary. |
| **Alternative Flows** | `1-AF`: **Dispute-Triggered Review** — Admin inspects linked dispute in `commerce-service` (`UC-CS-27`) before performing manual adjustment. |
| **Exceptions** | `1-EF`: **Missing Reason / Invalid User** — Returns `400/404`. |
| **Priority** | Medium |
| **Frequency of Use** | Low — Exceptional trust governance intervention. |
| **Business Rules** | `BR-1`: Reason text is mandatory; every adjustment is logged in SHA-256 `audit_logs`. |
| **Other Information** | Endpoint: `POST /api/v1/admin/users/{id}/reputation/adjust`. |
| **Assumptions** | `AS-1`: All manual overrides are auditable via `UC-US-35`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[POST /admin/users/id/reputation/adjust]
    end
    subgraph UserSvc["user-service"]
        S1{Valid Reason & Target?}
        S2[Apply Delta + Recalc TrustLevel + Audit Log]
        S3[Return 400/404]
    end
    A1 --> S1
    S1 -->|Yes| S2
    S1 -->|No| S3
```

---

## 3. Newly Added Use Cases (`UC-US-25` – `UC-US-35`)

### UC-US-25 – Social Login via Google / Facebook OAuth 2.0

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-25` – Social Login via Google / Facebook OAuth 2.0 |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Guest |
| **Secondary Actors** | Google OAuth 2.0 / Facebook Graph API, `user-service` |
| **Trigger** | Guest clicks "Continue with Google" or "Continue with Facebook" on the Login/Register page. |
| **Description** | Authenticates a user via a third-party OAuth ID/access token, automatically provisioning a verified `BUYER` account + wallet on first sign-in or linking to an existing matching email account. |
| **Preconditions** | `PRE-1`: Frontend obtained a valid OAuth token from Google or Facebook (`AuthProvider`: `GOOGLE`, `FACEBOOK`). |
| **Post-conditions** | `POST-1`: User is signed in with RS256 Access Token (30m) + Refresh Token.<br>`POST-2`: First-time social users receive an initialized `BUYER` wallet and reputation profile. |
| **Normal Flow** | 1. Frontend completes OAuth consent and submits `provider` (`GOOGLE`/`FACEBOOK`) and token to `POST /api/v1/auth/social-login`.<br>2. `user-service` verifies the token signature/claims with the identity provider and extracts verified email, display name, and avatar.<br>3. If user exists and is `ACTIVE`, system links provider ID; otherwise, system creates a new `BUYER` account, `BUYER` wallet, and reputation profile `[see 1-AF]`.<br>4. System issues RS256 Access Token + Refresh Token and returns `200 OK`. |
| **Alternative Flows** | `1-AF`: **Existing Email Account** — System links the social `AuthProvider` to the existing user without duplicating accounts. |
| **Exceptions** | `1-EF`: **Invalid / Expired Provider Token** — Returns `401 Unauthorized`.<br>`2-EF`: **Suspended Account** — Returns `403 Forbidden`. |
| **Priority** | High |
| **Frequency of Use** | High — Frictionless onboarding and returning login. |
| **Business Rules** | `BR-1`: Supported providers are strictly `AuthProvider.GOOGLE` and `AuthProvider.FACEBOOK`. |
| **Other Information** | Endpoint: `POST /api/v1/auth/social-login`. |
| **Assumptions** | `AS-1`: OAuth client IDs are configured in frontend and `user-service`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Guest["Guest"]
        G1[Click Google/Facebook Login] --> G2[POST /api/v1/auth/social-login]
    end
    subgraph UserSvc["user-service + OAuth Provider"]
        S1[Verify Provider Token]
        S2{Account Exists?}
        S3[Link Provider & Check ACTIVE]
        S4[Create BUYER + Wallet + Reputation]
        S5[Issue RS256 JWT + Refresh Token]
    end
    G2 --> S1 --> S2
    S2 -->|Yes| S3 --> S5
    S2 -->|No| S4 --> S5
```

---

### UC-US-26 – View Dual-Wallet Balances & Transaction Ledger

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-26` – View Dual-Wallet Balances & Transaction Ledger |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | `user-service` |
| **Trigger** | User opens the Wallet Dashboard or Seller Finance page. |
| **Description** | Displays separate `BUYER` and `SELLER` wallets in VND, showing `availableBalance`, `holdBalance` (auction deposits / escrow holds), and paginated ledger transactions (`CREDIT`/`DEBIT`, `availableBalanceAfter`, `holdBalanceAfter`, reference IDs). |
| **Preconditions** | `PRE-1`: User is authenticated (`ROLE_BUYER` for Buyer Wallet; `ROLE_SELLER` for Seller Wallet). |
| **Post-conditions** | `POST-1`: Accurate live wallet balances and paginated ledger entries are returned. |
| **Normal Flow** | 1. User calls `GET /api/v1/wallets` (all own wallets) or `GET /api/v1/wallets/me/{type}` (`BUYER`/`SELLER`) `[see 1-AF]`.<br>2. User inspects ledger history via `GET /api/v1/wallets/me/{type}/transactions` (or Seller calls `GET /api/v1/seller/wallet` & `/transactions`).<br>3. User views withdrawal payout statuses via `GET /api/v1/wallets/payouts/me`. |
| **Alternative Flows** | `1-AF`: **Internal Balance Query** — `auction-service` / `commerce-service` calls `GET /api/v1/internal/wallets/{userId}/balance` for smart wallet exposure checks. |
| **Exceptions** | `1-EF`: **Seller Wallet Requested by Non-Seller** — Returns `403/404`. |
| **Priority** | High |
| **Frequency of Use** | High — Checked frequently before bidding, shopping, and withdrawing earnings. |
| **Business Rules** | `BR-1`: Wallet types are strictly `BUYER` and `SELLER`; every ledger record stores immutable post-transaction snapshots (`availableBalanceAfter`, `holdBalanceAfter`). |
| **Other Information** | Endpoints: `GET /api/v1/wallets`, `/me/{type}`, `/me/{type}/transactions`, `/payouts/me`, `GET /api/v1/seller/wallet`, `/transactions`. |
| **Assumptions** | `AS-1`: All balances are denominated in VND (`NUMERIC(19,2)`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller"]
        U1[Open Wallet Dashboard] --> U2[View Available/Hold Balances & Ledger]
    end
    subgraph UserSvc["user-service"]
        S1[Query wallets & wallet_transactions by userId + type]
    end
    U1 --> S1 --> U2
```

---

### UC-US-27 – Top-Up Buyer Wallet via VNPay

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-27` – Top-Up Buyer Wallet via VNPay |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | VNPay Gateway, `user-service`, `notification-service` |
| **Trigger** | Buyer initiates a wallet top-up in VND to fund orders or 10% auction deposits. |
| **Description** | Generates a signed VNPay payment URL (HMAC-SHA512), processes asynchronous VNPay IPN callbacks and synchronous Return/Verify checks idempotently, credits the Buyer's `availableBalance`, and notifies the user. |
| **Preconditions** | `PRE-1`: User is authenticated and possesses an active `BUYER` wallet.<br>`PRE-2`: Top-up amount is valid (> minimum VND threshold). |
| **Post-conditions** | `POST-1`: Top-up transaction transitions `PENDING → COMPLETED` and `BUYER` wallet `availableBalance` is credited.<br>`POST-2`: `wallet.topup.v1` notification is emitted. |
| **Normal Flow** | 1. Buyer submits desired VND amount to `POST /api/v1/wallets/top-up`.<br>2. System creates a `PENDING` top-up transaction with unique `txnRef`, signs VNPay parameters with HMAC-SHA512 (`VNPAY_HASH_SECRET`), and returns the VNPay redirect URL.<br>3. Buyer completes payment on VNPay.<br>4. VNPay calls `GET /api/v1/wallets/vnpay-ipn` and redirects user browser to `GET /api/v1/wallets/top-up/vnpay-return` (or SPA calls `POST /api/v1/wallets/top-up/vnpay-verify`) `[see 1-AF]`.<br>5. System verifies HMAC-SHA512 signature, response code `00`, and amount match; idempotently credits `BUYER` wallet (`CREDIT`), records ledger entry, and emits `wallet.topup.v1`. |
| **Alternative Flows** | `1-AF`: **Duplicate IPN / Return Arrival** — Already `COMPLETED` `txnRef` returns success without double-crediting. |
| **Exceptions** | `1-EF`: **Invalid HMAC Signature** — Rejected immediately (`RspCode=97`); balance untouched.<br>`2-EF`: **User Cancels / Payment Failed on VNPay** — Transaction marked `FAILED`; balance untouched. |
| **Priority** | High |
| **Frequency of Use** | High — Primary funding mechanism for auction deposits and wallet purchases. |
| **Business Rules** | `BR-1`: Signature verification via HMAC-SHA512 and exact amount verification (`vnp_Amount / 100 == expectedVnd`) are mandatory.<br>`BR-2`: Crediting is strictly idempotent per `txnRef`. |
| **Other Information** | Endpoints: `POST /api/v1/wallets/top-up`, `GET /vnpay-ipn`, `GET /top-up/vnpay-return`, `POST /top-up/vnpay-verify`. |
| **Assumptions** | `AS-1`: VNPay sandbox/production `tmn-code` and `hash-secret` are configured. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Enter Top-Up VND] --> B2[Pay on VNPay Gateway]
        B2 --> B3([Wallet Credited])
    end
    subgraph UserSvc["user-service"]
        S1[Create PENDING Tx & Sign HMAC-SHA512 URL]
        S2{Valid Signature & Code=00 & Not Yet Completed?}
        S3[Credit BUYER Wallet + Ledger + Emit wallet.topup.v1]
        S4[Reject / Mark FAILED]
    end
    B1 --> S1 --> B2
    B2 --> S2
    S2 -->|Yes| S3 --> B3
    S2 -->|No| S4
```

---

### UC-US-28 – Request Wallet Withdrawal with Email OTP & Admin Payout Review

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-28` – Request Wallet Withdrawal with Email OTP & Admin Payout Review |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | Administrator, Redis, `notification-service` (Gmail SMTP) |
| **Trigger** | Buyer or Seller requests to withdraw available VND funds from their wallet to a bank account. |
| **Description** | Protects outgoing fund withdrawals with mandatory 6-digit Email OTP verification (`5m` TTL, `60s` cooldown, max `5` attempts), holds withdrawal funds pending payout, and allows Admin to approve or reject payout requests. |
| **Preconditions** | `PRE-1`: User has sufficient `availableBalance` in the target wallet (`BUYER` or `SELLER`).<br>`PRE-2`: Valid beneficiary bank account details are supplied. |
| **Post-conditions** | `POST-1`: Verified withdrawal creates a `PENDING` payout request and moves funds from `availableBalance` to `holdBalance`.<br>`POST-2`: On Admin approval, hold is settled (`DEBIT`); on Admin rejection, hold is released back to `availableBalance`. |
| **Normal Flow** | 1. User submits withdrawal amount and bank details to `POST /api/v1/wallets/withdraw/request-otp` (or Seller calls `POST /api/v1/seller/wallet/withdraw/request-otp`).<br>2. System validates balance, stores pending request & 6-digit OTP in Redis (`withdraw:otp:pending:*`, TTL `5 min`), sets `60s` cooldown, and emits `WITHDRAW_OTP` via Outbox (email-only; never in In-App feed).<br>3. User submits OTP to `POST /api/v1/wallets/withdraw/verify-otp` (or Seller `/seller/wallet/withdraw/verify-otp`) `[see 1-AF]`.<br>4. System verifies OTP (`<= 5` attempts), holds the requested VND amount, creates a `PENDING` payout request, and clears Redis keys.<br>5. Admin inspects queue (`GET /api/v1/admin/payouts`, `/{id}`) and reviews (`POST /api/v1/admin/payouts/{id}/review` — Approve or Reject) `[see 2-AF]`.<br>6. On approval, system settles held funds, marks payout `COMPLETED`, records ledger & immutable `audit_logs`, and notifies user. |
| **Alternative Flows** | `1-AF`: **Resend Withdraw OTP** — User calls `POST .../withdraw/resend-otp` after 60-second cooldown.<br>`2-AF`: **Admin Rejects Payout** — System releases held funds back to `availableBalance`, marks payout `REJECTED` with reason, and notifies user. |
| **Exceptions** | `1-EF`: **Insufficient Balance** — Returns `400 Bad Request`.<br>`2-EF`: **Invalid/Expired OTP or > 5 Attempts** — Returns `400/429` and invalidates pending OTP session. |
| **Priority** | High |
| **Frequency of Use** | Medium — Regular seller revenue payouts and buyer refunds withdrawal. |
| **Business Rules** | `BR-1`: `WITHDRAW_OTP_TTL = 5 minutes`, `WITHDRAW_RESEND_COOLDOWN = 60 seconds`, `MAX_WITHDRAW_OTP_ATTEMPTS = 5`.<br>`BR-2`: `WITHDRAW_OTP` is strictly Email-only (`SENSITIVE_PAYLOAD_KEYS`).<br>`BR-3`: Direct legacy `/withdraw` endpoints enforce identical balance & audit protections. |
| **Other Information** | Endpoints: `/api/v1/wallets/withdraw/**`, `/api/v1/seller/wallet/withdraw/**`, `GET/POST /api/v1/admin/payouts/**`. |
| **Assumptions** | `AS-1`: Actual bank disbursement is executed/reconciled by Admin during payout review. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller"]
        U1[Request Withdraw OTP] --> U2[Enter 6-Digit Email OTP]
    end
    subgraph UserSvc["user-service + Redis"]
        S1[Check Balance + Store OTP 5m + Emit Email-Only OTP]
        S2{OTP Valid <= 5?}
        S3[Hold Funds & Create PENDING Payout]
        S4[Settle Hold / Release Hold + Audit Log]
    end
    subgraph Admin["Administrator"]
        A1[Inspect /admin/payouts & Approve/Reject]
    end
    U1 --> S1 --> U2 --> S2
    S2 -->|Yes| S3 --> A1 --> S4
```

---

### UC-US-29 – Internal Wallet Escrow Settlement Engine & Direct Wallet Order Payment

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-29` – Internal Wallet Escrow Settlement Engine & Direct Wallet Order Payment |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | `auction-service` / `commerce-service` / Buyer |
| **Secondary Actors** | `user-service` |
| **Trigger** | A downstream service invokes `POST /api/v1/internal/wallets/escrow` for auction deposit holds, releases, forfeitures, order debits, seller credits, or buyer refunds; or Buyer calls `POST /api/v1/wallets/pay-order`. |
| **Description** | Acts as the centralized, double-entry financial ledger engine executing all 7 atomic escrow operations across `BUYER` and `SELLER` wallets with strict reference-based idempotency. |
| **Preconditions** | `PRE-1`: Internal caller authenticates via `X-Internal-Token` (or Buyer holds JWT for `/pay-order`).<br>`PRE-2`: Unique idempotency `referenceId` is provided. |
| **Post-conditions** | `POST-1`: Wallet balances (`availableBalance`, `holdBalance`) are updated atomically under pessimistic DB row lock.<br>`POST-2`: Immutable `wallet_transactions` rows with `availableBalanceAfter` and `holdBalanceAfter` are persisted. |
| **Normal Flow** | 1. Caller sends `action`, `userId` (and `sellerId` if applicable), `amount`, `referenceId`, and `description` to `POST /api/v1/internal/wallets/escrow`.<br>2. System checks idempotency on `referenceId` `[see 1-AF]`.<br>3. System locks wallet row(s) and executes the exact requested action:<br>&nbsp;&nbsp;• `HOLD_BUYER`: Moves `amount` from Buyer `available → hold` (10% auction deposit).<br>&nbsp;&nbsp;• `RELEASE_HOLD`: Moves `amount` from Buyer `hold → available` (losing bid / cancelled auction).<br>&nbsp;&nbsp;• `SETTLE_HOLD`: Debits Buyer `hold` permanently (winner pays order / forfeit).<br>&nbsp;&nbsp;• `SETTLE_AND_DEBIT_BUYER`: Settles held deposit AND debits remaining order balance from Buyer `available` atomically.<br>&nbsp;&nbsp;• `DEBIT_BUYER`: Debits Buyer `available` directly (standard wallet order payment).<br>&nbsp;&nbsp;• `CREDIT_SELLER`: Credits Seller `available` (completed order / forfeited deposit / arbitration).<br>&nbsp;&nbsp;• `REFUND_BUYER`: Credits Buyer `available` (order cancellation / dispute refund).<br>4. System records ledger transaction(s) and returns updated balance snapshot. |
| **Alternative Flows** | `1-AF`: **Idempotent Replay** — Existing `referenceId` returns the original result without double-posting.<br>`2-AF`: **Direct Buyer Wallet Order Payment** — Buyer calls `POST /api/v1/wallets/pay-order` which delegates to `DEBIT_BUYER` / `SETTLE_AND_DEBIT_BUYER`. |
| **Exceptions** | `1-EF`: **Insufficient Available or Hold Balance** — Rolls back transaction and returns `400/409`.<br>`2-EF`: **Unknown Action** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Very High — Powers all financial state changes in Commerce & Auction. |
| **Business Rules** | `BR-1`: Neither `availableBalance` nor `holdBalance` may ever become negative.<br>`BR-2`: Every escrow operation is strictly idempotent by `referenceId` and atomic within one PostgreSQL transaction. |
| **Other Information** | Endpoints: `POST /api/v1/internal/wallets/escrow`, `GET /api/v1/internal/wallets/{userId}/balance`, `POST /api/v1/wallets/pay-order`. |
| **Assumptions** | `AS-1`: Row-level locking prevents lost updates under concurrent bidding or order payments. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Caller["auction-service / commerce-service"]
        C1[POST /internal/wallets/escrow + referenceId]
    end
    subgraph UserSvc["user-service (Ledger Engine)"]
        S1{referenceId Already Processed?}
        S2[Lock Wallet Row & Execute 1 of 7 Escrow Actions]
        S3{Balance >= 0?}
        S4[Commit + Write wallet_transactions Ledger]
        S5[Rollback & Return 400/409]
        S6[Return Cached Idempotent Result]
    end
    C1 --> S1
    S1 -->|Yes| S6
    S1 -->|No| S2 --> S3
    S3 -->|Yes| S4
    S3 -->|No| S5
```

---

### UC-US-30 – Submit, Update & Resubmit Seller / Store KYC Registration

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-30` – Submit, Update & Resubmit Seller / Store KYC Registration |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer |
| **Secondary Actors** | `catalog-service` (KYC Media Upload), `user-service`, `notification-service` |
| **Trigger** | Buyer applies to become a verified Seller on Nexus. |
| **Description** | Captures store identity (unique slug, business type `INDIVIDUAL`/`HOUSEHOLD`/`ENTERPRISE`, tax code, verified pickup address, CCCD/license document URLs) and tracks review status with resubmission support if rejected. |
| **Preconditions** | `PRE-1`: User is authenticated (`ROLE_BUYER`) and does not already own an approved store.<br>`PRE-2`: KYC images have been uploaded via `POST /api/v1/media/kyc-documents`. |
| **Post-conditions** | `POST-1`: Registration is persisted in `PENDING_APPROVAL` / `PENDING_REVIEW` status.<br>`POST-2`: `store.registration_submitted.v1` notifies Administrators. |
| **Normal Flow** | 1. Buyer checks store slug availability via `GET /api/v1/seller-registrations/check-slug?slug=...`.<br>2. Buyer submits store details, `businessType`, `taxCode`, verified pickup address, and KYC document URLs to `POST /api/v1/seller-registrations` or `POST /api/v1/users/store-registration`.<br>3. System validates slug uniqueness, address verification token (`consumed_address_tokens` purpose `STORE_REGISTRATION`/`SELLER_REGISTRATION`), persists application, and emits `store.registration_submitted.v1`.<br>4. Buyer checks review status anytime via `GET /api/v1/seller-registrations/me` or `GET /api/v1/users/store-registration/status`. |
| **Alternative Flows** | `1-AF`: **Update / Resubmit After Rejection** — If rejected by Admin, Buyer corrects fields/documents and calls `PUT /api/v1/seller-registrations/{id}` or `PUT /api/v1/users/store-registration/resubmit`. |
| **Exceptions** | `1-EF`: **Duplicate Slug or Active Application Exists** — Returns `409 Conflict`.<br>`2-EF`: **Invalid Business Type or Missing KYC Docs** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Every new seller onboarding flow. |
| **Business Rules** | `BR-1`: `business_type` must be `INDIVIDUAL`, `HOUSEHOLD`, or `ENTERPRISE`.<br>`BR-2`: Store slug is globally unique and URL-safe. |
| **Other Information** | Endpoints: `/api/v1/seller-registrations/**`, `/api/v1/users/store-registration/**`. |
| **Assumptions** | `AS-1`: KYC document retention limit (3 objects) is enforced by `catalog-service` `MediaServiceImpl`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Buyer["Buyer"]
        B1[Check Slug & Upload KYC Docs] --> B2[Submit Store Registration]
        B2 --> B3[Track Status / Resubmit if Rejected]
    end
    subgraph UserSvc["user-service"]
        S1{Slug Unique & Valid?}
        S2[Save PENDING_REVIEW + Emit store.registration_submitted.v1]
        S3[Return 400/409]
    end
    B2 --> S1
    S1 -->|Yes| S2 --> B3
    S1 -->|No| S3
```

---

### UC-US-31 – Admin Review Seller / Store KYC & Tax Code Verification

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-31` – Admin Review Seller / Store KYC & Tax Code Verification |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | Tax Code Verification Service (24h cache), `user-service`, `notification-service` |
| **Trigger** | Administrator reviews pending Seller/Store KYC submissions in the Admin Console. |
| **Description** | Enables Admin to inspect KYC documents, verify Vietnamese tax codes (with 24-hour caching), and approve (promoting user to `ROLE_SELLER` + initializing `SELLER` wallet) or reject with feedback. |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN`.<br>`PRE-2`: Target registration is in `PENDING_REVIEW` / `PENDING_APPROVAL` status. |
| **Post-conditions** | `POST-1`: On Approval: registration → `APPROVED`, user role → `SELLER`, `stores` record created, `SELLER` wallet initialized (`0 VND`), `store.approved.v1` emitted.<br>`POST-2`: On Rejection: registration → `REJECTED` with reason, `store.rejected.v1` emitted.<br>`POST-3`: Decision recorded in immutable `audit_logs`. |
| **Normal Flow** | 1. Admin lists pending applications (`GET /api/v1/admin/seller-registrations` or `GET /api/v1/admin/store-registrations`) and opens detail (`GET .../{id}`).<br>2. Admin optionally verifies business tax code via `GET /api/v1/admin/seller-registrations/verify-tax/{taxCode}` (cached `86400s`).<br>3. Admin approves (`POST /api/v1/admin/store-registrations/{id}/approve` or `POST /api/v1/admin/seller-registrations/{id}/review`) `[see 1-AF]`.<br>4. System atomically promotes user to `ROLE_SELLER`, creates Store entity, initializes `SELLER` wallet, records SHA-256 `audit_logs`, and emits `store.approved.v1`. |
| **Alternative Flows** | `1-AF`: **Reject KYC** — Admin calls `POST .../reject` (or `/review` with `REJECTED` + reason); system updates status, logs audit, and emits `store.rejected.v1`. |
| **Exceptions** | `1-EF`: **Already Reviewed** — Returns `409 Conflict`.<br>`2-EF`: **Rejection Without Reason** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Daily merchant onboarding governance. |
| **Business Rules** | `BR-1`: Tax lookup responses are cached for `86400 seconds` (24 hours).<br>`BR-2`: Approval atomically provisions both `ROLE_SELLER` and `SELLER` wallet. |
| **Other Information** | Endpoints: `/api/v1/admin/seller-registrations/**`, `/api/v1/admin/store-registrations/**`. |
| **Assumptions** | `AS-1`: Promoted seller obtains `ROLE_SELLER` claim on next token refresh (`UC-US-14`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[Inspect Pending KYC & Verify Tax Code] --> A2{Approve?}
    end
    subgraph UserSvc["user-service"]
        S1[Approve -> Grant ROLE_SELLER + Create Store + SELLER Wallet + Audit]
        S2[Reject -> Save Reason + Audit]
        S3[Emit store.approved.v1 / store.rejected.v1]
    end
    A2 -->|Yes| S1 --> S3
    A2 -->|No| S2 --> S3
```

---

### UC-US-32 – Manage User Delivery Addresses, Vietnam Admin Divisions & Google Places Geocoding

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-32` – Manage User Delivery Addresses, Vietnam Admin Divisions & Google Places Geocoding |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | Google Places / Nominatim Geocoding, `user-service`, Redis |
| **Trigger** | User adds, edits, verifies, sets default, or deletes a `SHIPPING` or `PICKUP` address. |
| **Description** | Manages up to 20 verified addresses per user backed by Vietnam's post-merger 2-level administrative divisions (Provinces & Wards/Phường/Xã/Đặc khu), Google Places autocomplete/reverse geocoding, polygon/pin spatial verification, and GHN mapping status tracking. |
| **Preconditions** | `PRE-1`: User is authenticated and currently has `< 20` saved addresses (when creating new). |
| **Post-conditions** | `POST-1`: Address is persisted with verification metadata (`AddressVerificationStatus`, `AddressPrecision`, `SpatialVerificationState`, `GhnMappingStatus`).<br>`POST-2`: Exactly one default address is maintained per user when flagged default. |
| **Normal Flow** | 1. Frontend queries Vietnam 2-level divisions (`GET /api/v1/users/addresses/admin-divisions/provinces`, `/wards`, `/mergers`, `/metadata`).<br>2. User types street address; frontend calls `GET /api/v1/users/geocoding/autocomplete` (rate-limited `30/min`, cached `300s`) and selects a suggestion → `GET /api/v1/users/geocoding/place-detail` (cached `86400s`) `[see 1-AF]`.<br>3. User submits address (`POST /api/v1/users/addresses`) with verification evidence token (TTL `1800s`, clock skew `30s`) and detail line (`<= 150 chars`, `<= 2 comma segments`).<br>4. System verifies token & polygon/GHN mapping, saves address, and emits `ADDRESS_UPDATED`.<br>5. User may view (`GET`), edit (`PUT /{id}`), mark default (`PUT/PATCH /{id}/default`), or delete (`DELETE /{id}`, emits `ADDRESS_DELETED`). |
| **Alternative Flows** | `1-AF`: **Manual Map Pin / Reverse Geocode** — User drags map pin (`GET /api/v1/users/geocoding/reverse`) and submits `POST /api/v1/users/geocoding/verify-manual` (`pin-confirmation-ttl-seconds: 900`, `PIN_CONFIRMED`). |
| **Exceptions** | `1-EF`: **Address Limit Exceeded (`>= 20`)** — Returns `400 Bad Request`.<br>`2-EF`: **Tampered / Expired Verification Token or Out of Boundary** — Returns `400` with specific `AddressFailureReason` (`TAMPERED_VERIFICATION`, `OUT_OF_WARD`, `PROVINCE_MISMATCH`).<br>`3-EF`: **Geocoding Rate Limit (`> 30/min`)** — Returns `429 Too Many Requests`. |
| **Priority** | High |
| **Frequency of Use** | High — Required for Checkout (`UC-CS-08`), GHN Quotes (`UC-FUL-05`), and Seller Store KYC (`UC-US-30`). |
| **Business Rules** | `BR-1`: `MAX_ADDRESSES_PER_USER = 20`; detail line max 150 chars and max 2 comma segments.<br>`BR-2`: Verification evidence TTL = `1800s`; manual pin confirmation TTL = `900s`; autocomplete rate limit = `30 req/min`.<br>`BR-3`: Supports both `SHADOW` and `ENFORCE` address verification modes. |
| **Other Information** | Endpoints: `/api/v1/users/addresses/**`, `/api/v1/users/geocoding/**`, `/api/v1/users/addresses/admin-divisions/**`. |
| **Assumptions** | `AS-1`: Admin division catalog (provinces, wards, mergers) is seeded in `user_svc`. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller"]
        U1[Select Province/Ward & Search Address] --> U2[Confirm Place or Map Pin]
        U2 --> U3[POST /api/v1/users/addresses]
    end
    subgraph UserSvc["user-service + Geocoding"]
        S1[Autocomplete 30/min & Place Detail / Reverse Geocode]
        S2{Count < 20 & Token/Polygon Valid?}
        S3[Persist Address + Verification Metadata]
        S4[Return 400 AddressFailureReason]
    end
    U1 --> S1 --> U2
    U3 --> S2
    S2 -->|Yes| S3
    S2 -->|No| S4
```

---

### UC-US-33 – Manage Saved User Payment Methods

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-33` – Manage Saved User Payment Methods |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller |
| **Secondary Actors** | `user-service` |
| **Trigger** | User adds, updates, sets default, or removes a saved bank account, card reference, or e-wallet in Account Settings. |
| **Description** | Manages up to 10 saved payment/payout methods (`BANK_ACCOUNT`, `CREDIT_CARD`, `E_WALLET`) per user for streamlined withdrawals and checkout selection. |
| **Preconditions** | `PRE-1`: User is authenticated and has `< 10` saved payment methods (when creating). |
| **Post-conditions** | `POST-1`: Payment method record is persisted/updated/deleted with ownership enforced. |
| **Normal Flow** | 1. User lists saved methods (`GET /api/v1/users/payment-methods`) or fetches one (`GET /{id}`).<br>2. User adds a method (`POST /api/v1/users/payment-methods`) specifying `paymentType` (`BANK_ACCOUNT`/`CREDIT_CARD`/`E_WALLET`), provider/bank name, masked account/card number, and holder name.<br>3. User updates (`PUT /{id}`), marks default (`PUT/PATCH /{id}/default`), or deletes (`DELETE /{id}`). |
| **Alternative Flows** | `1-AF`: **First Method Created** — Automatically marked as default payment method. |
| **Exceptions** | `1-EF`: **Limit Exceeded (`>= 10`)** — Returns `400 Bad Request`.<br>`2-EF`: **Cross-User Access** — Returns `403/404`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Used during withdrawal and account setup. |
| **Business Rules** | `BR-1`: `MAX_PAYMENT_METHODS_PER_USER = 10`.<br>`BR-2`: `payment_type` constrained to `BANK_ACCOUNT`, `CREDIT_CARD`, `E_WALLET`. |
| **Other Information** | Endpoints: `GET/POST/PUT/PATCH/DELETE /api/v1/users/payment-methods/**`. |
| **Assumptions** | `AS-1`: Sensitive card numbers are tokenized/masked; raw CVVs are never stored. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["User"]
        U1[CRUD /api/v1/users/payment-methods]
    end
    subgraph UserSvc["user-service"]
        S1{Owner & Count < 10 & Valid Type?}
        S2[Persist / Set Default / Delete]
        S3[Return 400/403/404]
    end
    U1 --> S1
    S1 -->|Yes| S2
    S1 -->|No| S3
```

---

### UC-US-34 – Manage 2-Way Customer Support Tickets (User & Admin)

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-34` – Manage 2-Way Customer Support Tickets (User & Admin) |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Buyer / Seller / Administrator |
| **Secondary Actors** | `user-service`, `notification-service` |
| **Trigger** | A user submits a support ticket or replies to an open ticket, or an Administrator triages, assigns, replies to, and resolves tickets. |
| **Description** | Provides structured 2-way asynchronous customer support ticketing with conversation threads, ticket assignment, and status lifecycle tracking (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`). |
| **Preconditions** | `PRE-1`: User is authenticated (`ROLE_BUYER`/`ROLE_SELLER` for `/api/v1/tickets`; `ROLE_ADMIN` for `/api/v1/admin/tickets`). |
| **Post-conditions** | `POST-1`: Ticket and thread messages are persisted in `user_svc` and status transitions are audited. |
| **Normal Flow** | 1. User submits subject, category, priority, and description to `POST /api/v1/tickets` (initial status `OPEN`).<br>2. User lists own tickets (`GET /api/v1/tickets`), views thread (`GET /api/v1/tickets/{id}`), and posts follow-up replies (`POST /api/v1/tickets/{id}/messages` or `/reply`).<br>3. Admin lists all tickets (`GET /api/v1/admin/tickets`), inspects detail (`GET /{id}`), assigns an owner (`PATCH /{id}/assign`), posts official reply (`POST /{id}/reply`), and updates status (`PATCH /{id}/status`) `[see 1-AF]`. |
| **Alternative Flows** | `1-AF`: **Admin-Initiated Ticket** — Admin creates an outbound support ticket on behalf of a user via `POST /api/v1/admin/tickets`. |
| **Exceptions** | `1-EF`: **Accessing Another User's Ticket** — Returns `403 Forbidden`.<br>`2-EF`: **Ticket Not Found** — Returns `404 Not Found`. |
| **Priority** | Medium |
| **Frequency of Use** | Medium — Ongoing customer service operations. |
| **Business Rules** | `BR-1`: Users can only read/reply to their own tickets; Admins have full triage, assignment, and closure controls. |
| **Other Information** | Endpoints: `/api/v1/tickets/**`, `/api/v1/admin/tickets/**`. |
| **Assumptions** | `AS-1`: Order-specific escrow disputes use the dedicated Commerce Dispute flow (`UC-CS-27`) + Complaint Chat (`UC-NS-20`). |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph User["Buyer / Seller"]
        U1[POST /api/v1/tickets] --> U2[Post Reply / Track Status]
    end
    subgraph Admin["Administrator"]
        A1[View /admin/tickets & Assign] --> A2[Reply & Update Status to RESOLVED/CLOSED]
    end
    subgraph UserSvc["user-service"]
        S1[Persist Ticket OPEN & Thread Messages]
    end
    U1 --> S1 --> A1 --> A2 --> U2
```

---

### UC-US-35 – Admin Audit Logs, System Event Logs, Activity Trail, Compliance Logs & `DISPUTE_ASSIGN` Permissions

| Field | Description |
| :--- | :--- |
| **Use Case ID and Name** | `UC-US-35` – Admin Audit Logs, System Event Logs, Activity Trail, Compliance Logs & `DISPUTE_ASSIGN` Permissions |
| **Created By** | Nexus Engineering Team |
| **Date Created** | 2026-11-27 (Newly Documented from As-Built Code) |
| **Primary Actor** | Administrator |
| **Secondary Actors** | `user-service`, `commerce-service` |
| **Trigger** | Administrator audits platform governance records, investigates a user's compliance history, or grants/revokes `DISPUTE_ASSIGN` permission for a staff admin. |
| **Description** | Centralizes enterprise governance: tamper-evident SHA-256 `audit_logs`, cross-service `event_logs`, per-user `activity-trail` & `compliance-logs`, and granular permission delegation (`DISPUTE_ASSIGN`, `USER_PERMISSION_MANAGE`). |
| **Preconditions** | `PRE-1`: Caller holds `ROLE_ADMIN` (and `USER_PERMISSION_MANAGE` / bootstrap privilege for granting/revoking permissions). |
| **Post-conditions** | `POST-1`: Audit/event/compliance records are retrieved without alteration.<br>`POST-2`: Permission grant/revoke (`ACTIVE`/`REVOKED`) is persisted and recorded in `audit_logs`. |
| **Normal Flow** | 1. Admin queries immutable audit logs (`GET /api/v1/admin/audit-logs`) or logs an external admin action (`POST /api/v1/admin/audit-logs`).<br>2. Admin queries system event logs (`GET /api/v1/admin/event-logs`).<br>3. Admin inspects a user's chronological activity (`GET /api/v1/admin/users/{id}/activity-trail`) and compliance records (`GET /api/v1/admin/users/{id}/compliance-logs`).<br>4. Privileged Admin checks (`GET`), grants (`POST`), or revokes (`DELETE`) `DISPUTE_ASSIGN` permission via `/api/v1/admin/users/{userId}/permissions/dispute-assign` `[see 1-AF]`. |
| **Alternative Flows** | `1-AF`: **System Bootstrap Permission** — Root admin receives `SYSTEM_BOOTSTRAP` grant source; subsequent delegated grants are tagged `ADMIN_GRANT`. |
| **Exceptions** | `1-EF`: **Lacking `USER_PERMISSION_MANAGE`** — Grant/revoke attempt returns `403 Forbidden`.<br>`2-EF`: **Granting to Non-Admin User** — Returns `400 Bad Request`. |
| **Priority** | High |
| **Frequency of Use** | Medium — Continuous security, compliance, and dispute-moderation administration. |
| **Business Rules** | `BR-1`: `audit_logs` are append-only with SHA-256 integrity hashing.<br>`BR-2`: `UserPermissionCode` supports `DISPUTE_ASSIGN` and `USER_PERMISSION_MANAGE`; `UserPermissionStatus` is `ACTIVE` or `REVOKED`. |
| **Other Information** | Endpoints: `/api/v1/admin/audit-logs`, `/api/v1/admin/event-logs`, `/api/v1/admin/users/{id}/activity-trail`, `/compliance-logs`, `/api/v1/admin/users/{userId}/permissions/dispute-assign`. |
| **Assumptions** | `AS-1`: `commerce-service` validates `DISPUTE_ASSIGN` live via `UC-US-18` before allowing moderator assignments. |
| **Activity Diagram** | See diagram below. |

```mermaid
flowchart TD
    subgraph Admin["Administrator"]
        A1[Query Audit / Event / Activity / Compliance Logs]
        A2[Grant or Revoke DISPUTE_ASSIGN Permission]
    end
    subgraph UserSvc["user-service"]
        S1[Return Filtered Read-Only Audit & Compliance Data]
        S2{Has USER_PERMISSION_MANAGE?}
        S3[Set Permission ACTIVE/REVOKED + Append SHA-256 Audit Log]
        S4[Return 403 Forbidden]
    end
    A1 --> S1
    A2 --> S2
    S2 -->|Yes| S3
    S2 -->|No| S4
```

# 📸 Hướng Dẫn Trực Quan: Các Bước & Ảnh Chụp Màn Hình Demo Admin Nexus

Tài liệu này tổng hợp toàn bộ ảnh chụp màn hình thực tế được ghi lại trực tiếp từ ứng dụng đang chạy (`http://localhost:5173/admin`). Bạn có thể mở tài liệu này song song trong lúc tập dượt hoặc thuyết trình.

---

## 🎥 Video Toàn Cảnh Phiên Demo Tự Động

Dưới đây là video ghi lại toàn bộ hành trình duyệt qua các tính năng quản trị từ đầu đến cuối:

![Video Walkthrough Demo Admin Nexus](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/admin_demo_walkthrough_1792667067803.webp)

---

## 🧭 Lộ Trình 7 Màn Thao Tác Chi Tiết

### Bước 1: Mở Dashboard & Quản Lý Người Dùng (`/admin/users`)

* **URL:** `http://localhost:5173/admin/users`
* **Điểm cần chỉ trên màn hình:**
  1. Thẻ KPI đầu trang: Tổng **142,850 Users**, **10.1% Sellers**, **89.7% Buyers (94% KYC)**, **280 Nhân sự**.
  2. Thanh công cụ tìm kiếm và các bộ lọc: Role (Seller / Buyer / Staff), Status (Active / Suspended).
  3. Nút **Export CSV** góc phải trên để xuất báo cáo.

![Trang Quản lý Người dùng và Các chỉ số KPI](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/admin_dashboard_initial_1792667077669.png)

---

### Bước 2: Thẩm Định Hồ Sơ 360° & Lịch Sử Telemetry (`/admin/users/USR-84920`)

* **URL:** `http://localhost:5173/admin/users/USR-84920`
* **Thao tác:** Bấm vào dòng người dùng **Nguyen Van A** (`USR-84920`) để mở trang hồ sơ chuyên sâu.
* **Điểm cần chỉ trên màn hình:**
  1. Thẻ định danh: **CCCD Level 2**, Đạt xếp hạng **Enterprise Tier 3**, Điểm uy tín **98 / Optimal Standing**.
  2. Tài khoản liên kết ký quỹ: **Vietcombank Corporate Escrow**.
  3. Cuộn xuống phần **Activity Trail & Telemetry** hiển thị đầy đủ IP, thời gian và nhật ký hành động.

![Hồ sơ người dùng chuyên sâu và định danh KYC](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/user_detail_view_1792667090989.png)

![Nhật ký hoạt động và Telemetry chống gian lận](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/user_detail_telemetry_1792667097172.png)

---

### Bước 3: Giám Sát Đấu Giá & Live Bid Stream (`/admin/auctions`)

* **URL:** `http://localhost:5173/admin/auctions`
* **Thao tác:**
  1. Giới thiệu bảng tổng quan các phiên: **Live**, **Upcoming**, **Escrow Held**.
  2. Tại phiên `#AUC-9941` (*Leica M3 Rangefinder*), click nút **Live Bids / Stream** để mở Modal theo dõi dòng trả giá thời gian thực.
  3. Giới thiệu nút **Force Cancel** dùng để đình chỉ phiên khẩn cấp khi phát hiện bot/sniping.

![Danh sách giám sát các phiên đấu giá trực tuyến](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/auctions_dashboard_1792667106402.png)

![Modal theo dõi luồng đặt giá thời gian thực Live Bid Stream](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/auction_live_bids_modal_1792667118780.png)

---

### Bước 4: Trọng Tài Tranh Chấp & Quản Trị Ký Quỹ Escrow (`/admin/disputes`)

* **URL:** `http://localhost:5173/admin/disputes`
* **Thao tác:**
  1. Chỉ số quỹ cọc đang giữ an toàn: **$24,850.00 USD locked** trong 18 vụ việc mở.
  2. Nhấp vào nút **Arbitrate** tại vụ tranh chấp `DSP-8821` (Khiếu nại hàng giả Leica M3 trị giá $4,850).
  3. Giới thiệu 3 cơ chế phán quyết: *Giải ngân cho Seller*, *Hoàn tiền cho Buyer*, hoặc *Thoả thuận phân chia*.

![Bảng điều khiển trung tâm xử lý tranh chấp và số tiền Escrow](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/disputes_dashboard_1792667129330.png)

![Modal phân xử trọng tài và giải ngân ký quỹ](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/dispute_arbitration_modal_1792667143027.png)

---

### Bước 5: Ma Trận Phân Quyền Vai Trò RBAC (`/admin/roles`)

* **URL:** `http://localhost:5173/admin/roles`
* **Thao tác:** Bấm vào nút **View Permission Matrix** tại vai trò *Support Specialist* hoặc *Moderator*.
* **Điểm cần chỉ trên màn hình:**
  - Ma trận các quyền hạn chi tiết (35 Privileges): Cho phép/ngăn chặn đọc, sửa, xoá, duyệt theo từng phân khu dữ liệu.

![Danh sách các nhóm vai trò trong hệ thống](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/roles_dashboard_1792667154786.png)

![Drawer hiển thị ma trận phân quyền chi tiết Role Permission Matrix](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/role_permission_matrix_1792667173427.png)

---

### Bước 6: Quản Lý Ticket CSKH & Chuẩn SLA (`/admin/tickets`)

* **URL:** `http://localhost:5173/admin/tickets`
* **Thao tác:**
  1. Chỉ vào **Ticket SLA Compliance Banner** (đảm bảo phản hồi nhanh cho khách hàng VIP).
  2. Click vào ticket `#TCK-9428` để mở màn hình chi tiết, cho thấy các nút thao tác nghiệp vụ: *Assign to Me*, *Escalate to Tier 2*, *Resolve*.

![Danh sách Ticket CSKH với SLA Compliance Banner](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/tickets_dashboard_1792667188700.png)

![Giao diện chi tiết xử lý yêu cầu hỗ trợ và trao đổi nội bộ](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/ticket_detail_view_1792667210338.png)

---

### Bước 7: Kiểm Toán An Ninh & Soi Payload Dữ Liệu (`/admin/audit-logs`)

* **URL:** `http://localhost:5173/admin/audit-logs`
* **Thao tác:**
  1. Chỉ vào thanh trạng thái chuỗi kiểm toán **SHA-256 Merkle chain integrity** chứng minh log không thể bị giả mạo.
  2. Bấm vào nút **Inspect Record** tại một bản ghi để hiển thị JSON Payload gốc của sự kiện.

![Bảng nhật ký kiểm toán an ninh Audit Logs](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/audit_logs_dashboard_1792667226002.png)

![Modal soi chi tiết Payload JSON của sự kiện kiểm toán](/C:/Users/truon/.gemini/antigravity-ide/brain/30a5bc57-f290-419a-920e-b3ecc17393d5/audit_payload_inspector_1792667244190.png)

---

## 💡 Mẹo Thuyết Trình Thành Công

1. **Thao tác dứt khoát:** Nhấp mở đúng các modal tiêu biểu (Live Bid Stream ở Auctions, Arbitrate ở Disputes, Permission Matrix ở Roles, Inspect ở Audit Logs).
2. **Nhấn mạnh con số:** Nêu các con số ấn tượng như *142,850 users*, *94% KYC*, *$24,850 Escrow locked*, *chuỗi băm SHA-256 bảo mật*.
3. **Phím tắt nhanh:** Nhấn `Ctrl + K` khi muốn tìm kiếm nhanh bất kỳ đối tượng nào.

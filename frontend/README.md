# NEXUS Frontend (E-Commerce & Auction Platform)

Ứng dụng Frontend cho hệ thống thương mại điện tử và đấu giá trực tuyến NEXUS.

---

## 1. Công nghệ sử dụng (Tech Stack)

- **Framework**: React 19 (React 19.3.0)
- **Bundler & Dev Server**: Vite 8
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`)
- **Typography & Assets**: Font `Inter`, SVG Icon system tích hợp sẵn

---

## 2. Cấu trúc thư mục (`src/`)

```text
src/
├── api/                   # Module gọi API tập trung (Tuyệt đối không gọi fetch trực tiếp trong UI)
│   ├── client.js          # HTTP client chung (Base URL, gắn JWT Token, chuẩn hóa lỗi)
│   ├── auth.js            # API cho user-service (login, register, logout, me...)
│   └── ... (thêm các file catalog.js, auction.js theo microservice)
├── components/            # Các component tái sử dụng (PascalCase)
│   ├── auth/              # Component riêng cho luồng authentication
│   │   ├── AuthShowcase.jsx
│   │   ├── LoginForm.jsx
│   │   └── SocialLoginButtons.jsx
│   ├── common/            # Component dùng chung toàn ứng dụng (Icon, TextField...)
│   └── layout/            # Component khung sườn giao diện (AuthHeader, AuthFooter...)
├── pages/                 # Component cấp màn hình (Page components)
│   └── LoginPage.jsx
├── App.jsx                # Root component (Quản lý routing / render trang)
├── index.css              # Entry stylesheet, nạp Tailwind v4 và config @theme (màu, font)
└── main.jsx               # Entry point của React DOM
```

---

## 3. Quy chuẩn giao tiếp API (Frontend ↔ Backend)

Tuân thủ theo tài liệu chung **`.agents/CODING_RULES.md`**:

### A. Chuẩn URL
- Tất cả request gọi backend đều có prefix `/api/v1/...`
- Gọi thông qua các module trong `src/api/` (ví dụ: `auth.js`).

### B. Chuẩn dữ liệu Response
Backend trả về format thống nhất:
- Thành công: `{ "success": true, "data": ..., "message": ... }`
  - `client.js` sẽ tự động unwrap và trả về `data` trực tiếp cho caller.
- Thất bại: `{ "success": false, "error": { "code": "...", "message": "..." } }`
  - `client.js` sẽ reject một object lỗi: `{ status, code, message }`.

### C. Xác thực (Authentication)
- Sử dụng **Cookie** để lưu trữ JWT (khuyến nghị **HttpOnly cookie** từ backend để ngăn chặn triệt để tấn công XSS, hoặc cookie thông thường).
- `client.js` được cấu hình `credentials: 'include'` để trình duyệt tự động gửi và nhận cookie an toàn trong tất cả các request.
- Tuyệt đối **không lưu JWT ở `sessionStorage` hay `localStorage`** trên web production vì nguy cơ rò rỉ bảo mật khi có lỗ hổng script.

---

## 4. Hướng dẫn phát triển (Development)

### Cài đặt dependencies:
```bash
npm install
```

### Chạy dev server:
```bash
npm run dev
```

### Build kiểm tra:
```bash
npm run build
```

### Kiểm tra code (Linting):
```bash
npm run lint
```

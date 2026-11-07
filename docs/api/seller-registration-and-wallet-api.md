# 📋 TÀI LIỆU API: ĐĂNG KÝ GIAN HÀNG, DUYỆT SELLER & HỆ THỐNG VÍ KÉP (VNPay)

> **Dành cho:** Frontend Team (Client Web, Seller Console, Admin Dashboard)  
> **Dịch vụ Backend:** `user-service` (Port: `8081`) & `notification-service` (Port: `8085`)  
> **Base URL:** `http://localhost:8081`  
> **Định dạng chuẩn:** Tất cả API trả về cấu trúc bọc `ApiResponse<T>` với format JSON chuẩn bên dưới.

---

## 📌 1. Cấu trúc Response chuẩn (ApiResponse Envelope)

Tất cả các response trả về từ backend đều tuân theo format:

```json
{
  "success": true,
  "message": "Thông điệp phản hồi (hoặc null)",
  "data": { ... },
  "timestamp": "2026-11-05T10:00:00Z",
  "traceId": "c4b91234-5678-90ab-cdef"
}
```

Khi có lỗi nghiệp vụ (HTTP 4xx / 5xx):
```json
{
  "success": false,
  "message": "Nội dung lỗi chi tiết",
  "errorCode": "USR_STORE_ALREADY_EXISTS",
  "data": null,
  "timestamp": "2026-11-05T10:00:00Z",
  "traceId": "c4b91234-5678-90ab-cdef"
}
```

---

## 📌 2. Thông tin Thẻ Test VNPay Sandbox

Dùng để test giao diện thanh toán Nạp tiền Ví:

| Ngân hàng test | Số thẻ test | Tên chủ thẻ | Ngày phát hành | Mã OTP xác thực |
| :--- | :--- | :--- | :--- | :--- |
| **NCB** | `9704198526191432198` | `NGUYEN VAN A` | `07/15` | `123456` |

---

## 📌 3. Phân nhóm API

- [A. Store & Seller Registration APIs (Buyer Onboarding)](#a-store--seller-registration-apis-buyer-onboarding)
- [B. Admin Review Seller Registrations APIs (Back-office)](#b-admin-review-seller-registrations-apis-back-office)
- [C. Dual-Wallet Management & VNPay Top-up APIs](#c-dual-wallet-management--vnpay-top-up-apis)
- [D. Seller Store Wallet APIs (Seller Dashboard)](#d-seller-store-wallet-apis-seller-dashboard)
- [E. Admin Payout Review APIs (Quản trị rút tiền)](#e-admin-payout-review-apis-quản-trị-rút-tiền)
- [F. WebSocket Realtime Notifications](#f-websocket-realtime-notifications)

---

## A. Store & Seller Registration APIs (Buyer Onboarding)

### 1. Kiểm tra tính khả dụng của Store Slug
Kiểm tra xem URL gian hàng (slug) người dùng vừa nhập có bị trùng lặp không (Check on typing / on blur).

- **Method:** `GET`
- **Endpoint:** `/api/v1/seller-registrations/check-slug`
- **Auth:** Public (Không yêu cầu Token)
- **Query Params:**
  - `slug` (string, required): ví dụ `tech-gear-store`

#### Response `200 OK`:
```json
{
  "success": true,
  "data": {
    "slug": "tech-gear-store",
    "available": true
  },
  "timestamp": "2026-11-05T10:00:00Z",
  "traceId": "c4b91234-5678-90ab-cdef"
}
```

---

### 2. Nộp hồ sơ đăng ký mở Gian hàng (KYC + CCCD + MST)
Người dùng role `BUYER` điền form đăng ký để mở Store.

- **Method:** `POST`
- **Endpoint:** `/api/v1/seller-registrations`
- **Auth:** `Bearer <accessToken>` (Role: BUYER)
- **Headers:** `Content-Type: application/json`

#### Request Body:
```json
{
  "storeName": "Nexus Tech Store",
  "storeSlug": "nexus-tech-store",
  "storeBio": "Chuyên bán đồ công nghệ, máy ảnh và thiết bị điện tử chính hãng.",
  "storeLogoUrl": "https://cdn.nexus.com/logos/nexus-tech.png",
  "storeBannerUrl": "https://cdn.nexus.com/banners/nexus-tech-banner.jpg",
  "contactEmail": "contact@nexustech.vn",
  "contactPhone": "0909123456",
  "pickupAddress": "Số 123 Đường Nguyễn Trãi",
  "pickupCity": "Thành phố Hà Nội",
  "pickupDistrict": "Quận Thanh Xuân",
  "pickupWard": "Phường Khương Trung",
  "identityFullName": "NGUYỄN VĂN A",
  "identityNumber": "001200000001",
  "identityIssueDate": "2021-05-15",
  "identityIssuePlace": "Cục Cảnh sát QLHC về TTXH",
  "cccdFrontUrl": "https://cdn.nexus.com/kyc/cccd-front.jpg",
  "cccdBackUrl": "https://cdn.nexus.com/kyc/cccd-back.jpg",
  "portraitUrl": "https://cdn.nexus.com/kyc/selfie-portrait.jpg",
  "businessType": "INDIVIDUAL",
  "taxCode": "0101248141",
  "taxRegisteredName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ NEXUS",
  "taxRegisteredAddress": "Số 123 Nguyễn Trãi, Thanh Xuân, Hà Nội",
  "businessLicenseUrl": "https://cdn.nexus.com/kyc/gpdkkd.pdf",
  "bankCode": "VCB",
  "bankAccountNumber": "10123456789",
  "bankAccountHolder": "NGUYEN VAN A",
  "termsAccepted": true
}
```

#### Response `201 Created`:
```json
{
  "success": true,
  "message": "Seller registration submitted successfully. Please wait for admin approval.",
  "data": {
    "id": "7de54231-15cf-4b4b-ac56-58b9aa4eb919",
    "userId": "14e9859b-6e32-47e2-b8a9-eeca2912ce06",
    "storeName": "Nexus Tech Store",
    "storeSlug": "nexus-tech-store",
    "storeBio": "Chuyên bán đồ công nghệ, máy ảnh và thiết bị điện tử chính hãng.",
    "status": "PENDING_APPROVAL",
    "businessType": "INDIVIDUAL",
    "taxCode": "0101248141",
    "taxRegisteredName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ NEXUS",
    "vietqrTaxMatched": true,
    "vietqrLookupStatus": "MATCHED",
    "vietqrBusinessName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ NEXUS",
    "vietqrBusinessAddress": "Số 123 Nguyễn Trãi, Thanh Xuân, Hà Nội",
    "bankCode": "VCB",
    "bankAccountNumber": "10123456789",
    "bankAccountHolder": "NGUYEN VAN A",
    "rejectionReason": null,
    "createdAt": "2026-11-05T10:00:00Z"
  }
}
```

#### Các mã lỗi thường gặp (HTTP 409):
- `USR_STORE_ALREADY_EXISTS`: Người dùng này đã có gian hàng đang hoạt động.
- `USR_SELLER_REGISTRATION_ALREADY_PENDING`: Đang có một đơn đăng ký trước đó chưa duyệt.
- `USR_STORE_SLUG_ALREADY_EXISTS`: URL slug gian hàng đã có người khác đăng ký.

---

### 3. Xem trạng thái hồ sơ của người dùng hiện tại
Dùng để Frontend kiểm tra trạng thái khi user truy cập trang "Đăng ký bán hàng" (để hiển thị form nộp mới, màn hình "Chờ duyệt", hoặc màn hình "Bị từ chối").

- **Method:** `GET`
- **Endpoint:** `/api/v1/seller-registrations/me`
- **Auth:** `Bearer <accessToken>`

#### Response `200 OK`:
*(Nếu chưa nộp đơn bao giờ: `data` là `null`)*
```json
{
  "success": true,
  "data": {
    "id": "7de54231-15cf-4b4b-ac56-58b9aa4eb919",
    "storeName": "Nexus Tech Store",
    "storeSlug": "nexus-tech-store",
    "status": "REJECTED",
    "rejectionReason": "Ảnh chụp mặt sau CCCD bị bóng loá góc số, vui lòng chụp lại rõ nét.",
    "adminNote": "Vui lòng chụp lại ảnh CCCD",
    "reviewedAt": "2026-11-05T10:30:00Z",
    "createdAt": "2026-11-05T10:00:00Z"
  }
}
```

---

### 4. Chỉnh sửa và nộp lại hồ sơ khi bị Từ chối (Resubmit)
Khi `status` = `REJECTED`, user sửa thông tin và bấm "Gửi lại xét duyệt".

- **Method:** `PUT`
- **Endpoint:** `/api/v1/seller-registrations/{id}`
- **Auth:** `Bearer <accessToken>`
- **Request Body:** Cấu trúc tương tự như API nộp mới (gửi các trường đã cập nhật).

#### Response `200 OK`:
Trạng thái chuyển về `PENDING_APPROVAL`, `rejectionReason` được reset về `null`.

---

## B. Admin Review Seller Registrations APIs (Back-office)

### 1. Danh sách hồ sơ đăng ký mở Store
- **Method:** `GET`
- **Endpoint:** `/api/v1/admin/seller-registrations`
- **Auth:** `Bearer <accessToken>` (Role: ADMIN)
- **Query Params:**
  - `status` (string, optional): `PENDING_APPROVAL`, `APPROVED`, `REJECTED`
  - `query` (string, optional): Tìm kiếm theo tên store, slug, MST, CCCD, tên người bán
  - `page` (int, default: 0)
  - `size` (int, default: 20)

#### Response `200 OK`:
```json
{
  "success": true,
  "data": {
    "content": [
      {
        "id": "7de54231-15cf-4b4b-ac56-58b9aa4eb919",
        "userId": "14e9859b-6e32-47e2-b8a9-eeca2912ce06",
        "storeName": "Nexus Tech Store",
        "storeSlug": "nexus-tech-store",
        "identityFullName": "NGUYỄN VĂN A",
        "identityNumber": "001200000001",
        "taxCode": "0101248141",
        "vietqrTaxMatched": true,
        "vietqrLookupStatus": "MATCHED",
        "vietqrBusinessName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ NEXUS",
        "status": "PENDING_APPROVAL",
        "createdAt": "2026-11-05T10:00:00Z"
      }
    ],
    "totalElements": 1,
    "totalPages": 1,
    "size": 20,
    "number": 0
  }
}
```

---

### 2. Tra cứu trực tiếp Mã Số Thuế VietQR
Admin bấm nút "Kiểm tra MST" trên bảng duyệt hồ sơ để lấy thông tin doanh nghiệp theo thời gian thực từ VietQR.

- **Method:** `GET`
- **Endpoint:** `/api/v1/admin/seller-registrations/verify-tax/{taxCode}`
- **Auth:** `Bearer <accessToken>` (Role: ADMIN)

#### Response `200 OK`:
```json
{
  "success": true,
  "data": {
    "taxCode": "0101248141",
    "businessName": "CÔNG TY CỔ PHẦN CÔNG NGHỆ NEXUS",
    "internationalName": "NEXUS TECHNOLOGY JOINT STOCK COMPANY",
    "address": "Tầng 5, Tòa nhà FPT, Phố Duy Tân, Phường Dịch Vọng Hậu, Quận Cầu Giấy, Hà Nội",
    "isValid": true,
    "statusMessage": "Tax code verified successfully"
  }
}
```

---

### 3. Phê duyệt hoặc Từ chối hồ sơ đăng ký Store
- **Method:** `POST`
- **Endpoint:** `/api/v1/admin/seller-registrations/{id}/review`
- **Auth:** `Bearer <accessToken>` (Role: ADMIN)

#### Request Body - Trường hợp Phê duyệt (APPROVED):
```json
{
  "action": "APPROVED",
  "adminNote": "Hồ sơ CCCD và MST hợp lệ, đã đối soát."
}
```
*Lưu ý: Khi bấm `APPROVED`, hệ thống tự động: Nâng quyền user thành `SELLER`, tạo Store `ACTIVE`, và cấp Ví Người bán (`SELLER`).*

#### Request Body - Trường hợp Từ chối (REJECTED):
```json
{
  "action": "REJECTED",
  "rejectionReason": "Ảnh chụp CCCD bị mờ số và góc cạnh không rõ ràng.",
  "adminNote": "Yêu cầu cung cấp CCCD bản chụp sắc nét."
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Store approved successfully. User role upgraded to SELLER and SELLER wallet created.",
  "data": {
    "id": "7de54231-15cf-4b4b-ac56-58b9aa4eb919",
    "status": "APPROVED",
    "reviewedAt": "2026-11-05T10:45:00Z"
  }
}
```

---

## C. Dual-Wallet Management & VNPay Top-up APIs

### 1. Lấy danh sách Ví của tôi (Buyer & Seller)
- **Method:** `GET`
- **Endpoint:** `/api/v1/wallets/me`
- **Auth:** `Bearer <accessToken>`

#### Response `200 OK`:
```json
{
  "success": true,
  "data": [
    {
      "id": "e1f11111-2222-3333-4444-555555555555",
      "userId": "14e9859b-6e32-47e2-b8a9-eeca2912ce06",
      "storeId": null,
      "type": "BUYER",
      "currency": "VND",
      "balance": 250000.00,
      "holdBalance": 0.00,
      "availableBalance": 250000.00,
      "status": "ACTIVE",
      "createdAt": "2026-11-05T09:00:00Z"
    },
    {
      "id": "e2f22222-3333-4444-5555-666666666666",
      "userId": "14e9859b-6e32-47e2-b8a9-eeca2912ce06",
      "storeId": "a9b8c7d6-e5f4-4321-abcd-ef0123456789",
      "type": "SELLER",
      "currency": "VND",
      "balance": 18500000.00,
      "holdBalance": 1000000.00,
      "availableBalance": 17500000.00,
      "status": "ACTIVE",
      "createdAt": "2026-11-05T10:45:00Z"
    }
  ]
}
```

---

### 2. Xem chi tiết một ví cụ thể
- **Method:** `GET`
- **Endpoint:** `/api/v1/wallets/me/{type}` (`type`: `BUYER` hoặc `SELLER`)
- **Auth:** `Bearer <accessToken>`

#### Response `200 OK`:
```json
{
  "success": true,
  "data": {
    "id": "e1f11111-2222-3333-4444-555555555555",
    "type": "BUYER",
    "currency": "VND",
    "balance": 250000.00,
    "holdBalance": 0.00,
    "availableBalance": 250000.00,
    "status": "ACTIVE"
  }
}
```

---

### 3. Lịch sử giao dịch biến động số dư Ví
- **Method:** `GET`
- **Endpoint:** `/api/v1/wallets/me/{type}/transactions`
- **Auth:** `Bearer <accessToken>`
- **Query Params:**
  - `page` (default: 0)
  - `size` (default: 20)

#### Response `200 OK`:
```json
{
  "success": true,
  "data": {
    "content": [
      {
        "id": "f1a2b3c4-d5e6-7890-abcd-ef1234567890",
        "walletId": "e1f11111-2222-3333-4444-555555555555",
        "referenceId": "TOPUP_1793872016151_204e2b98",
        "referenceType": "TOP_UP",
        "amount": 200000.00,
        "balanceBefore": 50000.00,
        "balanceAfter": 250000.00,
        "direction": "CREDIT",
        "status": "COMPLETED",
        "description": "Nạp tiền ví thành công qua VNPay (Mã GD: 14000123, Ngân hàng: NCB)",
        "createdAt": "2026-11-05T10:15:00Z"
      }
    ],
    "totalElements": 1,
    "totalPages": 1
  }
}
```

---

### 4. Khởi tạo phiên Nạp tiền vào Ví qua VNPay
- **Method:** `POST`
- **Endpoint:** `/api/v1/wallets/top-up`
- **Auth:** `Bearer <accessToken>`
- **Headers:** `Content-Type: application/json`

#### Request Body:
```json
{
  "amount": 100000.00,
  "walletType": "BUYER",
  "bankCode": "NCB"
}
```
*(Ghi chú: `bankCode` là tùy chọn, nếu không gửi VNPay sẽ cho user chọn trên giao diện cổng thanh toán).*

#### Response `201 Created`:
```json
{
  "success": true,
  "message": "VNPay top-up session initiated successfully",
  "data": {
    "paymentUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_Amount=10000000&vnp_Command=pay&vnp_CreateDate=20261105101500&...",
    "txnRef": "TOPUP_1793872016151_204e2b98",
    "amount": 100000.00,
    "walletType": "BUYER"
  }
}
```
*Frontend chuyển hướng trình duyệt của người dùng tới `paymentUrl` để thanh toán.*

---

### 5. Xác thực kết quả nạp tiền từ Frontend (Verify Return Params)
Sau khi user thanh toán xong trên VNPay và được redirect về trang Frontend (`/wallet/top-up-result`), Frontend lấy các query params và gửi vào API này để xác nhận và lấy số dư mới nhất.

- **Method:** `POST`
- **Endpoint:** `/api/v1/wallets/top-up/vnpay-verify`
- **Headers:** `Content-Type: application/json`

#### Request Body:
Gửi toàn bộ object query params mà VNPay redirect về:
```json
{
  "vnp_Amount": "10000000",
  "vnp_BankCode": "NCB",
  "vnp_BankTranNo": "VNP14000123",
  "vnp_CardType": "ATM",
  "vnp_OrderInfo": "Nap tien vi BUYER Nexus",
  "vnp_PayDate": "20261105101625",
  "vnp_ResponseCode": "00",
  "vnp_TmnCode": "BJH2AY8O",
  "vnp_TransactionNo": "14000123",
  "vnp_TransactionStatus": "00",
  "vnp_TxnRef": "TOPUP_1793872016151_204e2b98",
  "vnp_SecureHash": "b6958ece755c89d5860b7c837b716584..."
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Wallet top-up verified and credited successfully",
  "data": {
    "id": "e1f11111-2222-3333-4444-555555555555",
    "type": "BUYER",
    "currency": "VND",
    "balance": 350000.00,
    "holdBalance": 0.00,
    "availableBalance": 350000.00,
    "status": "ACTIVE"
  }
}
```

---

### 6. Yêu cầu Rút tiền từ Ví về Tài khoản Ngân hàng (Payout)
- **Method:** `POST`
- **Endpoint:** `/api/v1/wallets/withdraw`
- **Auth:** `Bearer <accessToken>`

#### Request Body:
```json
{
  "walletType": "BUYER",
  "amount": 100000.00,
  "bankCode": "VCB",
  "bankAccountNumber": "10123456789",
  "bankAccountHolder": "NGUYEN VAN A"
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Withdrawal request submitted successfully and is awaiting review",
  "data": {
    "id": "88a64b5f-68d6-4f5c-a2ae-a9d74fe0c5c3",
    "walletId": "e1f11111-2222-3333-4444-555555555555",
    "userId": "14e9859b-6e32-47e2-b8a9-eeca2912ce06",
    "walletType": "BUYER",
    "amount": 100000.00,
    "fee": 0.00,
    "netAmount": 100000.00,
    "bankCode": "VCB",
    "bankAccountNumber": "10123456789",
    "bankAccountHolder": "NGUYEN VAN A",
    "status": "PENDING",
    "createdAt": "2026-11-05T10:30:00Z"
  }
}
```

---

## D. Seller Store Wallet APIs (Seller Dashboard)

Dành riêng cho giao diện Seller Console quản lý ví doanh thu:

| Chức năng | Method | Endpoint | Yêu cầu quyền |
| :--- | :--- | :--- | :--- |
| **Xem ví người bán** | `GET` | `/api/v1/seller/wallet` | Role: `SELLER` |
| **Lịch sử biến động** | `GET` | `/api/v1/seller/wallet/transactions?page=0&size=20` | Role: `SELLER` |
| **Rút tiền doanh thu** | `POST` | `/api/v1/seller/wallet/withdraw` | Role: `SELLER` |

*Body rút tiền doanh thu (không cần truyền `walletType` vì tự động ép sang SELLER):*
```json
{
  "amount": 5000000.00,
  "bankCode": "MB",
  "bankAccountNumber": "9876543210",
  "bankAccountHolder": "NGUYEN VAN A"
}
```

---

## E. Admin Payout Review APIs (Quản trị rút tiền)

### 1. Danh sách yêu cầu rút tiền
- **Method:** `GET`
- **Endpoint:** `/api/v1/admin/payouts`
- **Auth:** `Bearer <accessToken>` (Role: ADMIN)
- **Query Params:** `status` (`PENDING`, `COMPLETED`, `REJECTED`), `page`, `size`

---

### 2. Xử lý yêu cầu rút tiền (Approve/Reject)
- **Method:** `POST`
- **Endpoint:** `/api/v1/admin/payouts/{id}/review`
- **Auth:** `Bearer <accessToken>` (Role: ADMIN)

#### Request Body - Duyệt hoàn thành chuyển khoản:
```json
{
  "action": "COMPLETED",
  "providerPayoutRef": "BANK_FT261105001234",
  "note": "Đã chuyển khoản thành công qua Internet Banking Vietcombank."
}
```

#### Request Body - Từ chối yêu cầu rút tiền:
```json
{
  "action": "REJECTED",
  "rejectionReason": "Số tài khoản ngân hàng và tên chủ tài khoản không khớp.",
  "note": "Kiểm tra lại tài khoản MB."
}
```

---

## F. WebSocket Realtime Notifications

- **Broker Connection:** `ws://localhost:8085/ws` (hoặc `http://localhost:8085/ws` qua SockJS)
- **Subscribes:**
  1. **Admin Broadcast Topic:** `/topic/admin/notifications`
     - Nhận thông báo khi có Buyer nộp đơn đăng ký mới:
       ```json
       {
         "type": "STORE_REGISTRATION_SUBMITTED",
         "title": "Đơn đăng ký Store mới đang chờ duyệt",
         "content": "Người dùng (seller@nexus.com) vừa gửi đơn mở gian hàng 'Nexus Tech Store'.",
         "registrationId": "7de54231-15cf-4b4b-ac56-58b9aa4eb919",
         "createdAt": "2026-11-05T10:00:00Z"
       }
       ```
  2. **User Private Queue:** `/user/queue/notifications`
     - Nhận kết quả duyệt Store:
       - `STORE_APPROVED`: Gian hàng đã được duyệt, chúc mừng và mời vào Seller Console.
       - `STORE_REJECTED`: Bị từ chối kèm lý do cụ thể.
     - Nhận kết quả nạp tiền ví:
       - `WALLET_TOPUP`: Thông báo nạp tiền ví thành công qua VNPay.


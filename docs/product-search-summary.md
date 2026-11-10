# Báo Cáo Tóm Tắt: Chức Năng Search Product & Làm Rõ Với Front-End

Tài liệu này tổng hợp toàn bộ năng lực tìm kiếm của API `GET /api/v1/search` trong `catalog-service`, cấu trúc dữ liệu trả về, và giải mã các thắc mắc của Front-End liên quan đến "detail product".

---

## 1. Tổng Quan Kiến Trúc Tìm Kiếm

```mermaid
flowchart LR
    FE[Front-End\nProductListPage] -->|GET /api/v1/search| SC[SearchController]
    SC --> SS[SearchServiceImpl]
    SS --> PR[ProductSearchCustomRepositoryImpl]
    PR -->|Native SQL + CTE + pg_trgm| DB[(PostgreSQL\ncatalog_svc)]
```

- **Backend Controller**: [`SearchController.java`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/services/catalog-service/src/main/java/com/nexus/catalog/interfaces/rest/SearchController.java)
- **Service Implementation**: [`SearchServiceImpl.java`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/services/catalog-service/src/main/java/com/nexus/catalog/application/service/SearchServiceImpl.java)
- **Custom SQL Repository**: [`ProductSearchCustomRepositoryImpl.java`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/services/catalog-service/src/main/java/com/nexus/catalog/infrastructure/persistence/ProductSearchCustomRepositoryImpl.java)
- **Front-End API Caller**: [`frontend/src/api/catalog.js`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/frontend/src/api/catalog.js#L1771-L1856) (hàm `searchProducts`)

---

## 2. Các Năng Lực Tìm Kiếm & Bộ Lọc Hiện Tại

API nhận `SearchProductQuery` với các tham số sau:

| Tham số | Kiểu dữ liệu | Mặc định | Mô tả & Quy tắc xử lý |
| :--- | :--- | :--- | :--- |
| `q` | `String` | `null` | Từ khóa tìm kiếm tự do (xem chi tiết cơ chế matching bên dưới) |
| `categoryId` | `UUID` | `null` | Lọc theo danh mục GLOBAL (hỗ trợ đệ quy danh mục con) |
| `minPrice` | `BigDecimal` | `null` | Giá sàn hiển thị (VND), `minPrice >= 0` |
| `maxPrice` | `BigDecimal` | `null` | Giá trần hiển thị (VND), `maxPrice >= minPrice` |
| `condition` | `Enum` | `null` | Tình trạng: `NEW`, `LIKE_NEW`, `USED` |
| `isAuction` | `Boolean` | `null` | `true`: Chỉ đấu giá; `false`: Chỉ mua ngay; `null`: Cả hai |
| `sort` | `String` | `newest` | `relevance`, `newest`, `popular`, `price_asc`, `price_desc` |
| `page` | `Integer` | `1` | Số trang (1-based, `>= 1`) |
| `limit` | `Integer` | `20` | Số lượng sản phẩm mỗi trang (1 đến 100) |

### 2.1. Cơ chế khớp từ khóa (`q`)
Từ khóa `q` quét qua **3 trường dữ liệu** với nhiều kỹ thuật tối ưu hóa tiếng Việt và lỗi chính tả:

1. **Tên sản phẩm (`products.name`)**:
   - **Bỏ dấu tiếng Việt**: Dùng `catalog_svc.f_unaccent(p.name)` để người dùng gõ có dấu hay không dấu đều khớp.
   - **Xóa ký tự ngăn cách**: Loại bỏ `[-_./ ]` để nối chuỗi (ví dụ: gõ `seiko-5` vẫn tìm ra `seiko 5`, gõ `vin tage` vẫn tìm ra `vintage`).
   - **Full-Text Search**: Sử dụng PostgreSQL `to_tsvector('simple', ...)` và `plainto_tsquery('simple', ...)`.
   - **Fuzzy Search (pg_trgm)**: Cho phép sai số ký tự / lỗi gõ máy với `word_similarity >= 0.35` hoặc `similarity >= 0.25`.
2. **Mô tả sản phẩm (`products.description`)**:
   - Tìm không dấu, loại bỏ ký tự ngăn cách và full-text search tương tự tên sản phẩm.
3. **Mã SKU của biến thể (`product_variants.sku`)**:
   - Khớp trực tiếp mã SKU trên các biến thể còn hoạt động (`deleted_at IS NULL`).

### 2.2. Cơ chế lọc theo danh mục (`categoryId`)
- Chỉ lọc trên các danh mục **GLOBAL** hợp lệ (không phải danh mục riêng của seller).
- **Lineage CTE Đệ quy**: Tự động tìm kiếm cả danh mục cha được chọn và **toàn bộ danh mục con cháu** (descendants) tới độ sâu `maxDepth = 5`.

### 2.3. Quy tắc kiểm duyệt hiển thị (Visibility & Security Gating)
Sản phẩm chỉ xuất hiện trong kết quả tìm kiếm khi thỏa mãn:
- Người bán (`store`) đang ở trạng thái ACTIVE và đã được duyệt.
- Danh mục sản phẩm đang ở trạng thái ACTIVE, không bị xóa mềm.
- Trạng thái sản phẩm là `ACTIVE` (không bị admin/seller xóa mềm hoặc veto ẩn).

---

## 3. Dữ Liệu Trả Về (Search Output vs. Product Detail)

Search API trả về `ProductListEnvelope` bao gồm danh sách thẻ sản phẩm ([`ProductCardResponse`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/services/catalog-service/src/main/java/com/nexus/catalog/application/dto/response/ProductCardResponse.java)):

```json
{
  "success": true,
  "message": "Request processed successfully",
  "data": {
    "items": [
      {
        "id": "uuid",
        "name": "Tên sản phẩm",
        "description": "Mô tả vắn tắt",
        "displayPrice": 1500000,
        "currency": "VND",
        "condition": "NEW",
        "status": "ACTIVE",
        "isAuctionEnabled": false,
        "thumbnail": "https://...",
        "category": { "id": "uuid", "name": "Đồng hồ cơ" },
        "sellerId": "uuid",
        "variantCount": 2,
        "defaultVariantId": "uuid"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "totalPages": 3
    }
  }
}
```

> [!IMPORTANT]
> **Điểm khác biệt quan trọng**: Search API **chỉ trả về thông tin thẻ vắn tắt** để dựng trang danh sách (Grid/List Card). API này **không** trả về:
> - Danh sách ảnh chi tiết (Gallery Images).
> - Chi tiết cấu hình các biến thể (`variant_types`, options, tồn kho từng variant).
> - Thông số kỹ thuật chi tiết (`specs` / `attributes`).
> - Thông tin chi tiết cửa hàng người bán.

---

## 4. Giải Đáp Thắc Mắc Của Front-End ("Tìm kiếm detail product")

Dưới đây là 4 tình huống thực tế khiến bạn Front-End đặt câu hỏi này:

| Tình huống | Thắc mắc thực tế của FE | Câu trả lời & Giải pháp |
| :--- | :--- | :--- |
| **Kịch bản 1: Nhầm lẫn API** | FE định dùng API Search để lấy dữ liệu trang Chi tiết sản phẩm | **Không dùng Search**. Trang chi tiết phải gọi `GET /api/v1/products/{id}` ([`PublicProductDetailResponse`](file:///c:/Users/GIGABYTE/Documents/SEMESTER6/OJT/nexus-ecommerce-auction/services/catalog-service/src/main/java/com/nexus/catalog/application/dto/response/PublicProductDetailResponse.java)). Search chỉ trả về Card vắn tắt. |
| **Kịch bản 2: Tìm theo thông số kỹ thuật (Specs)** | FE muốn người dùng tìm được sản phẩm theo RAM, Màu sắc, Kích cỡ, Chất liệu... | **Hiện tại chưa hỗ trợ**. Search chỉ tìm trong `name`, `description` và `sku`. Chưa hỗ trợ lọc theo bảng `category_attributes` hay `variant_attribute_values`. |
| **Kịch bản 3: Sản phẩm liên quan ở trang Detail** | FE muốn hiển thị mục "Sản phẩm liên quan" hoặc "Cùng danh mục" ở trang Product Detail | **Dùng được Search API**. FE gọi `GET /api/v1/search?categoryId={product.category.id}&limit=6` để lấy các sản phẩm tương tự cùng ngành hàng. |
| **Kịch bản 4: Bug đếm sản phẩm ở ProductStoreBanner** | Component `ProductStoreBanner.jsx` (trên trang Detail) đang gọi `searchProducts({ sellerId, limit: 1 })` | **Search API không có tham số `sellerId`**. Gọi search kèm `sellerId` sẽ bị bỏ qua và trả về toàn bộ sản phẩm sàn. Muốn đếm sản phẩm của shop phải gọi `GET /api/v1/products?sellerId={id}`. |

---

## 5. Mẫu Phản Hồi Gửi Lại Cho Front-End

Bạn có thể copy đoạn này gửi trực tiếp cho bạn FE:

> *"Về chức năng Search Product (`GET /api/v1/search`):*
> 1. *Search hiện tại phục vụ tìm kiếm & lọc danh sách sản phẩm (trang Catalog/ProductListPage):*
>    - *Từ khóa `q`: Tìm trên Tên sản phẩm (hỗ trợ không dấu, xóa ký tự ngăn cách, fuzzy typo), Mô tả, và SKU biến thể.*
>    - *Bộ lọc: `categoryId` (tự đệ quy lấy cả danh mục con), `minPrice`/`maxPrice`, `condition` (mới/cũ), `isAuction` (đấu giá/mua ngay).*
>    - *Kết quả trả về: Dạng thẻ Card vắn tắt (không có full specs, gallery hay variants).*
> 2. *Nếu hỏi về 'Detail Product':*
>    - *Lấy chi tiết sản phẩm: Gọi `GET /api/v1/products/{id}`, không dùng search.*
>    - *Tìm theo thông số kỹ thuật chi tiết (attributes/specs): Hiện tại search chưa quét vào bảng thuộc tính chi tiết.*
>    - *Lấy sản phẩm liên quan ở trang Detail: Có thể gọi `GET /api/v1/search?categoryId={id}&limit=6`.*
>    - *Đếm số sản phẩm của người bán trên banner: Không dùng search (vì search không nhận `sellerId`), dùng `GET /api/v1/products?sellerId={id}`."*

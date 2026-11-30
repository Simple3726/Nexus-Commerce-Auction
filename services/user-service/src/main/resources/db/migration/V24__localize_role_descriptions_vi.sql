SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V24__localize_role_descriptions_vi
-- Cập nhật mô tả các vai trò hệ thống từ tiếng Anh sang tiếng Việt
-- để giao diện Admin không cần mapping phía frontend.
-- Nguồn: V3 seed → 3 vai trò cốt lõi ADMIN / BUYER / SELLER
-- Liên kết: SRS 3.1.1.2 (UC-US-10), AdminRoleManagementPage
-- =====================================================================

UPDATE roles
SET
    description = 'Quản trị viên hệ thống với toàn quyền điều hành hạ tầng, kiểm duyệt danh mục và giám sát người dùng.',
    updated_at  = NOW()
WHERE role_code = 'ADMIN'
  AND description = 'System Administrator with full governance access';

UPDATE roles
SET
    description = 'Tài khoản Người mua tiêu chuẩn dùng để duyệt sản phẩm, đặt hàng và tham gia trả giá.',
    updated_at  = NOW()
WHERE role_code = 'BUYER'
  AND description = 'Standard Buyer platform account';

UPDATE roles
SET
    description = 'Tài khoản Người bán với quyền tạo sản phẩm, quản lý kho hàng và tổ chức đấu giá trực tiếp.',
    updated_at  = NOW()
WHERE role_code = 'SELLER'
  AND description = 'Merchant / Seller platform account';

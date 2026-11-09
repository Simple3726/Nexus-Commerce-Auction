/**
 * ĐỊNH NGHĨA PHÂN HỆ QUYỀN HẠN HỆ THỐNG (RBAC)
 * Đồng bộ với mô hình miền user-service & migration cơ sở dữ liệu (V3__user_profile_roles_and_reputation.sql)
 * Các quyền khả dụng:
 *  - USER.LIST, USER.VIEW, USER.UPDATE, USER.DELETE, USER.REPUTATION.ADJUST
 *  - ROLE.LIST, ROLE.CREATE, ROLE.MANAGE
 *  - PRODUCT.CREATE, PRODUCT.VIEW, PRODUCT.UPDATE, PRODUCT.DELETE
 *  - READ_ONLY
 */

export const SYSTEM_PERMISSION_MODULES = [
  {
    id: 'user_management',
    name: 'Quản lý người dùng',
    description: 'Tra cứu danh bạ người dùng, xem hồ sơ chi tiết, cập nhật tài khoản và quản trị điểm uy tín',
    permissions: [
      {
        id: 'USER.LIST',
        code: 'USER.LIST',
        label: 'Danh sách & Tìm kiếm người dùng',
        description: 'Tìm kiếm, lọc và phân trang toàn bộ người dùng theo vai trò người mua, người bán và quản trị viên',
      },
      {
        id: 'USER.VIEW',
        code: 'USER.VIEW',
        label: 'Xem hồ sơ chi tiết người dùng',
        description: 'Kiểm tra thông tin hồ sơ đầy đủ, giấy tờ KYC, số điện thoại và chỉ số hoạt động',
      },
      {
        id: 'USER.UPDATE',
        code: 'USER.UPDATE',
        label: 'Cập nhật thông tin người dùng',
        description: 'Thay đổi trạng thái tài khoản (ACTIVE, SUSPENDED), gán vai trò và cập nhật hồ sơ',
      },
      {
        id: 'USER.DELETE',
        code: 'USER.DELETE',
        label: 'Xóa mềm tài khoản người dùng',
        description: 'Thực hiện xóa mềm các tài khoản không hoạt động hoặc gian lận theo chính sách sàn',
      },
      {
        id: 'USER.REPUTATION.ADJUST',
        code: 'USER.REPUTATION.ADJUST',
        label: 'Điều chỉnh điểm uy tín',
        description: 'Tăng hoặc giảm thủ công điểm tin cậy và chỉ số uy tín của người dùng trên nền tảng',
      },
    ],
  },
  {
    id: 'role_governance',
    name: 'Quản trị vai trò & Phân quyền',
    description: 'Khởi tạo vai trò hệ thống, ma trận quyền hạn và kiểm soát truy cập quản trị',
    permissions: [
      {
        id: 'ROLE.LIST',
        code: 'ROLE.LIST',
        label: 'Danh sách vai trò hệ thống',
        description: 'Truy vấn toàn bộ các vai trò đã đăng ký và kiểm tra tập quyền hạn được cấp',
      },
      {
        id: 'ROLE.CREATE',
        code: 'ROLE.CREATE',
        label: 'Tạo vai trò tùy chỉnh',
        description: 'Đăng ký và gán vai trò chức năng mới với các quyền chi tiết tùy biến',
      },
      {
        id: 'ROLE.MANAGE',
        code: 'ROLE.MANAGE',
        label: 'Quản trị phân quyền hệ thống',
        description: 'Toàn quyền cấu hình, kiểm toán và phân bổ lại quyền kiểm soát truy cập hệ thống',
      },
    ],
  },
  {
    id: 'product_catalog',
    name: 'Danh mục & Vận hành sản phẩm',
    description: 'Đăng tải sản phẩm, kiểm duyệt kho hàng và quản lý trạng thái danh mục',
    permissions: [
      {
        id: 'PRODUCT.CREATE',
        code: 'PRODUCT.CREATE',
        label: 'Tạo tin đăng sản phẩm',
        description: 'Đăng tải sản phẩm mới, lô đấu giá và mục tồn kho trên sàn thương mại',
      },
      {
        id: 'PRODUCT.VIEW',
        code: 'PRODUCT.VIEW',
        label: 'Xem sản phẩm trong danh mục',
        description: 'Kiểm tra thông số kỹ thuật sản phẩm, ánh xạ danh mục và lịch sử giá',
      },
      {
        id: 'PRODUCT.UPDATE',
        code: 'PRODUCT.UPDATE',
        label: 'Cập nhật thông tin sản phẩm',
        description: 'Chỉnh sửa chi tiết sản phẩm, điều chỉnh tồn kho và phê duyệt ánh xạ danh mục',
      },
      {
        id: 'PRODUCT.DELETE',
        code: 'PRODUCT.DELETE',
        label: 'Lưu trữ / Xóa sản phẩm',
        description: 'Lưu trữ hoặc gỡ bỏ sản phẩm hết hạn, vi phạm khỏi sàn và chỉ mục tìm kiếm',
      },
    ],
  },
  {
    id: 'baseline_access',
    name: 'Quyền truy cập nền tảng cơ bản',
    description: 'Quyền mặc định cho các thành viên tiêu chuẩn và tài khoản chỉ đọc',
    permissions: [
      {
        id: 'READ_ONLY',
        code: 'READ_ONLY',
        label: 'Quyền chỉ đọc mặc định',
        description: 'Quyền truy cập cơ bản mặc định được cấp cho tài khoản Người mua và Người bán',
      },
    ],
  },
]


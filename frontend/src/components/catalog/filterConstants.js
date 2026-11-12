export const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

export const TEST_FIXTURE_CATEGORIES = [
  { id: 'all', name: 'Tất cả danh mục' },
  {
    id: 'cat_01',
    name: 'Đồng hồ cao cấp & Chế tác',
    subcategories: [
      { name: 'Tourbillon' },
      { name: 'Chronograph' },
      { name: 'Đồng hồ thanh lịch' },
    ],
  },
  { id: 'cat_03', name: 'Âm thanh chính xác & Phòng thu' },
  { id: 'cat_02', name: 'Bàn phím cơ & Thiết bị ngoại vi' },
  { id: 'cat_04', name: 'Quang học & Máy ảnh' },
  { id: 'cat_05', name: 'Phụ kiện sưu tầm & EDC' },
  {
    id: 'cat_real_estate',
    name: 'Bất động sản & Nhà đất',
    subcategories: [
      { name: 'Căn hộ chung cư' },
      { name: 'Nhà phố & Biệt thự' },
      { name: 'Đất nền & Thương mại' },
    ],
  },
  {
    id: 'cat_jobs',
    name: 'Việc làm & Tuyển dụng',
    subcategories: [
      { name: 'Công nghệ thông tin' },
      { name: 'Kinh doanh & Bất động sản' },
      { name: 'Dịch vụ & Bán lẻ' },
    ],
  },
];


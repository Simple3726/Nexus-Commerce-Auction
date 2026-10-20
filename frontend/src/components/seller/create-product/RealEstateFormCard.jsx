import Icon from '../../common/Icon'

export default function RealEstateFormCard({ formData, onChange }) {
  const property = formData.property_details || {
    property_type: 'Căn hộ chung cư',
    project_name: '',
    address: '',
    area: '',
    bedrooms: '2',
    bathrooms: '2',
    main_direction: 'Đông Nam',
    balcony_direction: 'Đông Bắc',
    legal_status: 'Sổ hồng riêng (Đã có sổ)',
    furniture_status: 'Cao cấp đầy đủ',
    floor: '',
    seller_role: 'Môi giới chuyên nghiệp',
    contact_phone: '0909 888 777',
    contact_name: 'Nguyễn Văn A',
  }

  const updateProp = (field, val) => {
    onChange('property_details', {
      ...property,
      [field]: val,
    })
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#E46E2E] flex items-center justify-center">
            <Icon name="apartment" className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#222222]">
              Thông Tin Bất Động Sản (Chuẩn Nhà Tốt / Chợ Tốt)
            </h2>
            <p className="text-[11px] text-[#777777]">
              Cung cấp các thông số kỹ thuật để người mua dễ dàng tra cứu và định giá
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
          Chuyên mục BĐS
        </span>
      </div>

      {/* Row 1: Loại hình & Dự án */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Loại hình bất động sản <span className="text-red-500">*</span>
          </label>
          <select
            value={property.property_type}
            onChange={(e) => updateProp('property_type', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>Căn hộ chung cư</option>
            <option>Nhà riêng / Nhà phố</option>
            <option>Biệt thự / Villa sân vườn</option>
            <option>Penthouse / Duplex cao cấp</option>
            <option>Đất nền dự án</option>
            <option>Văn phòng / Mặt bằng thương mại</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Tên dự án / Khu đô thị (nếu có)
          </label>
          <input
            type="text"
            value={property.project_name}
            onChange={(e) => updateProp('project_name', e.target.value)}
            placeholder="Ví dụ: Vinhomes Central Park, Masteri Thảo Điền..."
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
          />
        </div>
      </div>

      {/* Row 2: Địa chỉ chi tiết */}
      <div>
        <label className="block text-xs font-semibold text-[#333333] mb-1">
          Địa chỉ tài sản / Bất động sản <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <Icon
            name="location_on"
            className="size-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={property.address}
            onChange={(e) => updateProp('address', e.target.value)}
            placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành..."
            className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
          />
        </div>
      </div>

      {/* Row 3: Diện tích, Phòng ngủ, Phòng WC, Tầng */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Diện tích (m²) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            value={property.area}
            onChange={(e) => updateProp('area', e.target.value)}
            placeholder="120"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none font-semibold"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Số phòng ngủ
          </label>
          <select
            value={property.bedrooms}
            onChange={(e) => updateProp('bedrooms', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>1 Phòng</option>
            <option>2 Phòng</option>
            <option>3 Phòng</option>
            <option>4 Phòng</option>
            <option>5+ Phòng</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Số phòng vệ sinh (WC)
          </label>
          <select
            value={property.bathrooms}
            onChange={(e) => updateProp('bathrooms', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>1 WC</option>
            <option>2 WC</option>
            <option>3 WC</option>
            <option>4+ WC</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Tầng số
          </label>
          <input
            type="text"
            value={property.floor}
            onChange={(e) => updateProp('floor', e.target.value)}
            placeholder="Tầng 15"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
          />
        </div>
      </div>

      {/* Row 4: Hướng cửa & Ban công */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Hướng cửa chính
          </label>
          <select
            value={property.main_direction}
            onChange={(e) => updateProp('main_direction', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>Đông</option>
            <option>Tây</option>
            <option>Nam</option>
            <option>Bắc</option>
            <option>Đông Nam</option>
            <option>Đông Bắc</option>
            <option>Tây Nam</option>
            <option>Tây Bắc</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Hướng ban công / Cửa sổ
          </label>
          <select
            value={property.balcony_direction}
            onChange={(e) => updateProp('balcony_direction', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>Đông Nam</option>
            <option>Đông Bắc</option>
            <option>Nam</option>
            <option>Bắc</option>
            <option>Đông</option>
            <option>Tây</option>
            <option>Tây Nam</option>
            <option>Tây Bắc</option>
          </select>
        </div>
      </div>

      {/* Row 5: Pháp lý & Nội thất */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Tình trạng pháp lý <span className="text-red-500">*</span>
          </label>
          <select
            value={property.legal_status}
            onChange={(e) => updateProp('legal_status', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>Sổ hồng riêng (Đã có sổ)</option>
            <option>Sổ đỏ chính chủ</option>
            <option>Hợp đồng mua bán (HĐMB)</option>
            <option>Đang chờ cấp sổ</option>
            <option>Giấy tờ hợp lệ khác</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Tình trạng nội thất bàn giao
          </label>
          <select
            value={property.furniture_status}
            onChange={(e) => updateProp('furniture_status', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
          >
            <option>Cao cấp đầy đủ (Full nội thất nhập khẩu)</option>
            <option>Đầy đủ nội thất cơ bản</option>
            <option>Nhà trống / Bàn giao thô</option>
            <option>Nội thất theo thỏa thuận</option>
          </select>
        </div>
      </div>

      {/* Row 6: Thông tin liên hệ người đăng */}
      <div className="pt-3 border-t border-[#E5E2DA] space-y-3">
        <div className="text-xs font-bold text-[#222222]">
          Thông tin liên hệ hiển thị cho khách xem nhà:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Bạn là:
            </label>
            <select
              value={property.seller_role}
              onChange={(e) => updateProp('seller_role', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#E46E2E] outline-none"
            >
              <option>Chính chủ đăng bán</option>
              <option>Môi giới chuyên nghiệp</option>
              <option>Đại lý phân phối F1</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Họ tên người liên hệ:
            </label>
            <input
              type="text"
              value={property.contact_name}
              onChange={(e) => updateProp('contact_name', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Số điện thoại hiện trên tin:
            </label>
            <input
              type="tel"
              value={property.contact_phone}
              onChange={(e) => updateProp('contact_phone', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#E46E2E] outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

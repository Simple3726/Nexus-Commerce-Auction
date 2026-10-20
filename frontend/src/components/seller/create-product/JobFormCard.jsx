import Icon from '../../common/Icon'

export default function JobFormCard({ formData, onChange }) {
  const job = formData.job_details || {
    company_name: '',
    salary_range: '15.000.000 đ - 25.000.000 đ/tháng',
    salary_period: 'Theo tháng',
    education_level: 'Đại học trở lên',
    experience_level: '1 - 2 năm kinh nghiệm',
    job_type: 'Toàn thời gian (Full-time)',
    vacancies: '02 người',
    gender_requirement: 'Không yêu cầu',
    age_requirement: '22 - 35 tuổi',
    deadline: '',
    industry: 'Công nghệ thông tin / Phần mềm',
    work_address: '',
    work_time: 'Thứ 2 - Thứ 6 (08:30 - 17:30)',
    contact_name: 'Phòng Nhân Sự',
    contact_phone: '0988 776 655',
    contact_email: 'tuyendung@example.com',
  }

  const updateJob = (field, val) => {
    onChange('job_details', {
      ...job,
      [field]: val,
    })
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
            <Icon name="work" className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#222222]">
              Thông Tin Tuyển Dụng (Chuẩn Việc Làm Tốt / Chợ Tốt)
            </h2>
            <p className="text-[11px] text-[#777777]">
              Cung cấp mức lương, yêu cầu kinh nghiệm và chế độ đãi ngộ để thu hút ứng viên
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
          Chuyên mục Việc làm
        </span>
      </div>

      {/* Row 1: Tên công ty & Ngành nghề */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Tên công ty / Nhà tuyển dụng <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={job.company_name}
            onChange={(e) => updateJob('company_name', e.target.value)}
            placeholder="Ví dụ: CÔNG TY CP TẬP ĐOÀN NEXUS ENTERPRISE"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Ngành nghề tuyển dụng
          </label>
          <select
            value={job.industry}
            onChange={(e) => updateJob('industry', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Công nghệ thông tin / Phần mềm</option>
            <option>Kinh doanh / Bán hàng / Bất động sản</option>
            <option>Marketing / Truyền thông</option>
            <option>Hành chính / Nhân sự / Kế toán</option>
            <option>Dịch vụ khách hàng / Telesale</option>
            <option>Vận tải / Giao nhận / Kho vận</option>
          </select>
        </div>
      </div>

      {/* Row 2: Mức thu nhập & Hình thức trả lương */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Mức lương / Thu nhập dự kiến <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={job.salary_range}
            onChange={(e) => updateJob('salary_range', e.target.value)}
            placeholder="Ví dụ: 15.000.000 đ - 25.000.000 đ/tháng hoặc Thỏa thuận"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none font-semibold text-orange-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Hình thức trả lương
          </label>
          <select
            value={job.salary_period}
            onChange={(e) => updateJob('salary_period', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Theo tháng</option>
            <option>Theo giờ</option>
            <option>Theo tuần</option>
            <option>Theo dự án</option>
            <option>Lương cứng + Hoa hồng</option>
          </select>
        </div>
      </div>

      {/* Row 3: 3 Summary Pills Setup (Học vấn, Kinh nghiệm, Hình thức làm việc) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Trình độ học vấn
          </label>
          <select
            value={job.education_level}
            onChange={(e) => updateJob('education_level', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Không yêu cầu</option>
            <option>Trung học phổ thông (THPT)</option>
            <option>Trung cấp / Cao đẳng</option>
            <option>Đại học trở lên</option>
            <option>Sau đại học / Thạc sĩ</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Yêu cầu kinh nghiệm
          </label>
          <select
            value={job.experience_level}
            onChange={(e) => updateJob('experience_level', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Không yêu cầu kinh nghiệm</option>
            <option>Dưới 1 năm kinh nghiệm</option>
            <option>1 - 2 năm kinh nghiệm</option>
            <option>3 - 5 năm kinh nghiệm</option>
            <option>Trên 5 năm kinh nghiệm</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Hình thức làm việc
          </label>
          <select
            value={job.job_type}
            onChange={(e) => updateJob('job_type', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Toàn thời gian (Full-time)</option>
            <option>Bán thời gian (Part-time)</option>
            <option>Thực tập sinh (Internship)</option>
            <option>Làm việc từ xa (Remote / Hybrid)</option>
          </select>
        </div>
      </div>

      {/* Row 4: Số lượng tuyển, Độ tuổi, Hạn nộp */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Số lượng cần tuyển
          </label>
          <input
            type="text"
            value={job.vacancies}
            onChange={(e) => updateJob('vacancies', e.target.value)}
            placeholder="Ví dụ: 03 người"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Độ tuổi yêu cầu
          </label>
          <input
            type="text"
            value={job.age_requirement}
            onChange={(e) => updateJob('age_requirement', e.target.value)}
            placeholder="Ví dụ: 22 - 35 tuổi"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Hạn nộp hồ sơ
          </label>
          <input
            type="date"
            value={job.deadline}
            onChange={(e) => updateJob('deadline', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>
      </div>

      {/* Row 5: Địa điểm làm việc & Thời gian làm việc */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Địa chỉ làm việc / Phỏng vấn <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Icon
              name="location_on"
              className="size-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={job.work_address}
              onChange={(e) => updateJob('work_address', e.target.value)}
              placeholder="Tòa nhà, số nhà, đường, quận/huyện..."
              className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Thời gian làm việc
          </label>
          <input
            type="text"
            value={job.work_time}
            onChange={(e) => updateJob('work_time', e.target.value)}
            placeholder="Thứ 2 - Thứ 6 (08:30 - 17:30)"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>
      </div>

      {/* Row 6: Thông tin liên hệ tuyển dụng */}
      <div className="pt-3 border-t border-[#E5E2DA] space-y-3">
        <div className="text-xs font-bold text-[#222222]">
          Thông tin liên hệ ứng tuyển:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Người liên hệ / HR:
            </label>
            <input
              type="text"
              value={job.contact_name}
              onChange={(e) => updateJob('contact_name', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Số điện thoại hiển thị:
            </label>
            <input
              type="tel"
              value={job.contact_phone}
              onChange={(e) => updateJob('contact_phone', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Email nhận CV:
            </label>
            <input
              type="email"
              value={job.contact_email}
              onChange={(e) => updateJob('contact_email', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

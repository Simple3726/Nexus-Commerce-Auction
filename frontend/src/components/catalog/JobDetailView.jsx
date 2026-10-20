import { useState } from 'react';
import { CatalogHeader } from '../layout/CatalogHeader';
import { CatalogFooter } from '../layout/CatalogFooter';
import Icon from '../common/Icon';

/**
 * JobDetailView - Specialized Chợ Tốt / Việc Làm Tốt detail view for Jobs & Recruitment
 * Incorporates:
 * - Company header & verified employer badge
 * - Prominent highlighted salary banner
 * - 3 Summary Pills (Hình thức trả lương, Học vấn, Kinh nghiệm)
 * - Action buttons ("ỨNG TUYỂN NGAY", "Chat", "Hiện số")
 * - Quick inquiry chips
 * - Detailed job breakdown (Mô tả, Yêu cầu, Quyền lợi, Thời gian/Địa điểm)
 * - Employer profile card
 * - Anti-scam safety advisory
 * - Interactive Apply CV Modal
 */
export const JobDetailView = ({ product }) => {
  const [showPhone, setShowPhone] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [selectedQuickChip, setSelectedQuickChip] = useState('');
  const [toastMessage, setToastMessage] = useState(null);
  const [isSaved, setIsSaved] = useState(false);

  // Form state for Job Application
  const [applyForm, setApplyForm] = useState({
    name: 'Trần Văn Nam',
    phone: '0918 234 567',
    email: 'nam.tran@example.com',
    cvFile: null,
    cvFileName: '',
    note: '',
  });

  const [chatMessage, setChatMessage] = useState('');

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const jobDetails = product?.job_details || {
    salary_range: '25.000.000 đ - 40.000.000 đ/tháng',
    salary_period: 'Theo tháng',
    education_level: 'Đại học trở lên',
    experience_level: '3 - 5 năm kinh nghiệm',
    job_type: 'Toàn thời gian (Full-time)',
    vacancies: '03 người',
    gender_requirement: 'Không yêu cầu',
    age_requirement: '24 - 36 tuổi',
    deadline: '30/11/2026',
    industry: 'Công nghệ thông tin / Phần mềm',
    work_address: 'Tầng 18, Bitexco Financial Tower, 2 Hải Triều, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    work_time: 'Thứ 2 - Thứ 6 (08:30 - 17:30), Nghỉ Thứ 7 & Chủ Nhật',
  };

  const company = product?.company_info || {
    name: product?.company_name || 'CÔNG TY CP TẬP ĐOÀN NEXUS ENTERPRISE',
    verified: true,
    phone: '0988 776 655',
    masked_phone: '0988 776 ***',
    industry: 'Công nghệ & Thương mại điện tử',
    team_size: '200 - 500 nhân viên',
    response_rate: '98%',
    response_time: 'Trong vòng 1 giờ',
    logo: 'https://images.unsplash.com/photo-1549923746-c502d488b3ea?auto=format&fit=crop&w=150&q=80',
    total_jobs: 6,
  };

  const quickChips = [
    'Công việc này còn nhận hồ sơ không ạ?',
    'Thời gian và địa điểm phỏng vấn thế nào?',
    'Công ty có hỗ trợ phụ cấp cơm trưa/gửi xe không?',
    'Quy trình phỏng vấn gồm mấy vòng?',
  ];

  const handleCopyPhone = () => {
    if (!showPhone) {
      setShowPhone(true);
    }
    navigator.clipboard?.writeText(company.phone);
    setCopiedPhone(true);
    triggerToast(`Đã sao chép số điện thoại nhà tuyển dụng: ${company.phone}`);
    setTimeout(() => setCopiedPhone(false), 2500);
  };

  const handleQuickChipClick = (chip) => {
    setSelectedQuickChip(chip);
    setChatMessage(chip);
    setShowChatModal(true);
  };

  const handleApplySubmit = (e) => {
    e.preventDefault();
    setShowApplyModal(false);
    triggerToast(
      `Đã nộp hồ sơ ứng tuyển thành công! Nhà tuyển dụng sẽ liên hệ qua SĐT ${applyForm.phone} trong 24 giờ.`
    );
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    setShowChatModal(false);
    triggerToast('Đã gửi tin nhắn đến nhà tuyển dụng thành công!');
    setChatMessage('');
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] antialiased flex flex-col font-sans selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      <CatalogHeader />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-3 rounded-xl shadow-2xl text-xs flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping" />
          <Icon name="check_circle" className="size-4 text-emerald-400" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Bar */}
      <section className="w-full bg-white border-b border-[#E5E2DA]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#555555] overflow-x-auto whitespace-nowrap">
            <a href="/" className="hover:text-[#E46E2E] transition-colors flex items-center gap-1">
              <Icon name="home" className="size-3.5" />
              <span>Trang chủ</span>
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <a href="/products" className="hover:text-[#E46E2E] transition-colors">
              Việc làm
            </a>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#555555]">{jobDetails.industry}</span>
            <Icon name="chevron_right" className="size-3.5 text-[#AAAAAA]" />
            <span className="text-[#222222] font-semibold truncate max-w-xs md:max-w-md">
              {product?.name || 'Senior Frontend Engineer'}
            </span>
          </nav>
        </div>
      </section>

      {/* Main Container */}
      <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Main Job Details (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Job Header Card */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="bg-blue-50 text-blue-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-blue-200">
                      Tuyển dụng gấp
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <Icon name="verified" className="size-3 text-emerald-600" />
                      <span>Công ty đã xác thực</span>
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-bold text-[#222222] tracking-tight leading-snug">
                    {product?.name || 'Senior Frontend Engineer (React/TypeScript & Next.js)'}
                  </h1>

                  <div className="text-sm font-semibold text-[#444444] flex items-center gap-1.5">
                    <Icon name="apartment" className="size-4.5 text-[#E46E2E]" />
                    <span>{company.name}</span>
                  </div>

                  <div className="flex items-start gap-1.5 text-xs text-[#555555] pt-1">
                    <Icon name="location_on" className="size-4 text-[#777777] shrink-0 mt-0.5" />
                    <span>{jobDetails.work_address}</span>
                  </div>
                </div>

                {/* Save / Share actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSaved(!isSaved);
                      triggerToast(!isSaved ? 'Đã lưu việc làm này' : 'Đã bỏ lưu');
                    }}
                    className={`w-9 h-9 rounded-full border border-[#E5E2DA] flex items-center justify-center transition-colors shadow-xs cursor-pointer ${
                      isSaved
                        ? 'bg-rose-50 text-rose-500 border-rose-200'
                        : 'bg-white text-[#555555] hover:text-[#222222] hover:bg-stone-50'
                    }`}
                    title="Lưu công việc"
                  >
                    <Icon name="favorite" className="size-4" fill={isSaved} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      triggerToast('Đã sao chép liên kết việc làm!');
                    }}
                    className="w-9 h-9 rounded-full border border-[#E5E2DA] bg-white hover:bg-stone-50 text-[#555555] hover:text-[#222222] flex items-center justify-center transition-colors shadow-xs cursor-pointer"
                    title="Chia sẻ tin"
                  >
                    <Icon name="share" className="size-4" />
                  </button>
                </div>
              </div>

              {/* 2. Highlighted Salary Banner (Chợ Tốt / Việc Làm Tốt signature) */}
              <div className="bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl p-4 sm:p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs uppercase tracking-wider font-semibold text-orange-100 flex items-center gap-1.5">
                    <Icon name="payments" className="size-4 text-amber-200" />
                    <span>Mức thu nhập / Lương</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {jobDetails.salary_range}
                  </div>
                  <div className="text-xs text-orange-100">
                    Thưởng KPI dự án + Lương tháng 13 + Xét tăng lương 2 lần/năm
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <div className="inline-block bg-white/20 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-semibold border border-white/30">
                    Hạn nộp: {jobDetails.deadline}
                  </div>
                </div>
              </div>

              {/* 3. Three Summary Pills (Chợ Tốt signature icons & labels) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {/* Pill 1: Pay Period */}
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]">
                  <div className="w-10 h-10 rounded-lg bg-orange-100 text-[#E46E2E] flex items-center justify-center shrink-0">
                    <Icon name="account_balance_wallet" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Hình thức trả lương</div>
                    <div className="text-xs sm:text-sm font-bold text-[#222222] mt-0.5">
                      {jobDetails.salary_period}
                    </div>
                  </div>
                </div>

                {/* Pill 2: Education */}
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Icon name="school" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Học vấn tối thiểu</div>
                    <div className="text-xs sm:text-sm font-bold text-[#222222] mt-0.5 truncate max-w-[150px]">
                      {jobDetails.education_level}
                    </div>
                  </div>
                </div>

                {/* Pill 3: Experience */}
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA]">
                  <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Icon name="work_history" className="size-5" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#777777] font-medium">Kinh nghiệm</div>
                    <div className="text-xs sm:text-sm font-bold text-[#222222] mt-0.5">
                      {jobDetails.experience_level}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Spec Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E5E2DA]/80 text-xs">
                <div className="p-2.5 rounded-lg bg-stone-50 border border-[#E5E2DA]/60">
                  <span className="text-[#777777] block text-[10px]">Hình thức:</span>
                  <span className="font-semibold text-[#222222]">{jobDetails.job_type}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 border border-[#E5E2DA]/60">
                  <span className="text-[#777777] block text-[10px]">Số lượng tuyển:</span>
                  <span className="font-semibold text-[#222222]">{jobDetails.vacancies}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 border border-[#E5E2DA]/60">
                  <span className="text-[#777777] block text-[10px]">Giới tính:</span>
                  <span className="font-semibold text-[#222222]">{jobDetails.gender_requirement}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 border border-[#E5E2DA]/60">
                  <span className="text-[#777777] block text-[10px]">Độ tuổi:</span>
                  <span className="font-semibold text-[#222222]">{jobDetails.age_requirement}</span>
                </div>
              </div>
            </div>

            {/* 4. Action Buttons Bar (Prominent Chợ Tốt CTA) */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center gap-3">
              {/* Primary Apply Button */}
              <button
                type="button"
                onClick={() => setShowApplyModal(true)}
                className="w-full sm:flex-1 bg-[#1976D2] hover:bg-[#1565C0] text-white font-bold py-3.5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer text-sm tracking-wide"
              >
                <Icon name="send" className="size-4.5" />
                <span>ỨNG TUYỂN NGAY</span>
              </button>

              {/* Chat Button */}
              <button
                type="button"
                onClick={() => setShowChatModal(true)}
                className="w-full sm:w-auto bg-white hover:bg-stone-50 text-[#222222] border-2 border-[#222222] font-bold py-3 px-5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
              >
                <Icon name="chat" className="size-4.5" />
                <span>Chat tuyển dụng</span>
              </button>

              {/* Phone Reveal Button */}
              <button
                type="button"
                onClick={handleCopyPhone}
                className="w-full sm:w-auto bg-[#E46E2E] hover:bg-[#c95b20] text-white font-bold py-3 px-5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
              >
                <Icon name="call" className="size-4.5" />
                <span>{showPhone ? company.phone : `Hiện số ${company.masked_phone}`}</span>
                {showPhone && (
                  <span className="text-[10px] bg-white/25 px-1.5 py-0.5 rounded text-white font-normal ml-1">
                    {copiedPhone ? 'Đã sao chép' : 'Sao chép'}
                  </span>
                )}
              </button>
            </div>

            {/* Quick Inquiry Chips */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-4 shadow-xs space-y-2">
              <div className="text-xs font-semibold text-[#555555]">
                Hỏi nhanh nhà tuyển dụng:
              </div>
              <div className="flex flex-wrap gap-2">
                {quickChips.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleQuickChipClick(chip)}
                    className={`text-xs px-3 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                      selectedQuickChip === chip
                        ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E] font-medium'
                        : 'bg-[#FAF9F5] border-[#E5E2DA] text-[#444444] hover:border-[#E46E2E]/60 hover:text-[#222222]'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Job Description Sections */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-6">
              {/* Section 1: Mô tả công việc */}
              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#222222] pb-2 border-b border-[#E5E2DA] flex items-center gap-2">
                  <Icon name="assignment" className="size-5 text-[#E46E2E]" />
                  <span>Mô tả công việc</span>
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-[#444444] leading-relaxed">
                  <li>
                    Phát triển và tối ưu hóa các ứng dụng Web Frontend hiện đại sử dụng
                    <strong> React, TypeScript, Next.js và Tailwind CSS</strong>.
                  </li>
                  <li>
                    Tham gia thiết kế kiến trúc UI/UX nhất quán, tối ưu tốc độ tải trang
                    (Core Web Vitals) và trải nghiệm người dùng trên mọi thiết bị di động.
                  </li>
                  <li>
                    Tích hợp các API RESTful / GraphQL, kết nối hệ thống đấu giá trực tiếp
                    (Real-time WebSockets auction) với độ trễ thấp.
                  </li>
                  <li>
                    Phối hợp chặt chẽ với đội ngũ Backend, Product Owner và UI/UX Designer
                    để đưa tính năng ra thị trường đúng tiến độ sprint.
                  </li>
                  <li>
                    Review mã nguồn (Code Review), viết Unit Test và duy trì chuẩn chất
                    lượng phần mềm cao nhất.
                  </li>
                </ul>
              </div>

              {/* Section 2: Yêu cầu ứng viên */}
              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#222222] pb-2 border-b border-[#E5E2DA] flex items-center gap-2">
                  <Icon name="psychology" className="size-5 text-[#E46E2E]" />
                  <span>Yêu cầu ứng viên</span>
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-[#444444] leading-relaxed">
                  <li>
                    Tối thiểu <strong>3 năm kinh nghiệm</strong> thực chiến với React.js,
                    Next.js, JavaScript ES6+ và TypeScript.
                  </li>
                  <li>
                    Nắm vững State Management (Redux Toolkit, Zustand hoặc React Query).
                  </li>
                  <li>
                    Thành thạo cắt layout Responsive HTML5, CSS3, Tailwind CSS và tối ưu
                    hiệu năng render component.
                  </li>
                  <li>
                    Có kinh nghiệm làm việc với WebSocket / Socket.io hoặc hệ thống xử lý
                    thời gian thực là một lợi thế lớn.
                  </li>
                  <li>
                    Tư duy logic tốt, khả năng tự học công nghệ mới nhanh và kỹ năng làm
                    việc nhóm (Agile/Scrum).
                  </li>
                </ul>
              </div>

              {/* Section 3: Quyền lợi được hưởng */}
              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#222222] pb-2 border-b border-[#E5E2DA] flex items-center gap-2">
                  <Icon name="card_giftcard" className="size-5 text-[#E46E2E]" />
                  <span>Quyền lợi &amp; Chế độ đãi ngộ</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#333333]">
                  {[
                    { label: 'Lương thưởng cạnh tranh: 25 - 40 triệu + Thưởng KPI', icon: 'payments' },
                    { label: 'Tháng lương 13 + Thưởng hiệu quả kinh doanh cuối năm', icon: 'savings' },
                    { label: 'Cấp Macbook Pro M3 Max / Màn hình 4K cho nhân viên', icon: 'laptop_mac' },
                    { label: 'Đóng full 100% BHXH theo lương thực nhận + Bảo hiểm PVI', icon: 'health_and_safety' },
                    { label: 'Du lịch công ty hàng năm (Resort 5 sao trong/ngoài nước)', icon: 'flight' },
                    { label: 'Trà, cà phê, snack miễn phí tại văn phòng Landmark/Bitexco', icon: 'coffee' },
                  ].map((perk, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2.5 p-3 rounded-xl bg-stone-50 border border-[#E5E2DA]/70 font-medium"
                    >
                      <Icon name={perk.icon} className="size-4 text-[#E46E2E] shrink-0" />
                      <span>{perk.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 4: Thời gian & Địa điểm */}
              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#222222] pb-2 border-b border-[#E5E2DA] flex items-center gap-2">
                  <Icon name="schedule" className="size-5 text-[#E46E2E]" />
                  <span>Thời gian &amp; Địa điểm làm việc</span>
                </h2>
                <div className="text-xs sm:text-sm text-[#444444] space-y-1.5">
                  <div>
                    <strong>Thời gian làm việc:</strong> {jobDetails.work_time}
                  </div>
                  <div>
                    <strong>Địa điểm làm việc:</strong> {jobDetails.work_address}
                  </div>
                  <div className="text-xs text-[#777777] italic pt-1">
                    (Văn phòng hạng A, môi trường làm việc trẻ trung, năng động, view toàn thành phố)
                  </div>
                </div>
              </div>
            </div>

            {/* Anti-scam Safety Warning Banner (Chợ Tốt Việc Làm Tốt) */}
            <div className="bg-rose-50/70 rounded-2xl border border-rose-200 p-5 flex items-start gap-3.5 text-xs text-rose-950">
              <Icon name="warning" className="size-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-rose-900">
                  Cảnh báo an toàn tìm việc từ NEXUS &amp; Chợ Tốt
                </div>
                <p className="leading-relaxed text-rose-800">
                  Người tìm việc tuyệt đối <strong>KHÔNG ĐÓNG BẤT KỲ KHOẢN TIỀN NÀO</strong>{' '}
                  (tiền cọc, tiền đồng phục, phí làm thẻ, phí hồ sơ) khi nộp đơn hoặc đi
                  phỏng vấn. Nếu phát hiện nhà tuyển dụng yêu cầu thu phí, hãy báo cáo ngay
                  cho Ban quản trị NEXUS để được hỗ trợ xử lý kịp thời.
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Employer Profile & Actions (4 Cols) */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {/* Employer Profile Card */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-3.5 pb-4 border-b border-[#E5E2DA]">
                <img
                  src={company.logo}
                  alt={company.name}
                  className="w-14 h-14 rounded-xl object-cover border border-[#E5E2DA]"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-bold text-[#222222] line-clamp-1">
                      {company.name}
                    </span>
                    <Icon name="verified" className="size-4 text-blue-500 shrink-0" />
                  </div>
                  <div className="text-[11px] text-[#777777]">{company.industry}</div>
                  <div className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded inline-block mt-1">
                    Nhà tuyển dụng xác thực
                  </div>
                </div>
              </div>

              {/* Employer Metrics */}
              <div className="grid grid-cols-2 gap-3 py-1 bg-stone-50 rounded-xl p-3 border border-[#E5E2DA]/60 text-center">
                <div>
                  <div className="text-sm font-bold text-[#222222]">{company.response_rate}</div>
                  <div className="text-[10px] text-[#777777]">Tỷ lệ phản hồi</div>
                </div>
                <div className="border-l border-[#E5E2DA]">
                  <div className="text-sm font-bold text-[#222222]">{company.response_time}</div>
                  <div className="text-[10px] text-[#777777]">Thời gian phản hồi</div>
                </div>
              </div>

              {/* Quick Company Info */}
              <div className="space-y-2 text-xs text-[#555555]">
                <div className="flex items-center justify-between">
                  <span className="text-[#777777]">Quy mô nhân sự:</span>
                  <span className="font-semibold text-[#222222]">{company.team_size}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#777777]">Việc làm đang tuyển:</span>
                  <span className="font-semibold text-[#E46E2E]">{company.total_jobs} vị trí</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#777777]">Mã số thuế:</span>
                  <span className="font-mono text-[#222222]">0315998822</span>
                </div>
              </div>

              {/* Side CTA button */}
              <div className="pt-2 border-t border-[#E5E2DA] space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(true)}
                  className="w-full bg-[#1976D2] hover:bg-[#1565C0] text-white font-bold py-3 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                >
                  <Icon name="send" className="size-4" />
                  <span>Nộp đơn ứng tuyển ngay</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="w-full bg-white hover:bg-stone-50 text-[#222222] border border-[#222222] font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                >
                  <Icon name="call" className="size-4" />
                  <span>
                    {showPhone ? company.phone : `Gọi trực tiếp: ${company.masked_phone}`}
                  </span>
                </button>
              </div>

              {/* Other Company Jobs Link */}
              <div className="pt-2 border-t border-[#E5E2DA] text-center">
                <a
                  href="#company-jobs"
                  onClick={(e) => {
                    e.preventDefault();
                    triggerToast(`Đang mở danh sách việc làm của ${company.name}`);
                  }}
                  className="text-xs font-semibold text-[#555555] hover:text-[#E46E2E] transition-colors inline-flex items-center gap-1"
                >
                  <span>Xem tất cả {company.total_jobs} việc làm khác cùng công ty</span>
                  <Icon name="arrow_forward" className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Application Preparation Tips Card */}
            <div className="bg-white rounded-2xl border border-[#E5E2DA] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                <Icon name="lightbulb" className="size-4.5 text-amber-500" />
                <span>Mẹo ứng tuyển hiệu quả</span>
              </div>
              <ul className="text-xs text-[#555555] space-y-2 list-disc pl-4 leading-relaxed">
                <li>Cập nhật số điện thoại và email chính xác nhất.</li>
                <li>Đính kèm file CV định dạng PDF có dung lượng dưới 5MB.</li>
                <li>Ghi rõ kinh nghiệm và dự án thực tế liên quan trực tiếp đến vị trí tuyển.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: Apply CV Modal (Ứng tuyển ngay) */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
              <div className="flex items-center gap-2 text-base font-bold text-[#222222]">
                <Icon name="description" className="size-5 text-[#1976D2]" />
                <span>Nộp hồ sơ ứng tuyển</span>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-[#777777] cursor-pointer"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="space-y-4">
              <div className="bg-blue-50/70 p-3.5 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1">
                <div>
                  Vị trí: <strong>{product?.name}</strong>
                </div>
                <div>
                  Công ty: <strong>{company.name}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Họ và tên của bạn:
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.name}
                    onChange={(e) =>
                      setApplyForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Số điện thoại:
                  </label>
                  <input
                    type="tel"
                    required
                    value={applyForm.phone}
                    onChange={(e) =>
                      setApplyForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Địa chỉ Email:
                </label>
                <input
                  type="email"
                  required
                  value={applyForm.email}
                  onChange={(e) =>
                    setApplyForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
                />
              </div>

              {/* Upload CV Drag & Drop simulation */}
              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Đính kèm CV / Hồ sơ ứng tuyển (PDF / DOCX):
                </label>
                <div
                  onClick={() => {
                    const mockFileName = `CV_${applyForm.name.replace(/\s+/g, '_')}_2026.pdf`;
                    setApplyForm((prev) => ({
                      ...prev,
                      cvFileName: mockFileName,
                    }));
                    triggerToast(`Đã chọn file: ${mockFileName}`);
                  }}
                  className="border-2 border-dashed border-[#DDD8CE] hover:border-[#1976D2] rounded-xl p-4 text-center cursor-pointer transition-colors bg-stone-50 hover:bg-blue-50/30"
                >
                  <Icon name="upload_file" className="size-7 text-[#1976D2] mx-auto mb-1.5" />
                  {applyForm.cvFileName ? (
                    <div className="text-xs font-bold text-emerald-700 flex items-center justify-center gap-1">
                      <Icon name="check_circle" className="size-4 text-emerald-600" />
                      <span>{applyForm.cvFileName} (Đã sẵn sàng)</span>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs font-semibold text-[#222222]">
                        Nhấn để chọn file CV từ máy tính hoặc điện thoại
                      </div>
                      <div className="text-[11px] text-[#888888] mt-0.5">
                        Hỗ trợ PDF, DOC, DOCX (Dung lượng tối đa 10MB)
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1">
                  Lời nhắn / Giới thiệu ngắn về bản thân:
                </label>
                <textarea
                  rows="2"
                  value={applyForm.note}
                  onChange={(e) =>
                    setApplyForm((prev) => ({ ...prev, note: e.target.value }))
                  }
                  placeholder="Ví dụ: Tôi có hơn 3 năm kinh nghiệm React và mong muốn được cống hiến cho công ty..."
                  className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E2DA]">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-bold text-white bg-[#1976D2] hover:bg-[#1565C0] rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="send" className="size-3.5" />
                  <span>Xác nhận nộp hồ sơ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Chat with Employer */}
      {showChatModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
              <div className="flex items-center gap-2.5">
                <img
                  src={company.logo}
                  alt={company.name}
                  className="w-9 h-9 rounded-lg object-cover"
                />
                <div>
                  <div className="text-sm font-bold text-[#222222]">Tuyển dụng - {company.name}</div>
                  <div className="text-[10px] text-emerald-600 font-medium">Đang trực tuyến</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-[#777777] cursor-pointer"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSendChat} className="space-y-3">
              <label className="block text-xs font-medium text-[#444444]">
                Nội dung trao đổi với nhà tuyển dụng:
              </label>
              <textarea
                rows="4"
                required
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Nhập câu hỏi bạn muốn gửi tới nhà tuyển dụng..."
                className="w-full text-xs p-3 rounded-xl border border-[#E5E2DA] focus:border-[#1976D2] focus:ring-1 focus:ring-[#1976D2] outline-none"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChatModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#555555] hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-[#1976D2] hover:bg-[#1565C0] rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="send" className="size-3.5" />
                  <span>Gửi tin nhắn</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CatalogFooter />
    </div>
  );
};

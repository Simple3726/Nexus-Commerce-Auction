import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ProductDetailPage } from './ProductDetailPage'

describe('ProductDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
  })

  it('renders standard product detail page for normal catalog items', () => {
    render(<ProductDetailPage productId="7f000001-926d-1bf9-8192-6da5e82b0001" />)

    expect(
      screen.getAllByText('Vintage Chrono Mechanical Watch 1970s').length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('Haute Horology & Timepieces').length
    ).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Dial & Bezel Finish/i)).toBeInTheDocument()
  })

  it('renders specialized Real Estate (Nhà Tốt / Chợ Tốt) detail view when viewing property item', () => {
    render(<ProductDetailPage productId="prod_real_estate_01" />)

    // Header and property title
    expect(
      screen.getAllByText(/Căn Hộ Penthouse Duplex Landmark 81 View Sông 360°/i).length
    ).toBeGreaterThanOrEqual(1)

    // Chợ Tốt badges & specs
    expect(screen.getByText('Tin đã xác thực pháp lý')).toBeInTheDocument()
    expect(screen.getByText('Property Specifications')).toBeInTheDocument()
    expect(screen.getByText('185 m²')).toBeInTheDocument()
    expect(screen.getAllByText('67.5 triệu/m²').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('3 Bedrooms')).toBeInTheDocument()
    expect(screen.getByText('3 Bathrooms')).toBeInTheDocument()
    expect(screen.getByText('Đông Nam')).toBeInTheDocument()
    expect(screen.getByText('Sổ hồng riêng (Đã có sổ)')).toBeInTheDocument()

    // Broker card & Action buttons
    expect(screen.getByText('Nguyễn Hoàng Nam')).toBeInTheDocument()
    expect(screen.getByText(/Hiện số 0909 888 \*\*\*/i)).toBeInTheDocument()
    expect(screen.getByText('Chat với người bán')).toBeInTheDocument()
    expect(screen.getByText('Đặt lịch xem nhà trực tiếp')).toBeInTheDocument()

    // Test phone reveal toggle
    const phoneBtn = screen.getByText(/Hiện số 0909 888 \*\*\*/i)
    fireEvent.click(phoneBtn)
    expect(screen.getByText('0909 888 777')).toBeInTheDocument()

    // Test open appointment modal
    const scheduleBtn = screen.getByText('Đặt lịch xem nhà trực tiếp')
    fireEvent.click(scheduleBtn)
    expect(screen.getByText('Xác nhận đặt lịch')).toBeInTheDocument()
  })

  it('renders specialized Jobs (Việc Làm Tốt / Chợ Tốt) detail view when viewing recruitment item', () => {
    render(<ProductDetailPage productId="prod_job_01" />)

    // Job title and company name
    expect(
      screen.getAllByText('Senior Frontend Engineer (React/TypeScript & Next.js)').length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('CÔNG TY CP TẬP ĐOÀN NEXUS ENTERPRISE').length
    ).toBeGreaterThanOrEqual(1)

    // Salary Banner (Chợ Tốt signature)
    expect(
      screen.getByText('25.000.000 đ - 40.000.000 đ/tháng')
    ).toBeInTheDocument()

    // 3 Summary Pills
    expect(screen.getByText('Hình thức trả lương')).toBeInTheDocument()
    expect(screen.getByText('Học vấn tối thiểu')).toBeInTheDocument()
    expect(screen.getByText('Kinh nghiệm')).toBeInTheDocument()
    expect(screen.getByText('3 - 5 năm kinh nghiệm')).toBeInTheDocument()

    // Actions: "ỨNG TUYỂN NGAY" & "Hiện số"
    const applyBtns = screen.getAllByText('ỨNG TUYỂN NGAY')
    expect(applyBtns.length).toBeGreaterThan(0)
    expect(screen.getByText(/Hiện số 0988 776 \*\*\*/i)).toBeInTheDocument()

    // Test opening Apply Modal
    fireEvent.click(applyBtns[0])
    expect(screen.getByText('Nộp hồ sơ ứng tuyển')).toBeInTheDocument()
    expect(screen.getByText('Xác nhận nộp hồ sơ')).toBeInTheDocument()
  })

  it('renders tailored Job description and pure NEXUS warning banner for Real Estate Consultant job', () => {
    render(<ProductDetailPage productId="prod_job_02" />)

    // Job title & Company
    expect(
      screen.getAllByText(/Chuyên Viên Tư Vấn Bất Động Sản Cao Cấp/i).length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('NEXUS REAL ESTATE CORP').length
    ).toBeGreaterThanOrEqual(1)

    // Salary range
    expect(
      screen.getByText('15.000.000 đ - 50.000.000 đ/tháng')
    ).toBeInTheDocument()

    // Real estate consultant specific JD (Not Frontend!)
    expect(
      screen.getByText(/Tìm kiếm, mở rộng và khai thác mạng lưới khách hàng tiềm năng/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Tư vấn chuyên sâu về thị trường bất động sản/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Kỹ năng giao tiếp, đàm phán và thuyết phục tốt/i)
    ).toBeInTheDocument()

    // Frontend keywords should NOT be in this job
    expect(screen.queryByText(/React, TypeScript, Next\.js/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Macbook Pro M3 Max/i)).not.toBeInTheDocument()

    // Warning banner should say NEXUS only (no Chợ Tốt)
    expect(
      screen.getByText('Cảnh báo an toàn tìm việc từ NEXUS')
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Cảnh báo an toàn tìm việc từ NEXUS & Chợ Tốt/i)
    ).not.toBeInTheDocument()
  })
})

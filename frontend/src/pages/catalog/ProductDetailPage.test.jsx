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
      screen.getAllByText(/Penthouse Duplex Landmark 81 Panoramic 360° River View/i).length
    ).toBeGreaterThanOrEqual(1)

    // Chợ Tốt badges & specs
    expect(screen.getByText('Verified Legal Listing')).toBeInTheDocument()
    expect(screen.getByText('Property Specifications')).toBeInTheDocument()
    expect(screen.getByText('185 m²')).toBeInTheDocument()
    expect(screen.getAllByText('67.5M VND/m²').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('3 Bedrooms')).toBeInTheDocument()
    expect(screen.getByText('3 Bathrooms')).toBeInTheDocument()
    expect(screen.getByText('Southeast')).toBeInTheDocument()
    expect(screen.getByText('Individual Pink Book (Completed)')).toBeInTheDocument()

    // Broker card & Action buttons
    expect(screen.getByText('Nguyen Hoang Nam')).toBeInTheDocument()
    expect(screen.getByText(/Show phone 0909 888 \*\*\*/i)).toBeInTheDocument()
    expect(screen.getByText('Chat with Seller')).toBeInTheDocument()
    expect(screen.getByText('Schedule a Viewing')).toBeInTheDocument()

    // Test phone reveal toggle
    const phoneBtn = screen.getByText(/Show phone 0909 888 \*\*\*/i)
    fireEvent.click(phoneBtn)
    expect(screen.getByText('0909 888 777')).toBeInTheDocument()

    // Test open appointment modal
    const scheduleBtn = screen.getByText('Schedule a Viewing')
    fireEvent.click(scheduleBtn)
    expect(screen.getByText('Confirm Schedule')).toBeInTheDocument()
  })

  it('renders specialized Jobs (Việc Làm Tốt / Chợ Tốt) detail view when viewing recruitment item', () => {
    render(<ProductDetailPage productId="prod_job_01" />)

    // Job title and company name
    expect(
      screen.getAllByText('Senior Frontend Engineer (React/TypeScript & Next.js)').length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('NEXUS ENTERPRISE GROUP JSC').length
    ).toBeGreaterThanOrEqual(1)

    // Salary Banner (Chợ Tốt signature)
    expect(
      screen.getByText('25,000,000 - 40,000,000 VND / month')
    ).toBeInTheDocument()

    // 3 Summary Pills
    expect(screen.getByText('Salary Period')).toBeInTheDocument()
    expect(screen.getByText('Minimum Education')).toBeInTheDocument()
    expect(screen.getByText('Experience')).toBeInTheDocument()
    expect(screen.getByText('3 - 5 years experience')).toBeInTheDocument()

    // Actions: "APPLY NOW" & "Show phone"
    const applyBtns = screen.getAllByText('APPLY NOW')
    expect(applyBtns.length).toBeGreaterThan(0)
    expect(screen.getByText(/Show phone 0988 776 \*\*\*/i)).toBeInTheDocument()

    // Test opening Apply Modal
    fireEvent.click(applyBtns[0])
    expect(screen.getByText('Submit Job Application')).toBeInTheDocument()
    expect(screen.getByText('Confirm Application')).toBeInTheDocument()
  })

  it('renders tailored Job description and pure NEXUS warning banner for Real Estate Consultant job', () => {
    render(<ProductDetailPage productId="prod_job_02" />)

    // Job title & Company
    expect(
      screen.getAllByText(/Senior Real Estate Investment Consultant/i).length
    ).toBeGreaterThanOrEqual(1)
    expect(
      screen.getAllByText('NEXUS REAL ESTATE CORP').length
    ).toBeGreaterThanOrEqual(1)

    // Salary range
    expect(
      screen.getByText('15,000,000 - 50,000,000 VND / month')
    ).toBeInTheDocument()

    // Real estate consultant specific JD (Not Frontend!)
    expect(
      screen.getByText(/Identify, expand, and cultivate prospective client networks/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Provide in-depth real estate market consultations/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Excellent communication, negotiation, and persuasion skills/i)
    ).toBeInTheDocument()

    // Frontend keywords should NOT be in this job
    expect(screen.queryByText(/React, TypeScript, Next\.js/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Macbook Pro M3 Max/i)).not.toBeInTheDocument()

    // Warning banner should say NEXUS only (no Chợ Tốt)
    expect(
      screen.getByText('NEXUS Job Safety Advisory')
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Cảnh báo an toàn/i)
    ).not.toBeInTheDocument()
  })
})

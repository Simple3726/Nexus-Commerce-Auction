import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminUserDetailPage from './AdminUserDetailPage'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <div data-testid="mock-admin-header">Admin Header</div>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <div data-testid="mock-admin-footer">Admin Footer</div>,
}))

vi.mock('../../api/user', () => ({
  getAdminUserDetail: vi.fn(),
  updateAdminUser: vi.fn(),
  getAdminUserActivityTrail: vi.fn(),
  getAdminUserComplianceLogs: vi.fn(),
}))

describe('AdminUserDetailPage Component (Activity Trail & Compliance Logs)', () => {
  const mockUserDetail = {
    id: 'user-001',
    fullName: 'Hoàng Minh Tuấn',
    email: 'tuan.hoang@example.com',
    phoneNumber: '0901234567',
    role: 'BUYER',
    status: 'ACTIVE',
    trustScore: 98,
    identificationNumber: '079090123456',
    address: '123 Nguyễn Huệ, Quận 1, TP.HCM',
  }

  const mockComplianceSummary = {
    userId: 'user-001',
    kycDataIntegrity: '100% Match (CCCD Verified)',
    multiAccountGraph: 'Negative / Clean',
    fraudAiAnomaly: 'Very Low (02/100)',
    standingBadge: 'No Active Sanctions • High Standing',
    trustScore: 98,
    items: [
      {
        id: 'CMP-1',
        incident: 'AML Tier-1 Verification',
        classification: 'KYC_AML',
        timestamp: '2026-11-12 14:00 UTC',
        outcome: 'PASSED',
        auditor: 'SYS-COMPLIANCE',
        icon: 'verified',
        isPrimary: true,
      },
    ],
  }

  const mockActivityTrail = [
    {
      id: 'ACT-1',
      action: 'USER_LOGIN',
      subText: 'Login successful via OAuth2 Password Grant',
      telemetry: '14.241.112.89 • Ho Chi Minh City, VN',
      environment: 'Web Client (Chrome 130 / Win11)',
      loggedTime: '2026-11-12 14:30 UTC',
      icon: 'login',
      iconPrimary: true,
    },
    {
      id: 'ACT-2',
      action: 'BID_PLACED',
      subText: 'Placed bid of 15,000,000 VND on Auction #AUC-102',
      telemetry: '14.241.112.89 • AS45899',
      environment: 'Web Client',
      loggedTime: '2026-11-12 15:00 UTC',
      icon: 'gavel',
      iconPrimary: false,
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    userApi.getAdminUserDetail.mockResolvedValue({ data: mockUserDetail })
    userApi.getAdminUserComplianceLogs.mockResolvedValue(mockComplianceSummary)
    userApi.getAdminUserActivityTrail.mockResolvedValue(mockActivityTrail)
  })

  it('renders user details, compliance indicators and activity trail from API', async () => {
    render(<AdminUserDetailPage userId="user-001" />)

    // User header
    expect(await screen.findByText('Hoàng Minh Tuấn')).toBeInTheDocument()

    // Compliance pillars
    expect(await screen.findByText('100% Match (CCCD Verified)')).toBeInTheDocument()
    expect(screen.getByText('Negative / Clean')).toBeInTheDocument()
    expect(screen.getByText('Very Low (02/100)')).toBeInTheDocument()
    expect(screen.getByText('No Active Sanctions • High Standing')).toBeInTheDocument()

    // Compliance table row
    expect(screen.getByText('AML Tier-1 Verification')).toBeInTheDocument()
    expect(screen.getByText('PASSED')).toBeInTheDocument()

    // Activity trail rows
    expect(screen.getByText('USER_LOGIN')).toBeInTheDocument()
    expect(screen.getByText('Login successful via OAuth2 Password Grant')).toBeInTheDocument()
    expect(screen.getByText('BID_PLACED')).toBeInTheDocument()
  })

  it('filters activity trail entries when typing in search input', async () => {
    render(<AdminUserDetailPage userId="user-001" />)

    expect(await screen.findByText('USER_LOGIN')).toBeInTheDocument()
    expect(screen.getByText('BID_PLACED')).toBeInTheDocument()

    // Click filter button to show input
    const filterBtn = screen.getByTitle('Filter log entries')
    fireEvent.click(filterBtn)

    const searchInput = screen.getByPlaceholderText('Filter audit events by action or telemetry...')
    fireEvent.change(searchInput, { target: { value: 'BID_PLACED' } })

    // BID_PLACED should be visible, USER_LOGIN should be filtered out
    expect(screen.getByText('BID_PLACED')).toBeInTheDocument()
    expect(screen.queryByText('USER_LOGIN')).not.toBeInTheDocument()
  })

  it('calls getAdminUserActivityTrail again when clicking refresh button', async () => {
    render(<AdminUserDetailPage userId="user-001" />)

    expect(await screen.findByText('USER_LOGIN')).toBeInTheDocument()
    expect(userApi.getAdminUserActivityTrail).toHaveBeenCalledTimes(1)

    const refreshBtn = screen.getByTitle('Refresh feed')
    fireEvent.click(refreshBtn)

    await waitFor(() => {
      expect(userApi.getAdminUserActivityTrail).toHaveBeenCalledTimes(2)
    })
  })

  it('renders proper standing badge and warning style when account is suspended', async () => {
    userApi.getAdminUserDetail.mockResolvedValue({
      data: {
        ...mockUserDetail,
        status: 'SUSPENDED',
      },
    })
    userApi.getAdminUserComplianceLogs.mockResolvedValue({
      ...mockComplianceSummary,
      multiAccountGraph: 'Flagged for Review',
      standingBadge: 'Account Suspended • Active Restriction',
    })

    render(<AdminUserDetailPage userId="user-001" />)

    expect(await screen.findByText('Account Suspended • Active Restriction')).toBeInTheDocument()
    expect(screen.getByText('Flagged for Review')).toBeInTheDocument()
  })

  it('displays empty placeholders when user has no compliance items or activities', async () => {
    userApi.getAdminUserComplianceLogs.mockResolvedValue({
      ...mockComplianceSummary,
      items: [],
    })
    userApi.getAdminUserActivityTrail.mockResolvedValue([])

    render(<AdminUserDetailPage userId="user-001" />)

    expect(
      await screen.findByText('No compliance flags or disciplinary records for this account.')
    ).toBeInTheDocument()
    expect(screen.getByText('No matching events found.')).toBeInTheDocument()
  })
})


import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import NotificationPreferencesModal from './NotificationPreferencesModal'
import * as notificationApiModule from '../../api/notification'

vi.mock('../../api/notification', () => ({
  notificationApi: {
    getPreferences: vi.fn().mockResolvedValue([
      { notificationType: 'OUTBID', inAppEnabled: true, emailEnabled: false },
    ]),
    updatePreference: vi.fn().mockResolvedValue({ success: true }),
  },
}))

describe('NotificationPreferencesModal Component', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <NotificationPreferencesModal isOpen={false} onClose={mockOnClose} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders modal header, preferences list and toggles when isOpen is true', async () => {
    render(
      <NotificationPreferencesModal isOpen={true} onClose={mockOnClose} />
    )

    expect(
      screen.getByRole('heading', { name: /Cài đặt nhận thông báo/i })
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText(/Bị trả giá cao hơn/i)).toBeInTheDocument()
      expect(screen.getByText(/Chiến thắng phiên đấu giá/i)).toBeInTheDocument()
      expect(screen.getByText(/Bảo mật tài khoản & Đăng nhập/i)).toBeInTheDocument()
      expect(screen.getByText('Bắt buộc')).toBeInTheDocument()
    })
  })

  it('allows toggling preferences and saving via notificationApi', async () => {
    render(
      <NotificationPreferencesModal isOpen={true} onClose={mockOnClose} />
    )

    const saveBtn = screen.getByRole('button', { name: /Lưu cài đặt/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(notificationApiModule.notificationApi.updatePreference).toHaveBeenCalled()
      expect(screen.getByText(/Đã lưu cài đặt thành công!/i)).toBeInTheDocument()
    })
  })

  it('calls onClose when clicking close button', () => {
    render(
      <NotificationPreferencesModal isOpen={true} onClose={mockOnClose} />
    )

    const closeBtn = screen.getByTitle('Đóng')
    fireEvent.click(closeBtn)

    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })
})

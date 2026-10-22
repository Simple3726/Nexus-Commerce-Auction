import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import CreateUserModal from './CreateUserModal'
import * as userApi from '../../../api/user'

vi.mock('../../../api/user', () => ({
  createAdminUser: vi.fn(),
}))

describe('CreateUserModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <CreateUserModal isOpen={false} onClose={vi.fn()} onSaveUser={vi.fn()} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders correctly with all required and optional input fields', () => {
    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={vi.fn()} />
    )

    expect(screen.getByText('Tạo Tài Khoản Người Dùng Mới')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Nguyễn Văn Admin Mới/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText('newuser@nexus.test')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/0912345678/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/079195000123/i)).toBeInTheDocument()

    // Roles options: BUYER, SELLER, ADMIN
    const roleSelect = screen.getByDisplayValue(/BUYER/i)
    expect(roleSelect).toBeInTheDocument()

    // Status options: ACTIVE, INACTIVE, SUSPENDED
    const statusSelect = screen.getByDisplayValue(/ACTIVE/i)
    expect(statusSelect).toBeInTheDocument()
  })

  it('validates required fields on empty submit', async () => {
    const user = userEvent.setup()
    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={vi.fn()} />
    )

    const submitBtn = screen.getByRole('button', { name: /Tạo Tài Khoản/i })
    await user.click(submitBtn)

    expect(screen.getByText('Họ và tên là bắt buộc.')).toBeInTheDocument()
    expect(screen.getByText('Email là bắt buộc.')).toBeInTheDocument()
    expect(screen.getByText('Mật khẩu khởi tạo là bắt buộc.')).toBeInTheDocument()
    expect(userApi.createAdminUser).not.toHaveBeenCalled()
  })

  it('validates invalid email and invalid Vietnamese phone number', async () => {
    const user = userEvent.setup()
    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={vi.fn()} />
    )

    const nameInput = screen.getByPlaceholderText(/Nguyễn Văn Admin Mới/i)
    const emailInput = screen.getByPlaceholderText('newuser@nexus.test')
    const phoneInput = screen.getByPlaceholderText(/0912345678/i)
    const passwordInput = screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i)

    await user.type(nameInput, 'Trần Văn B')
    await user.type(emailInput, 'invalid-email-format')
    await user.type(phoneInput, '123456') // Not a VN phone number
    await user.type(passwordInput, '1234') // Less than 8 chars

    const submitBtn = screen.getByRole('button', { name: /Tạo Tài Khoản/i })
    await user.click(submitBtn)

    expect(screen.getByText('Định dạng email không hợp lệ.')).toBeInTheDocument()
    expect(
      screen.getByText(/Số điện thoại phải là định dạng hợp lệ tại Việt Nam/i)
    ).toBeInTheDocument()
    expect(screen.getByText('Mật khẩu phải có độ dài tối thiểu 8 ký tự.')).toBeInTheDocument()
    expect(userApi.createAdminUser).not.toHaveBeenCalled()
  })

  it('generates secure random password when clicking generator button', async () => {
    const user = userEvent.setup()
    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={vi.fn()} />
    )

    const generateBtn = screen.getByRole('button', { name: /Tạo ngẫu nhiên an toàn/i })
    await user.click(generateBtn)

    const passwordInput = screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i)
    expect(passwordInput.value).toMatch(/^Nexus@\d{4}Pass$/)
    expect(passwordInput.getAttribute('type')).toBe('text')
  })

  it('successfully creates user and calls onSaveUser callback with mapped user object', async () => {
    const user = userEvent.setup()
    const handleSaveUser = vi.fn()
    const handleClose = vi.fn()

    userApi.createAdminUser.mockResolvedValueOnce({
      id: 'mock-uuid-12345',
      success: true,
    })

    render(
      <CreateUserModal isOpen={true} onClose={handleClose} onSaveUser={handleSaveUser} />
    )

    const nameInput = screen.getByPlaceholderText(/Nguyễn Văn Admin Mới/i)
    const emailInput = screen.getByPlaceholderText('newuser@nexus.test')
    const phoneInput = screen.getByPlaceholderText(/0912345678/i)
    const passwordInput = screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i)

    await user.type(nameInput, 'Nguyễn Văn Admin Mới')
    await user.type(emailInput, 'newuser@nexus.test')
    await user.type(phoneInput, '0912345678')
    await user.type(passwordInput, 'Password123@')

    const submitBtn = screen.getByRole('button', { name: /Tạo Tài Khoản/i })
    await user.click(submitBtn)

    await waitFor(() => {
      expect(userApi.createAdminUser).toHaveBeenCalledWith({
        full_name: 'Nguyễn Văn Admin Mới',
        email: 'newuser@nexus.test',
        phone: '0912345678',
        password: 'Password123@',
        role: 'BUYER',
        status: 'ACTIVE',
        gender: 'MALE',
        address: null,
        dob: null,
        identification_number: null,
      })
      expect(handleSaveUser).toHaveBeenCalled()
      expect(handleClose).toHaveBeenCalled()
    })

    const createdUser = handleSaveUser.mock.calls[0][0]
    expect(createdUser.id).toBe('mock-uuid-12345')
    expect(createdUser.name).toBe('Nguyễn Văn Admin Mới')
    expect(createdUser.email).toBe('newuser@nexus.test')
  })

  it('displays error banner when API returns USR_EMAIL_ALREADY_EXISTS', async () => {
    const user = userEvent.setup()
    const handleSaveUser = vi.fn()

    userApi.createAdminUser.mockRejectedValueOnce({
      status: 409,
      code: 'USR_EMAIL_ALREADY_EXISTS',
      message: 'Email is already registered',
    })

    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={handleSaveUser} />
    )

    await user.type(
      screen.getByPlaceholderText(/Nguyễn Văn Admin Mới/i),
      'Nguyễn Văn A'
    )
    await user.type(
      screen.getByPlaceholderText('newuser@nexus.test'),
      'existing@nexus.test'
    )
    await user.type(
      screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i),
      'Password123@'
    )

    const submitBtn = screen.getByRole('button', { name: /Tạo Tài Khoản/i })
    await user.click(submitBtn)

    await waitFor(() => {
      expect(
        screen.getByText('Email này đã tồn tại trong hệ thống. Vui lòng chọn email khác.')
      ).toBeInTheDocument()
    })
    expect(handleSaveUser).not.toHaveBeenCalled()
  })

  it('displays error banner when API returns USR_PHONE_ALREADY_EXISTS', async () => {
    const user = userEvent.setup()
    const handleSaveUser = vi.fn()

    userApi.createAdminUser.mockRejectedValueOnce({
      status: 409,
      code: 'USR_PHONE_ALREADY_EXISTS',
      message: 'Phone number is already registered',
    })

    render(
      <CreateUserModal isOpen={true} onClose={vi.fn()} onSaveUser={handleSaveUser} />
    )

    await user.type(
      screen.getByPlaceholderText(/Nguyễn Văn Admin Mới/i),
      'Nguyễn Văn B'
    )
    await user.type(
      screen.getByPlaceholderText('newuser@nexus.test'),
      'user_b@nexus.test'
    )
    await user.type(
      screen.getByPlaceholderText(/0912345678/i),
      '0912345678'
    )
    await user.type(
      screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i),
      'Password123@'
    )

    const submitBtn = screen.getByRole('button', { name: /Tạo Tài Khoản/i })
    await user.click(submitBtn)

    await waitFor(() => {
      expect(
        screen.getByText(
          'Số điện thoại này đã được sử dụng bởi người dùng khác. Vui lòng kiểm tra lại.'
        )
      ).toBeInTheDocument()
    })
    expect(handleSaveUser).not.toHaveBeenCalled()
  })
})

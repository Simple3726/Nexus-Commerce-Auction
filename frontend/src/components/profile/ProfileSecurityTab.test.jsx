import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProfileSecurityTab } from './ProfileSecurityTab';

describe('ProfileSecurityTab Component', () => {
  const sampleProfile = {
    activeSessions: [
      { id: 'sess-1', device: 'MacBook Pro', browser: 'Chrome', ipAddress: '127.0.0.1', lastActive: 'Vừa xong', isCurrent: true },
      { id: 'sess-2', device: 'iPhone 15', browser: 'Safari', ipAddress: '127.0.0.2', lastActive: '2 giờ trước', isCurrent: false },
    ],
    is2faEnabled: true,
  };

  it('renders security tab components in Vietnamese', () => {
    render(<ProfileSecurityTab profile={sampleProfile} />);

    expect(screen.getByText(/Xác thực & Mật khẩu/i)).toBeInTheDocument();
    expect(screen.getByText(/Xác thực hai lớp \(2FA\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Phiên đăng nhập đang hoạt động/i)).toBeInTheDocument();
  });

  it('displays inline validation errors when submitting empty password form', async () => {
    const handleChangePassword = vi.fn();
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const submitBtn = screen.getByRole('button', { name: /Cập nhật mật khẩu/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Vui lòng nhập mật khẩu hiện tại/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng nhập mật khẩu mới/i)).toBeInTheDocument();
    expect(screen.getByText(/Vui lòng xác nhận mật khẩu mới/i)).toBeInTheDocument();
    expect(handleChangePassword).not.toHaveBeenCalled();
  });

  it('validates password mismatch and complexity', () => {
    const handleChangePassword = vi.fn();
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const inputs = screen.getAllByPlaceholderText(/••••••••••••|Tối thiểu 8 ký tự|Nhập lại mật khẩu mới/i);
    const [currentInput, newInput, confirmInput] = inputs;

    fireEvent.change(currentInput, { target: { value: 'CurrentPass123!' } });
    fireEvent.change(newInput, { target: { value: 'Weakpass' } });
    fireEvent.change(confirmInput, { target: { value: 'DifferentPass' } });

    const submitBtn = screen.getByRole('button', { name: /Cập nhật mật khẩu/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Mật khẩu phải bao gồm chữ hoa, chữ thường/i)).toBeInTheDocument();
    expect(screen.getByText(/Mật khẩu xác nhận không khớp/i)).toBeInTheDocument();
    expect(handleChangePassword).not.toHaveBeenCalled();
  });

  it('successfully submits valid password change', async () => {
    const handleChangePassword = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const inputs = screen.getAllByPlaceholderText(/••••••••••••|Tối thiểu 8 ký tự|Nhập lại mật khẩu mới/i);
    const [currentInput, newInput, confirmInput] = inputs;

    fireEvent.change(currentInput, { target: { value: 'CurrentPass123!' } });
    fireEvent.change(newInput, { target: { value: 'NewSecurePass456#' } });
    fireEvent.change(confirmInput, { target: { value: 'NewSecurePass456#' } });

    const submitBtn = screen.getByRole('button', { name: /Cập nhật mật khẩu/i });
    fireEvent.click(submitBtn);

    expect(handleChangePassword).toHaveBeenCalledWith({
      currentPassword: 'CurrentPass123!',
      newPassword: 'NewSecurePass456#',
      confirmPassword: 'NewSecurePass456#',
    });
  });
});

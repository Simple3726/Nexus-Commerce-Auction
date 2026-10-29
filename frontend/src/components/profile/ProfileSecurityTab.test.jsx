import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProfileSecurityTab } from './ProfileSecurityTab';

describe('ProfileSecurityTab Component', () => {
  const sampleProfile = {
    activeSessions: [
      { id: 'sess-1', device: 'MacBook Pro', browser: 'Chrome', ipAddress: '127.0.0.1', lastActive: 'Now', isCurrent: true },
      { id: 'sess-2', device: 'iPhone 15', browser: 'Safari', ipAddress: '127.0.0.2', lastActive: '2 hours ago', isCurrent: false },
    ],
    is2faEnabled: true,
  };

  it('renders security tab components', () => {
    render(<ProfileSecurityTab profile={sampleProfile} />);

    expect(screen.getByText(/Authentication & Password/i)).toBeInTheDocument();
    expect(screen.getByText(/Two-Factor Authentication \(2FA\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Login Sessions/i)).toBeInTheDocument();
  });

  it('displays inline validation errors when submitting empty password form', async () => {
    const handleChangePassword = vi.fn();
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const submitBtn = screen.getByRole('button', { name: /Update Password/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Current password is required/i)).toBeInTheDocument();
    expect(screen.getByText(/New password is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Please confirm your new password/i)).toBeInTheDocument();
    expect(handleChangePassword).not.toHaveBeenCalled();
  });

  it('validates password mismatch and complexity', () => {
    const handleChangePassword = vi.fn();
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const inputs = screen.getAllByPlaceholderText(/••••••••••••|At least 8 characters|Repeat new password/i);
    const [currentInput, newInput, confirmInput] = inputs;

    fireEvent.change(currentInput, { target: { value: 'CurrentPass123!' } });
    fireEvent.change(newInput, { target: { value: 'Weakpass' } }); // Missing number/symbol
    fireEvent.change(confirmInput, { target: { value: 'DifferentPass' } });

    const submitBtn = screen.getByRole('button', { name: /Update Password/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Password must include uppercase, lowercase, and a number or symbol/i)).toBeInTheDocument();
    expect(screen.getByText(/Passwords do not match/i)).toBeInTheDocument();
    expect(handleChangePassword).not.toHaveBeenCalled();
  });

  it('successfully submits valid password change', async () => {
    const handleChangePassword = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileSecurityTab profile={sampleProfile} onChangePassword={handleChangePassword} />);

    const inputs = screen.getAllByPlaceholderText(/••••••••••••|At least 8 characters|Repeat new password/i);
    const [currentInput, newInput, confirmInput] = inputs;

    fireEvent.change(currentInput, { target: { value: 'CurrentPass123!' } });
    fireEvent.change(newInput, { target: { value: 'NewSecurePass456#' } });
    fireEvent.change(confirmInput, { target: { value: 'NewSecurePass456#' } });

    const submitBtn = screen.getByRole('button', { name: /Update Password/i });
    fireEvent.click(submitBtn);

    expect(handleChangePassword).toHaveBeenCalledWith({
      currentPassword: 'CurrentPass123!',
      newPassword: 'NewSecurePass456#',
      confirmPassword: 'NewSecurePass456#',
    });
  });
});


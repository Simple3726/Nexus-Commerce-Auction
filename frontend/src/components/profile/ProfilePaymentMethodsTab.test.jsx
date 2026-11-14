import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfilePaymentMethodsTab } from './ProfilePaymentMethodsTab';

describe('ProfilePaymentMethodsTab', () => {
  const sampleProfile = {
    fullName: 'Nguyen Van Dat',
    paymentMethods: [
      {
        id: 'pm-1',
        paymentType: 'BANK_ACCOUNT',
        label: 'Tài khoản nhận hoàn cọc',
        bankCode: 'VCB',
        bankName: 'Vietcombank - Ngân hàng TMCP Ngoại thương Việt Nam',
        accountNumber: '1029384756',
        maskedAccountNumber: '•••• •••• 4756',
        accountHolderName: 'NGUYEN VAN DAT',
        branchName: 'Chi nhánh TP. Hồ Chí Minh',
        vietQrUrl: 'https://img.vietqr.io/image/VCB-1029384756-compact2.png?accountName=NGUYEN%20VAN%20DAT',
        isDefault: true,
        isVerified: true,
      },
    ],
  };

  it('renders saved bank account with masked account number and VietQR preview button', () => {
    render(<ProfilePaymentMethodsTab profile={sampleProfile} />);

    expect(screen.getByText('Tài khoản nhận hoàn cọc')).toBeInTheDocument();
    expect(screen.getByText('•••• •••• 4756')).toBeInTheDocument();
    expect(screen.getByText('NGUYEN VAN DAT')).toBeInTheDocument();
    expect(screen.getByText('VietQR')).toBeInTheDocument();
  });

  it('allows adding a new bank account and normalizes account holder name to uppercase without accents', async () => {
    const onAddPaymentMethod = vi.fn().mockResolvedValue({ success: true });

    render(
      <ProfilePaymentMethodsTab
        profile={sampleProfile}
        onAddPaymentMethod={onAddPaymentMethod}
      />
    );

    fireEvent.click(screen.getByText('Thêm tài khoản ngân hàng'));

    const acctInput = screen.getByLabelText(/Số tài khoản/i);
    fireEvent.change(acctInput, { target: { name: 'accountNumber', value: '1903 8475 61' } });

    const holderInput = screen.getByLabelText(/Chủ tài khoản/i);
    fireEvent.change(holderInput, { target: { name: 'accountHolderName', value: 'Nguyễn Văn Đạt' } });

    fireEvent.click(screen.getByText('Lưu tài khoản ngân hàng'));

    await waitFor(() => {
      expect(onAddPaymentMethod).toHaveBeenCalledWith(
        expect.objectContaining({
          bankCode: 'VCB',
          accountNumber: '1903847561',
          accountHolderName: 'NGUYEN VAN DAT',
        })
      );
    });
  });

  it('allows selecting a custom card color theme in the modal', async () => {
    const onAddPaymentMethod = vi.fn().mockResolvedValue({ success: true });

    render(
      <ProfilePaymentMethodsTab
        profile={sampleProfile}
        onAddPaymentMethod={onAddPaymentMethod}
      />
    );

    fireEvent.click(screen.getByText('Thêm tài khoản ngân hàng'));

    fireEvent.change(screen.getByLabelText(/Số tài khoản/i), {
      target: { name: 'accountNumber', value: '9876543210' },
    });
    fireEvent.change(screen.getByLabelText(/Chủ tài khoản/i), {
      target: { name: 'accountHolderName', value: 'LE VAN B' },
    });

    // Select the "Xanh Đại Dương" theme swatch
    const cyanSwatch = screen.getByLabelText('Xanh Đại Dương');
    fireEvent.click(cyanSwatch);

    fireEvent.click(screen.getByText('Lưu tài khoản ngân hàng'));

    await waitFor(() => {
      expect(onAddPaymentMethod).toHaveBeenCalledWith(
        expect.objectContaining({
          accountNumber: '9876543210',
          accountHolderName: 'LE VAN B',
          cardColor: 'cyan-wave',
        })
      );
    });
  });

  it('allows opening card details and switching theme', async () => {
    const onUpdatePaymentMethod = vi.fn().mockResolvedValue({ success: true });

    render(
      <ProfilePaymentMethodsTab
        profile={sampleProfile}
        onUpdatePaymentMethod={onUpdatePaymentMethod}
      />
    );

    // Click the card to open detail modal
    fireEvent.click(screen.getByRole('button', { name: /Chi tiết tài khoản/i }));

    expect(screen.getByText('Chi tiết tài khoản ngân hàng')).toBeInTheDocument();

    // Click "Đổi màu" in detail modal
    fireEvent.click(screen.getByRole('button', { name: /Đổi màu/i }));

    expect(screen.getByText('Đổi màu sắc thẻ:')).toBeInTheDocument();

    // Click "Hồng Ánh Tím" swatch
    const magentaBtn = screen.getByRole('button', { name: 'Hồng Ánh Tím' });
    fireEvent.click(magentaBtn);

    await waitFor(() => {
      expect(onUpdatePaymentMethod).toHaveBeenCalledWith(
        'pm-1',
        expect.objectContaining({
          id: 'pm-1',
          cardColor: 'magenta-flow',
        })
      );
    });
  });

  it('allows deleting bank account from edit modal with confirmation prompt', async () => {
    const onDeletePaymentMethod = vi.fn().mockResolvedValue({ success: true });

    render(
      <ProfilePaymentMethodsTab
        profile={sampleProfile}
        onDeletePaymentMethod={onDeletePaymentMethod}
      />
    );

    // Click card to open detail modal
    fireEvent.click(screen.getByRole('button', { name: /Chi tiết tài khoản/i }));

    // Click "Sửa" in detail modal to open edit modal
    fireEvent.click(screen.getByRole('button', { name: /Sửa/i }));

    expect(screen.getByText('Cập nhật tài khoản ngân hàng')).toBeInTheDocument();

    // Click "Xóa tài khoản này" in edit modal
    const deleteBtn = screen.getByRole('button', { name: /Xóa tài khoản này/i });
    fireEvent.click(deleteBtn);

    // Verify confirmation prompt is displayed
    expect(screen.getByText('Xác nhận xóa tài khoản ngân hàng?')).toBeInTheDocument();

    // Click "Xác nhận xóa"
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận xóa' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onDeletePaymentMethod).toHaveBeenCalledWith('pm-1');
    });
  });
});


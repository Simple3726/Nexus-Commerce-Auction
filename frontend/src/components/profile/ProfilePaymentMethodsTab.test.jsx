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
});


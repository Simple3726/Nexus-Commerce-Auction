import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CheckoutSelectAddressModal } from './CheckoutSelectAddressModal';

describe('CheckoutSelectAddressModal Component', () => {
  const mockAddresses = [
    {
      id: 'addr-1',
      tag: 'Nhà riêng (TP. Hồ Chí Minh)',
      label: 'Nhà riêng (TP. Hồ Chí Minh)',
      fullName: 'Khánh Văn',
      phone: '0369164703',
      street: 'Đường D1, Phường Tăng Nhơn Phú',
      city: 'Thành phố Hồ Chí Minh',
      isDefault: true,
    },
    {
      id: 'addr-2',
      tag: 'Bưu điện thành phố',
      label: 'Bưu điện thành phố',
      fullName: 'Khánh Văn',
      phone: '0369164703',
      street: '2 Công trường Công xã Paris',
      city: 'Thành phố Hồ Chí Minh',
      isDefault: false,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with list of saved addresses when open', () => {
    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={vi.fn()}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={vi.fn()}
      />
    );

    expect(screen.getByText('Địa chỉ nhận hàng đã lưu')).toBeInTheDocument();
    expect(screen.getByText('Nhà riêng (TP. Hồ Chí Minh)')).toBeInTheDocument();
    expect(screen.getByText('Bưu điện thành phố')).toBeInTheDocument();
    expect(screen.getByText('Mặc định')).toBeInTheDocument();
  });

  it('selects an address on click and triggers onSelectAddress on confirm', () => {
    const onSelectAddress = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={onClose}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={onSelectAddress}
      />
    );

    // Click on the second card
    fireEvent.click(screen.getByText('Bưu điện thành phố'));

    // Click "Giao đến địa chỉ này"
    const confirmBtn = screen.getByRole('button', { name: /Giao đến địa chỉ này/i });
    fireEvent.click(confirmBtn);

    expect(onSelectAddress).toHaveBeenCalledWith(mockAddresses[1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('immediately confirms and closes on double-click on an address card', () => {
    const onSelectAddress = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={onClose}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={onSelectAddress}
      />
    );

    const secondCard = screen.getByText('Bưu điện thành phố').closest('div[class*="rounded-xl"]');
    fireEvent.doubleClick(secondCard);

    expect(onSelectAddress).toHaveBeenCalledWith(mockAddresses[1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('opens add address modal when clicking "Thêm địa chỉ mới"', () => {
    const onOpenAddAddressModal = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={onClose}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={vi.fn()}
        onOpenAddAddressModal={onOpenAddAddressModal}
      />
    );

    const addBtn = screen.getByRole('button', { name: /Thêm địa chỉ mới/i });
    fireEvent.click(addBtn);

    expect(onOpenAddAddressModal).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('triggers onEditAddress when clicking "Chỉnh sửa" button on an address card', () => {
    const onEditAddress = vi.fn();

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={vi.fn()}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={vi.fn()}
        onEditAddress={onEditAddress}
      />
    );

    const editButtons = screen.getAllByRole('button', { name: /Chỉnh sửa/i });
    expect(editButtons.length).toBe(2);

    fireEvent.click(editButtons[0]);
    expect(onEditAddress).toHaveBeenCalledWith(mockAddresses[0]);
  });

  it('triggers onDeleteAddress when clicking "Xóa" button on an address card after confirmation', async () => {
    const onDeleteAddress = vi.fn().mockResolvedValue();
    const originalConfirm = window.confirm;
    window.confirm = vi.fn().mockReturnValue(true);

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={vi.fn()}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={vi.fn()}
        onDeleteAddress={onDeleteAddress}
      />
    );

    const deleteButtons = screen.getAllByRole('button', { name: /Xóa/i });
    expect(deleteButtons.length).toBe(2);

    await act(async () => {
      fireEvent.click(deleteButtons[0]);
    });
    expect(window.confirm).toHaveBeenCalled();
    expect(onDeleteAddress).toHaveBeenCalledWith('addr-1');

    window.confirm = originalConfirm;
  });

  it('does not trigger onDeleteAddress if user cancels confirmation', async () => {
    const onDeleteAddress = vi.fn().mockResolvedValue();
    const originalConfirm = window.confirm;
    window.confirm = vi.fn().mockReturnValue(false);

    render(
      <CheckoutSelectAddressModal
        isOpen={true}
        onClose={vi.fn()}
        addresses={mockAddresses}
        selectedAddressId="addr-1"
        onSelectAddress={vi.fn()}
        onDeleteAddress={onDeleteAddress}
      />
    );

    const deleteButtons = screen.getAllByRole('button', { name: /Xóa/i });
    await act(async () => {
      fireEvent.click(deleteButtons[0]);
    });
    expect(window.confirm).toHaveBeenCalled();
    expect(onDeleteAddress).not.toHaveBeenCalled();

    window.confirm = originalConfirm;
  });
});


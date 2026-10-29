import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProfileAddressesTab } from './ProfileAddressesTab';

describe('ProfileAddressesTab Component', () => {
  const sampleProfile = {
    addresses: [
      {
        id: 'addr-1',
        label: 'Home (Hanoi)',
        recipientName: 'Alexander Vance',
        phone: '0987654321',
        addressLine: '123 Tran Hung Dao',
        ward: 'Cua Nam',
        city: 'Hanoi',
        country: 'Vietnam',
        isDefault: true,
      },
    ],
  };

  it('renders existing addresses list', () => {
    render(<ProfileAddressesTab profile={sampleProfile} />);

    expect(screen.getByText('Home (Hanoi)')).toBeInTheDocument();
    expect(screen.getByText('Alexander Vance')).toBeInTheDocument();
    expect(screen.getByText('Primary Address')).toBeInTheDocument();
  });

  it('validates address modal fields when empty and prevents submit', () => {
    const handleAddAddress = vi.fn();
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    // Open Modal
    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    expect(screen.getByText('Add New Shipping Address')).toBeInTheDocument();

    // Click submit with empty form
    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    expect(screen.getByText(/Address label is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Recipient name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Primary phone number is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Street address is required/i)).toBeInTheDocument();
    expect(screen.getByText(/City \/ Province is required/i)).toBeInTheDocument();
    expect(handleAddAddress).not.toHaveBeenCalled();
  });

  it('submits valid shipping address successfully', async () => {
    const handleAddAddress = vi.fn().mockResolvedValue({ success: true });
    render(<ProfileAddressesTab profile={sampleProfile} onAddAddress={handleAddAddress} />);

    const addBtn = screen.getByRole('button', { name: /Add New Address/i });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i), { target: { value: 'Office' } });
    fireEvent.change(screen.getByPlaceholderText(/Full name/i), { target: { value: 'Alex Vance' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/House \/ building number/i), { target: { value: '456 Le Duan St' } });
    fireEvent.change(screen.getByPlaceholderText(/City \/ Province/i), { target: { value: 'Danang' } });

    const saveBtn = screen.getByRole('button', { name: /Save Address/i });
    fireEvent.click(saveBtn);

    expect(handleAddAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Office',
        recipientName: 'Alex Vance',
        phone: '0912345678',
        addressLine: '456 Le Duan St',
        city: 'Danang',
      })
    );
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import * as userApi from '../../api/user';
import * as vietnamProvincesApi from '../../api/vietnamProvinces';

vi.mock('../../api/user', () => ({
  addAddress: vi.fn(),
  autocompleteAddress: vi.fn().mockResolvedValue([]),
  extractSuggestedAddressLabel: vi.fn().mockReturnValue(null),
  getPlaceDetail: vi.fn().mockResolvedValue(null),
  reverseGeocode: vi.fn().mockResolvedValue(null),
}));

describe('CheckoutAddAddressModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with title, interactive map, and address fields when open', () => {
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
        defaultRecipient="Mai Văn Khánh"
        defaultPhone="0912345678"
      />
    );

    expect(screen.getByText('Add New Shipping Address')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Mai Văn Khánh')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0912345678')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/House number, building, street/i)).toBeInTheDocument();
  });

  it('validates required fields when submitting empty form', async () => {
    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    const saveBtn = screen.getByRole('button', { name: /Save & Use This Address/i });
    fireEvent.click(saveBtn);

    expect(screen.getAllByText(/Recipient name is required/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Primary phone number is required/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Street address is required/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/City \/ Province is required/i).length).toBeGreaterThanOrEqual(1);
  });

  it('submits valid address, calls addAddress API, and triggers onAddressAdded', async () => {
    const mockCreated = {
      id: '55555555-5555-5555-5555-555555555555',
      label: 'Office',
      recipientName: 'Mai Văn Khánh',
      phone: '0912345678',
      province: 'Thành phố Hồ Chí Minh',
      streetAddress: 'Bitexco Tower, 2 Hải Triều',
      fullAddress: 'Bitexco Tower, 2 Hải Triều, Thành phố Hồ Chí Minh',
      isDefault: true,
    };
    userApi.addAddress.mockResolvedValueOnce(mockCreated);

    const onAddressAdded = vi.fn();
    const onClose = vi.fn();

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={onClose}
        onAddressAdded={onAddressAdded}
      />
    );

    // Switch to manual location mode to easily type city
    const manualBtn = screen.getByRole('button', { name: /Nhập tự do \(Manual\)/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Home \(Hanoi\)/i), { target: { value: 'Office' } });
    fireEvent.change(screen.getByPlaceholderText(/Full name/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/House number, building, street/i), {
      target: { value: 'Bitexco Tower, 2 Hải Triều' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Thành phố Hồ Chí Minh/i), {
      target: { value: 'Thành phố Hồ Chí Minh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Save & Use This Address/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(userApi.addAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Office',
          recipientName: 'Mai Văn Khánh',
          phone: '0912345678',
          addressLine: 'Bitexco Tower, 2 Hải Triều',
          city: 'Thành phố Hồ Chí Minh',
        })
      );
      expect(onAddressAdded).toHaveBeenCalledWith(mockCreated);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('displays error banner if addAddress API call fails', async () => {
    userApi.addAddress.mockRejectedValueOnce(new Error('USR_ADDRESS_LIMIT_EXCEEDED: Address limit reached'));

    render(
      <CheckoutAddAddressModal
        isOpen={true}
        onClose={vi.fn()}
        onAddressAdded={vi.fn()}
      />
    );

    const manualBtn = screen.getByRole('button', { name: /Nhập tự do \(Manual\)/i });
    fireEvent.click(manualBtn);

    fireEvent.change(screen.getByPlaceholderText(/Full name/i), { target: { value: 'Mai Văn Khánh' } });
    fireEvent.change(screen.getByPlaceholderText('0987654321'), { target: { value: '0912345678' } });
    fireEvent.change(screen.getByPlaceholderText(/House number, building, street/i), {
      target: { value: 'Bitexco Tower, 2 Hải Triều' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Thành phố Hồ Chí Minh/i), {
      target: { value: 'Thành phố Hồ Chí Minh' },
    });

    const saveBtn = screen.getByRole('button', { name: /Save & Use This Address/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Address limit reached/i)).toBeInTheDocument();
    });
  });
});


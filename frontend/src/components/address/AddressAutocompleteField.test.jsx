import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AddressAutocompleteField } from './AddressAutocompleteField';
import { formatAddressVerificationError } from './addressVerificationError';
import * as userApi from '../../api/user';

describe('AddressAutocompleteField Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('disables street input until province and ward are selected', () => {
    render(
      <AddressAutocompleteField
        province=""
        ward=""
        value=""
        addressDetail=""
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onAddressDetailChange={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Vui lòng chọn Tỉnh\/Thành phố và Phường\/Xã/i);
    expect(input).toBeDisabled();
    expect(screen.getByText(/Chọn Tỉnh\/TP và Phường\/Xã trước/i)).toBeInTheDocument();
  });

  it('fetches scoped suggestions and calls onSelectSuggestion without inventing VERIFIED status', async () => {
    const spy = vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'place-ben-thanh-123',
        mainText: '123 Đường Lê Lợi',
        secondaryText: 'Phường Bến Thành, Thành phố Hồ Chí Minh',
        streetAddress: '123 Đường Lê Lợi',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Bến Thành',
        latitude: 10.77251,
        longitude: 106.69802,
        provider: 'GOOGLE_PLACES',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);

    const onSelectSuggestion = vi.fn();
    const onStreetTextChange = vi.fn();

    render(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        provinceCode="VN-79"
        ward="Phường Bến Thành"
        wardCode="VN-79-26737"
        value=""
        addressDetail=""
        onStreetTextChange={onStreetTextChange}
        onSelectSuggestion={onSelectSuggestion}
        onAddressDetailChange={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập số nhà, tên đường/i);
    fireEvent.change(input, { target: { value: '123 Lê Lợi' } });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        '123 Lê Lợi',
        expect.objectContaining({
          province: 'Thành phố Hồ Chí Minh',
          ward: 'Phường Bến Thành',
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26737',
        })
      );
    });

    const option = await screen.findByText('123 Đường Lê Lợi');
    fireEvent.mouseDown(option);

    await waitFor(() => {
      expect(onSelectSuggestion).toHaveBeenCalledWith(
        expect.objectContaining({
          placeId: 'place-ben-thanh-123',
          streetAddress: '123 Đường Lê Lợi',
        })
      );
    });
    expect(screen.queryByText('Đã xác minh')).not.toBeInTheDocument();
  });

  it('shows clear Vietnamese error when provider returns NOT_FOUND, OUT_OF_WARD, or LOW_PRECISION', () => {
    expect(formatAddressVerificationError('USR_ADDRESS_OUT_OF_WARD_BOUNDARY')).toMatch(
      /không nằm trong Phường \/ Xã/i
    );
    expect(formatAddressVerificationError('USR_ADDRESS_PRECISION_TOO_LOW')).toMatch(
      /chưa đủ độ chính xác/i
    );
    expect(formatAddressVerificationError('USR_ADDRESS_PLACE_NOT_FOUND')).toMatch(
      /Không tìm thấy địa điểm/i
    );
  });

  it('silently falls back to manual entry without warning banner when provider is unavailable', async () => {
    const autoSpy = vi.spyOn(userApi, 'autocompleteAddress').mockRejectedValue({
      code: 'USR_ADDRESS_PROVIDER_UNAVAILABLE',
      message: 'Provider unavailable',
    });

    render(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        provinceCode="VN-79"
        ward="Phường Bến Thành"
        wardCode="VN-79-26737"
        value=""
        addressDetail=""
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onAddressDetailChange={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập số nhà, tên đường/i);
    fireEvent.change(input, { target: { value: '123 Lê Lợi' } });

    await waitFor(() => {
      expect(autoSpy).toHaveBeenCalled();
    });
    expect(
      screen.queryByText(/Nhà cung cấp xác minh địa chỉ hiện chưa khả dụng/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('allows editing separate addressDetail without invalidating selected providerPlaceId', () => {
    const onAddressDetailChange = vi.fn();
    render(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        ward="Phường Bến Thành"
        value="123 Đường Lê Lợi"
        addressDetail="Tầng 2"
        providerPlaceId="place-ben-thanh-123"
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onAddressDetailChange={onAddressDetailChange}
      />
    );

    expect(screen.getByText(/Đã chọn gợi ý/i)).toBeInTheDocument();
    const detailInput = screen.getByPlaceholderText(/Tòa A, Tầng 5/i);
    fireEvent.change(detailInput, { target: { value: 'Tầng 5, Phòng 502' } });
    expect(onAddressDetailChange).toHaveBeenCalledWith('Tầng 5, Phòng 502');
  });

  it('always resolves getPlaceDetail with purpose and addressDetail even when suggestion has coordinates, and supports VIETMAP/SHADOW without token', async () => {
    const autoSpy = vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([
      {
        placeId: 'vietmap-ref-001',
        mainText: '77 Nguyễn Huệ',
        secondaryText: 'Phường Bến Nghé, Thành phố Hồ Chí Minh',
        streetAddress: '77 Nguyễn Huệ',
        province: 'Thành phố Hồ Chí Minh',
        ward: 'Phường Bến Nghé',
        latitude: 10.7745,
        longitude: 106.7035,
        provider: 'VIETMAP',
        precision: 'ROOFTOP',
        authoritative: true,
      },
    ]);
    const detailSpy = vi
      .spyOn(userApi, 'getPlaceDetail')
      .mockResolvedValueOnce({
        placeId: 'vietmap-ref-001',
        streetAddress: '77 Nguyễn Huệ',
        latitude: 10.7745,
        longitude: 106.7035,
        provider: 'VIETMAP',
        verificationToken: 'hmac-store-tok-1',
      })
      .mockResolvedValueOnce({
        placeId: 'vietmap-ref-001',
        streetAddress: '77 Nguyễn Huệ',
        latitude: 10.7745,
        longitude: 106.7035,
        provider: 'VIETMAP',
        verificationToken: null,
      });

    const onSelectSuggestion = vi.fn();
    const { rerender } = render(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        provinceCode="VN-79"
        ward="Phường Bến Nghé"
        wardCode="VN-79-26735"
        purpose="STORE_REGISTRATION"
        value=""
        addressDetail="Kho B2"
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={onSelectSuggestion}
        onAddressDetailChange={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập số nhà, tên đường/i);
    fireEvent.change(input, { target: { value: '77 Nguyễn Huệ' } });
    fireEvent.mouseDown(await screen.findByText('77 Nguyễn Huệ'));

    let firstSessionToken;
    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith(
        'vietmap-ref-001',
        expect.objectContaining({
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26735',
          purpose: 'STORE_REGISTRATION',
          addressDetail: 'Kho B2',
          sessionToken: expect.any(String),
        })
      );
      firstSessionToken = autoSpy.mock.calls[0][1].sessionToken;
      expect(detailSpy.mock.calls[0][1].sessionToken).toBe(firstSessionToken);
      expect(onSelectSuggestion).toHaveBeenCalledWith(
        expect.objectContaining({
          placeId: 'vietmap-ref-001',
          verificationToken: 'hmac-store-tok-1',
        })
      );
    });

    // SHADOW/no-token response still resolves coordinates cleanly and resets sessionToken on next search
    rerender(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        provinceCode="VN-79"
        ward="Phường Bến Nghé"
        wardCode="VN-79-26735"
        purpose="USER_ADDRESS"
        value=""
        addressDetail=""
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={onSelectSuggestion}
        onAddressDetailChange={vi.fn()}
      />
    );
    fireEvent.change(input, { target: { value: '77 Nguyễn Huệ Shadow' } });
    fireEvent.mouseDown(await screen.findByText('77 Nguyễn Huệ'));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenLastCalledWith(
        'vietmap-ref-001',
        expect.objectContaining({
          provinceCode: 'VN-79',
          wardCode: 'VN-79-26735',
          purpose: 'USER_ADDRESS',
          addressDetail: '',
          sessionToken: expect.any(String),
        })
      );
      const secondSessionToken = detailSpy.mock.calls[1][1].sessionToken;
      expect(secondSessionToken).not.toBe(firstSessionToken);
      expect(onSelectSuggestion).toHaveBeenLastCalledWith(
        expect.objectContaining({
          placeId: 'vietmap-ref-001',
          verificationToken: null,
        })
      );
    });
  });

  it('enforces 3-character threshold, 400ms debounce, and renders PIN_CONFIRMED badge', async () => {
    const autoSpy = vi.spyOn(userApi, 'autocompleteAddress').mockResolvedValue([]);

    render(
      <AddressAutocompleteField
        province="Thành phố Hồ Chí Minh"
        provinceCode="VN-79"
        ward="Phường Bến Thành"
        wardCode="VN-79-26743"
        value="123 Hẻm 5"
        addressDetail=""
        verificationStatus="PIN_CONFIRMED"
        onStreetTextChange={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onAddressDetailChange={vi.fn()}
      />
    );

    expect(screen.getByText(/Đã xác nhận ghim bản đồ/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Nhập số nhà, tên đường/i);
    fireEvent.change(input, { target: { value: '12' } });
    await new Promise((r) => setTimeout(r, 450));
    expect(autoSpy).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '123 Lê' } });
    await waitFor(() => expect(autoSpy).toHaveBeenCalledTimes(1));
  });
});

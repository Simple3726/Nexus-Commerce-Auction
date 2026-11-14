import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProfilePersonalInfoTab } from './ProfilePersonalInfoTab';

describe('ProfilePersonalInfoTab Component', () => {
  const sampleProfile = {
    fullName: 'Nguyễn Minh Quân',
    alias: 'Minh Quân',
    dob: '2005-02-08',
    gender: 'Male',
    phone: '0987654321',
    email: 'minhquan@nexus.vn',
    residences: 'Hà Nội, Việt Nam',
    bio: 'Đam mê đồng hồ cơ khí và sưu tầm nghệ thuật.',
    idCardNumber: '001092******',
  };

  it('renders fixed read-only profile by default in Vietnamese', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} />);

    expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();
    expect(screen.getByText('Minh Quân')).toBeInTheDocument();
    expect(screen.getAllByText('08/02/2005').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('0987654321')).toBeInTheDocument();
    expect(screen.getByText('minhquan@nexus.vn')).toBeInTheDocument();
    expect(screen.getByText('Hà Nội, Việt Nam')).toBeInTheDocument();
    expect(screen.getByText('Đam mê đồng hồ cơ khí và sưu tầm nghệ thuật.')).toBeInTheDocument();

    const editButtons = screen.getAllByRole('button', { name: /Chỉnh sửa/i });
    expect(editButtons.length).toBeGreaterThanOrEqual(1);

    expect(screen.queryByRole('button', { name: /Lưu thay đổi/i })).not.toBeInTheDocument();
  });

  it('switches to edit mode on clicking "Chỉnh sửa" and reverts on "Hủy"', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} />);

    const editBtn = screen.getAllByRole('button', { name: /Chỉnh sửa/i })[0];
    fireEvent.click(editBtn);

    expect(screen.getByDisplayValue('Nguyễn Minh Quân')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lưu thay đổi/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));

    expect(screen.queryByDisplayValue('Nguyễn Minh Quân')).not.toBeInTheDocument();
    expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Chỉnh sửa/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders Date of Birth ordered with Day first, Month second, and Year third in edit mode', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} initialIsEditing={true} />);

    expect(screen.getByText(/\(Ngày \/ Tháng \/ Năm\)/i)).toBeInTheDocument();
    expect(screen.getByText('08/02/2005')).toBeInTheDocument();

    const daySelect = screen.getByLabelText('Ngày sinh');
    const monthSelect = screen.getByLabelText('Tháng sinh');
    const yearSelect = screen.getByLabelText('Năm sinh');

    expect(daySelect).toBeInTheDocument();
    expect(monthSelect).toBeInTheDocument();
    expect(yearSelect).toBeInTheDocument();

    expect(daySelect.value).toBe('08');
    expect(monthSelect.value).toBe('02');
    expect(yearSelect.value).toBe('2005');
  });

  it('updates dob correctly when day, month, or year is modified', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const daySelect = screen.getByLabelText('Ngày sinh');
    const monthSelect = screen.getByLabelText('Tháng sinh');
    const yearSelect = screen.getByLabelText('Năm sinh');

    fireEvent.change(daySelect, { target: { value: '15' } });
    fireEvent.change(monthSelect, { target: { value: '09' } });
    fireEvent.change(yearSelect, { target: { value: '1998' } });

    expect(screen.getByText('15/09/1998')).toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        dob: '1998-09-15',
      })
    );
  });

  it('allows editing display name, phone, location, about bio, and citizen ID', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const aliasInput = screen.getByDisplayValue('Minh Quân');
    const phoneInput = screen.getByDisplayValue('0987654321');
    const locationInput = screen.getByDisplayValue('Hà Nội, Việt Nam');
    const bioInput = screen.getByDisplayValue('Đam mê đồng hồ cơ khí và sưu tầm nghệ thuật.');
    const idCardInput = screen.getByDisplayValue('001092******');

    fireEvent.change(aliasInput, { target: { value: 'Quân Sưu Tầm' } });
    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    fireEvent.change(locationInput, { target: { value: 'Đà Nẵng, Việt Nam' } });
    fireEvent.change(bioInput, { target: { value: 'Giới thiệu mới về bộ sưu tập' } });
    fireEvent.change(idCardInput, { target: { value: '079201009999' } });

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        alias: 'Quân Sưu Tầm',
        phone: '0912345678',
        residences: 'Đà Nẵng, Việt Nam',
        bio: 'Giới thiệu mới về bộ sưu tập',
        idCardNumber: '079201009999',
      })
    );
  });

  it('prevents submission and displays inline validation error when full name is empty', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const fullNameInput = screen.getByDisplayValue('Nguyễn Minh Quân');
    fireEvent.change(fullNameInput, { target: { value: '' } });
    fireEvent.blur(fullNameInput);

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Vui lòng nhập họ và tên hợp pháp/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });

  it('prevents submission when phone number is invalid format', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const phoneInput = screen.getByDisplayValue('0987654321');
    fireEvent.change(phoneInput, { target: { value: '123' } });
    fireEvent.blur(phoneInput);

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Vui lòng nhập số điện thoại hợp lệ/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });

  it('prevents submission when email is invalid', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const emailInput = screen.getByDisplayValue('minhquan@nexus.vn');
    fireEvent.change(emailInput, { target: { value: 'khong-hop-le' } });
    fireEvent.blur(emailInput);

    const saveButton = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Vui lòng nhập địa chỉ email hợp lệ/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });
});

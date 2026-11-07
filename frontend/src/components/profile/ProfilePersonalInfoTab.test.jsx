import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProfilePersonalInfoTab } from './ProfilePersonalInfoTab';

describe('ProfilePersonalInfoTab Component', () => {
  const sampleProfile = {
    fullName: 'Alexander Vance',
    alias: 'Alex Vance',
    dob: '2005-02-08',
    gender: 'Male',
    phone: '0987654321',
    email: 'alex@example.com',
    residences: 'Hanoi, Vietnam',
    bio: 'Horology enthusiast & art collector.',
    idCardNumber: '001092******',
  };

  it('renders fixed read-only profile by default without Reset and Save Changes buttons', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} />);

    // Shows static information
    expect(screen.getByText('Alexander Vance')).toBeInTheDocument();
    expect(screen.getByText('Alex Vance')).toBeInTheDocument();
    expect(screen.getAllByText('08/02/2005').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('0987654321')).toBeInTheDocument();
    expect(screen.getByText('alex@example.com')).toBeInTheDocument();
    expect(screen.getByText('Hanoi, Vietnam')).toBeInTheDocument();
    expect(screen.getByText('Horology enthusiast & art collector.')).toBeInTheDocument();

    // Verify "Chỉnh sửa" button is displayed
    const editButtons = screen.getAllByRole('button', { name: /Chỉnh sửa/i });
    expect(editButtons.length).toBeGreaterThanOrEqual(1);

    // Verify "Reset" and "Save Changes" are NOT displayed in default view
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Changes/i })).not.toBeInTheDocument();
  });

  it('switches to edit mode on clicking "Chỉnh sửa" and reverts on "Hủy"', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} />);

    // Click "Chỉnh sửa"
    const editBtn = screen.getAllByRole('button', { name: /Chỉnh sửa/i })[0];
    fireEvent.click(editBtn);

    // Now edit form is visible
    expect(screen.getByDisplayValue('Alexander Vance')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save Changes/i })).toBeInTheDocument();

    // Click "Hủy"
    fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));

    // Reverts back to static view
    expect(screen.queryByDisplayValue('Alexander Vance')).not.toBeInTheDocument();
    expect(screen.getByText('Alexander Vance')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Chỉnh sửa/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders Date of Birth ordered with Day first, Month second, and Year third in edit mode', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} initialIsEditing={true} />);

    // Date of Birth label shows Day / Month / Year guidance
    expect(screen.getByText(/Date of Birth/i)).toBeInTheDocument();
    expect(screen.getByText(/\(Day \/ Month \/ Year\)/i)).toBeInTheDocument();

    // The DD/MM/YYYY preview badge should display day first: 08/02/2005
    expect(screen.getByText('08/02/2005')).toBeInTheDocument();

    // Check selects existence and ordering
    const daySelect = screen.getByLabelText('Day of Birth');
    const monthSelect = screen.getByLabelText('Month of Birth');
    const yearSelect = screen.getByLabelText('Year of Birth');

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

    const daySelect = screen.getByLabelText('Day of Birth');
    const monthSelect = screen.getByLabelText('Month of Birth');
    const yearSelect = screen.getByLabelText('Year of Birth');

    fireEvent.change(daySelect, { target: { value: '15' } });
    fireEvent.change(monthSelect, { target: { value: '09' } });
    fireEvent.change(yearSelect, { target: { value: '1998' } });

    // The badge should reflect DD/MM/YYYY: 15/09/1998
    expect(screen.getByText('15/09/1998')).toBeInTheDocument();

    // Submit the form
    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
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

    const aliasInput = screen.getByDisplayValue('Alex Vance');
    const phoneInput = screen.getByDisplayValue('0987654321');
    const locationInput = screen.getByDisplayValue('Hanoi, Vietnam');
    const bioInput = screen.getByDisplayValue('Horology enthusiast & art collector.');
    const idCardInput = screen.getByDisplayValue('001092******');

    fireEvent.change(aliasInput, { target: { value: 'New Alias' } });
    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    fireEvent.change(locationInput, { target: { value: 'Danang, Vietnam' } });
    fireEvent.change(bioInput, { target: { value: 'New bio description' } });
    fireEvent.change(idCardInput, { target: { value: '079201009999' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        alias: 'New Alias',
        phone: '0912345678',
        residences: 'Danang, Vietnam',
        bio: 'New bio description',
        idCardNumber: '079201009999',
      })
    );
  });

  it('prevents submission and displays inline validation error when full name is empty', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const fullNameInput = screen.getByDisplayValue('Alexander Vance');
    fireEvent.change(fullNameInput, { target: { value: '' } });
    fireEvent.blur(fullNameInput);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Full legal name is required/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });

  it('prevents submission when phone number is invalid format', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const phoneInput = screen.getByDisplayValue('0987654321');
    fireEvent.change(phoneInput, { target: { value: '123' } });
    fireEvent.blur(phoneInput);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Please enter a valid phone number/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });

  it('prevents submission when email is invalid', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} initialIsEditing={true} />);

    const emailInput = screen.getByDisplayValue('alex@example.com');
    fireEvent.change(emailInput, { target: { value: 'not-an-email' } });
    fireEvent.blur(emailInput);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Please enter a valid email address/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });
});

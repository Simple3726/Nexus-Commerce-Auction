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

  it('renders Date of Birth ordered with Day first, Month second, and Year third', () => {
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={vi.fn()} />);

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
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} />);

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

  it('allows editing display name, phone, location, and about bio', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} />);

    const aliasInput = screen.getByDisplayValue('Alex Vance');
    const phoneInput = screen.getByDisplayValue('0987654321');
    const locationInput = screen.getByDisplayValue('Hanoi, Vietnam');
    const bioInput = screen.getByDisplayValue('Horology enthusiast & art collector.');

    fireEvent.change(aliasInput, { target: { value: 'New Alias' } });
    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    fireEvent.change(locationInput, { target: { value: 'Danang, Vietnam' } });
    fireEvent.change(bioInput, { target: { value: 'New bio description' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        alias: 'New Alias',
        phone: '0912345678',
        residences: 'Danang, Vietnam',
        bio: 'New bio description',
      })
    );
  });

  it('prevents submission and displays inline validation error when full name is empty', () => {
    const handleSave = vi.fn();
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} />);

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
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} />);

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
    render(<ProfilePersonalInfoTab profile={sampleProfile} onSave={handleSave} />);

    const emailInput = screen.getByDisplayValue('alex@example.com');
    fireEvent.change(emailInput, { target: { value: 'not-an-email' } });
    fireEvent.blur(emailInput);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Please enter a valid email address/i)).toBeInTheDocument();
    expect(handleSave).not.toHaveBeenCalled();
  });
});

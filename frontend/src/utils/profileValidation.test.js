import { describe, it, expect } from 'vitest';
import {
  validateFullName,
  validateAlias,
  validateEmail,
  validatePhone,
  validateDob,
  validateResidences,
  validateBio,
  validatePersonalInfoForm,
  checkPasswordStrength,
  validatePasswordChangeForm,
  validateShippingAddressForm,
} from './profileValidation';

describe('profileValidation Utility', () => {
  describe('validateFullName', () => {
    it('rejects empty or whitespace names', () => {
      expect(validateFullName('')).toMatch(/required/i);
      expect(validateFullName('   ')).toMatch(/required/i);
      expect(validateFullName(null)).toMatch(/required/i);
    });

    it('rejects names shorter than 2 chars or longer than 120 chars', () => {
      expect(validateFullName('A')).toMatch(/at least 2 characters/i);
      expect(validateFullName('A'.repeat(121))).toMatch(/not exceed 120/i);
    });

    it('rejects names with numbers and special symbols', () => {
      expect(validateFullName('Alex Vance 123')).toMatch(/only contain letters/i);
      expect(validateFullName('User@Admin')).toMatch(/only contain letters/i);
    });

    it('accepts valid Latin and Vietnamese names with diacritics, hyphens, and apostrophes', () => {
      expect(validateFullName('Alexander Vance')).toBeNull();
      expect(validateFullName('Nguyễn Văn A')).toBeNull();
      expect(validateFullName('Trần Thị Ánh Tuyết')).toBeNull();
      expect(validateFullName("Jean-Luc O'Connor")).toBeNull();
      expect(validateFullName('Đặng Thùy Trâm')).toBeNull();
    });
  });

  describe('validateAlias', () => {
    it('permits null or empty string as it is optional', () => {
      expect(validateAlias('')).toBeNull();
      expect(validateAlias(null)).toBeNull();
      expect(validateAlias(undefined)).toBeNull();
    });

    it('validates length when provided', () => {
      expect(validateAlias('A')).toMatch(/at least 2 characters/i);
      expect(validateAlias('A'.repeat(61))).toMatch(/not exceed 60/i);
      expect(validateAlias('AlexV')).toBeNull();
    });
  });

  describe('validateEmail', () => {
    it('rejects empty email', () => {
      expect(validateEmail('')).toMatch(/required/i);
    });

    it('rejects invalid email formats', () => {
      expect(validateEmail('invalid-email')).toMatch(/valid email/i);
      expect(validateEmail('test@')).toMatch(/valid email/i);
      expect(validateEmail('@domain.com')).toMatch(/valid email/i);
      expect(validateEmail('test@domain')).toMatch(/valid email/i);
    });

    it('rejects emails over 200 characters', () => {
      const longEmail = 'a'.repeat(195) + '@test.com';
      expect(validateEmail(longEmail)).toMatch(/not exceed 200/i);
    });

    it('accepts valid email addresses', () => {
      expect(validateEmail('user@nexus.com')).toBeNull();
      expect(validateEmail('alex.vance+auction@example.co.uk')).toBeNull();
    });
  });

  describe('validatePhone', () => {
    it('requires phone when required is true', () => {
      expect(validatePhone('', true)).toMatch(/required/i);
      expect(validatePhone('', false)).toBeNull();
    });

    it('accepts valid Vietnamese phone numbers', () => {
      expect(validatePhone('0987654321')).toBeNull();
      expect(validatePhone('0351234567')).toBeNull();
      expect(validatePhone('0701234567')).toBeNull();
      expect(validatePhone('0881234567')).toBeNull();
      expect(validatePhone('0948993473')).toBeNull();
      expect(validatePhone('+84987654321')).toBeNull();
      expect(validatePhone('84987654321')).toBeNull();
      expect(validatePhone('098 765 4321')).toBeNull();
      expect(validatePhone('0908.123.892')).toBeNull();
      expect(validatePhone('0908-123-892')).toBeNull();
      expect(validatePhone('02438251234')).toBeNull();
    });

    it('rejects invalid phone numbers', () => {
      expect(validatePhone('12345')).toMatch(/valid phone/i);
      expect(validatePhone('01234567890123456789')).toMatch(/valid phone/i);
      expect(validatePhone('abc1234567')).toMatch(/valid phone/i);
    });
  });

  describe('validateDob', () => {
    it('requires dob and complete format', () => {
      expect(validateDob('')).toMatch(/required/i);
      expect(validateDob('1990-05')).toMatch(/complete/i);
    });

    it('rejects invalid days in month', () => {
      expect(validateDob('2000-02-31')).toMatch(/invalid day/i);
      expect(validateDob('2001-02-29')).toMatch(/invalid day/i); // Non-leap year
    });

    it('accepts Feb 29 in leap year', () => {
      expect(validateDob('2000-02-29')).toBeNull();
    });

    it('rejects future dates', () => {
      const nextYear = new Date().getFullYear() + 2;
      expect(validateDob(`${nextYear}-01-01`)).toMatch(/future/i);
    });

    it('rejects users under 13 years old', () => {
      const recentYear = new Date().getFullYear() - 5;
      expect(validateDob(`${recentYear}-01-01`)).toMatch(/at least 13 years old/i);
    });

    it('rejects users older than 120 years', () => {
      expect(validateDob('1890-01-01')).toMatch(/realistic date of birth/i);
    });

    it('accepts valid dates of birth', () => {
      expect(validateDob('1995-08-15')).toBeNull();
      expect(validateDob('2002-12-30')).toBeNull();
    });
  });

  describe('validateResidences', () => {
    it('accepts empty or null as optional', () => {
      expect(validateResidences('')).toBeNull();
      expect(validateResidences(null)).toBeNull();
    });

    it('accepts valid addresses within 255 chars and rejects exceeding length', () => {
      expect(validateResidences('Hanoi, Vietnam')).toBeNull();
      expect(validateResidences('A'.repeat(256))).toMatch(/not exceed 255/i);
    });
  });

  describe('validateBio', () => {
    it('accepts empty or null as optional', () => {
      expect(validateBio('')).toBeNull();
      expect(validateBio(null)).toBeNull();
    });

    it('accepts valid bio within 500 chars and rejects exceeding length', () => {
      expect(validateBio('Enthusiastic collector of horology')).toBeNull();
      expect(validateBio('B'.repeat(501))).toMatch(/not exceed 500/i);
    });
  });

  describe('validatePersonalInfoForm', () => {
    it('returns valid for well-formed data', () => {
      const result = validatePersonalInfoForm({
        fullName: 'Alexander Vance',
        alias: 'Alex Vance',
        dob: '1995-05-20',
        email: 'alex@example.com',
        phone: '0987654321',
        residences: 'Hanoi, Vietnam',
        bio: 'Horology enthusiast',
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toEqual({});
    });

    it('aggregates multiple field errors', () => {
      const result = validatePersonalInfoForm({
        fullName: '',
        alias: 'X',
        dob: '',
        email: 'bad-email',
        phone: '123',
        residences: 'a'.repeat(300),
        bio: 'b'.repeat(600),
      });

      expect(result.isValid).toBe(false);
      expect(result.errors.fullName).toBeDefined();
      expect(result.errors.alias).toBeDefined();
      expect(result.errors.dob).toBeDefined();
      expect(result.errors.email).toBeDefined();
      expect(result.errors.phone).toBeDefined();
      expect(result.errors.residences).toBeDefined();
      expect(result.errors.bio).toBeDefined();
    });
  });

  describe('Password Validation & Strength', () => {
    it('evaluates password strength accurately', () => {
      expect(checkPasswordStrength('123').label).toBe('Too Weak');
      expect(checkPasswordStrength('abcdefgh').label).toBe('Weak');
      expect(checkPasswordStrength('Abcdefgh').label).toBe('Fair');
      expect(checkPasswordStrength('Abcdefg1').label).toBe('Strong');
      expect(checkPasswordStrength('SuperSecurePass123!').label).toBe('Very Strong');
    });

    it('validates password change form correctly', () => {
      const invalidResult = validatePasswordChangeForm({
        currentPassword: '',
        newPassword: 'short',
        confirmPassword: 'other',
      });

      expect(invalidResult.isValid).toBe(false);
      expect(invalidResult.errors.currentPassword).toBeDefined();
      expect(invalidResult.errors.newPassword).toBeDefined();
      expect(invalidResult.errors.confirmPassword).toBeDefined();
    });

    it('rejects new password if identical to current password', () => {
      const result = validatePasswordChangeForm({
        currentPassword: 'Password123!',
        newPassword: 'Password123!',
        confirmPassword: 'Password123!',
      });

      expect(result.isValid).toBe(false);
      expect(result.errors.newPassword).toMatch(/cannot be the same/i);
    });

    it('accepts valid password change', () => {
      const result = validatePasswordChangeForm({
        currentPassword: 'OldPassword123!',
        newPassword: 'NewSecurePass456#',
        confirmPassword: 'NewSecurePass456#',
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toEqual({});
    });
  });

  describe('validateShippingAddressForm', () => {
    it('validates required address fields', () => {
      const result = validateShippingAddressForm({
        label: '',
        recipientName: '',
        phone: '',
        addressLine: '',
        city: '',
        country: '',
      });

      expect(result.isValid).toBe(false);
      expect(result.errors.label).toBeDefined();
      expect(result.errors.recipientName).toBeDefined();
      expect(result.errors.phone).toBeDefined();
      expect(result.errors.addressLine).toBeDefined();
      expect(result.errors.city).toBeDefined();
      expect(result.errors.country).toBeDefined();
    });

    it('accepts well-formed shipping address', () => {
      const result = validateShippingAddressForm({
        label: 'Home (Hanoi)',
        recipientName: 'Alexander Vance',
        phone: '0987654321',
        addressLine: '123 Tran Hung Dao St',
        ward: 'Cua Nam',
        city: 'Hanoi',
        country: 'Vietnam',
        deliveryNotes: 'Leave with concierge',
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toEqual({});
    });
  });
});

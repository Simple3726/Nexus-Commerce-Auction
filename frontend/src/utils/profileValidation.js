/**
 * User Profile Validation Utility
 * Adheres to Nexus SRS specifications and backend constraints (user-service DTOs).
 */

// Unicode regex for letters, spaces, hyphens, and apostrophes (supports Vietnamese and international names)
const NAME_REGEX = /^[\p{L}\s'.-]+$/u;

// Vietnamese phone numbers (mobile 03x, 05x, 07x, 08x, 09x, fixed 02x, 10-11 digits) or international E.164 (+84..., 9-15 digits)
const PHONE_REGEX = /^(?:(?:\+?84|84|0)\d{9,10}|\+?[1-9]\d{8,14})$/;

// Standard email pattern
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates Full Legal Name.
 * Backend constraint: @Size(max = 120)
 * @param {string} name
 * @returns {string|null} Error message or null if valid
 */
export function validateFullName(name) {
  if (name === null || name === undefined || String(name).trim() === '') {
    return 'Full legal name is required.';
  }
  const trimmed = String(name).trim();
  if (trimmed.length < 2) {
    return 'Full legal name must be at least 2 characters.';
  }
  if (trimmed.length > 120) {
    return 'Full legal name must not exceed 120 characters.';
  }
  if (!NAME_REGEX.test(trimmed)) {
    return 'Full legal name can only contain letters, spaces, hyphens, and apostrophes.';
  }
  return null;
}

/**
 * Validates Public Display Name / Alias (Optional).
 * @param {string} alias
 * @returns {string|null} Error message or null if valid
 */
export function validateAlias(alias) {
  if (!alias || String(alias).trim() === '') {
    return null; // Optional
  }
  const trimmed = String(alias).trim();
  if (trimmed.length < 2) {
    return 'Public display name must be at least 2 characters.';
  }
  if (trimmed.length > 60) {
    return 'Public display name must not exceed 60 characters.';
  }
  return null;
}

/**
 * Validates Email Address.
 * Backend constraint: @Email, @Size(max = 200)
 * @param {string} email
 * @returns {string|null} Error message or null if valid
 */
export function validateEmail(email) {
  if (email === null || email === undefined || String(email).trim() === '') {
    return 'Email address is required.';
  }
  const trimmed = String(email).trim();
  if (trimmed.length > 200) {
    return 'Email must not exceed 200 characters.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

/**
 * Validates Phone Number.
 * @param {string} phone
 * @param {boolean} required
 * @returns {string|null} Error message or null if valid
 */
export function validatePhone(phone, required = true) {
  if (phone === null || phone === undefined || String(phone).trim() === '') {
    if (required) {
      return 'Primary phone number is required.';
    }
    return null;
  }
  // Remove spaces, hyphens, dots, parentheses, and slashes for format checking
  const cleaned = String(phone).trim().replace(/[\s\-()./]/g, '');
  if (!PHONE_REGEX.test(cleaned)) {
    return 'Please enter a valid phone number (e.g. 0912345678 or +84912345678).';
  }
  return null;
}

/**
 * Validates Date of Birth (YYYY-MM-DD).
 * User must not be born in future and must be at least 13 years old.
 * @param {string} dobString - Format YYYY-MM-DD
 * @param {boolean} required - Whether DOB is strictly required
 * @returns {string|null} Error message or null if valid
 */
export function validateDob(dobString, required = true) {
  if (!dobString || String(dobString).trim() === '') {
    if (required) {
      return 'Date of birth is required.';
    }
    return null;
  }

  const str = String(dobString).trim();
  const parts = str.split('-');
  if (parts.length !== 3) {
    return 'Please select a complete Date of Birth (Day, Month, Year).';
  }

  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);

  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return 'Please select a complete Date of Birth (Day, Month, Year).';
  }

  if (month < 1 || month > 12) {
    return 'Invalid month in Date of Birth.';
  }

  // Days in month check
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > daysInMonth) {
    return `Invalid day for selected month (max ${daysInMonth} days).`;
  }

  const birthDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (birthDate > today) {
    return 'Date of birth cannot be in the future.';
  }

  // Minimum age check: 13 years old
  let age = today.getFullYear() - birthDate.getFullYear();
  const mDiff = today.getMonth() - birthDate.getMonth();
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  if (age < 13) {
    return 'You must be at least 13 years old to use this platform.';
  }

  if (age > 120) {
    return 'Please enter a realistic date of birth (max 120 years).';
  }

  return null;
}

/**
 * Validates Primary Location / Residence address.
 * Backend constraint: @Size(max = 255)
 * @param {string} residences
 * @returns {string|null} Error message or null if valid
 */
export function validateResidences(residences) {
  if (!residences) return null;
  const trimmed = String(residences).trim();
  if (trimmed.length > 255) {
    return 'Location address must not exceed 255 characters.';
  }
  return null;
}

/**
 * Validates Biography.
 * @param {string} bio
 * @returns {string|null} Error message or null if valid
 */
export function validateBio(bio) {
  if (!bio) return null;
  const trimmed = String(bio).trim();
  if (trimmed.length > 500) {
    return 'Bio must not exceed 500 characters.';
  }
  return null;
}

/**
 * Validates the entire Personal Info Form.
 * @param {Object} formData
 * @returns {{ isValid: boolean, errors: Object }}
 */
export function validatePersonalInfoForm(formData) {
  const errors = {};

  const nameError = validateFullName(formData.fullName);
  if (nameError) errors.fullName = nameError;

  const aliasError = validateAlias(formData.alias);
  if (aliasError) errors.alias = aliasError;

  const emailError = validateEmail(formData.email);
  if (emailError) errors.email = emailError;

  const phoneError = validatePhone(formData.phone, false);
  if (phoneError) errors.phone = phoneError;

  const dobError = validateDob(formData.dob, true);
  if (dobError) errors.dob = dobError;

  const residenceError = validateResidences(formData.residences || formData.address);
  if (residenceError) errors.residences = residenceError;

  const bioError = validateBio(formData.bio);
  if (bioError) errors.bio = bioError;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Evaluates password strength against standard criteria.
 * @param {string} password
 * @returns {{ score: number, label: 'Too Weak'|'Weak'|'Fair'|'Strong', criteria: Object }}
 */
export function checkPasswordStrength(password) {
  const pwd = String(password || '');
  const criteria = {
    length: pwd.length >= 8,
    upper: /[A-Z]/.test(pwd),
    lower: /[a-z]/.test(pwd),
    numberOrSpecial: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd),
  };

  const passedCount = Object.values(criteria).filter(Boolean).length;
  let label = 'Too Weak';
  let score = passedCount;

  if (passedCount <= 1) {
    label = 'Too Weak';
  } else if (passedCount === 2) {
    label = 'Weak';
  } else if (passedCount === 3) {
    label = 'Fair';
  } else if (passedCount === 4) {
    label = pwd.length >= 12 ? 'Very Strong' : 'Strong';
  }

  return { score, label, criteria };
}

/**
 * Validates Password Change Request.
 * Backend constraints:
 * - oldPassword: @NotBlank
 * - newPassword: @NotBlank, @Size(min = 8, max = 100)
 * @param {Object} data
 * @returns {{ isValid: boolean, errors: Object, strength: Object }}
 */
export function validatePasswordChangeForm({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};

  if (!currentPassword || String(currentPassword).trim() === '') {
    errors.currentPassword = 'Current password is required.';
  }

  const newPwd = String(newPassword || '');
  if (!newPwd || newPwd.trim() === '') {
    errors.newPassword = 'New password is required.';
  } else if (newPwd.length < 8) {
    errors.newPassword = 'New password must be at least 8 characters long.';
  } else if (newPwd.length > 100) {
    errors.newPassword = 'New password must not exceed 100 characters.';
  } else if (!/[A-Z]/.test(newPwd) || !/[a-z]/.test(newPwd) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPwd)) {
    errors.newPassword = 'Password must include uppercase, lowercase, and a number or symbol.';
  } else if (currentPassword && newPwd === currentPassword) {
    errors.newPassword = 'New password cannot be the same as your current password.';
  }

  const confPwd = String(confirmPassword || '');
  if (!confPwd || confPwd.trim() === '') {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (newPwd && confPwd !== newPwd) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  const strength = checkPasswordStrength(newPwd);

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    strength,
  };
}

/**
 * Validates Shipping Address Form.
 * @param {Object} addr
 * @returns {{ isValid: boolean, errors: Object }}
 */
export function validateShippingAddressForm(addr) {
  const errors = {};

  if (!addr?.label || String(addr.label).trim() === '') {
    errors.label = 'Address label is required (e.g. Home, Office).';
  } else if (String(addr.label).trim().length > 50) {
    errors.label = 'Label must not exceed 50 characters.';
  }

  if (!addr?.recipientName || String(addr.recipientName).trim() === '') {
    errors.recipientName = 'Recipient name is required.';
  } else {
    const nameErr = validateFullName(addr.recipientName);
    if (nameErr) errors.recipientName = nameErr;
  }

  const phoneErr = validatePhone(addr?.phone, true);
  if (phoneErr) {
    errors.phone = phoneErr;
  }

  if (!addr?.addressLine || String(addr.addressLine).trim() === '') {
    errors.addressLine = 'Street address is required.';
  } else if (String(addr.addressLine).trim().length > 255) {
    errors.addressLine = 'Street address must not exceed 255 characters.';
  }

  if (!addr?.city || String(addr.city).trim() === '') {
    errors.city = 'City / Province is required.';
  } else if (String(addr.city).trim().length > 100) {
    errors.city = 'City must not exceed 100 characters.';
  }

  if (!addr?.country || String(addr.country).trim() === '') {
    errors.country = 'Country is required.';
  } else if (String(addr.country).trim().length > 100) {
    errors.country = 'Country must not exceed 100 characters.';
  }

  if (addr?.ward && String(addr.ward).trim().length > 100) {
    errors.ward = 'Phường / Xã (Ward / Commune) must not exceed 100 characters.';
  }

  if (addr?.deliveryNotes && String(addr.deliveryNotes).trim().length > 255) {
    errors.deliveryNotes = 'Delivery instructions must not exceed 255 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}


import { request } from './client'
import { mockUserProfile } from '../data/mockUserProfile'

const USE_MOCK = true

/**
 * Get current user profile and reputation summary.
 * Corresponds to Backend: GET /api/v1/users/profile or /me
 */
export async function getUserProfile() {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    return {
      success: true,
      data: { ...mockUserProfile },
    }
  }

  return request('/users/profile', {
    method: 'GET',
  })
}

/**
 * Update current user profile.
 * Corresponds to Backend: PUT /api/v1/users/profile
 * @param {Object} updateData - { fullName, alias, dob, gender, bio, phone }
 */
export async function updateUserProfile(updateData) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 300))
    Object.assign(mockUserProfile, updateData)
    return {
      success: true,
      message: 'Profile updated successfully',
      data: { ...mockUserProfile },
    }
  }

  return request('/users/profile', {
    method: 'PUT',
    body: JSON.stringify(updateData),
  })
}

/**
 * Change current user password.
 * @param {Object} passwordData - { currentPassword, newPassword }
 */
export async function changePassword({ currentPassword, newPassword }) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 400))
    if (!currentPassword) {
      throw new Error('Current password is required')
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long')
    }
    return {
      success: true,
      message: 'Password changed successfully',
    }
  }

  return request('/users/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}

/**
 * Revoke an active login session.
 * @param {string} sessionId
 */
export async function revokeSession(sessionId) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    mockUserProfile.activeSessions = mockUserProfile.activeSessions.filter(
      (s) => s.id !== sessionId
    )
    return {
      success: true,
      message: 'Session revoked successfully',
    }
  }

  return request(`/users/sessions/${sessionId}`, {
    method: 'DELETE',
  })
}

/**
 * Add a new saved shipping address.
 * @param {Object} addressData
 */
export async function addAddress(addressData) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 250))
    const newAddr = {
      id: `addr-${Date.now()}`,
      ...addressData,
      isDefault: addressData.isDefault || false,
    }
    if (newAddr.isDefault) {
      mockUserProfile.addresses.forEach((a) => (a.isDefault = false))
    }
    mockUserProfile.addresses.push(newAddr)
    return {
      success: true,
      data: newAddr,
    }
  }

  return request('/users/addresses', {
    method: 'POST',
    body: JSON.stringify(addressData),
  })
}

/**
 * Delete a saved address.
 * @param {string} addressId
 */
export async function deleteAddress(addressId) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    mockUserProfile.addresses = mockUserProfile.addresses.filter((a) => a.id !== addressId)
    return {
      success: true,
      message: 'Address removed successfully',
    }
  }

  return request(`/users/addresses/${addressId}`, {
    method: 'DELETE',
  })
}

/**
 * Set an address as default.
 * @param {string} addressId
 */
export async function setDefaultAddress(addressId) {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    mockUserProfile.addresses.forEach((a) => {
      a.isDefault = a.id === addressId
    })
    return {
      success: true,
      message: 'Default address updated',
    }
  }

  return request(`/users/addresses/${addressId}/default`, {
    method: 'PUT',
  })
}

/**
 * Unified userApi object providing backward-compatible methods.
 */
export const userApi = {
  getProfile: getUserProfile,
  updateProfile: updateUserProfile,
  changePassword,
  revokeSession,
  addAddress,
  deleteAddress,
  setDefaultAddress,
}

export default userApi

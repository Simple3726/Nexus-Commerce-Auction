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
 * Unified userApi object providing real backend User Service methods.
 */
export const userApi = {
  getProfile: getUserProfile,
  updateProfile: updateUserProfile,
  changePassword,
}

export default userApi

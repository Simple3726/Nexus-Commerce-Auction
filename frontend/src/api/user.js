import { request } from './client'

/**
 * User API module (user-service).
 * Endpoints follow /api/v1/users standards.
 */
export const userApi = {
  /**
   * Get current authenticated user profile.
   * Backend: GET /api/v1/users/me (or /api/v1/users/profile)
   * @returns {Promise<Object>} UserProfileResponse
   */
  getProfile() {
    return request('/users/me', {
      method: 'GET',
    })
  },

  /**
   * Update current authenticated user profile.
   * Backend: PUT /api/v1/users/me (or /api/v1/users/profile)
   * @param {Object} payload - { fullName, gender, address, dob }
   * @returns {Promise<Object>} IdResponse
   */
  updateProfile(payload) {
    return request('/users/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
}

export default userApi

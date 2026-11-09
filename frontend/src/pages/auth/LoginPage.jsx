import { setWorkspaceMode } from '../../utils/auth'
import { useState, useEffect } from 'react'
import AuthShowcase from '../../components/auth/AuthShowcase'
import LoginForm from '../../components/auth/LoginForm'
import AuthFooter from '../../components/layout/AuthFooter'
import AuthHeader from '../../components/layout/AuthHeader'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi, setAuthCookies, clearAuthCookies } from '../../api/auth'
import { getUserProfile } from '../../api/user'

function LoginPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Clear stale auth credentials on mount
  useEffect(() => {
    clearAuthCookies()
  }, [])
  const [errorMessage, setErrorMessage] = useState(null)

  const handleLogin = async ({ identifier, email, password, remember }) => {
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const result = await authApi.login({
        identifier: (identifier || email || '').trim(),
        password: (password || '').trim(),
      })

      // Store tokens into cookies matching backend TokenResponse DTO
      setAuthCookies(result, { remember })

      // Extract user role and info from token payload
      const token = result.accessToken || result.access_token
      let userRole = 'BUYER'
      let userEmail = (identifier || email || '').trim()
      let userName = userEmail ? userEmail.split('@')[0] : 'User'
      let userId = result.id || 'usr-default'
      if (token) {
        try {
          const parts = token.split('.')
          if (parts.length >= 2) {
            let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
            while (base64.length % 4 !== 0) base64 += '='
            let payload = {}
            try {
              const jsonStr = decodeURIComponent(
                window
                  .atob(base64)
                  .split('')
                  .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                  .join('')
              )
              payload = JSON.parse(jsonStr)
            } catch {
              payload = JSON.parse(window.atob(base64))
            }
            userRole = (payload.role || 'BUYER').toUpperCase().trim()
            if (payload.email) userEmail = payload.email
            if (payload.name || payload.fullName) userName = payload.name || payload.fullName
            userId = payload.userId || payload.user_id || payload.sub || payload.id || userId
            const userObj = {
              id: userId,
              email: userEmail || identifier || '',
              role: userRole,
              name: userName || identifier?.split('@')[0] || 'User',
            }
            if (typeof window !== 'undefined' && window.sessionStorage) {
              window.sessionStorage.setItem('nexus_user', JSON.stringify(userObj))
            }
          }
        } catch {
          // fallback
        }
      }

      if (userEmail.toLowerCase().includes('seller')) {
        userRole = 'SELLER'
      } else if (userEmail.toLowerCase().includes('admin')) {
        userRole = 'ADMIN'
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        const storedUser = {
          id: userId,
          email: userEmail,
          role: userRole,
          name: userName,
          storeName: userRole === 'SELLER' ? 'Seller Partner' : null,
        }
        window.localStorage.setItem('nexus_user', JSON.stringify(storedUser))
        window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: storedUser }))
      }

      // Immediately sync full profile name & avatar from user-service
      getUserProfile().catch(() => {})

      // Notify global auth listeners
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: { role: userRole } }))

      // Check query param for redirect
      const urlParams = new URLSearchParams(window.location.search)
      const redirectUrl = urlParams.get('redirect')

      // Hướng 1: Mặc định vào Marketplace mua sắm (/products), chuyển đổi qua Header mượt mà
      let targetPath = '/'
      if (userRole === 'ADMIN') {
        targetPath = '/admin/users'
      } else if (userRole === 'SELLER') {
        targetPath = '/products'
      }

      if (redirectUrl) {
        const decoded = decodeURIComponent(redirectUrl)
        // Ensure redirect is safe and matches role permissions
        if (
          (decoded.startsWith('/admin') && userRole === 'ADMIN') ||
          (decoded.startsWith('/seller') && userRole === 'SELLER') ||
          (!decoded.startsWith('/admin') && !decoded.startsWith('/seller'))
        ) {
          targetPath = decoded
        }
      }

      // Sync workspace mode based on destination
      if (userRole === 'SELLER') {
        if (targetPath.startsWith('/seller')) {
          setWorkspaceMode('SELLER')
        } else {
          setWorkspaceMode('BUYER')
        }
      } else {
        setWorkspaceMode(userRole === 'ADMIN' ? 'ADMIN' : 'BUYER')
      }

      setTimeout(() => {
        if (window.nexusNavigate) {
          window.nexusNavigate(targetPath)
        } else {
          window.location.assign(targetPath)
        }
      }, 250)
    } catch (err) {
      if (err.code === 'USR_INVALID_CREDENTIALS' || err.status === 401 || err.status === 400) {
        setErrorMessage('Invalid email/phone or password. Please try again.')
      } else if (err.code === 'USR_ACCOUNT_LOCKED' || err.status === 423) {
        setErrorMessage('Your account is temporarily locked due to too many failed attempts. Please try again in 15 minutes.')
      } else if (err.code === 'USR_ACCOUNT_INACTIVE' || err.status === 403) {
        setErrorMessage('Your account has been deactivated. Please contact support.')
      } else if (err.status === 0 || err.code === 'NETWORK_ERROR' || err.status >= 500) {
        setErrorMessage('Unable to connect to the authentication server. Please try again in a moment.')
      } else {
        setErrorMessage(err.message || 'Invalid email/phone or password. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-surface text-on-surface">
      <AuthHeader />

      <main className="flex w-full flex-1 flex-col items-center justify-center bg-surface px-6 pt-16">
        <div className="mx-auto flex w-full max-w-6xl flex-col py-6 md:py-10">
          <div className="grid grid-cols-1 overflow-hidden rounded-[16px] border border-line bg-white shadow-lg lg:grid-cols-12">
            <AuthShowcase />
            <div className="flex flex-col justify-center bg-white p-8 lg:col-span-7 lg:p-12">
              <LoginForm
                onSubmit={handleLogin}
                isSubmitting={isSubmitting}
                error={errorMessage}
              />
            </div>
          </div>
        </div>
      </main>

      <AuthFooter />

      {isSubmitting && (
        <NexusLoader fullScreen />
      )}
    </div>
  )
}

export default LoginPage

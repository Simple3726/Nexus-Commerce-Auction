import { useState } from 'react'
import AuthShowcase from '../../components/auth/AuthShowcase'
import LoginForm from '../../components/auth/LoginForm'
import AuthFooter from '../../components/layout/AuthFooter'
import AuthHeader from '../../components/layout/AuthHeader'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi, setAuthCookies } from '../../api/auth'

function LoginPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const handleLogin = async ({ identifier, email, password, remember }) => {
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const result = await authApi.login({
        identifier: (identifier || email || '').trim(),
        password,
      })

      // Store tokens into cookies matching backend TokenResponse DTO
      setAuthCookies(result, { remember })

      // Extract user role from token payload
      const token = result.accessToken || result.access_token
      let userRole = 'BUYER'
      if (token) {
        try {
          const base64Url = token.split('.')[1]
          const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
          const payload = JSON.parse(window.atob(base64))
          userRole = (payload.role || 'BUYER').toUpperCase().trim()
        } catch {
          // fallback
        }
      }

      // Notify global auth listeners
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: { role: userRole } }))

      // Check query param for redirect
      const urlParams = new URLSearchParams(window.location.search)
      const redirectUrl = urlParams.get('redirect')

      let targetPath = '/marketplace'
      if (userRole === 'ADMIN') {
        targetPath = '/admin/users'
      } else if (userRole === 'SELLER') {
        targetPath = '/seller/dashboard'
      }

      if (redirectUrl) {
        const decoded = decodeURIComponent(redirectUrl)
        // Ensure redirect is safe and matches role permissions
        if (
          (decoded.startsWith('/admin') && userRole === 'ADMIN') ||
          (decoded.startsWith('/seller') && (userRole === 'SELLER' || userRole === 'ADMIN')) ||
          (!decoded.startsWith('/admin') && !decoded.startsWith('/seller'))
        ) {
          targetPath = decoded
        }
      }

      setTimeout(() => {
        if (window.nexusNavigate) {
          window.nexusNavigate(targetPath)
        } else {
          window.location.href = targetPath
        }
      }, 250)
    } catch (err) {
      if (err.code === 'USR_INVALID_CREDENTIALS' || err.status === 401) {
        setErrorMessage('Invalid email/phone or password. Please try again.')
      } else if (err.code === 'USR_ACCOUNT_LOCKED' || err.status === 423) {
        setErrorMessage('Your account is temporarily locked due to too many failed attempts. Please try again in 15 minutes.')
      } else if (err.code === 'USR_ACCOUNT_INACTIVE') {
        setErrorMessage('Your account has been deactivated. Please contact support.')
      } else {
        setErrorMessage(err.message || 'Login failed. Please check your credentials.')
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

import { setWorkspaceMode } from '../../utils/auth'
import { useState } from 'react'
import AuthShowcase from '../../components/auth/AuthShowcase'
import LoginForm from '../../components/auth/LoginForm'
import AuthFooter from '../../components/layout/AuthFooter'
import AuthHeader from '../../components/layout/AuthHeader'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi, setAuthCookies } from '../../api/auth'
import { getUserProfile } from '../../api/user'
import { clearApiCache } from '../../api/client'
import { resetReduxStore } from '../../store'

function LoginPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const handleLogin = async ({ identifier, email, password, remember }) => {
    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const result = await authApi.login({
        identifier: (identifier || email || '').trim(),
        password: (password || '').trim(),
      })

      // Clear stale account cache before storing the new user session
      if (typeof window !== 'undefined') {
        window.sessionStorage?.removeItem('nexus_user_profile')
        window.localStorage?.removeItem('nexus_user_profile')
        window.sessionStorage?.removeItem('nexus_user')
        window.localStorage?.removeItem('nexus_user')
      }
      clearApiCache()
      resetReduxStore()

      // Store tokens into cookies matching backend TokenResponse DTO
      setAuthCookies(result, { remember })

      // Extract user role and info from token payload
      const token = result.accessToken || result.access_token
      let userRole = 'BUYER'
      let userEmail = (identifier || email || '').trim()
      let userName = userEmail ? userEmail.split('@')[0] : 'Người dùng'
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
              name: userName || identifier?.split('@')[0] || 'Người dùng',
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
          storeName: userRole === 'SELLER' ? 'Đối tác bán hàng' : null,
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
        targetPath = '/admin/dashboard'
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
        setErrorMessage('Email/số điện thoại hoặc mật khẩu không chính xác. Vui lòng thử lại.')
      } else if (err.code === 'USR_ACCOUNT_LOCKED' || err.status === 423) {
        setErrorMessage('Tài khoản của bạn tạm thời bị khóa do nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.')
      } else if (err.code === 'USR_ACCOUNT_INACTIVE' || err.status === 403) {
        setErrorMessage('Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ bộ phận hỗ trợ.')
      } else if (err.status === 0 || err.code === 'NETWORK_ERROR' || err.status >= 500) {
        setErrorMessage('Không thể kết nối tới máy chủ xác thực. Vui lòng thử lại sau giây lát.')
      } else {
        setErrorMessage(err.message || 'Email/số điện thoại hoặc mật khẩu không chính xác. Vui lòng thử lại.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="font-nimbus flex min-h-screen flex-col justify-between bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      <AuthHeader />

      <main id="main-content" className="flex w-full flex-1 flex-col items-center justify-center bg-surface px-6 pt-16">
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

import { useState, useEffect, useRef, useCallback } from 'react'
import { authApi, setAuthCookies } from '../../api/auth'
import { navigate } from '../../utils/navigation'

function GoogleIcon() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27a7.18 7.18 0 0 1 0-4.54V6.58H1.25a11.96 11.96 0 0 0 0 10.84l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  )
}

/**
 * Social login component.
 * Integrates Google Identity Services to obtain real ID token and calls backend user-service.
 */
function SocialLoginButtons({ onError = null }) {
  const [isLoading, setIsLoading] = useState(false)
  const [internalError, setInternalError] = useState(null)
  const [isGsiLoaded, setIsGsiLoaded] = useState(false)
  const googleBtnContainerRef = useRef(null)

  const googleClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    '521021268837-fmtn7l9udhme4ku1r5kh1iorulo6o8j3.apps.googleusercontent.com'

  const handleCredentialResponse = useCallback(async (idToken) => {
    if (!idToken) return
    setIsLoading(true)
    setInternalError(null)

    try {
      // Gửi Google ID token xuống backend user-service xử lý
      const result = await authApi.socialLogin({
        provider: 'GOOGLE',
        token: idToken,
      })

      // Lưu cookie phiên đăng nhập theo DTO TokenResponse
      setAuthCookies(result, { remember: true })

      const token = result.accessToken || result.access_token
      let userRole = 'BUYER'
      let userEmail = ''
      let userName = 'Google User'
      let userId = result.id || 'usr-google'
      let userAvatar = null
      if (token) {
        try {
          const parts = token.split('.')
          if (parts.length >= 2) {
            let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
            const pad = base64.length % 4
            if (pad) base64 += '='.repeat(4 - pad)
            const payload = JSON.parse(window.atob(base64))
            userRole = (payload.role || 'BUYER').toUpperCase().trim()
            if (payload.email) userEmail = payload.email
            if (payload.name || payload.fullName) userName = payload.name || payload.fullName
            if (payload.sub || payload.id) userId = payload.sub || payload.id
            if (payload.avatar) userAvatar = payload.avatar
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
          avatar: userAvatar,
          storeName: userRole === 'SELLER' ? 'Seller Partner' : null,
        }
        window.localStorage.setItem('nexus_user', JSON.stringify(storedUser))
        window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: storedUser }))
      }

      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: { role: userRole } }))

      const urlParams = new URLSearchParams(window.location.search)
      const redirectUrl = urlParams.get('redirect')

      let targetPath = '/'
      if (userRole === 'ADMIN') {
        targetPath = '/admin/users'
      } else if (userRole === 'SELLER') {
        targetPath = '/seller/dashboard'
      }

      if (redirectUrl) {
        const decoded = decodeURIComponent(redirectUrl)
        if (
          (decoded.startsWith('/admin') && userRole === 'ADMIN') ||
          (decoded.startsWith('/seller') && (userRole === 'SELLER' || userRole === 'ADMIN')) ||
          (!decoded.startsWith('/admin') && !decoded.startsWith('/seller'))
        ) {
          targetPath = decoded
        }
      }

      navigate(targetPath)
    } catch (err) {
      const msg = err.message || 'Google sign-in failed. Please try again.'
      setInternalError(msg)
      onError?.(msg)
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const initializeGsi = () => {
      if (!window.google?.accounts?.id || !googleClientId) return

      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (res) => {
            if (res?.credential) {
              handleCredentialResponse(res.credential)
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        })

        if (googleBtnContainerRef.current) {
          googleBtnContainerRef.current.innerHTML = ''
          window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
            theme: 'outline',
            size: 'large',
            type: 'standard',
            text: 'signin_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            locale: 'en',
            width: googleBtnContainerRef.current.offsetWidth || 380,
          })
          setIsGsiLoaded(true)
        }
      } catch (e) {
        console.warn('Google GSI init failed:', e)
      }
    }

    const scriptId = 'google-gsi-script'
    let script = document.getElementById(scriptId)
    if (!script) {
      script = document.createElement('script')
      script.id = scriptId
      script.src = 'https://accounts.google.com/gsi/client?hl=en'
      script.async = true
      script.defer = true
      script.onload = initializeGsi
      document.body.appendChild(script)
    } else if (window.google?.accounts?.id) {
      initializeGsi()
    }
  }, [googleClientId, handleCredentialResponse])

  const handleManualClick = () => {
    setInternalError(null)
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          console.info('Google One-Tap dismissed or skipped')
          setInternalError('Google OAuth chưa khai báo origin http://localhost:5173 trên Google Cloud Console. Bạn vui lòng đăng nhập bằng Email/Password bên dưới.')
        }
      })
    } else {
      setInternalError('Google OAuth chưa sẵn sàng. Bạn vui lòng đăng nhập bằng Email/Password bên dưới.')
    }
  }

  return (
    <div className="w-full space-y-2">
      {/* Official Google GIS Button Container */}
      <div
        ref={googleBtnContainerRef}
        className={`w-full flex justify-center [&>div]:w-full ${isGsiLoaded ? 'block' : 'hidden'}`}
      />

      {/* Fallback button shown while GIS is initializing */}
      {!isGsiLoaded && (
        <button
          type="button"
          disabled={isLoading}
          onClick={handleManualClick}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#E5E2DA] bg-white px-4 py-2.5 text-xs font-semibold text-[#222222] shadow-xs transition-all hover:bg-[#FAF9F5] hover:border-[#D5D2CA] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? (
            <div className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#4285F4]" />
          ) : (
            <GoogleIcon />
          )}
          <span>{isLoading ? 'Connecting to Google...' : 'Sign in with Google'}</span>
        </button>
      )}

      {internalError && (
        <p className="text-center text-xs text-red-600">{internalError}</p>
      )}
    </div>
  )
}

export default SocialLoginButtons

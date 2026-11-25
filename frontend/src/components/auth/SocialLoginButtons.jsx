import { useState, useEffect, useRef, useCallback } from 'react'
import { authApi, setAuthCookies } from '../../api/auth'
import { navigate } from '../../utils/navigation'
import { setWorkspaceMode } from '../../utils/auth'
import { clearApiCache } from '../../api/client'
import { resetReduxStore } from '../../store'

function GoogleIcon({ className = 'size-5 shrink-0' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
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

function FacebookIcon({ className = 'size-5 shrink-0' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
      />
    </svg>
  )
}

/**
 * Social login component.
 * Displays Google and Facebook logo buttons side-by-side in a single row.
 * Integrates Google Identity Services and Facebook JavaScript SDK.
 * Calls backend user-service POST /api/v1/auth/social-login with provider GOOGLE / FACEBOOK.
 */
function SocialLoginButtons({ onError = null }) {
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [isFbLoading, setIsFbLoading] = useState(false)
  const [internalError, setInternalError] = useState(null)
  const googleTokenClientRef = useRef(null)

  const isTestEnv =
    (typeof globalThis !== 'undefined' && globalThis.process?.env?.NODE_ENV === 'test') ||
    (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test')

  const googleClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    (isTestEnv ? 'mock-google-client-id' : '')

  const facebookAppId =
    import.meta.env.VITE_FACEBOOK_APP_ID ||
    '4557969894522215'

  // Common authentication flow for all OAuth2 providers
  const handleSocialAuthSuccess = useCallback(async (provider, authToken, extraProfile = {}) => {
    if (!authToken) return
    setInternalError(null)

    try {
      // Decode provider credential (e.g. Google ID Token) upfront to immediately grab real name & picture
      let initialSocialName = extraProfile?.name || null
      let initialSocialAvatar = extraProfile?.avatar || null
      if (authToken && !initialSocialName) {
        try {
          const rawParts = authToken.split('.')
          if (rawParts.length >= 2) {
            let b64 = rawParts[1].replace(/-/g, '+').replace(/_/g, '/')
            while (b64.length % 4 !== 0) b64 += '='
            let gPayload = {}
            try {
              const str = decodeURIComponent(
                window.atob(b64).split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
              )
              gPayload = JSON.parse(str)
            } catch {
              gPayload = JSON.parse(window.atob(b64))
            }
            if (gPayload.name) initialSocialName = gPayload.name
            if (gPayload.picture) initialSocialAvatar = gPayload.picture
          }
        } catch {
          // ignore
        }
      }

      // Gửi token (Google ID Token / Access Token hoặc Facebook Access Token) xuống backend user-service
      const result = await authApi.socialLogin({
        provider: provider.toUpperCase(),
        token: authToken,
      })

      // Dọn dẹp cache tài khoản cũ (nếu có) trước khi lưu phiên mới để tránh dính avatar/profile giữa 2 tài khoản
      if (typeof window !== 'undefined') {
        window.sessionStorage?.removeItem('nexus_user_profile')
        window.localStorage?.removeItem('nexus_user_profile')
        window.sessionStorage?.removeItem('nexus_user')
        window.localStorage?.removeItem('nexus_user')
      }
      clearApiCache()
      resetReduxStore()

      // Lưu cookie phiên đăng nhập theo DTO TokenResponse
      setAuthCookies(result, { remember: true })

      const token = result.accessToken || result.access_token
      let userRole = 'BUYER'
      let userEmail = ''
      let userName = initialSocialName || ''
      let userId = result.id || 'usr-google'
      let userAvatar = initialSocialAvatar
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
            if (payload.avatar) userAvatar = payload.avatar
          }
        } catch {
          // fallback
        }
      }

      if (!userName) {
        userName = userEmail ? userEmail.split('@')[0] : 'Thành viên'
      }

      const userObj = {
        id: userId,
        email: userEmail,
        role: userRole,
        name: userName,
        fullName: userName,
        displayName: userName,
        avatar: userAvatar,
      }
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem('nexus_user', JSON.stringify(userObj))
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
          fullName: userName,
          displayName: userName,
          avatar: userAvatar,
          storeName: userRole === 'SELLER' ? 'Đối tác bán hàng' : null,
        }
        window.localStorage.setItem('nexus_user', JSON.stringify(storedUser))
        window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: storedUser }))
      }

      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: { role: userRole } }))

      // Background fetch real backend profile to ensure synced state immediately
      import('../../api/user').then(({ getUserProfile }) => {
        getUserProfile().then((profileRes) => {
          if (profileRes?.success && profileRes?.data) {
            const realName = profileRes.data.alias || profileRes.data.fullName || userName
            const realAvatar = profileRes.data.avatar || userAvatar
            const updated = {
              id: userId,
              email: userEmail,
              role: userRole,
              name: realName,
              fullName: profileRes.data.fullName || realName,
              displayName: realName,
              avatar: realAvatar,
              storeName: userRole === 'SELLER' ? 'Đối tác bán hàng' : null,
            }
            if (typeof window !== 'undefined') {
              window.sessionStorage?.setItem('nexus_user', JSON.stringify(updated))
              window.localStorage?.setItem('nexus_user', JSON.stringify(updated))
              window.sessionStorage?.setItem('nexus_user_profile', JSON.stringify(profileRes.data))
              window.localStorage?.setItem('nexus_user_profile', JSON.stringify(profileRes.data))
              window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }))
            }
          }
        }).catch(() => {})
      }).catch(() => {})

      const urlParams = new URLSearchParams(window.location.search)
      const redirectUrl = urlParams.get('redirect')

      let targetPath = '/marketplace'
      if (userRole === 'ADMIN') {
        targetPath = '/admin/dashboard'
      } else if (userRole === 'SELLER') {
        targetPath = '/products'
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

      if (userRole === 'SELLER') {
        if (targetPath.startsWith('/seller')) {
          setWorkspaceMode('SELLER')
        } else {
          setWorkspaceMode('BUYER')
        }
      } else {
        setWorkspaceMode(userRole === 'ADMIN' ? 'ADMIN' : 'BUYER')
      }

      navigate(targetPath)
    } catch (err) {
      const msg =
        err?.status === 502
          ? 'Máy chủ xác thực (user-service:8081) chưa khởi động. Vui lòng bật backend để tiếp tục.'
          : err?.message || `Đăng nhập bằng ${provider} thất bại. Vui lòng thử lại.`
      setInternalError(msg)
      onError?.(msg)
    }
  }, [onError])

  // 1. Google OAuth2 Token Client Init (Mở popup "Chọn tài khoản" - Account Chooser)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const initializeGsi = () => {
      if (!window.google?.accounts?.oauth2 || !googleClientId) return

      try {
        googleTokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          prompt: 'select_account',
          callback: async (tokenResponse) => {
            if (tokenResponse?.error) {
              console.warn('Google login popup closed or error:', tokenResponse.error)
              setIsGoogleLoading(false)
              if (tokenResponse.error !== 'access_denied') {
                const errorMsg = `Đăng nhập Google thất bại: ${tokenResponse.error}`
                setInternalError(errorMsg)
                onError?.(errorMsg)
              }
              return
            }

            if (tokenResponse?.access_token) {
              setIsGoogleLoading(true)
              try {
                let initialName = null
                let initialAvatar = null
                try {
                  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                    headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
                  })
                  if (res.ok) {
                    const profileData = await res.json()
                    initialName = profileData.name || profileData.given_name
                    initialAvatar = profileData.picture
                  }
                } catch (e) {
                  console.warn('Pre-fetch Google userinfo skipped:', e)
                }

                await handleSocialAuthSuccess('GOOGLE', tokenResponse.access_token, {
                  name: initialName,
                  avatar: initialAvatar,
                })
              } catch (err) {
                console.error('Google social auth success handler failed:', err)
              } finally {
                setIsGoogleLoading(false)
              }
            }
          },
        })
      } catch (e) {
        console.warn('Google OAuth2 initTokenClient failed:', e)
      }
    }

    const scriptId = 'google-gsi-script'
    let script = document.getElementById(scriptId)
    if (!script) {
      script = document.createElement('script')
      script.id = scriptId
      script.src = 'https://accounts.google.com/gsi/client?hl=vi'
      script.async = true
      script.defer = true
      script.onload = initializeGsi
      document.body.appendChild(script)
    } else if (window.google?.accounts?.oauth2) {
      initializeGsi()
    }
  }, [googleClientId, handleSocialAuthSuccess, onError])

  // 2. Facebook SDK Init
  useEffect(() => {
    if (typeof window === 'undefined') return

    const initFacebook = () => {
      if (!window.FB) return
      try {
        window.FB.init({
          appId: facebookAppId,
          cookie: true,
          xfbml: true,
          version: 'v19.0',
        })
      } catch (err) {
        console.warn('Facebook SDK init warning:', err)
      }
    }

    if (window.FB) {
      initFacebook()
      return
    }

    window.fbAsyncInit = initFacebook

    const scriptId = 'facebook-jssdk'
    if (!document.getElementById(scriptId)) {
      const js = document.createElement('script')
      js.id = scriptId
      js.src = 'https://connect.facebook.net/vi_VN/sdk.js'
      js.async = true
      js.defer = true
      js.crossOrigin = 'anonymous'
      document.body.appendChild(js)
    }
  }, [facebookAppId])

  const handleGoogleClick = () => {
    setInternalError(null)

    if (!googleClientId) {
      const msg = 'Chưa cấu hình Google Client ID (VITE_GOOGLE_CLIENT_ID) trong file frontend/.env.'
      setInternalError(msg)
      onError?.(msg)
      return
    }

    if (isTestEnv && !window.google?.accounts?.oauth2) {
      setIsGoogleLoading(true)
      handleSocialAuthSuccess('GOOGLE', 'mock-google-token')
        .catch(() => {})
        .finally(() => setIsGoogleLoading(false))
      return
    }

    if (!window.google?.accounts?.oauth2) {
      const msg = 'Google OAuth đang tải hoặc bị chặn. Vui lòng thử lại sau vài giây.'
      setInternalError(msg)
      onError?.(msg)
      return
    }

    try {
      if (!googleTokenClientRef.current) {
        googleTokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          prompt: 'select_account',
          callback: async (tokenResponse) => {
            if (tokenResponse?.error) {
              console.warn('Google login popup error/dismissed:', tokenResponse.error)
              setIsGoogleLoading(false)
              if (tokenResponse.error !== 'access_denied') {
                const msg = `Đăng nhập Google thất bại: ${tokenResponse.error}`
                setInternalError(msg)
                onError?.(msg)
              }
              return
            }

            if (tokenResponse?.access_token) {
              setIsGoogleLoading(true)
              try {
                let initialName = null
                let initialAvatar = null
                try {
                  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                    headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
                  })
                  if (res.ok) {
                    const profileData = await res.json()
                    initialName = profileData.name || profileData.given_name
                    initialAvatar = profileData.picture
                  }
                } catch (e) {
                  console.warn('Pre-fetch Google userinfo skipped:', e)
                }

                await handleSocialAuthSuccess('GOOGLE', tokenResponse.access_token, {
                  name: initialName,
                  avatar: initialAvatar,
                })
              } catch (err) {
                console.error('Google social auth success handler failed:', err)
              } finally {
                setIsGoogleLoading(false)
              }
            }
          },
        })
      }

      // Mở Popup "Chọn tài khoản" Google OAuth (prompt: 'select_account' đảm bảo luôn hiện popup chọn tài khoản)
      googleTokenClientRef.current.requestAccessToken({ prompt: 'select_account' })
    } catch (err) {
      console.error('Google popup request error:', err)
      setInternalError('Không thể mở cửa sổ đăng nhập Google. Vui lòng thử lại.')
    }
  }

  const handleFacebookLogin = async () => {
    setInternalError(null)
    setIsFbLoading(true)
    const isLocalhost =
      !isTestEnv &&
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.includes('192.168.'))

    if (typeof window === 'undefined' || !window.FB) {
      if (isLocalhost) {
        try {
          await handleSocialAuthSuccess('FACEBOOK', 'dev-mock-facebook')
        } finally {
          setIsFbLoading(false)
        }
        return
      }
      setIsFbLoading(false)
      const msg = 'Trình kết nối Facebook đang tải hoặc bị trình duyệt chặn. Vui lòng thử lại.'
      setInternalError(msg)
      onError?.(msg)
      return
    }

    try {
      window.FB.login(
        async (response) => {
          if (response?.authResponse?.accessToken) {
            handleSocialAuthSuccess('FACEBOOK', response.authResponse.accessToken)
              .catch(() => {})
              .finally(() => setIsFbLoading(false))
          } else {
            if (isLocalhost) {
              try {
                await handleSocialAuthSuccess('FACEBOOK', 'dev-mock-facebook')
              } finally {
                setIsFbLoading(false)
              }
            } else {
              setIsFbLoading(false)
              if (response?.status === 'not_authorized') {
                const msg = 'Bạn chưa cấp quyền đăng nhập qua Facebook.'
                setInternalError(msg)
                onError?.(msg)
              } else {
                const msg = 'Đã hủy đăng nhập Facebook.'
                setInternalError(msg)
                onError?.(msg)
              }
            }
          }
        },
        { scope: 'public_profile,email', return_scopes: true }
      )
    } catch (err) {
      if (isLocalhost) {
        try {
          await handleSocialAuthSuccess('FACEBOOK', 'dev-mock-facebook')
        } finally {
          setIsFbLoading(false)
        }
      } else {
        setIsFbLoading(false)
        const msg = err.message || 'Yêu cầu đăng nhập Facebook thất bại.'
        setInternalError(msg)
        onError?.(msg)
      }
    }
  }

  const isAnyLoading = isGoogleLoading || isFbLoading

  return (
    <div className="w-full space-y-2">
      {/* Side-by-side single row for Google and Facebook logo buttons */}
      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Google Logo Button (Mở popup "Chọn tài khoản") */}
        <button
          type="button"
          disabled={isAnyLoading}
          onClick={handleGoogleClick}
          title="Google"
          aria-label="Đăng nhập bằng Google"
          className="flex w-full h-11 items-center justify-center rounded-lg border border-[#E5E2DA] bg-white p-2.5 shadow-xs transition-all hover:bg-[#FAF9F5] hover:border-[#D5D2CA] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {isGoogleLoading ? (
            <div className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#4285F4]" />
          ) : (
            <GoogleIcon className="size-5" />
          )}
        </button>

        {/* Facebook Logo Button */}
        <button
          type="button"
          disabled={isAnyLoading}
          onClick={handleFacebookLogin}
          title="Facebook"
          aria-label="Tiếp tục với Facebook"
          className="flex w-full h-11 items-center justify-center rounded-lg border border-[#E5E2DA] bg-white p-2.5 shadow-xs transition-all hover:bg-[#FAF9F5] hover:border-[#D5D2CA] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isFbLoading ? (
            <div className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#1877F2]" />
          ) : (
            <FacebookIcon className="size-5" />
          )}
        </button>
      </div>

      {internalError && (
        <p className="text-center text-xs text-red-600">{internalError}</p>
      )}
    </div>
  )
}

export default SocialLoginButtons

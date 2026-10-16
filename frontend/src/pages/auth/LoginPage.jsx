import { useState } from 'react'
import AuthShowcase from '../../components/auth/AuthShowcase'
import LoginForm from '../../components/auth/LoginForm'
import AuthFooter from '../../components/layout/AuthFooter'
import AuthHeader from '../../components/layout/AuthHeader'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi } from '../../api/auth'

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

      const maxAge = remember ? (result?.expiresIn || 7 * 86400) : ''
      const maxAgeAttr = maxAge ? `; max-age=${maxAge}` : ''

      if (result?.accessToken) {
        document.cookie = `access_token=${result.accessToken}; path=/${maxAgeAttr}; SameSite=Lax`
      }
      if (result?.refreshToken) {
        document.cookie = `refresh_token=${result.refreshToken}; path=/${maxAgeAttr}; SameSite=Lax`
      }

      // Smooth direct navigation to marketplace without the green alert box
      setTimeout(() => {
        if (window.nexusNavigate) {
          window.nexusNavigate('/marketplace')
        } else {
          window.location.href = '/marketplace'
        }
      }, 350)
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

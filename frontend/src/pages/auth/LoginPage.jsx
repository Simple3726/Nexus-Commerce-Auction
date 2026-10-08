import { useState } from 'react'
import AuthShowcase from '../../components/auth/AuthShowcase'
import LoginForm from '../../components/auth/LoginForm'
import AuthFooter from '../../components/layout/AuthFooter'
import AuthHeader from '../../components/layout/AuthHeader'
import { authApi } from '../../api/auth'

function LoginPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)

  const handleLogin = async ({ email, password }) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const result = await authApi.login({
        identifier: email,
        password,
      })

      setSuccessMessage('Logged in successfully! Redirecting...')
      // If the backend returns access token, store in cookie as fallback if not set by server
      if (result?.accessToken) {
        document.cookie = `access_token=${result.accessToken}; path=/; max-age=${result.expiresIn || 3600}; SameSite=Lax`
      }

      // Redirect to home/marketplace
      setTimeout(() => {
        window.location.href = '/marketplace'
      }, 1000)
    } catch (err) {
      setErrorMessage(err.message || 'Login failed. Please check your credentials.')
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
                success={successMessage}
              />
            </div>
          </div>
        </div>
      </main>

      <AuthFooter />
    </div>
  )
}

export default LoginPage

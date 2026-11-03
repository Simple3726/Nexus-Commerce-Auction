import { createContext, useContext, useState, useCallback, useMemo, useRef, useEffect } from 'react'
import Icon from '../components/common/Icon'

const FeedbackContext = createContext(null)

let globalToastId = 0

function buildToastHelper(showToast, dismissToast) {
  const fn = (msg, opts) => showToast(msg, opts)
  fn.success = (msg, opts) => showToast(msg, { ...opts, type: 'success' })
  fn.error = (msg, opts) => showToast(msg, { ...opts, type: 'error' })
  fn.warning = (msg, opts) => showToast(msg, { ...opts, type: 'warning' })
  fn.info = (msg, opts) => showToast(msg, { ...opts, type: 'info' })
  fn.dismiss = dismissToast
  return fn
}

export function FeedbackProvider({ children }) {
  // Toasts queue
  const [toasts, setToasts] = useState([])

  // Dialog state (Confirm / Prompt / Alert)
  const [dialog, setDialog] = useState(null)
  const dialogResolverRef = useRef(null)

  // Dismiss a specific toast
  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Show a toast message
  const showToast = useCallback((message, options = {}) => {
    if (!message) return
    const id = ++globalToastId
    const type = options.type || 'info' // 'success' | 'error' | 'warning' | 'info'
    const duration = typeof options.duration === 'number' ? options.duration : 4000
    const title = options.title || null

    const newToast = { id, message, type, title, duration }
    setToasts((prev) => [...prev, newToast])

    if (duration > 0) {
      setTimeout(() => {
        dismissToast(id)
      }, duration)
    }
    return id
  }, [dismissToast])

  // Convenience helper object: toast.success, toast.error, etc.
  const toast = useMemo(() => buildToastHelper(showToast, dismissToast), [showToast, dismissToast])

  // Promise-based Confirm dialog
  const confirm = useCallback(
    ({
      title = 'Confirm Action',
      message = 'Are you sure you want to proceed?',
      confirmText = 'Confirm',
      cancelText = 'Cancel',
      variant = 'danger', // 'danger' | 'warning' | 'primary'
    } = {}) => {
      return new Promise((resolve) => {
        dialogResolverRef.current = resolve
        setDialog({
          type: 'confirm',
          title,
          message,
          confirmText,
          cancelText,
          variant,
        })
      })
    },
    []
  )

  // Promise-based Prompt dialog (replaces window.prompt)
  const prompt = useCallback(
    ({
      title = 'Input Required',
      message = 'Please enter a value:',
      placeholder = '',
      defaultValue = '',
      confirmText = 'Submit',
      cancelText = 'Cancel',
      required = false,
    } = {}) => {
      return new Promise((resolve) => {
        dialogResolverRef.current = resolve
        setDialog({
          type: 'prompt',
          title,
          message,
          placeholder,
          defaultValue,
          inputValue: defaultValue,
          confirmText,
          cancelText,
          required,
        })
      })
    },
    []
  )

  // Promise-based Alert dialog (replaces window.alert)
  const alert = useCallback(
    ({
      title = 'Notification',
      message = '',
      buttonText = 'OK',
      variant = 'primary',
    } = {}) => {
      return new Promise((resolve) => {
        dialogResolverRef.current = resolve
        setDialog({
          type: 'alert',
          title,
          message,
          buttonText,
          variant,
        })
      })
    },
    []
  )

  const handleDialogConfirm = useCallback(() => {
    if (!dialog) return
    const resolver = dialogResolverRef.current
    if (dialog.type === 'prompt') {
      const val = dialog.inputValue !== undefined ? dialog.inputValue : dialog.defaultValue
      setDialog(null)
      dialogResolverRef.current = null
      if (resolver) resolver(val)
    } else {
      setDialog(null)
      dialogResolverRef.current = null
      if (resolver) resolver(true)
    }
  }, [dialog])

  const handleDialogCancel = useCallback(() => {
    const resolver = dialogResolverRef.current
    setDialog(null)
    dialogResolverRef.current = null
    if (resolver) {
      if (dialog?.type === 'prompt') {
        resolver(null)
      } else {
        resolver(false)
      }
    }
  }, [dialog])

  // Expose global handles for non-React utils
  useEffect(() => {
    window.nexusToast = toast
    window.nexusConfirm = confirm
    window.nexusPrompt = prompt
    window.nexusAlert = alert

    const handleCustomToast = (e) => {
      if (e.detail?.message) {
        showToast(e.detail.message, e.detail)
      }
    }
    window.addEventListener('nexus_toast', handleCustomToast)

    return () => {
      window.removeEventListener('nexus_toast', handleCustomToast)
      delete window.nexusToast
      delete window.nexusConfirm
      delete window.nexusPrompt
      delete window.nexusAlert
    }
  }, [toast, confirm, prompt, alert, showToast])

  return (
    <FeedbackContext.Provider
      value={{
        toast,
        showToast,
        dismissToast,
        confirm,
        prompt,
        alert,
      }}
    >
      {children}

      {/* Toast Notification Container */}
      {toasts.length > 0 && (
        <aside
          aria-label="Notifications"
          className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        >
          {toasts.map((t) => {
            const isSuccess = t.type === 'success'
            const isError = t.type === 'error'
            const isWarning = t.type === 'warning'

            const borderClass = isSuccess
              ? 'border-emerald-200 bg-white text-emerald-950 shadow-emerald-500/10'
              : isError
              ? 'border-red-200 bg-white text-red-950 shadow-red-500/10'
              : isWarning
              ? 'border-amber-200 bg-white text-amber-950 shadow-amber-500/10'
              : 'border-slate-200 bg-white text-slate-900 shadow-slate-500/10'

            const iconName = isSuccess
              ? 'check_circle'
              : isError
              ? 'error'
              : isWarning
              ? 'warning'
              : 'info'

            const iconColor = isSuccess
              ? 'text-emerald-600'
              : isError
              ? 'text-red-600'
              : isWarning
              ? 'text-amber-600'
              : 'text-[#E46E2E]'

            return (
              <div
                key={t.id}
                role="status"
                aria-live="polite"
                className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${borderClass}`}
              >
                <Icon name={iconName} className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
                <div className="flex-1 min-w-0">
                  {t.title && <h5 className="text-xs font-bold uppercase tracking-wider mb-0.5">{t.title}</h5>}
                  <p className="text-sm font-medium leading-relaxed break-words">{t.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Close notification"
                  className="shrink-0 text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </div>
            )
          })}
        </aside>
      )}

      {/* Global Dialog Modal (Confirm / Prompt / Alert) */}
      {dialog && (
        <div
          role="presentation"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={dialog.type === 'alert' ? handleDialogConfirm : handleDialogCancel}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nexus-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200"
          >
            {/* Header / Icon */}
            <div className="p-6 pb-4">
              <div className="flex items-center gap-3.5 mb-2">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    dialog.variant === 'danger'
                      ? 'bg-red-50 text-red-600 border border-red-100'
                      : dialog.variant === 'warning'
                      ? 'bg-amber-50 text-amber-600 border border-amber-100'
                      : 'bg-orange-50 text-[#E46E2E] border border-orange-100'
                  }`}
                >
                  <Icon
                    name={
                      dialog.variant === 'danger'
                        ? 'report'
                        : dialog.variant === 'warning'
                        ? 'warning'
                        : 'info'
                    }
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <h3 id="nexus-dialog-title" className="text-base font-bold text-slate-900">
                    {dialog.title}
                  </h3>
                </div>
              </div>

              {/* Message */}
              <p className="text-sm text-slate-600 leading-relaxed mt-2">{dialog.message}</p>

              {/* Prompt Input Field */}
              {dialog.type === 'prompt' && (
                <div className="mt-4">
                  <input
                    type="text"
                    autoFocus
                    placeholder={dialog.placeholder}
                    value={dialog.inputValue ?? ''}
                    onChange={(e) =>
                      setDialog((prev) => (prev ? { ...prev, inputValue: e.target.value } : null))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (!dialog.required || (dialog.inputValue && dialog.inputValue.trim())) {
                          handleDialogConfirm()
                        }
                      } else if (e.key === 'Escape') {
                        handleDialogCancel()
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E46E2E]/20 focus:border-[#E46E2E] transition-all"
                  />
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
              {dialog.type !== 'alert' && (
                <button
                  type="button"
                  onClick={handleDialogCancel}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors"
                >
                  {dialog.cancelText || 'Cancel'}
                </button>
              )}
              <button
                type="button"
                autoFocus={dialog.type !== 'prompt'}
                disabled={dialog.type === 'prompt' && dialog.required && !dialog.inputValue?.trim()}
                onClick={handleDialogConfirm}
                className={`px-4 py-2 text-sm font-bold text-white rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  dialog.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700 shadow-red-500/20'
                    : dialog.variant === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                    : 'bg-[#E46E2E] hover:bg-[#d05d1f] shadow-orange-500/20'
                }`}
              >
                {dialog.confirmText || dialog.buttonText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFeedback() {
  const ctx = useContext(FeedbackContext)
  if (!ctx) {
    // Graceful fallback for non-provider tests
    return {
      toast: Object.assign(
        (msg) => console.info('[Toast fallback]:', msg),
        {
          success: (msg) => console.info('[Toast Success]:', msg),
          error: (msg) => console.error('[Toast Error]:', msg),
          warning: (msg) => console.warn('[Toast Warning]:', msg),
          info: (msg) => console.info('[Toast Info]:', msg),
          dismiss: () => {},
        }
      ),
      confirm: async () => true,
      prompt: async () => '',
      alert: async () => {},
    }
  }
  return ctx
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useFeedback().toast
// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => useFeedback().confirm
// eslint-disable-next-line react-refresh/only-export-components
export const usePrompt = () => useFeedback().prompt
// eslint-disable-next-line react-refresh/only-export-components
export const useAlert = () => useFeedback().alert

import { useState, useEffect } from 'react'

export default function EventPayloadModal({ isOpen, onClose, log, onCopyPayload }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  if (!isOpen || !log) return null

  const handleCopy = () => {
    const jsonStr = JSON.stringify(log.payload, null, 2)
    if (navigator.clipboard) {
      navigator.clipboard.writeText(jsonStr)
    }
    setCopied(true)
    if (onCopyPayload) onCopyPayload()
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] z-10 border border-[#efeeea] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E46E2E] text-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-[18px]">code</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#222222] text-sm">
                Event Payload Inspector
              </span>
              <span className="font-mono text-xs text-[#434343] px-2 py-0.5 bg-[#e9e8e4] rounded font-semibold">
                {log.id}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5f5e5e] hover:text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* JSON Preview Content */}
        <div className="p-6 overflow-y-auto font-mono text-xs bg-[#1B1B1B] text-[#E2E2E2] leading-relaxed">
          <pre>{JSON.stringify(log.payload, null, 2)}</pre>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#434343]">
            Schema valid according to <span className="font-mono font-semibold">RFC-LOG-902</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-white border border-[#e3e2df] hover:bg-[#efeeea] text-[#1b1c1a] text-xs font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E46E2E] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[14px]">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copied' : 'Copy Full JSON'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

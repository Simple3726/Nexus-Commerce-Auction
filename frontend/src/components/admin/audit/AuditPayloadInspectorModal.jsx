import { useState, useEffect } from 'react'

export default function AuditPayloadInspectorModal({
  isOpen,
  onClose,
  log,
  onDownloadCertificate,
}) {
  const [copiedHash, setCopiedHash] = useState(false)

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

  const handleCopyHash = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(log.hashFull)
      setCopiedHash(true)
      setTimeout(() => setCopiedHash(false), 2000)
    }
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
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] z-10 border border-[#efeeea] animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#f4f4f0] border-b border-[#efeeea] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">policy</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#1b1c1a]">
                  Audit Record Payload Inspector
                </h3>
                <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-[#e9e8e4] text-[#1b1c1a] font-bold">
                  {log.id}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5f5e5e] hover:text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer"
            aria-label="Close Inspector"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs font-sans">
          {/* Summary Attributes */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#f4f4f0] p-3.5 rounded-xl border border-[#efeeea]">
            <div>
              <div className="text-[10px] text-[#5f5e5e] uppercase font-bold tracking-wider">
                Action
              </div>
              <div className="font-mono font-bold text-[#1b1c1a] mt-0.5">
                {log.action}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#5f5e5e] uppercase font-bold tracking-wider">
                Actor
              </div>
              <div className="font-semibold text-[#1b1c1a] truncate mt-0.5">
                {log.actor.name}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#5f5e5e] uppercase font-bold tracking-wider">
                Network Origin
              </div>
              <div className="font-mono text-[#1b1c1a] mt-0.5">
                {log.ip}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#5f5e5e] uppercase font-bold tracking-wider">
                Storage Mode
              </div>
              <div className="text-emerald-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                WORM Sealed
              </div>
            </div>
          </div>

          {/* Merkle Proof Snapshot */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[#5f5e5e] font-semibold text-[11px]">
              <span>Cryptographic Digest &amp; Signature (SHA-256 / Ed25519)</span>
              <button
                type="button"
                onClick={handleCopyHash}
                className="hover:text-black transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">
                  {copiedHash ? 'check' : 'content_copy'}
                </span>
                <span>{copiedHash ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="p-3 bg-[#efeeea] font-mono text-[11px] break-all rounded-lg text-[#1b1c1a] select-all border border-[#e3e2df]">
              {log.hashFull}
            </div>
          </div>

          {/* Raw Payload JSON */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#5f5e5e] font-semibold text-[11px]">
                Immutable Event Envelope (RFC-3339 Canonical Payload)
              </span>
              <span className="text-[10px] font-mono text-[#5f5e5e] bg-[#f4f4f0] px-2 py-0.5 rounded border border-[#efeeea]">
                application/schema+json
              </span>
            </div>
            <pre className="bg-[#1b1c1a] text-emerald-400 p-4 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed border border-gray-800 shadow-inner max-h-80">
              {JSON.stringify(log.payload, null, 2)}
            </pre>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-[#f4f4f0] border-t border-[#efeeea] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#5f5e5e] font-mono">
            Validated against Consensus Ledger Block #14,892,104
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
              onClick={() => onDownloadCertificate(log)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-black hover:bg-gray-800 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">file_download</span>
              <span>Download Notarized Certificate</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

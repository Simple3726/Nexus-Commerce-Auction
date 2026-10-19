import { useState, useRef } from 'react'

export default function TicketReplyComposer({
  customerName = 'Jonathan Vance',
  templates = [],
  onSendReply,
  onSaveDraft,
}) {
  const [mode, setMode] = useState('public') // 'public' | 'internal'
  const [selectedMacro, setSelectedMacro] = useState(
    templates[0]?.label || 'VIP Payment Assurance (Applied)'
  )
  const [replyText, setReplyText] = useState(
    templates[0]?.text ||
      "Hi Jonathan, Escrow Engineering has manually settled transaction auth_3ds_881920. Lot #409 is now officially marked as 'Paid & Escrow Verified'. You will receive the shipping authorization notice shortly."
  )
  const [attachments, setAttachments] = useState([
    { name: 'escrow_receipt_bonded.pdf', size: '320 KB' },
  ])
  const fileInputRef = useRef(null)

  const handleMacroChange = (label) => {
    setSelectedMacro(label)
    const match = templates.find((t) => t.label === label)
    if (match) {
      setReplyText(match.text)
    }
  }

  const handleToolbarFormat = (type) => {
    const snippets = {
      bold: '**bold text**',
      italic: '_italic text_',
      code: '`code_snippet`',
      list: '\n- Item',
      link: '[Link text](https://)',
      proof: '\n[ESCROW-PROOF-BOND: Multi-Sig Tx #0x82104-CONFIRMED]',
    }
    const snippet = snippets[type]
    if (snippet) {
      setReplyText((prev) => (prev ? `${prev}\n${snippet}` : snippet))
    }
  }

  const handleRemoveAttachment = (idx) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      files.forEach((f) => {
        setAttachments((prev) => [
          ...prev,
          {
            name: f.name,
            size: `${(f.size / 1024).toFixed(0)} KB`,
          },
        ])
      })
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSend = () => {
    if (!replyText.trim()) return
    onSendReply &&
      onSendReply({
        mode,
        text: replyText,
        attachments,
      })
  }

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E5E5E0] overflow-hidden">
      {/* Mode Tabs & Macro Selection */}
      <div className="flex items-center justify-between px-5 pt-3 bg-white border-b border-[#efeeea] flex-wrap gap-2">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMode('public')}
            className={`pb-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'public'
                ? 'text-[#E46E2E] border-b-2 border-[#E46E2E]'
                : 'text-[#574239] hover:text-[#1b1c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">reply</span>
            Public Reply
          </button>
          <button
            type="button"
            onClick={() => setMode('internal')}
            className={`pb-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'internal'
                ? 'text-[#8A5B00] border-b-2 border-[#8A5B00]'
                : 'text-[#574239] hover:text-[#1b1c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">lock</span>
            Internal Note
          </button>
        </div>

        {/* Quick Template / Macro Selection */}
        <div className="flex items-center gap-2 pb-2">
          <div className="inline-flex items-center gap-1 text-xs text-[#574239] bg-[#f4f4f0] px-2.5 py-1 rounded-lg border border-[#E5E5E0]">
            <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">
              bolt
            </span>
            <select
              value={selectedMacro}
              onChange={(e) => handleMacroChange(e.target.value)}
              className="bg-transparent font-medium text-[#1b1c1a] cursor-pointer outline-none text-xs"
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.label}>
                  {tpl.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2 bg-[#f4f4f0] text-[#574239] text-xs border-b border-[#E5E5E0]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleToolbarFormat('bold')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Bold"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_bold
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('italic')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Italic"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_italic
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('code')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Code"
          >
            <span className="material-symbols-outlined text-[18px]">code</span>
          </button>

          <span className="w-px h-4 bg-[#E5E5E0] mx-1"></span>

          <button
            type="button"
            onClick={() => handleToolbarFormat('list')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="List"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_list_bulleted
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('link')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Insert Link"
          >
            <span className="material-symbols-outlined text-[18px]">link</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Attach Document"
          >
            <span className="material-symbols-outlined text-[18px]">
              attach_file
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleToolbarFormat('proof')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#efeeea] hover:bg-[#e3e2df] text-xs text-[#574239] hover:text-[#1b1c1a] border border-[#E5E5E0] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">
              verified
            </span>
            Insert Escrow Proof
          </button>
        </div>
      </div>

      {/* Composer Text Area */}
      <div className={`p-4 ${mode === 'internal' ? 'bg-[#FFFDF5]' : 'bg-white'}`}>
        <textarea
          rows={4}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder={
            mode === 'internal'
              ? 'Type an internal staff note (visible only to agents & officers)...'
              : `Type your reply to ${customerName} (Markdown supported)...`
          }
          className="w-full bg-transparent resize-y outline-none text-sm text-[#222222] placeholder:text-[#574239]/60 leading-relaxed font-sans"
        />
      </div>

      {/* Composer Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#f4f4f0] border-t border-[#E5E5E0]">
        <div className="flex items-center gap-2 flex-wrap">
          {attachments.map((att, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#efeeea] text-[#1b1c1a] text-xs border border-[#E5E5E0]"
            >
              <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">
                attachment
              </span>
              <span>
                {att.name} ({att.size})
              </span>
              <button
                type="button"
                onClick={() => handleRemoveAttachment(idx)}
                className="hover:text-red-600 ml-1 cursor-pointer font-bold"
              >
                ×
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSaveDraft && onSaveDraft(replyText)}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#efeeea] text-[#1b1c1a] text-xs font-medium border border-[#E5E5E0] transition-colors cursor-pointer"
          >
            Save Draft
          </button>

          <div className="inline-flex rounded-lg shadow-xs">
            <button
              type="button"
              onClick={handleSend}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-l-lg text-white text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'internal'
                  ? 'bg-[#8A5B00] hover:bg-[#724a00]'
                  : 'bg-[#E46E2E] hover:bg-[#d46123]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
              {mode === 'internal'
                ? 'Save Staff Note'
                : 'Send Reply & Set In Progress'}
            </button>
            <button
              type="button"
              className={`px-2 py-2 rounded-r-lg text-white transition-colors cursor-pointer border-l ${
                mode === 'internal'
                  ? 'bg-[#724a00] border-[#5e3d00]'
                  : 'bg-[#cc5f24] hover:bg-[#b8521c] border-[#b8521c]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                arrow_drop_down
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

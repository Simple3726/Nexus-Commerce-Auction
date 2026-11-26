import { useState, useRef } from 'react'
import { Button, Textarea, Select } from '../../../ui'

export default function TicketReplyComposer({
  customerName = 'Khách hàng',
  templates = [],
  onSendReply,
  onSaveDraft,
}) {
  const [mode, setMode] = useState('public') // 'public' | 'internal'
  const [selectedMacro, setSelectedMacro] = useState('')
  const [replyText, setReplyText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [isSending, setIsSending] = useState(false)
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
      proof: '\n[XÁC NHẬN KIỂM TOÁN TỪ HỆ THỐNG NEXUS]',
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
            size: `${Math.max(1, Math.round(f.size / 1024))} KB`,
          },
        ])
      })
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSend = async () => {
    if (!replyText.trim() || isSending) return
    setIsSending(true)
    try {
      await Promise.resolve(
        onSendReply &&
          onSendReply({
            mode,
            text: replyText.trim(),
            attachments,
          })
      )
      setReplyText('')
      setAttachments([])
      setSelectedMacro('')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E5E5E0] overflow-hidden">
      {/* Mode Tabs & Macro Selection */}
      <div className="flex items-center justify-between px-5 pt-3 bg-white border-b border-[#efeeea] flex-wrap gap-2">
        <div className="flex items-center gap-6" role="group" aria-label="Chế độ phản hồi">
          <button
            type="button"
            aria-pressed={mode === 'public'}
            onClick={() => setMode('public')}
            className={`pb-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'public'
                ? 'text-[#E46E2E] border-b-2 border-[#E46E2E]'
                : 'text-[#574239] hover:text-[#1b1c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">reply</span>
            Phản hồi công khai
          </button>
          <button
            type="button"
            aria-pressed={mode === 'internal'}
            onClick={() => setMode('internal')}
            className={`pb-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'internal'
                ? 'text-[#8A5B00] border-b-2 border-[#8A5B00]'
                : 'text-[#574239] hover:text-[#1b1c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">lock</span>
            Ghi chú nội bộ
          </button>
        </div>

        {/* Quick Template / Macro Selection */}
        <div className="flex items-center gap-2 pb-2">
          <div className="w-[235px]">
            <Select
              ariaLabel="Chọn mẫu phản hồi nhanh"
              value={selectedMacro}
              onValueChange={handleMacroChange}
              placeholder="Chọn mẫu phản hồi nhanh..."
              options={templates.map((tpl) => ({
                value: tpl.label,
                label: tpl.label,
              }))}
              size="sm"
              searchable={false}
              triggerClassName="h-8 bg-[#FAF9F5] border-[#E5E5E0] text-xs font-medium text-[#1b1c1a]"
            />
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
            title="In đậm"
            aria-label="In đậm"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_bold
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('italic')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="In nghiêng"
            aria-label="In nghiêng"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_italic
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('code')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Mã nguồn"
            aria-label="Mã nguồn"
          >
            <span className="material-symbols-outlined text-[18px]">code</span>
          </button>

          <span className="w-px h-4 bg-[#E5E5E0] mx-1"></span>

          <button
            type="button"
            onClick={() => handleToolbarFormat('list')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Danh sách"
            aria-label="Danh sách"
          >
            <span className="material-symbols-outlined text-[18px]">
              format_list_bulleted
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleToolbarFormat('link')}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Chèn liên kết"
            aria-label="Chèn liên kết"
          >
            <span className="material-symbols-outlined text-[18px]">link</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-1 rounded hover:bg-[#efeeea] hover:text-[#1b1c1a] transition-colors cursor-pointer"
            title="Đính kèm tài liệu"
            aria-label="Đính kèm tài liệu"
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
            Chèn dấu xác nhận
          </button>
        </div>
      </div>

      {/* Composer Text Area */}
      <div className={`p-4 ${mode === 'internal' ? 'bg-[#FFFDF5]' : 'bg-white'}`}>
        <label htmlFor="ticket-reply-textarea" className="sr-only">
          Nội dung phản hồi
        </label>
        <Textarea
          id="ticket-reply-textarea"
          rows={4}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder={
            mode === 'internal'
              ? 'Nhập ghi chú nội bộ (chỉ nhân sự Admin nhìn thấy)...'
              : `Nhập phản hồi gửi tới ${customerName}...`
          }
          className="w-full bg-transparent resize-y border-0 shadow-none focus-visible:ring-0 p-0 text-sm text-[#222222] placeholder:text-[#574239]/60 leading-relaxed"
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
                aria-label={`Gỡ tệp ${att.name}`}
                className="hover:text-red-600 ml-1 cursor-pointer font-bold"
              >
                ×
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft && onSaveDraft(replyText)}
            className="px-3.5 h-9 rounded-lg bg-white hover:bg-[#efeeea] text-[#1b1c1a] text-xs font-medium border-[#E5E5E0] cursor-pointer"
          >
            Lưu bản nháp
          </Button>

          <Button
            type="button"
            variant="brand"
            size="sm"
            disabled={isSending || !replyText.trim()}
            onClick={handleSend}
            className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-lg text-white text-xs font-semibold cursor-pointer ${
              mode === 'internal'
                ? 'bg-[#8A5B00] hover:bg-[#724a00]'
                : 'bg-[#E46E2E] hover:bg-[#d46123]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {isSending ? 'sync' : 'send'}
            </span>
            {mode === 'internal'
              ? 'Lưu ghi chú nội bộ'
              : 'Gửi phản hồi & Chuyển đang xử lý'}
          </Button>
        </div>
      </div>
    </div>
  )
}

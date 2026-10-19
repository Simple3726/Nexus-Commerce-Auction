import { useRef } from 'react'

export default function DescriptionSection({
  subject,
  onSubjectChange,
  description,
  onDescriptionChange,
  attachments,
  onRemoveAttachment,
  onAddAttachment,
  onFormatAction,
}) {
  const fileInputRef = useRef(null)

  const handleToolbarClick = (action) => {
    if (onFormatAction) {
      onFormatAction(action)
    } else {
      // Default formatting helpers
      const snippetMap = {
        bold: '**bold text**',
        italic: '_italic text_',
        code: '`code_snippet`',
        bullet: '\n- List item',
        number: '\n1. Numbered item',
        quote: '\n> Quoted reference',
        link: '[Link description](https://)',
        stamp: `\n[AUDIT-STAMP: Verified by Admin @ ${new Date().toISOString()}]`,
      }
      const snippet = snippetMap[action]
      if (snippet) {
        onDescriptionChange(description ? `${description}\n${snippet}` : snippet)
      }
    }
  }

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      files.forEach((file) => {
        const newAttachment = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
          uploadTime: 'Uploaded just now',
          hashVerified: true,
        }
        onAddAttachment(newAttachment)
      })
    }
    // reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-[#E5E5E0] pb-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-[#222222] text-[#FFFFFF] flex items-center justify-center text-[12px] font-bold">
            3
          </span>
          <h2 className="text-base font-bold text-[#222222]">
            Subject &amp; Detailed Description
          </h2>
        </div>
        <span className="text-xs text-[#434343]">Case details</span>
      </div>

      {/* Subject */}
      <div className="flex flex-col gap-1.5">
        <label
          className="text-xs font-semibold text-[#222222]"
          htmlFor="ticketSubject"
        >
          Ticket Subject / Title <span className="text-red-500">*</span>
        </label>
        <input
          id="ticketSubject"
          type="text"
          value={subject}
          onChange={(e) => onSubjectChange(e.target.value)}
          placeholder="Brief description of the issue (e.g. Payment Gateway 3D Secure timeout during checkout)..."
          className="w-full h-11 px-3.5 text-sm text-[#222222] placeholder-[#434343]/60 bg-[#FFFFFF] border border-[#E5E5E0] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
        />
      </div>

      {/* Rich Text Editor Mockup */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-[#222222] flex items-center justify-between">
          <span>
            Detailed Description &amp; Inquiry Log <span className="text-red-500">*</span>
          </span>
          <span className="text-[11px] text-[#434343]">
            Markdown &amp; Rich Formatting Enabled
          </span>
        </label>

        <div className="border border-[#E5E5E0] rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-[#E46E2E] focus-within:border-[#E46E2E] transition-all bg-[#FFFFFF]">
          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1 p-2 bg-[#efeeea] border-b border-[#E5E5E0] flex-wrap">
            <button
              type="button"
              onClick={() => handleToolbarClick('bold')}
              title="Bold"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_bold</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('italic')}
              title="Italic"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_italic</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('code')}
              title="Code"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">code</span>
            </button>

            <div className="w-[1px] h-4 bg-[#E5E5E0] mx-1"></div>

            <button
              type="button"
              onClick={() => handleToolbarClick('bullet')}
              title="Bullet List"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                format_list_bulleted
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('number')}
              title="Numbered List"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                format_list_numbered
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('quote')}
              title="Quote"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_quote</span>
            </button>

            <div className="w-[1px] h-4 bg-[#E5E5E0] mx-1"></div>

            <button
              type="button"
              onClick={() => handleToolbarClick('link')}
              title="Insert Link"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">link</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('stamp')}
              title="Insert Audit Stamp"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </button>
          </div>

          {/* Textarea body */}
          <textarea
            rows={6}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Enter detailed customer complaint, dispute notes, anti-sniping extension query, or escrow hold requirements..."
            className="w-full p-3.5 text-sm text-[#222222] placeholder-[#434343]/60 bg-[#FFFFFF] border-none focus:outline-none resize-y leading-relaxed font-sans"
          />
        </div>
      </div>

      {/* Attachment Zone */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-[#222222]">
          Supporting Documentation &amp; Evidence Files
        </label>

        {/* Hidden native input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Drag & Drop Card */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          role="button"
          tabIndex={0}
          className="border border-dashed border-[#E5E5E0] rounded-xl p-6 bg-[#efeeea]/40 hover:bg-[#efeeea]/70 transition-colors flex flex-col items-center justify-center text-center cursor-pointer group"
        >
          <div className="w-12 h-12 rounded-full bg-[#FFFFFF] border border-[#E5E5E0] flex items-center justify-center text-[#434343] group-hover:text-[#E46E2E] group-hover:border-[#E46E2E] transition-all shadow-2xs">
            <span className="material-symbols-outlined text-[24px]">cloud_upload</span>
          </div>
          <p className="text-sm font-semibold text-[#222222] mt-2">
            Click to upload{' '}
            <span className="font-normal text-[#434343]">
              or drag and drop attachments
            </span>
          </p>
          <p className="text-xs text-[#434343] mt-0.5">
            Upload supporting screenshots, wire slips, or PDF inspection certificates
            (Max 25MB each)
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[11px] text-[#434343] px-2 py-0.5 bg-[#FFFFFF] rounded border border-[#E5E5E0]">
              PDF
            </span>
            <span className="text-[11px] text-[#434343] px-2 py-0.5 bg-[#FFFFFF] rounded border border-[#E5E5E0]">
              PNG
            </span>
            <span className="text-[11px] text-[#434343] px-2 py-0.5 bg-[#FFFFFF] rounded border border-[#E5E5E0]">
              JPG
            </span>
            <span className="text-[11px] text-[#434343] px-2 py-0.5 bg-[#FFFFFF] rounded border border-[#E5E5E0]">
              ZIP
            </span>
          </div>
        </div>

        {/* Attached Files List */}
        {attachments && attachments.length > 0 && (
          <div className="flex flex-col gap-2 mt-1">
            {attachments.map((file) => (
              <div
                key={file.id}
                className="flex items-center justify-between p-3 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded bg-[#efeeea] flex items-center justify-center text-[#E46E2E] shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      picture_as_pdf
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#222222] truncate">
                      {file.name}
                    </span>
                    <span className="text-[11px] text-[#434343] truncate">
                      {file.size} • {file.uploadTime} •{' '}
                      {file.hashVerified ? 'SHA-256 Verified' : 'Checking hash...'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(file.id)}
                  title="Remove attachment"
                  className="text-[#434343] hover:text-red-600 transition-colors p-1 cursor-pointer shrink-0 ml-2"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

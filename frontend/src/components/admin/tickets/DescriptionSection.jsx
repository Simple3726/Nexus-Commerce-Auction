import { useRef } from 'react'
import { Input, Textarea } from '../../ui'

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
      const snippetMap = {
        bold: '**văn bản in đậm**',
        italic: '_văn bản in nghiêng_',
        code: '`mã_tham_chiếu`',
        bullet: '\n- Mục nội dung',
        number: '\n1. Mục đánh số',
        quote: '\n> Trích dẫn',
        link: '[Mô tả liên kết](https://)',
        stamp: `\n[DẤU-KIỂM-TOÁN: Đã xác minh bởi Quản trị viên @ ${new Date().toISOString()}]`,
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
          uploadTime: 'Vừa tải lên',
          hashVerified: true,
        }
        onAddAttachment(newAttachment)
      })
    }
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
            Tiêu đề &amp; Mô tả chi tiết
          </h2>
        </div>
        <span className="text-xs text-[#434343]">Chi tiết hồ sơ</span>
      </div>

      {/* Subject */}
      <div className="flex flex-col gap-1.5">
        <label
          className="text-xs font-semibold text-[#222222]"
          htmlFor="ticketSubject"
        >
          Tiêu đề phiếu hỗ trợ <span className="text-red-500">*</span>
        </label>
        <Input
          id="ticketSubject"
          type="text"
          value={subject}
          onChange={(e) => onSubjectChange(e.target.value)}
          placeholder="Nhập tiêu đề tóm tắt sự cố cần xử lý..."
          className="w-full h-11 px-3.5 text-sm text-[#222222] placeholder:text-[#434343]/60 bg-[#FFFFFF] border-[#E5E5E0] rounded-lg"
        />
      </div>

      {/* Rich Text Editor Mockup */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="ticketDescription"
          className="text-xs font-semibold text-[#222222] flex items-center justify-between"
        >
          <span>
            Mô tả chi tiết &amp; Nhật ký sự cố <span className="text-red-500">*</span>
          </span>
          <span className="text-[11px] text-[#434343]">
            Hỗ trợ định dạng Markdown
          </span>
        </label>

        <div className="border border-[#E5E5E0] rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-[#E46E2E] focus-within:border-[#E46E2E] transition-all bg-[#FFFFFF]">
          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1 p-2 bg-[#efeeea] border-b border-[#E5E5E0] flex-wrap">
            <button
              type="button"
              onClick={() => handleToolbarClick('bold')}
              title="In đậm"
              aria-label="In đậm"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_bold</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('italic')}
              title="In nghiêng"
              aria-label="In nghiêng"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_italic</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('code')}
              title="Mã nguồn"
              aria-label="Mã nguồn"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">code</span>
            </button>

            <div className="w-[1px] h-4 bg-[#E5E5E0] mx-1"></div>

            <button
              type="button"
              onClick={() => handleToolbarClick('bullet')}
              title="Danh sách dấu đầu dòng"
              aria-label="Danh sách dấu đầu dòng"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                format_list_bulleted
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('number')}
              title="Danh sách đánh số"
              aria-label="Danh sách đánh số"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                format_list_numbered
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('quote')}
              title="Trích dẫn"
              aria-label="Trích dẫn"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">format_quote</span>
            </button>

            <div className="w-[1px] h-4 bg-[#E5E5E0] mx-1"></div>

            <button
              type="button"
              onClick={() => handleToolbarClick('link')}
              title="Chèn liên kết"
              aria-label="Chèn liên kết"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">link</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarClick('stamp')}
              title="Chèn dấu kiểm toán"
              aria-label="Chèn dấu kiểm toán"
              className="w-7 h-7 rounded hover:bg-[#FFFFFF] text-[#434343] hover:text-[#222222] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </button>
          </div>

          {/* Textarea body */}
          <Textarea
            id="ticketDescription"
            rows={6}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Nhập mô tả chi tiết khiếu nại khách hàng, nội dung tranh chấp hoặc yêu cầu giữ ký quỹ..."
            className="w-full p-3.5 text-sm text-[#222222] placeholder:text-[#434343]/60 bg-[#FFFFFF] border-0 shadow-none focus-visible:ring-0 resize-y leading-relaxed"
          />
        </div>
      </div>

      {/* Attachment Zone */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-[#222222]">
          Tài liệu hỗ trợ &amp; Tệp chứng cứ đính kèm
        </span>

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
          aria-label="Tải lên tài liệu hỗ trợ và tệp chứng cứ đính kèm"
          className="border border-dashed border-[#E5E5E0] rounded-xl p-6 bg-[#efeeea]/40 hover:bg-[#efeeea]/70 transition-colors flex flex-col items-center justify-center text-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
        >
          <div className="w-12 h-12 rounded-full bg-[#FFFFFF] border border-[#E5E5E0] flex items-center justify-center text-[#434343] group-hover:text-[#E46E2E] group-hover:border-[#E46E2E] transition-all shadow-2xs">
            <span className="material-symbols-outlined text-[24px]">cloud_upload</span>
          </div>
          <p className="text-sm font-semibold text-[#222222] mt-2">
            Nhấn để tải lên{' '}
            <span className="font-normal text-[#434343]">
              hoặc kéo thả tệp đính kèm vào đây
            </span>
          </p>
          <p className="text-xs text-[#434343] mt-0.5">
            Tải lên ảnh chụp màn hình, biên lai chuyển khoản hoặc chứng nhận PDF (Tối đa 25MB/tệp)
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
                      {file.hashVerified ? 'Đã xác thực SHA-256' : 'Đang kiểm tra chữ ký...'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(file.id)}
                  title="Gỡ tệp đính kèm"
                  aria-label={`Gỡ tệp đính kèm ${file.name}`}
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

import { useState, useRef, useEffect } from 'react'
import Icon from '../../common/Icon'

const TOOLBAR_BUTTONS = [
  { icon: 'format_bold', group: 1, command: 'bold' },
  { icon: 'format_italic', group: 1, command: 'italic' },
  { icon: 'format_underlined', group: 1, command: 'underline' },
  { icon: 'strikethrough_s', group: 1, command: 'strikeThrough' },
  { icon: 'format_list_bulleted', group: 2, command: 'insertUnorderedList' },
  { icon: 'format_list_numbered', group: 2, command: 'insertOrderedList' },
  { icon: 'format_quote', group: 2, command: 'formatBlock', arg: 'blockquote' },
  { icon: 'code', group: 2, command: 'formatBlock', arg: 'pre' },
  { icon: 'undo', group: 3, command: 'undo' },
  { icon: 'redo', group: 3, command: 'redo' },
]

const DEFAULT_DESCRIPTION = `<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>`
const MAX_WORDS = 10000

const CONDITION_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'USED', label: 'Used' },
  { value: 'REFURBISHED', label: 'Refurbished' },
]

function countWords(htmlOrText) {
  if (!htmlOrText) return 0
  const plainText = htmlOrText
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plainText) return 0
  return plainText.split(/\s+/).filter(Boolean).length
}

function BasicInfoCard({ formData, onChange }) {
  const [activeFormats, setActiveFormats] = useState([])
  const editorRef = useRef(null)
  const isInternalChangeRef = useRef(false)

  const [wordCount, setWordCount] = useState(() =>
    countWords(formData.description || DEFAULT_DESCRIPTION)
  )

  // Initialize and sync content with formData.description
  useEffect(() => {
    if (editorRef.current) {
      const initialHtml = formData.description !== undefined ? formData.description : DEFAULT_DESCRIPTION
      if (editorRef.current.innerHTML !== initialHtml && !isInternalChangeRef.current) {
        editorRef.current.innerHTML = initialHtml
        setWordCount(countWords(editorRef.current.innerText || ''))
      }
    }
    isInternalChangeRef.current = false
  }, [formData.description])

  const handleInput = () => {
    if (editorRef.current) {
      isInternalChangeRef.current = true
      const html = editorRef.current.innerHTML
      const text = editorRef.current.innerText || ''
      const count = countWords(text)
      setWordCount(count)
      onChange('description', html)
    }
  }

  const handleKeyDown = (e) => {
    // If word count is at or exceeds the 10,000 word limit
    if (wordCount >= MAX_WORDS) {
      const allowedNavKeys = [
        'Backspace',
        'Delete',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
        'PageUp',
        'PageDown',
        'Tab',
        'Escape',
      ]
      const isModifier = e.ctrlKey || e.metaKey || e.altKey
      const selection = window.getSelection()
      const hasSelection = selection && !selection.isCollapsed

      // Only block keys that insert new content when there's no selection replacing text
      if (!allowedNavKeys.includes(e.key) && !isModifier && !hasSelection) {
        e.preventDefault()
      }
    }
  }

  const handlePaste = (e) => {
    e.preventDefault()
    const pastedText = (e.clipboardData || window.clipboardData).getData('text')
    if (!pastedText) return

    const currentText = editorRef.current?.innerText || ''
    const currentCount = countWords(currentText)
    const pastedWords = pastedText.trim().split(/\s+/).filter(Boolean)
    const remaining = MAX_WORDS - currentCount

    if (remaining <= 0) {
      return
    }

    let textToInsert = pastedText
    if (pastedWords.length > remaining) {
      textToInsert = pastedWords.slice(0, remaining).join(' ')
    }

    document.execCommand('insertText', false, textToInsert)
    handleInput()
  }

  const handleToolbarAction = (btn) => {
    if (!editorRef.current) return
    editorRef.current.focus()

    if (btn.command) {
      if (btn.arg) {
        document.execCommand(btn.command, false, btn.arg)
      } else {
        document.execCommand(btn.command, false, null)
      }
      handleInput()
    }

    setActiveFormats((prev) =>
      prev.includes(btn.icon) ? prev.filter((f) => f !== btn.icon) : [...prev, btn.icon]
    )
  }

  // Build toolbar groups with separators
  const groups = []
  let lastGroup = null
  TOOLBAR_BUTTONS.forEach((btn, i) => {
    if (lastGroup !== null && btn.group !== lastGroup) {
      groups.push({ type: 'separator', key: `sep-${i}` })
    }
    groups.push({ type: 'button', ...btn })
    lastGroup = btn.group
  })

  const isRealEstate = formData?.category_id === 'cat_real_estate'
  const isJob = formData?.category_id === 'cat_jobs'

  const cardTitle = isRealEstate
    ? 'Property Information'
    : isJob
    ? 'Job Position Information'
    : 'Basic Information'

  const cardSubtitle = isRealEstate
    ? 'Provide a compelling listing title and comprehensive description for the property'
    : isJob
    ? 'Provide the job title and comprehensive description for the vacancy'
    : 'Provide essential identity details for your listing'

  const nameLabel = isRealEstate
    ? 'Property Listing Title'
    : isJob
    ? 'Job Position Title'
    : 'Product Name'

  const namePlaceholder = isRealEstate
    ? 'e.g., Luxury 2BR Penthouse at Landmark 81 with River View, Fully Furnished'
    : isJob
    ? 'e.g., Senior Frontend Engineer (React/TypeScript & Next.js)'
    : 'e.g., Sony WH-1000XM5 Wireless Noise Cancelling Headphones'

  const descLabel = isRealEstate
    ? 'Property Overview & Highlights'
    : isJob
    ? 'Job Description & Overview'
    : 'Product Description'

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-5">
        <h2 className="text-lg font-semibold text-[#222222]">{cardTitle}</h2>
        <p className="text-xs text-[#666666] mt-0.5">{cardSubtitle}</p>
      </div>

      <div className="space-y-4">
        {/* Product Name */}
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1.5">
            {nameLabel} <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full text-xs text-[#222222] bg-[#FAF9F5] focus:bg-white border border-[#DDD8CE] rounded-lg px-3 py-2.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs transition-all placeholder:text-[#9ca3af]"
            placeholder={namePlaceholder}
            type="text"
            value={formData.name || ''}
            onChange={(e) => onChange('name', e.target.value)}
          />
        </div>

        {/* Condition - Hidden for Real Estate & Jobs */}
        {!isRealEstate && !isJob && (
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Condition <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              {CONDITION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange('condition', opt.value)}
                  className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                    formData.condition === opt.value
                      ? 'bg-orange-50/70 border-[#E46E2E] text-[#E46E2E] shadow-2xs'
                      : 'bg-white border-[#E5E2DA] text-[#434343] hover:border-[#DDD8CE] hover:bg-[#FAF9F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Product Description */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-[#222222]">
              {descLabel} <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-[#737373]">
              Rich formatting enabled • Max {MAX_WORDS.toLocaleString()} words
            </span>
          </div>

          {/* Rich Text Editor Container with fixed height and focus ring */}
          <div className="border border-[#E5E2DA] rounded-lg overflow-hidden focus-within:border-[#E46E2E] focus-within:ring-1 focus-within:ring-[#E46E2E] transition-all bg-white flex flex-col shadow-2xs">
            {/* Toolbar */}
            <div className="bg-[#FAF9F5] border-b border-[#E5E2DA] px-3 py-2 flex flex-wrap items-center gap-1 shrink-0">
              {groups.map((item) =>
                item.type === 'separator' ? (
                  <span key={item.key} className="w-[1px] h-4 bg-[#E5E2DA] mx-1" />
                ) : (
                  <button
                    key={item.icon}
                    type="button"
                    onClick={() => handleToolbarAction(item)}
                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                      activeFormats.includes(item.icon)
                        ? 'bg-orange-100 text-[#E46E2E]'
                        : 'hover:bg-[#E5E2DA] text-[#434343] hover:text-[#222222]'
                    }`}
                    title={item.icon.replace(/_/g, ' ')}
                  >
                    <Icon name={item.icon} className="size-4" />
                  </button>
                )
              )}
            </div>

            {/* Content Area: Fixed height 220px, scrollable, does not expand */}
            <div
              ref={editorRef}
              className="p-4 bg-white text-xs leading-relaxed text-[#222222] h-[220px] max-h-[220px] overflow-y-auto outline-none focus:outline-none [&_h3]:text-[13px] [&_h3]:font-semibold [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#E46E2E] [&_blockquote]:pl-3 [&_blockquote]:italic [scrollbar-width:thin] [scrollbar-color:#E5E2DA_transparent]"
              contentEditable
              suppressContentEditableWarning
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
            />

            {/* Word Count Footer Bar */}
            <div className="bg-[#FAF9F5] border-t border-[#E5E2DA] px-3.5 py-1.5 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-[#737373] font-medium">
                HTML / Rich Text
              </span>

              {/* Real-time Word Counter in the bottom-right corner with 10,000 limit */}
              <div className="flex items-center gap-1.5">
                {wordCount >= MAX_WORDS && (
                  <span className="text-[10px] text-red-600 font-semibold bg-red-50 border border-red-200 px-1.5 py-0.5 rounded leading-none">
                    Limit reached
                  </span>
                )}
                <span
                  className={`text-[11px] font-mono font-medium transition-colors ${
                    wordCount > MAX_WORDS
                      ? 'text-red-600 font-bold'
                      : wordCount >= 9000
                      ? 'text-amber-600 font-semibold'
                      : 'text-[#434343]'
                  }`}
                  title={`${wordCount.toLocaleString()} out of ${MAX_WORDS.toLocaleString()} words limit`}
                >
                  <strong className={wordCount >= MAX_WORDS ? 'text-red-600' : 'text-[#222222]'}>
                    {wordCount.toLocaleString()}
                  </strong>
                  {' / '}
                  {MAX_WORDS.toLocaleString()} words
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default BasicInfoCard

import { useEffect, useState } from 'react'
import Icon from '../../common/Icon'
import { Badge, Button } from '../../ui'
import { answerAuctionInquiry, getAuctionInquiries } from '../../../api/auction'

export function AuctionInquiriesDrawer({ lot, isOpen, onClose, onAnswered }) {
  const [inquiries, setInquiries] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [draftAnswers, setDraftAnswers] = useState({})
  const [submittingId, setSubmittingId] = useState(null)

  useEffect(() => {
    if (!isOpen || !lot?.id) return undefined
    let cancelled = false

    const loadInquiries = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const items = await getAuctionInquiries(lot.id, { size: 50 })
        if (!cancelled) {
          setInquiries(Array.isArray(items) ? items : [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Không thể tải danh sách câu hỏi.')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    queueMicrotask(() => {
      if (!cancelled) loadInquiries()
    })

    return () => {
      cancelled = true
    }
  }, [isOpen, lot?.id])

  if (!isOpen || !lot) return null

  const handleSubmitAnswer = async (inquiryId) => {
    const answerText = String(draftAnswers[inquiryId] ?? '').trim()
    if (!answerText || submittingId) return

    setSubmittingId(inquiryId)
    setError(null)
    try {
      const res = await answerAuctionInquiry(lot.id, inquiryId, answerText)
      const updated = res?.data
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === inquiryId
            ? {
                ...item,
                ...(updated || {}),
                answer: updated?.answer ?? answerText,
                status: updated?.status ?? 'ANSWERED',
              }
            : item
        )
      )
      setDraftAnswers((prev) => ({ ...prev, [inquiryId]: '' }))
      onAnswered?.()
    } catch (err) {
      setError(err?.message || 'Không thể gửi câu trả lời. Vui lòng thử lại.')
    } finally {
      setSubmittingId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Hỏi đáp với người mua"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-[#E5E2DA] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#1A1A1A] truncate">
              Hỏi đáp lô đấu giá {lot.lotNumber || ''}
            </h2>
            <p className="text-xs text-[#52525B] truncate">{lot.title}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại hỏi đáp"
            className="size-8 shrink-0"
          >
            <Icon name="close" className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}

          {isLoading ? (
            <p className="text-xs text-[#52525B] text-center py-8">Đang tải danh sách câu hỏi...</p>
          ) : inquiries.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <Icon name="forum" className="size-8 text-[#7E7576] mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#1A1A1A]">Chưa có câu hỏi nào</p>
              <p className="text-xs text-[#52525B]">
                Câu hỏi từ người mua quan tâm đến lô đấu giá này sẽ hiển thị tại đây.
              </p>
            </div>
          ) : (
            inquiries.map((inq) => {
              const isAnswered = Boolean(inq.answer)
              const draft = draftAnswers[inq.id] ?? (isAnswered ? inq.answer : '')
              return (
                <div
                  key={inq.id}
                  className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F5]/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1A1A1A] font-mono">
                      {inq.maskedSender || 'Người mua'}
                    </span>
                    <Badge variant={isAnswered ? 'success' : 'warning'} className="text-[10px]">
                      {isAnswered ? 'Đã trả lời' : 'Chờ phản hồi'}
                    </Badge>
                  </div>

                  <p className="text-xs sm:text-sm text-[#1A1A1A] leading-relaxed bg-white p-3 rounded-lg border border-[#E5E2DA]">
                    {inq.question}
                  </p>

                  {isAnswered && (
                    <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                      <span className="font-semibold block text-emerald-800">Phản hồi hiện tại:</span>
                      <p>{inq.answer}</p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={draft}
                      onChange={(e) =>
                        setDraftAnswers((prev) => ({ ...prev, [inq.id]: e.target.value }))
                      }
                      placeholder={isAnswered ? 'Cập nhật lại câu trả lời...' : 'Nhập câu trả lời cho người mua...'}
                      className="w-full p-2.5 rounded-lg bg-white border border-[#E5E2DA] text-xs text-[#1A1A1A] focus:outline-none focus:border-[#E46E2E]"
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="brand"
                        size="sm"
                        disabled={submittingId === inq.id || !String(draft).trim()}
                        onClick={() => handleSubmitAnswer(inq.id)}
                        className="h-auto px-3 py-1.5 text-xs font-semibold"
                      >
                        {submittingId === inq.id
                          ? 'Đang gửi...'
                          : isAnswered
                            ? 'Cập nhật trả lời'
                            : 'Gửi trả lời'}
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

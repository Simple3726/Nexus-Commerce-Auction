import { useCallback, useRef, useState } from 'react'
import { Button, Input } from '../../ui'
import { fetchAdminAuctionIncidents, reportAdminAuctionIncident } from '../../../api/adminAuctions'
import useAuctionResource from './useAuctionResource'

const fieldClass = 'mt-1 block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal focus-visible:ring-2 focus-visible:ring-primary/40'

function IncidentForm({ auctionId, onClose, onSuccess }) {
  const requestId = useRef(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const payload = { ...fields, subject: fields.subject.trim(), description: fields.description.trim() }
    if (!payload.subject || !payload.description) {
      setError('Nhập tiêu đề và mô tả sự cố.')
      return
    }
    requestId.current ??= crypto.randomUUID()
    setSubmitting(true)
    setError(null)
    try {
      const ticket = await reportAdminAuctionIncident(auctionId, { ...payload, requestId: requestId.current })
      onSuccess(ticket)
    } catch (failure) {
      setError(failure.status === 404 ? 'Không tìm thấy phiên đấu giá.' : 'Không thể gửi báo cáo. Bạn có thể thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-surface-container-lowest p-4 sm:p-5">
      <h2 className="font-semibold">Báo cáo sự cố</h2>
      <fieldset disabled={submitting} className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Loại sự cố
          <select name="type" required className={fieldClass}>
            <option value="BIDDING">Trả giá</option>
            <option value="PAYMENT">Thanh toán hoặc ký quỹ</option>
            <option value="SECURITY">Bảo mật</option>
            <option value="OTHER">Khác</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Mức độ
          <select name="priority" required defaultValue="MEDIUM" className={fieldClass}>
            <option value="LOW">Thấp</option>
            <option value="MEDIUM">Trung bình</option>
            <option value="HIGH">Cao</option>
            <option value="CRITICAL">Khẩn cấp</option>
          </select>
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          Tiêu đề
          <Input name="subject" required maxLength={250} className="mt-1 w-full" />
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          Mô tả
          <textarea name="description" rows={5} required maxLength={5000} className={fieldClass} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="brand" className="min-h-11" loading={submitting}>Gửi báo cáo</Button>
        <Button variant="outline" onClick={onClose} disabled={submitting} className="min-h-11">Đóng</Button>
      </div>
    </form>
  )
}

function TicketLink({ ticket }) {
  return <a className="break-all font-semibold text-primary underline" href={`/admin/tickets/${encodeURIComponent(ticket.ticketNumber)}`}>{ticket.ticketNumber}</a>
}

export default function AuctionIncidents({ auction, reportOpen, onOpenReport, onCloseReport }) {
  const load = useCallback((signal) => fetchAdminAuctionIncidents(auction.id, signal), [auction.id])
  const { data, error, loading, retry } = useAuctionResource(load)
  const [reported, setReported] = useState(null)

  const onSuccess = (ticket) => {
    setReported(ticket)
    onCloseReport()
    retry()
  }

  return (
    <div className="space-y-5">
      {(auction.status === 'CANCELLED' || auction.status === 'FAILED') && (
        <section className="space-y-2 border-b border-line pb-4">
          <h2 className="font-semibold">{auction.status === 'CANCELLED' ? 'Biên bản hủy phiên' : 'Kết quả phiên không thành công'}</h2>
          <p className="break-words">{auction.cancel_reason || auction.fail_reason || 'Chưa ghi nhận lý do.'}</p>
          {auction.cancelled_at && <p className="text-sm tabular-nums">Thời điểm hủy {new Date(auction.cancelled_at).toLocaleString('vi-VN')}</p>}
          {auction.cancelled_by && <p className="break-all text-sm">Người hủy {auction.cancelled_by_admin ? '(quản trị viên) ' : ''}{auction.cancelled_by}</p>}
        </section>
      )}
      {reportOpen && <IncidentForm auctionId={auction.id} onClose={onCloseReport} onSuccess={onSuccess} />}
      {reported && <p role="status">Đã tạo phiếu <TicketLink ticket={reported} />.</p>}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Phiếu sự cố của phiên</h2>
          {!reportOpen && <Button variant="outline" className="min-h-11" onClick={onOpenReport}>Tạo báo cáo</Button>}
        </div>
        {loading && <p role="status">Đang tải phiếu sự cố…</p>}
        {error && (
          <div role="alert" className="space-y-2">
            <p>Không thể tải danh sách phiếu sự cố.</p>
            <Button variant="outline" onClick={retry}>Thử lại</Button>
          </div>
        )}
        {data?.length === 0 && <p className="text-secondary">Chưa có phiếu sự cố cho phiên này.</p>}
        {data?.length > 0 && (
          <ul className="divide-y divide-line">
            {data.map((ticket) => (
              <li key={ticket.ticketNumber} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-sm">
                <TicketLink ticket={ticket} /><span className="break-words">{ticket.subject}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

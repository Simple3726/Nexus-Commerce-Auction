import { useCallback, useState } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import { Button, Card } from '../../components/ui'
import AuctionDepositLedger from '../../components/admin/auctions/AuctionDepositLedger'
import AuctionIncidents from '../../components/admin/auctions/AuctionIncidents'
import useAuctionResource from '../../components/admin/auctions/useAuctionResource'
import { fetchAdminAuctionDossier, fetchAdminAuctionOrderReference, normalizeAdminAuction } from '../../api/adminAuctions'
import { formatVND } from '../../utils/currency'
import { navigate } from '../../utils/navigation'

const tabs = {
  overview: 'Tổng quan',
  bids: 'Lượt trả giá',
  deposits: 'Ký quỹ',
  timeline: 'Nhật ký',
  incidents: 'Sự cố',
}

const eventLabels = {
  'auction.created.v1': 'Tạo phiên',
  'auction.updated.v1': 'Cập nhật cấu hình phiên',
  'auction.started.v1': 'Bắt đầu phiên',
  'auction.extended.v1': 'Gia hạn phiên',
  'auction.settled.v1': 'Kết thúc trả giá và xác định kết quả',
  'auction.completed.v1': 'Hoàn tất phiên',
  'auction.failed.v1': 'Kết thúc không thành công',
  'auction.cancelled.v1': 'Hủy phiên',
  'auction.bought_now.v1': 'Mua ngay',
  'auction.payment.timeout.v1': 'Quá hạn thanh toán',
}

const date = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—'
const amount = (value) => value == null ? '—' : formatVND(value)

function Overview({ raw, auction, orderId }) {
  const loadOrder = useCallback((signal) => fetchAdminAuctionOrderReference(raw.id, signal), [raw.id])
  const order = useAuctionResource(loadOrder)
  const fields = [
    ['Người bán', raw.seller_name || raw.seller_id],
    ['SKU', auction.sku],
    ['Bắt đầu', date(raw.start_time)],
    ['Kết thúc', date(raw.end_time)],
    ['Giá khởi điểm', amount(raw.starting_price)],
    ['Giá sàn', Number(raw.reserve_price) > 0 ? amount(raw.reserve_price) : 'Không đặt giá sàn'],
    ['Giá hiện tại', amount(raw.current_price)],
    ['Lượt trả giá', raw.bid_count],
    ['Giá chốt', amount(raw.final_price)],
    ['Mã người thắng', raw.winner_id],
    ['Quyết toán lúc', date(raw.settled_at)],
    ['Đơn hàng liên quan', order.data?.orderNumber || orderId || (
      order.loading ? 'Đang tra cứu…' : order.error
        ? <Button variant="link" onClick={order.retry}>Chưa tra cứu được · Thử lại</Button>
        : 'Chưa phát sinh'
    )],
  ]
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-secondary">{label}</dt>
          <dd className="mt-1 break-words font-semibold tabular-nums">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function AuctionHistory({ id, section }) {
  const [page, setPage] = useState(0)
  const [type, setType] = useState('')
  const load = useCallback((signal) => fetchAdminAuctionDossier(id, { section, page, type, signal }),
    [id, section, page, type])
  const { data, error, loading, retry } = useAuctionResource(load)
  const isTimeline = section === 'timeline'

  return (
    <div className="space-y-4">
      {isTimeline && (
        <label className="block max-w-xs text-sm font-semibold">
          Loại sự kiện
          <select
            value={type}
            onChange={(event) => { setType(event.target.value); setPage(0) }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-white px-3 font-normal"
          >
            <option value="">Tất cả sự kiện</option>
            {Object.entries(eventLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      )}
      {loading && <p role="status">Đang tải…</p>}
      {error && (
        <div role="alert">
          <p>Không thể tải {isTimeline ? 'nhật ký phiên' : 'lượt trả giá'}.</p>
          <Button variant="outline" onClick={retry}>Thử lại</Button>
        </div>
      )}
      {data && data.items.length === 0 && <p className="text-secondary">
        {isTimeline ? 'Chưa có sự kiện được lưu cho lựa chọn này.' : 'Chưa có lượt trả giá.'}
      </p>}
      {data?.items.length > 0 && (
        <ol className="divide-y divide-line">
          {data.items.map((item) => (
            <li key={item.id} className="py-3">
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                <strong className="tabular-nums">
                  {isTimeline ? eventLabels[item.type] || item.type : amount(item.amount)}
                </strong>
                <time dateTime={isTimeline ? item.recordedAt : item.placed_at} className="text-sm text-secondary tabular-nums">
                  {date(isTimeline ? item.recordedAt : item.placed_at)}
                </time>
              </div>
              {isTimeline ? (
                <div className="break-words text-sm text-secondary">
                  {item.actorId && <p>Người thực hiện {item.actorId}</p>}
                  {item.reason && <p>{item.reason}</p>}
                  {item.orderId && <p>Mã đơn hàng {item.orderId}</p>}
                </div>
              ) : <p className="text-sm text-secondary">{item.masked_bidder_name ?? 'Người trả giá'}{item.is_winning ? ' · Giá dẫn đầu' : ''}</p>}
            </li>
          ))}
        </ol>
      )}
      {(page > 0 || data?.has_next) && (
        <nav aria-label={isTimeline ? 'Phân trang nhật ký' : 'Phân trang lượt trả giá'} className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPage(page - 1)} disabled={page === 0 || loading}>Trước</Button>
          <span className="text-sm tabular-nums">Trang {page + 1}</span>
          <Button variant="outline" onClick={() => setPage(page + 1)} disabled={!data?.has_next || loading}>Sau</Button>
        </nav>
      )}
    </div>
  )
}

export default function AdminAuctionDossierPage({ auctionId, search = '' }) {
  const load = useCallback((signal) => fetchAdminAuctionDossier(auctionId, { signal }), [auctionId])
  const { data, error, loading, retry } = useAuctionResource(load)
  const params = new URLSearchParams(search)
  const requestedTab = params.get('tab')
  const tab = Object.hasOwn(tabs, requestedTab) ? requestedTab : 'overview'
  const listQuery = params.get('list')
  const raw = data?.auction
  const auction = raw && normalizeAdminAuction(raw)

  const openTab = (nextTab, report = false) => {
    const query = new URLSearchParams(search)
    query.set('tab', nextTab)
    if (report) query.set('report', '1')
    else query.delete('report')
    navigate(`/admin/auctions/${auctionId}?${query}`)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F5] font-nimbus text-on-surface">
      <AdminHeader activeNav="auctions" />
      <main className="mx-auto w-full max-w-7xl grow space-y-5 px-4 py-6 sm:px-6">
        <Button variant="outline" className="min-h-11" onClick={() => navigate(`/admin/auctions${listQuery ? `?${new URLSearchParams(listQuery)}` : ''}`)}>
          Về danh sách đấu giá
        </Button>
        {loading && <p role="status">Đang tải hồ sơ đấu giá…</p>}
        {error && (
          <div role="alert" className="space-y-2">
            <p>{error.status === 404 ? 'Không tìm thấy phiên đấu giá.' : 'Không thể tải hồ sơ đấu giá.'}</p>
            {error.status !== 404 && <Button variant="outline" onClick={retry}>Thử lại</Button>}
          </div>
        )}
        {auction && (
          <>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm text-secondary">{auction.code} · {auction.statusLabel}</p>
                <h1 className="mt-1 break-words text-2xl font-bold">{auction.title}</h1>
              </div>
              <Button variant="brand" className="min-h-11" onClick={() => openTab('incidents', true)}>Báo cáo sự cố</Button>
            </header>
            <nav aria-label="Nội dung hồ sơ đấu giá" className="flex flex-wrap gap-2">
              {Object.entries(tabs).map(([value, label]) => (
                <Button key={value} variant={value === tab ? 'soft' : 'outline'} aria-current={value === tab ? 'page' : undefined}
                  className="min-h-11" onClick={() => openTab(value)}>{label}</Button>
              ))}
            </nav>
            <Card className="min-w-0 p-4 sm:p-6" aria-label={tabs[tab]}>
              {tab === 'overview' && <Overview raw={raw} auction={auction} orderId={data.orderId} />}
              {(tab === 'bids' || tab === 'timeline') && <AuctionHistory key={tab} id={auctionId} section={tab} />}
              {tab === 'deposits' && <AuctionDepositLedger auctionId={auctionId} auctionStatus={raw.status} />}
              {tab === 'incidents' && <AuctionIncidents auction={raw} reportOpen={params.get('report') === '1'}
                onOpenReport={() => openTab('incidents', true)} onCloseReport={() => openTab('incidents')} />}
            </Card>
          </>
        )}
      </main>
      <AdminFooter />
    </div>
  )
}

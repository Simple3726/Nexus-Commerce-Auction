export default function DisputeTable({
  disputes,
  selectedIds,
  onToggleSelectAll,
  onToggleSelectRow,
  onViewDetails,
  onArbitrate,
  onAdjustScore,
  onOverrideEscrow,
}) {
  const isAllSelected =
    disputes.length > 0 && selectedIds.length === disputes.length

  const renderStatusBadge = (status) => {
    switch (status) {
      case 'OPEN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#DC2626]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]"></span> ĐANG MỞ
          </span>
        )
      case 'UNDER REVIEW':
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#2563EB]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]"></span> ĐANG XEM XÉT
          </span>
        )
      case 'RESOLVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#16A34A]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]"></span> ĐÃ GIẢI QUYẾT
          </span>
        )
      case 'CLOSED':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F4F4F0] text-[#6B7280]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#6B7280]"></span> ĐÃ ĐÓNG
          </span>
        )
    }
  }

  const renderEscrowBadge = (item) => {
    if (item.escrowState === 'locked') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2626] mt-1 bg-[#FEE2E2] px-2 py-0.5 rounded w-fit">
          <span className="material-symbols-outlined text-[13px]">lock</span>
          {item.escrowAmount}
        </span>
      )
    }
    if (item.escrowState === 'released') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A34A] mt-1 bg-[#DCFCE7] px-2 py-0.5 rounded w-fit">
          <span className="material-symbols-outlined text-[13px]">check</span>
          {item.escrowAmount}
        </span>
      )
    }
    if (item.escrowState === 'bidded') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#222222] mt-1 bg-[#F4F4F0] px-2 py-0.5 rounded w-fit">
          <span className="material-symbols-outlined text-[13px]">gavel</span>
          {item.escrowAmount}
        </span>
      )
    }
    if (item.escrowState === 'rating') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] mt-1">
          {item.escrowAmount}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B7280] mt-1">
        {item.escrowAmount}
      </span>
    )
  }

  return (
    <div className="w-full bg-[#FFFFFF] border-x border-b border-[#E5E5E0] overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[1200px]">
        <thead>
          <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
            <th className="py-3 px-4 w-12 text-center">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                aria-label="Chọn tất cả khiếu nại"
                className="rounded border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] h-4 w-4 cursor-pointer"
              />
            </th>
            <th className="py-3 px-4 min-w-[170px]">Mã Vụ Việc &amp; Thời Gian</th>
            <th className="py-3 px-4 min-w-[260px]">Các Bên (Người Mua vs Người Bán)</th>
            <th className="py-3 px-4 min-w-[240px]">Sản Phẩm &amp; Quỹ Escrow</th>
            <th className="py-3 px-4 min-w-[300px]">Lý Do Khiếu Nại &amp; Chi Tiết</th>
            <th className="py-3 px-4 w-36">Trạng Thái</th>
            <th className="py-3 px-4 w-36 text-right">Thao Tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E5E0] text-sm">
          {disputes.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-sm text-[#434343]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-[36px] text-gray-400">
                    policy
                  </span>
                  <p className="font-medium text-[#222222]">Chưa có khiếu nại nào</p>
                  <p className="text-xs text-[#6B7280]">
                    Hiện tại hệ thống không có tranh chấp hay khiếu nại giao dịch cần xử lý.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            disputes.map((dispute) => {
              const isSelected = selectedIds.includes(dispute.id)
              return (
                <tr
                  key={dispute.id}
                  className={`hover:bg-[#FAF9F5] transition-colors group ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  {/* Select Checkbox */}
                  <td className="py-3.5 px-4 text-center align-top">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelectRow(dispute.id)}
                          aria-label={`Chọn khiếu nại ${dispute.id}`}
                          className="rounded border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] h-4 w-4 cursor-pointer mt-1"
                        />
                  </td>

                  {/* Dispute ID & Date */}
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex flex-col gap-1">
                      <span className="font-bold text-[#222222] font-mono">
                        #{dispute.id}
                      </span>
                      <span className="text-xs text-[#434343] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">
                          history
                        </span>{' '}
                        {dispute.createdTime}
                      </span>
                      <span
                        className={`inline-flex items-center w-fit px-2 py-0.5 rounded text-[11px] font-medium mt-0.5 ${dispute.typeBadgeColor}`}
                      >
                        {dispute.typeBadge}
                      </span>
                    </div>
                  </td>

                  {/* Participants (Buyer vs Seller) */}
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex flex-col gap-2">
                      {/* Participant 1 */}
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-full ${dispute.buyer.bg} ${dispute.buyer.textColor} text-xs font-semibold flex items-center justify-center shrink-0`}
                        >
                          {dispute.buyer.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#222222] truncate text-xs">
                              {dispute.buyer.name}
                            </span>
                            <span className="text-[10px] uppercase font-bold bg-[#E2DFDE] text-[#434343] px-1 rounded">
                              Người mua
                            </span>
                          </div>
                          <div className="text-[11px] text-[#434343] flex items-center gap-1">
                            <span>#{dispute.buyer.id}</span>
                            <span
                              className={`font-medium ${
                                dispute.buyer.trustScore >= 80
                                  ? 'text-emerald-700'
                                  : 'text-[#DC2626]'
                              }`}
                            >
                              ★ Uy tín: {dispute.buyer.trustScore}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Participant 2 */}
                      <div className="flex items-center gap-2 pl-2 border-l-2 border-[#E5E5E0]">
                        <div
                          className={`w-6 h-6 rounded-full ${dispute.seller.bg} ${dispute.seller.textColor} text-[10px] font-semibold flex items-center justify-center shrink-0`}
                        >
                          {dispute.seller.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-[#222222] truncate text-xs">
                              {dispute.seller.name}
                            </span>
                            <span className="text-[10px] uppercase font-bold bg-[#F4F4F0] text-[#434343] px-1 rounded">
                              Người bán
                            </span>
                          </div>
                          <div className="text-[11px] text-[#434343] flex items-center gap-1">
                            <span>#{dispute.seller.id}</span>
                            <span
                              className={`font-medium ${
                                dispute.seller.trustScore >= 80
                                  ? 'text-emerald-700'
                                  : 'text-[#DC2626]'
                              }`}
                            >
                              • ★ Uy tín: {dispute.seller.trustScore}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Reference Item & Escrow */}
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex items-start gap-2.5">
                      {dispute.item.image ? (
                        <img
                          src={dispute.item.image}
                          alt={dispute.item.title}
                          className="w-12 h-12 rounded object-cover border border-[#E5E5E0] shrink-0"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#434343] shrink-0">
                          <span className="material-symbols-outlined text-[24px]">
                            {dispute.item.icon || 'inventory_2'}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-col min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewDetails(dispute)}
                          className="text-xs font-semibold text-[#222222] hover:text-[#E46E2E] transition-colors line-clamp-1 text-left cursor-pointer"
                        >
                          {dispute.item.title}
                        </button>
                        <span className="text-[11px] text-[#434343] mt-0.5 truncate">
                          {dispute.item.category}
                        </span>
                        {renderEscrowBadge(dispute.item)}
                      </div>
                    </div>
                  </td>

                  {/* Dispute Reason / Details */}
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-[#222222]">
                        {dispute.reason.title}
                      </span>
                      <p className="text-xs text-[#434343] line-clamp-2 leading-relaxed">
                        {dispute.reason.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#434343]">
                        {dispute.reason.attachments && (
                          <span className="flex items-center gap-0.5">
                            <span className="material-symbols-outlined text-[13px] text-[#16A34A]">
                              attachment
                            </span>
                            {dispute.reason.attachments}
                          </span>
                        )}
                        {dispute.reason.slaCountdown && (
                          <>
                            <span>•</span>
                            <span
                              className={`font-medium ${
                                dispute.reason.slaUrgent ? 'text-[#DC2626]' : 'text-[#434343]'
                              }`}
                            >
                              {dispute.reason.slaCountdown}
                            </span>
                          </>
                        )}
                        {dispute.reason.badge1 && (
                          <span
                            className={`flex items-center gap-0.5 ${
                              dispute.reason.badge1Verified
                                ? 'text-emerald-700 font-medium'
                                : 'text-[#434343]'
                            }`}
                          >
                            {dispute.reason.badge1Verified && (
                              <span className="material-symbols-outlined text-[13px]">
                                verified
                              </span>
                            )}
                            {dispute.reason.badge1}
                          </span>
                        )}
                        {dispute.reason.badge2 && (
                          <>
                            <span>•</span>
                            <span>{dispute.reason.badge2}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Status Badge */}
                  <td className="py-3.5 px-4 align-top">
                    {renderStatusBadge(dispute.status)}
                  </td>

                  {/* Actions Right */}
                  <td className="py-3.5 px-4 align-top text-right">
                    <div className="flex items-center justify-end gap-1">
                      {/* View Details */}
                      <button
                        type="button"
                        onClick={() => onViewDetails(dispute)}
                        className="p-1.5 hover:bg-[#E5E2E1] rounded text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                        title="Xem chi tiết khiếu nại & bằng chứng"
                        aria-label="Xem chi tiết khiếu nại & bằng chứng"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          visibility
                        </span>
                      </button>

                      {/* Arbitrate */}
                      {dispute.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => onArbitrate(dispute)}
                          className="p-1.5 hover:bg-[#E46E2E] hover:text-[#FFFFFF] rounded text-[#434343] transition-colors cursor-pointer"
                          title="Trọng tài / Phán quyết vụ việc"
                          aria-label="Trọng tài / Phán quyết vụ việc"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            gavel
                          </span>
                        </button>
                      )}

                      {/* Adjust Score */}
                      <button
                        type="button"
                        onClick={() => onAdjustScore(dispute)}
                        className="p-1.5 hover:bg-[#E5E2E1] rounded text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                        title="Đánh giá điểm uy tín"
                        aria-label="Đánh giá điểm uy tín"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          shield
                        </span>
                      </button>

                      {/* Escrow override or audit */}
                      {dispute.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => onOverrideEscrow(dispute)}
                          className="p-1.5 hover:bg-[#FEE2E2] hover:text-[#DC2626] rounded text-[#434343] transition-colors cursor-pointer"
                          title="Giải phóng quỹ Escrow / Hoàn tiền"
                          aria-label="Giải phóng quỹ Escrow / Hoàn tiền"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            currency_exchange
                          </span>
                        </button>
                      )}

                      {dispute.status === 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => onViewDetails(dispute)}
                          className="p-1.5 hover:bg-[#E5E2E1] rounded text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                          title="Lưu trữ lịch sử khiếu nại"
                          aria-label="Lưu trữ lịch sử khiếu nại"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            archive
                          </span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}

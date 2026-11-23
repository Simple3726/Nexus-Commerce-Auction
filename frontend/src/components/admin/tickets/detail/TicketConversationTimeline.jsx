export default function TicketConversationTimeline({
  ticket,
  onDownloadAttachment,
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* Metadata Audit Strip */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-[#f4f4f0] rounded-lg text-xs text-[#574239] border border-[#E5E5E0]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1 font-medium text-[#222222]">
            <span className="material-symbols-outlined text-[15px]">language</span>
            {ticket.submittedVia}
          </span>
          <span>•</span>
          <span>{ticket.submittedAt}</span>
          <span>•</span>
          <span className="font-mono text-[#222222] font-semibold">
            Mã tham chiếu: {ticket.refCode}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-medium text-[#222222]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
          {ticket.engineStatus}
        </span>
      </div>

      {/* Conversation Messages */}
      <div className="space-y-4">
        {ticket.timelineMessages.map((msg) => {
          if (msg.type === 'customer') {
            return (
              <div
                key={msg.id}
                className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0] transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 pb-3.5 mb-3.5 border-b border-[#efeeea]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#efeeea] flex items-center justify-center shrink-0">
                      {msg.author.avatar ? (
                        <img
                          src={msg.author.avatar}
                          alt={msg.author.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <span className="material-symbols-outlined text-xl text-[#434343]">
                          person
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#222222]">
                          {msg.author.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-semibold tracking-wide">
                          {msg.author.role}
                        </span>
                        <span className="font-mono text-xs text-[#574239]">
                          {msg.author.id}
                        </span>
                      </div>
                      <div className="text-xs text-[#574239]">
                        {msg.author.clientSince} • {msg.timeAgo}
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#8b7267] text-[18px]">
                    verified_user
                  </span>
                </div>

                {/* Content */}
                <div className="text-sm text-[#222222] space-y-3 leading-relaxed">
                  {msg.content.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                {/* Attachment Card */}
                {msg.attachment && (
                  <div className="mt-4 pt-3">
                    <div
                      onClick={() =>
                        onDownloadAttachment && onDownloadAttachment(msg.attachment)
                      }
                      className="inline-flex items-center gap-3 p-2.5 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] transition-colors max-w-md w-full group cursor-pointer border border-[#E5E5E0]"
                    >
                      <div className="w-10 h-10 rounded-md bg-[#e3e2df] flex items-center justify-center text-[#E46E2E] shrink-0">
                        <span className="material-symbols-outlined text-[20px]">
                          {msg.attachment.icon || 'image'}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-[#222222] truncate">
                          {msg.attachment.name}
                        </div>
                        <div className="text-[11px] text-[#574239]">
                          {msg.attachment.size}
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-[#574239] group-hover:text-[#E46E2E] transition-colors pr-1">
                        download
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )
          }

          if (msg.type === 'system') {
            return (
              <div
                key={msg.id}
                className="flex items-center gap-3 px-4 py-3 rounded-lg bg-[#f4f4f0] text-xs border border-[#E5E5E0]"
              >
                <span className="w-7 h-7 rounded-full bg-[#efeeea] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[16px] text-[#574239]">
                    sync_alt
                  </span>
                </span>
                <div className="flex-1 min-w-0">
                  <span className="font-semibold text-[#222222]">
                    {msg.title}{' '}
                  </span>
                  <span className="text-[#574239]">{msg.text}</span>
                </div>
                <span className="text-[11px] text-[#574239] whitespace-nowrap">
                  {msg.timeAgo}
                </span>
              </div>
            )
          }

          if (msg.type === 'internal_note') {
            return (
              <div
                key={msg.id}
                className="bg-[#FFFDF5] rounded-xl p-5 shadow-xs border border-[#F5E6C8]"
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#F5E6C8]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#F6E8CA] flex items-center justify-center font-bold text-xs text-[#8A5B00]">
                      {msg.author.initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#222222]">
                          {msg.author.name}
                        </span>
                        <span className="text-xs text-[#574239]">
                          {msg.author.role}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF3D6] text-[#8A5B00] text-[11px] font-bold tracking-wide uppercase border border-[#F5E6C8]">
                    <span className="material-symbols-outlined text-[13px]">
                      lock
                    </span>
                    {msg.badge}
                  </div>
                </div>
                <p className="text-sm text-[#3A3326] leading-relaxed">
                  {msg.text}
                </p>
                <div className="mt-2 text-right">
                  <span className="text-[11px] text-[#8A5B00]/80">
                    {msg.timeAgo}
                  </span>
                </div>
              </div>
            )
          }

          if (msg.type === 'agent') {
            return (
              <div
                key={msg.id}
                className="bg-white rounded-xl p-5 shadow-xs border border-[#E5E5E0] transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 pb-3.5 mb-3.5 border-b border-[#efeeea]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#efeeea] flex items-center justify-center shrink-0">
                      {msg.author.avatar ? (
                        <img
                          src={msg.author.avatar}
                          alt={msg.author.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <span className="material-symbols-outlined text-xl text-[#434343]">
                          person
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#222222]">
                          {msg.author.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#efeeea] text-[11px] font-medium text-[#1b1c1a]">
                          {msg.author.role}
                        </span>
                      </div>
                      <div className="text-xs text-[#574239]">
                        {msg.author.desk} • {msg.timeAgo}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-medium border border-emerald-200">
                    <span className="material-symbols-outlined text-[14px]">
                      done_all
                    </span>
                    {msg.statusText}
                  </span>
                </div>

                {/* Content */}
                <div className="text-sm text-[#222222] space-y-3 leading-relaxed">
                  {msg.content.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
              </div>
            )
          }

          return null
        })}
      </div>
    </div>
  )
}

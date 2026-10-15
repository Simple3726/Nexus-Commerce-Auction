export const ProfileReputationTab = ({ profile }) => {
  const rep = profile.reputation || {
    trustScore: 98,
    tierName: 'Diamond Verified',
    auditLedger: [],
  };

  const ledger = rep.auditLedger || [];

  return (
    <div className="space-y-6">
      {/* 1. Score Overview Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Reputation & Consensus Ledger
              </h2>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 tabular-nums">
                Score: {rep.trustScore} / 100
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Your platform trust rating reflects your transaction history, timely escrow funding, and overall standing.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 self-start sm:self-auto">
            <span className="material-symbols-outlined text-[15px] text-primary">verified</span>
            <span>Tier-1 Diamond Standing</span>
          </span>
        </div>

        {/* 4 Tiers Comparison */}
        <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Bronze */}
          <div className="p-4 rounded-md border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Tier 4 • Bronze</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5">&lt; 40 pts</div>
            <ul className="text-xs text-slate-600 space-y-1.5 mt-3">
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Deposit required before bidding</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Max bid cap: 20,000,000 ₫</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>3% Escrow service fee</span>
              </li>
            </ul>
          </div>

          {/* Silver */}
          <div className="p-4 rounded-md border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Tier 3 • Silver</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5">40 – 69 pts</div>
            <ul className="text-xs text-slate-600 space-y-1.5 mt-3">
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Standard bidding limits</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Escrow buyer protection</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>2% Escrow service fee</span>
              </li>
            </ul>
          </div>

          {/* Gold */}
          <div className="p-4 rounded-md border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Tier 2 • Gold</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5">70 – 89 pts</div>
            <ul className="text-xs text-slate-600 space-y-1.5 mt-3">
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Can create auction lots</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>Expedited seller payout</span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                <span>1% Escrow service fee</span>
              </li>
            </ul>
          </div>

          {/* Diamond (Current) */}
          <div className="p-4 rounded-md border-2 border-primary bg-slate-50/70 shadow-xs relative">
            <div className="absolute top-3 right-3 px-2 py-0.5 text-[9px] font-semibold uppercase rounded bg-primary text-white">
              Current
            </div>
            <div className="text-xs font-semibold text-primary">Tier 1 • Diamond</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5">&ge; 90 pts</div>
            <ul className="text-xs text-slate-700 font-medium space-y-1.5 mt-3">
              <li className="flex items-center gap-1.5 text-emerald-700">
                <span className="material-symbols-outlined text-[14px]">check</span>
                <span>0% Escrow fee exemption</span>
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <span className="material-symbols-outlined text-[14px]">check</span>
                <span>Unlimited bidding limits</span>
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <span className="material-symbols-outlined text-[14px]">check</span>
                <span>Priority courier & insured transit</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* 2. Audit Ledger History */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-semibold text-slate-900">
              Audit Ledger & Compliance History
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Record of reputation score updates, verified milestones, and completed order settlements.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1 self-start sm:self-auto">
            <span className="material-symbols-outlined text-[14px] text-emerald-600">verified</span>
            <span>Verified Activity Log</span>
          </span>
        </div>

        <div className="divide-y divide-slate-100 pt-1">
          {ledger.map((entry) => (
            <div key={entry.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                    entry.type === 'positive'
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-rose-50 text-rose-600 border border-rose-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {entry.type === 'positive' ? 'add' : 'remove'}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{entry.action}</span>
                    <span className="text-xs text-slate-400">• {entry.date}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{entry.description}</p>
                </div>
              </div>

              <div className="text-right shrink-0 self-end sm:self-center pl-11 sm:pl-0">
                <span
                  className={`text-sm font-semibold font-mono ${
                    entry.type === 'positive' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {entry.pointsChange}
                </span>
                <span className="text-[11px] text-slate-400 block tabular-nums">
                  Balance: {entry.resultingScore} pts
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

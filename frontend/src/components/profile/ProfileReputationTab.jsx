import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
} from '../ui';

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
      <Card>
        <CardHeader>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <CardTitle>Reputation & Consensus Ledger</CardTitle>
              <Badge variant="success" className="tabular-nums">
                Score: {rep.trustScore} / 100
              </Badge>
            </div>
            <CardDescription>
              Your platform trust rating reflects your transaction history, timely escrow funding, and overall standing.
            </CardDescription>
          </div>

          <Badge variant="warm" className="py-1 px-3 rounded-xl self-start sm:self-auto">
            <span className="material-symbols-outlined text-[15px] text-primary">verified</span>
            <span>Tier-1 Diamond Standing</span>
          </Badge>
        </CardHeader>

        <CardContent>
          {/* 4 Tiers Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Bronze */}
            <div className="p-4 rounded-2xl border border-line bg-background">
              <div className="text-xs font-medium text-secondary">Tier 4 • Bronze</div>
              <div className="text-base font-semibold text-on-surface mt-0.5">&lt; 40 pts</div>
              <ul className="text-xs text-muted space-y-1.5 mt-3">
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Deposit required before bidding</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Max bid cap: 20,000,000 ₫</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>3% Escrow service fee</span>
                </li>
              </ul>
            </div>

            {/* Silver */}
            <div className="p-4 rounded-2xl border border-line bg-background">
              <div className="text-xs font-medium text-secondary">Tier 3 • Silver</div>
              <div className="text-base font-semibold text-on-surface mt-0.5">40 – 69 pts</div>
              <ul className="text-xs text-muted space-y-1.5 mt-3">
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Standard bidding limits</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Escrow buyer protection</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>2% Escrow service fee</span>
                </li>
              </ul>
            </div>

            {/* Gold */}
            <div className="p-4 rounded-2xl border border-line bg-background">
              <div className="text-xs font-medium text-secondary">Tier 2 • Gold</div>
              <div className="text-base font-semibold text-on-surface mt-0.5">70 – 89 pts</div>
              <ul className="text-xs text-muted space-y-1.5 mt-3">
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Can create auction lots</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>Expedited seller payout</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline"></span>
                  <span>1% Escrow service fee</span>
                </li>
              </ul>
            </div>

            {/* Diamond (Current) */}
            <div className="p-4 rounded-2xl border-2 border-primary bg-brand-light/55 shadow-xs relative">
              <Badge
                variant="default"
                className="absolute top-3 right-3 uppercase text-[9px] px-2 py-0.5 rounded-md"
              >
                Current
              </Badge>
              <div className="text-xs font-semibold text-primary">Tier 1 • Diamond</div>
              <div className="text-base font-semibold text-on-surface mt-0.5">&ge; 90 pts</div>
              <ul className="text-xs text-on-surface font-medium space-y-1.5 mt-3">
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
        </CardContent>
      </Card>

      {/* 2. Audit Ledger History */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Audit Ledger & Compliance History</CardTitle>
            <CardDescription>
              Record of reputation score updates, verified milestones, and completed order settlements.
            </CardDescription>
          </div>
          <span className="text-xs font-medium text-secondary flex items-center gap-1 self-start sm:self-auto">
            <span className="material-symbols-outlined text-[14px] text-emerald-600">verified</span>
            <span>Verified Activity Log</span>
          </span>
        </CardHeader>

        <CardContent className="pt-2 pb-4">
          <div className="divide-y divide-line">
            {ledger.map((entry) => (
              <div
                key={entry.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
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
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-on-surface">{entry.action}</span>
                      <span className="text-xs text-secondary">• {entry.date}</span>
                    </div>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">{entry.description}</p>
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
                  <span className="text-[11px] text-secondary block tabular-nums">
                    Balance: {entry.resultingScore} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

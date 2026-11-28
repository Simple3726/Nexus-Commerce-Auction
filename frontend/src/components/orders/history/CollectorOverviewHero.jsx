/**
 * CollectorOverviewHero Component
 * Warm Editorial user identity badge with trust rating and custody financial metrics
 */

export const CollectorOverviewHero = ({
  profile,
  metrics,
  tabs,
  activeTab,
  onTabChange,
}) => {
  return (
    <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-6 lg:p-8 mb-8 shadow-2xs">
      {/* Upper row: User Identity & Summary Metric Cluster */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-surface-container-high">
        {/* Left: User Identity */}
        <div className="flex items-start sm:items-center gap-5">
          <div className="relative shrink-0">
            <img
              loading="lazy"
decoding="async"
src={profile.avatar}
              alt={profile.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-surface-container"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80';
              }}
            />
            <div className="absolute -bottom-1 -right-1 bg-surface-container-lowest p-0.5 rounded-full shadow-xs">
              <span
                className="material-symbols-outlined text-primary-container text-lg fill"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified
              </span>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface">
                {profile.name}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface text-xs font-semibold border border-surface-container-high">
                {profile.tier}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200 flex items-center gap-1">
                <span
                  className="material-symbols-outlined text-sm text-emerald-600 fill"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  shield
                </span>
                <span>Trust Score {profile.trustScore}/{profile.trustMax}</span>
              </span>
            </div>

            <p className="text-xs sm:text-sm text-secondary flex flex-wrap items-center gap-2">
              <span>{profile.email}</span>
              <span className="hidden sm:inline text-secondary/60">•</span>
              <span>{profile.membership}</span>
              <span className="hidden sm:inline text-secondary/60">•</span>
              <span className="text-emerald-700 font-medium">KYC Authenticated</span>
            </p>
          </div>
        </div>

        {/* Right: Stat Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 bg-surface-container-low p-4 rounded-xl border border-surface-container-high">
          {metrics.map((item, idx) => (
            <div
              key={item.id}
              className={`${idx > 0 ? 'sm:border-l border-surface-container-high sm:pl-4' : ''}`}
            >
              <p className="text-[11px] font-semibold text-secondary uppercase tracking-wider mb-0.5">
                {item.label}
              </p>
              <p className={`text-base sm:text-lg font-bold tabular-nums ${item.highlightClass || 'text-on-surface'}`}>
                {item.value}
              </p>
              <p className={`text-[11px] tabular-nums ${item.subtextClass || 'text-secondary'}`}>
                {item.subtext}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-8 pt-4 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`pb-3 text-sm font-semibold whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer relative ${
                isActive
                  ? 'text-primary border-b-2 border-primary font-bold'
                  : 'text-secondary hover:text-on-surface border-b-2 border-transparent'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'bg-surface-container text-secondary'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

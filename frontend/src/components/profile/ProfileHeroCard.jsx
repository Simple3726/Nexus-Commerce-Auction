import { useState } from 'react';

export const ProfileHeroCard = ({ profile, onAvatarUpdate }) => {
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDownloadCertificate = () => {
    showToast('KYC Verification Certificate downloaded (PDF)');
  };

  const handleAvatarClick = () => {
    const newAvatar = prompt(
      'Enter new image URL for your profile avatar:',
      profile.avatar
    );
    if (newAvatar && newAvatar.trim() !== '') {
      if (onAvatarUpdate) onAvatarUpdate(newAvatar.trim());
      showToast('Avatar updated successfully.');
    }
  };

  const rep = profile.reputation || {
    trustScore: 98,
    tierName: 'Diamond Verified',
    totalTransactions: 42,
    successRate: 100,
    disputesCount: 0,
    auctionsWon: 15,
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 mb-6 shadow-xs relative">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="absolute top-4 right-4 z-30 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-md shadow-sm flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: User Profile Identity (7 cols) */}
        <div className="lg:col-span-7 flex flex-col sm:flex-row gap-5 items-start">
          {/* Avatar Unit */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 md:w-24 md:h-24 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 aspect-square">
              <img
                src={profile.avatar}
                alt={profile.fullName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src =
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';
                }}
              />
            </div>
            {profile.isOnline && (
              <span className="absolute -top-1 -right-1 px-2 py-0.5 text-[10px] font-medium bg-emerald-600 text-white rounded-full ring-2 ring-white">
                Online
              </span>
            )}
          </div>

          {/* User Details */}
          <div className="flex-1 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-xl md:text-2xl font-semibold text-slate-900 tracking-tight">
                  {profile.fullName}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                  <span>{profile.tierBadge || 'Verified Collector'}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">mail</span>
                  <span>{profile.email}</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">phone</span>
                  <span>{profile.phone}</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-slate-400">location_on</span>
                  <span>{profile.residences || 'Hanoi & Zurich'}</span>
                </span>
              </div>
            </div>

            {/* Identity Badges Strip */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-700">
                <span className="material-symbols-outlined text-[14px] text-slate-500">diamond</span>
                <span>{profile.tier || 'Diamond Member Tier-1'}</span>
              </span>

              {profile.isKycVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                  <span>Identity Verified (CCCD: {profile.idCardNumber})</span>
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-600">
                <span className="material-symbols-outlined text-[14px] text-slate-400">calendar_month</span>
                <span>Member since {profile.joinedDate}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-normal bg-slate-50 border border-slate-200 text-slate-600">
                <span className="material-symbols-outlined text-[14px] text-slate-400">lock</span>
                <span>{profile.vaultKeyStatus || 'Security Key Verified'}</span>
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-1.5">
              <button
                type="button"
                onClick={handleAvatarClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md text-slate-700 active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-slate-500">photo_camera</span>
                <span>Edit Avatar</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCertificate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md text-slate-700 active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] text-slate-500">description</span>
                <span>Download Verification PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Trust & Reputation Widget (5 cols) */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3.5">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Trust & Safety Rating
              </div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-2xl md:text-3xl font-semibold text-slate-900 tabular-nums">
                  {rep.trustScore}
                </span>
                <span className="text-sm text-slate-500 tabular-nums">
                  / {rep.maxScore || 100}
                </span>
              </div>
            </div>

            {/* Diamond Badge */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-emerald-800 text-xs font-medium shadow-2xs">
              <span className="material-symbols-outlined text-emerald-600 text-[16px]">verified</span>
              <span>{rep.tierName || 'Diamond Verified'}</span>
            </div>
          </div>

          {/* Rating Progress Bar */}
          <div className="space-y-1">
            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden flex">
              <div
                className="bg-emerald-600 h-full rounded-l-full transition-all duration-500"
                style={{ width: `${Math.min(rep.trustScore, 100)}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>{rep.protocolStanding || 'Zero-Fault Escrow Standing'}</span>
              <span className="text-emerald-700 font-medium">
                {rep.protocolScoreText || `Trust Score: ${rep.trustScore}%`}
              </span>
            </div>
          </div>

          {/* Eligibility Indicators */}
          <div className="space-y-1.5 pt-1 border-t border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-700 font-normal">
                <span className="material-symbols-outlined text-emerald-600 text-[15px]">check_circle</span>
                <span>Can Bid: Unlimited Volume</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                Eligible (&gt;= 40)
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-700 font-normal">
                <span className="material-symbols-outlined text-emerald-600 text-[15px]">check_circle</span>
                <span>Can Create Auction Lots</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                Eligible (&gt;= 50)
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-700 font-normal">
                <span className="material-symbols-outlined text-primary text-[15px]">verified</span>
                <span>Escrow Fee Exemption</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded">
                0% Fee Active
              </span>
            </div>
          </div>

          {/* 4 Stat Counters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200">
            <div className="bg-white p-2.5 rounded-md border border-slate-200 text-center">
              <div className="text-[10px] text-slate-500 font-normal">Total Tx</div>
              <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.totalTransactions || 42}
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-md border border-slate-200 text-center">
              <div className="text-[10px] text-slate-500 font-normal">Success</div>
              <div className="text-base font-semibold text-emerald-700 tabular-nums mt-0.5">
                {rep.successRate || 100}%
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-md border border-slate-200 text-center">
              <div className="text-[10px] text-slate-500 font-normal">Disputes</div>
              <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {rep.disputesCount || 0}
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-md border border-slate-200 text-center">
              <div className="text-[10px] text-slate-500 font-normal">Won Lots</div>
              <div className="text-base font-semibold text-primary tabular-nums mt-0.5">
                {rep.auctionsWon || 15}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

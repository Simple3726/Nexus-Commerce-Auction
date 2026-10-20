import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND, ARGON_PRESET_ITEMS } from '../../../api/seller/auctions.mock'

export function AiAuctionAdvisorModal({
  isOpen,
  onClose,
  onApplyRecommendation,
}) {
  const [selectedPresetId, setSelectedPresetId] = useState(ARGON_PRESET_ITEMS[0].id)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisProgress, setAnalysisProgress] = useState(100)
  const [copied, setCopied] = useState(false)

  const activeItem =
    ARGON_PRESET_ITEMS.find((item) => item.id === selectedPresetId) || ARGON_PRESET_ITEMS[0]

  // Re-run simulation animation when item changes
  const handleSelectPreset = (id) => {
    setSelectedPresetId(id)
    setIsAnalyzing(true)
    setAnalysisProgress(20)

    setTimeout(() => setAnalysisProgress(55), 250)
    setTimeout(() => setAnalysisProgress(85), 500)
    setTimeout(() => {
      setAnalysisProgress(100)
      setIsAnalyzing(false)
    }, 700)
  }

  // Handle manual analysis request
  const handleTriggerReanalysis = () => {
    setIsAnalyzing(true)
    setAnalysisProgress(15)
    setTimeout(() => setAnalysisProgress(50), 300)
    setTimeout(() => setAnalysisProgress(80), 600)
    setTimeout(() => {
      setAnalysisProgress(100)
      setIsAnalyzing(false)
    }, 900)
  }

  const handleApply = () => {
    if (!onApplyRecommendation) return
    onApplyRecommendation({
      title: activeItem.title,
      category: activeItem.category,
      sku: activeItem.sku,
      image: activeItem.image,
      startingPrice: activeItem.recStarting,
      reservePrice: activeItem.recReserve,
      bidIncrement: activeItem.recStep,
      durationHours: activeItem.recDurationHours,
    })
    onClose()
  }

  const handleCopyReport = () => {
    const report = `[NEXUS ARGON 4 AI VALUATION REPORT]\nItem: ${activeItem.title}\nCategory: ${activeItem.category}\nLiquidity Score: ${activeItem.liquidityScore}/100\nRec Starting Bid: ${formatVND(activeItem.recStarting)}\nRec Reserve: ${formatVND(activeItem.recReserve)}\nExpected Hammer: ${formatVND(activeItem.recHammerMin)} - ${formatVND(activeItem.recHammerMax)}\nOptimal Timing: ${activeItem.optimalEndTime}\nPowered by Argon 4 Reasoning Model`
    navigator.clipboard?.writeText(report)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-gradient-to-r from-purple-900 via-indigo-900 to-[#1A1A1A] text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-300">
              <Icon name="auto_awesome" className="size-6 text-purple-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Argon 4 Deep Reasoning Model
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/30 text-purple-200 border border-purple-400/30">
                  v4.2 Neural Auction Engine
                </span>
              </div>
              <p className="text-xs text-purple-200/80">
                Predictive liquidity scoring, dynamic reserve optimization & high-bidder timing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Preset Item Selector */}
          <div>
            <label className="text-xs font-bold text-[#1A1A1A] block mb-2">
              Select Luxury Lot for Argon 4 Liquidity & Pricing Analysis:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ARGON_PRESET_ITEMS.map((item) => {
                const isSelected = item.id === selectedPresetId
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPreset(item.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-purple-600 bg-purple-50/70 shadow-xs ring-1 ring-purple-600'
                        : 'border-[#E5E2DA] bg-[#FAF9F5] hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <img
                        src={item.image}
                        alt=""
                        className="w-7 h-7 rounded-md object-cover border border-[#E5E2DA]"
                      />
                      <span className="text-[10px] font-semibold text-purple-800 bg-purple-100/70 px-1.5 py-0.5 rounded">
                        {item.category}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#1A1A1A] line-clamp-1">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-[#737373] mt-0.5">
                      Comp: {formatVND(item.marketComp)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Analysis Progress Banner if calculating */}
          {isAnalyzing && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 space-y-2 animate-pulse">
              <div className="flex items-center justify-between text-xs font-semibold text-purple-900">
                <span className="flex items-center gap-1.5">
                  <Icon name="memory" className="size-4 animate-spin text-purple-600" />
                  Argon 4 Neural Weights Running Monte Carlo Simulation (5,000 paths)...
                </span>
                <span>{analysisProgress}%</span>
              </div>
              <div className="w-full bg-purple-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-purple-600 h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${analysisProgress}%` }}
                ></div>
              </div>
            </div>
          )}

          {/* Active Valuation Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Suggested Starting Bid */}
            <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#737373]">
                    Recommended Starting Bid
                  </span>
                  <span className="text-[10px] font-semibold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                    Ignition Anchor
                  </span>
                </div>
                <div className="text-lg sm:text-xl font-bold text-[#1A1A1A] mt-2">
                  {formatVND(activeItem.recStarting)}
                </div>
              </div>
              <p className="text-[11px] text-[#737373] mt-2 border-t border-[#EBE8DF] pt-2">
                Priced 30% below comp to trigger bidding momentum and maximize early watchers.
              </p>
            </div>

            {/* Suggested Reserve Price */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-800">
                    Recommended Reserve Price
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                    Downside Protected
                  </span>
                </div>
                <div className="text-lg sm:text-xl font-bold text-emerald-900 mt-2">
                  {formatVND(activeItem.recReserve)}
                </div>
              </div>
              <p className="text-[11px] text-emerald-700 mt-2 border-t border-emerald-200/80 pt-2">
                Guarantees zero clearance loss with a 96.4% statistical clearance likelihood.
              </p>
            </div>

            {/* Expected Hammer Price */}
            <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-800">
                    Argon 4 Projected Hammer
                  </span>
                  <span className="text-[10px] font-semibold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                    94.2% Conf.
                  </span>
                </div>
                <div className="text-base sm:text-lg font-bold text-purple-950 mt-2">
                  {formatVND(activeItem.recHammerMin)} – {formatVND(activeItem.recHammerMax)}
                </div>
              </div>
              <p className="text-[11px] text-purple-700 mt-2 border-t border-purple-200/80 pt-2">
                Based on historical multi-currency bid elasticity & collector liquidity pools.
              </p>
            </div>
          </div>

          {/* Secondary AI Parameters & Timings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Liquidity Score */}
            <div className="p-3 bg-white border border-[#E5E2DA] rounded-xl flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-100 flex items-center justify-center text-purple-700 font-bold text-xs shrink-0">
                {activeItem.liquidityScore}
              </div>
              <div>
                <span className="text-xs font-bold text-[#1A1A1A] block">Liquidity Index</span>
                <span className="text-[11px] text-[#737373] block">
                  Top tier market turnover speed
                </span>
              </div>
            </div>

            {/* Bidding War Probability */}
            <div className="p-3 bg-white border border-[#E5E2DA] rounded-xl flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-100 flex items-center justify-center text-[#E46E2E] font-bold text-xs shrink-0">
                {activeItem.biddingWarProbability}
              </div>
              <div>
                <span className="text-xs font-bold text-[#1A1A1A] block">
                  Bidding War Probability
                </span>
                <span className="text-[11px] text-[#737373] block">
                  High bidder competition projected
                </span>
              </div>
            </div>

            {/* Optimal Closing Window */}
            <div className="p-3 bg-white border border-[#E5E2DA] rounded-xl flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                <Icon name="schedule" className="size-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-[#1A1A1A] block">
                  Optimal Closing Time
                </span>
                <span className="text-[11px] text-[#737373] block">
                  {activeItem.optimalEndTime}
                </span>
              </div>
            </div>
          </div>

          {/* Argon 4 Reasoning Stream */}
          <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1A1A1A] flex items-center gap-1.5">
                <Icon name="psychology" className="size-4 text-purple-600" />
                Argon 4 Reasoning Rationale & Audit Trail
              </span>
              <span className="text-[10px] text-[#888888]">Chain-of-Thought verified</span>
            </div>
            <div className="space-y-1.5 pt-1">
              {activeItem.reasoningSteps.map((step, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-[#444444]">
                  <span className="w-4 h-4 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-3.5 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTriggerReanalysis}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] hover:text-[#1A1A1A] hover:bg-neutral-100 border border-[#E5E2DA] rounded-lg transition cursor-pointer"
            >
              <Icon name="refresh" className={`size-4 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>Re-simulate</span>
            </button>

            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] hover:text-[#1A1A1A] hover:bg-neutral-100 border border-[#E5E2DA] rounded-lg transition cursor-pointer"
            >
              <Icon name={copied ? 'check' : 'content_copy'} className="size-4 text-[#666666]" />
              <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#1A1A1A] bg-white border border-[#E5E2DA] rounded-lg transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-lg shadow-sm transition cursor-pointer"
            >
              <Icon name="bolt" className="size-4 text-white" />
              <span>Apply Recommendations to Auction</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

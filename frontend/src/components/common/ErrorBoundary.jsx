import { Component } from 'react';

function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [\d]+ failed|ChunkLoadError/i.test(
    msg
  );
}

/**
 * Standardized Error Boundary for NEXUS E-Commerce & Auction.
 * Supports:
 * - variant="page": Full-page recovery UI with route reset & chunk reload handling
 * - variant="section": Card-level fallback UI with retry action
 * - variant="widget": Non-intrusive fallback so auxiliary widgets (Chat, Toast) never crash the page
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
    this.handleReset = this.handleReset.bind(this);
    this.handleGoHome = this.handleGoHome.bind(this);
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error, errorInfo) {
    if (typeof this.props.onError === 'function') {
      this.props.onError(error, errorInfo);
    } else if (typeof import.meta !== 'undefined' && import.meta.env?.MODE !== 'test') {
      console.error('[ErrorBoundary] Caught runtime rendering error:', error, errorInfo);
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReset() {
    const { error } = this.state;
    if (typeof window !== 'undefined' && window.location?.search?.includes('test_error')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('test_error');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
    if (
      isChunkLoadError(error) &&
      typeof window !== 'undefined' &&
      !this.props.disableChunkReload &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  }

  handleGoHome() {
    this.setState({ hasError: false, error: null });
    if (typeof window !== 'undefined') {
      if (typeof window.nexusNavigate === 'function') {
        window.nexusNavigate('/');
      } else {
        window.location.assign('/');
      }
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { error } = this.state;
    const { fallback, variant = 'page', title, description } = this.props;

    if (typeof fallback === 'function') {
      return fallback({ error, resetError: this.handleReset });
    }
    if (fallback !== undefined) {
      return fallback;
    }

    if (variant === 'widget') {
      return null;
    }

    const chunkError = isChunkLoadError(error);

    if (variant === 'section') {
      return (
        <div
          role="alert"
          data-slot="error-boundary-section"
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 text-center space-y-3"
        >
          <span
            className="material-symbols-outlined text-3xl text-rose-600"
            aria-hidden="true"
          >
            error_outline
          </span>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#222222]">
              {title || 'Không thể hiển thị nội dung này'}
            </h3>
            <p className="text-xs text-[#71717A] max-w-md mx-auto">
              {description ||
                error?.message ||
                'Đã xảy ra lỗi tạm thời khi tải thành phần giao diện.'}
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              refresh
            </span>
            <span>Thử lại</span>
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        data-slot="error-boundary-page"
        className="min-h-[78vh] w-full bg-transparent flex items-center justify-center px-4 py-12 font-sans text-[#18181B]"
      >
        <div className="max-w-xl w-full bg-transparent p-4 sm:p-6 text-center space-y-6">
          {/* Top Status Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#E46E2E]/10 border border-[#E46E2E]/30 text-[11px] font-bold uppercase tracking-wider text-[#E46E2E]">
            <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping" aria-hidden="true" />
            <span>
              {chunkError ? 'Cập nhật chuyến hàng hệ thống' : 'Gián đoạn vận chuyển dữ liệu'}
            </span>
          </div>

          {/* Broken-down Cargo Truck Illustration (Transparent Background) */}
          <div className="relative mx-auto w-full max-w-[360px] h-[172px] bg-transparent flex items-center justify-center overflow-visible px-2">
            <svg
              viewBox="0 0 340 160"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full select-none"
              aria-hidden="true"
            >
              {/* Soft background clouds / horizon */}
              <path
                d="M42 42H78M256 34H288"
                stroke="#E5E5E0"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Road surface & dashed lane line */}
              <line x1="16" y1="134" x2="324" y2="134" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
              <line
                x1="28"
                y1="143"
                x2="312"
                y2="143"
                stroke="#D4D4D0"
                strokeWidth="2"
                strokeDasharray="8 8"
                strokeLinecap="round"
              />

              {/* Warning Traffic Cone behind truck */}
              <g transform="translate(34, 104)">
                <path d="M12 2L22 28H2L12 2Z" fill="#E46E2E" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
                <path d="M6.5 16H17.5M8.8 10H15.2" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="0" y="27" width="24" height="3" rx="1.5" fill="#18181B" />
              </g>

              {/* Fallen / Tilted Parcel Box behind truck */}
              <g transform="translate(68, 105) rotate(-12)">
                <rect x="0" y="0" width="24" height="22" rx="3" fill="#F4DFC8" stroke="#18181B" strokeWidth="2" />
                <line x1="12" y1="0" x2="12" y2="9" stroke="#E46E2E" strokeWidth="2.5" />
                <line x1="6" y1="15" x2="18" y2="15" stroke="#18181B" strokeWidth="1.5" strokeLinecap="round" />
              </g>

              {/* Main Cargo Truck Group (slightly tilted forward due to flat front tire) */}
              <g transform="translate(100, 44) rotate(2.5)">
                {/* Open Roof Rack Parcel Boxes */}
                <rect x="14" y="-14" width="28" height="16" rx="2.5" fill="#F4DFC8" stroke="#18181B" strokeWidth="2" />
                <line x1="28" y1="-14" x2="28" y2="-6" stroke="#E46E2E" strokeWidth="2.5" />

                <g transform="translate(46, -18) rotate(8)">
                  <rect x="0" y="0" width="24" height="18" rx="2.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                  <path d="M8 6H16M8 11H13" stroke="#E46E2E" strokeWidth="2" strokeLinecap="round" />
                </g>

                {/* Cargo Container Body */}
                <rect x="4" y="0" width="96" height="68" rx="8" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
                <rect x="10" y="6" width="84" height="56" rx="5" fill="#FAF9F5" stroke="#E5E5E0" strokeWidth="1.5" />

                {/* Cargo Box Grid inside Container + NEXUS Badge */}
                <rect x="16" y="28" width="24" height="28" rx="3" fill="#F4DFC8" stroke="#18181B" strokeWidth="1.8" />
                <line x1="28" y1="28" x2="28" y2="37" stroke="#E46E2E" strokeWidth="2" />

                <rect x="44" y="34" width="22" height="22" rx="3" fill="#FFE6D5" stroke="#18181B" strokeWidth="1.8" />
                <rect x="26" y="10" width="22" height="18" rx="2.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.8" />

                {/* Brand Pill on Cargo Side */}
                <rect x="54" y="11" width="34" height="14" rx="4" fill="#E46E2E" />
                <path d="M60 18H82" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />

                {/* Truck Cabin */}
                <path
                  d="M100 18H132C138 18 143 22 146 28L154 44C155.5 47 156 50 156 53V68H100V18Z"
                  fill="#E46E2E"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />

                {/* Cabin Windshield */}
                <path
                  d="M108 25H130C133.5 25 136.5 27 138 30.5L143 42H108V25Z"
                  fill="#FFF5EF"
                  stroke="#18181B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {/* Dizzy / Broken Eyes on Windshield */}
                <path d="M116 31L120 35M120 31L116 35" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M128 31L132 35M132 31L128 35" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />

                {/* Raised Broken Engine Hood */}
                <path
                  d="M143 41L165 28L168 33L148 45Z"
                  fill="#E46E2E"
                  stroke="#18181B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />

                {/* Front Bumper & Blinking Hazard Light */}
                <rect x="0" y="64" width="160" height="7" rx="3.5" fill="#18181B" />
                <circle cx="155" cy="57" r="4" fill="#FACC15" stroke="#18181B" strokeWidth="1.8" />

                {/* Rear Wheel (Intact) */}
                <g transform="translate(32, 74)">
                  <circle cx="0" cy="0" r="14" fill="#27272A" stroke="#18181B" strokeWidth="2.5" />
                  <circle cx="0" cy="0" r="6" fill="#FAF9F5" stroke="#18181B" strokeWidth="2" />
                </g>

                {/* Front Wheel (Flat / Broken Tire with wobble spokes) */}
                <g transform="translate(126, 77)">
                  <path
                    d="M-15 6C-15 -2 -9 -10 0 -10C9 -10 15 -2 15 6C15 9 11 10 0 10C-11 10 -15 9 -15 6Z"
                    fill="#27272A"
                    stroke="#18181B"
                    strokeWidth="2.5"
                  />
                  <circle cx="0" cy="1" r="5.5" fill="#FAF9F5" stroke="#18181B" strokeWidth="2" />
                  <path d="M-9 -6L-13 -10M10 -6L14 -10" stroke="#E46E2E" strokeWidth="2" strokeLinecap="round" />
                </g>
              </g>

              {/* Engine Smoke / Steam Puffs rising from the open hood */}
              <g className="animate-pulse">
                <circle cx="272" cy="58" r="7" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                <circle cx="283" cy="46" r="9.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                <circle cx="275" cy="31" r="6" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.8" />
                {/* Lightning / Spark Bolt */}
                <path
                  d="M298 62L291 72H297L292 82L304 70H297L302 62H298Z"
                  fill="#E46E2E"
                  stroke="#18181B"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
          </div>

          {/* Copy & Explanation */}
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#18181B]">
              {title ||
                (chunkError
                  ? 'Phiên bản ứng dụng vừa được cập nhật'
                  : 'Đã xảy ra sự cố hiển thị')}
            </h2>
            <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
              {description ||
                (chunkError
                  ? 'Chuyến xe tài nguyên vừa được nâng cấp lên phiên bản mới. Vui lòng tải lại trang để tiếp tục hành trình mua sắm.'
                  : 'Chuyến xe vận chuyển dữ liệu đang gặp sự cố trên đường truyền. Giỏ hàng, đơn hàng và số dư ký quỹ của bạn vẫn được bảo vệ an toàn.')}
            </p>
          </div>

          {/* Technical Diagnostic Detail Box */}
          {error?.message && !chunkError && (
            <div className="max-w-md mx-auto rounded-xl bg-transparent border border-[#D4D4D0] px-3.5 py-2.5 text-[11px] font-mono text-[#52525B] break-words text-left max-h-24 overflow-y-auto flex items-start gap-2">
              <span className="material-symbols-outlined text-[15px] text-[#E46E2E] shrink-0 mt-0.5" aria-hidden="true">
                build_circle
              </span>
              <span>{String(error.message)}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                refresh
              </span>
              <span>{chunkError ? 'Tải lại trang' : 'Thử lại'}</span>
            </button>

            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-xl bg-transparent hover:bg-black/5 text-[#18181B] border border-[#D4D4D0] hover:border-[#18181B] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                home
              </span>
              <span>Về trang chủ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;

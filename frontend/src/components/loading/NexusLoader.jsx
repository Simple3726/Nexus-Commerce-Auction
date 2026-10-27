import './NexusLoader.css'

export default function NexusLoader({
  showText = false,
  text = null,
  fullScreen = false,
  className = '',
  size = 'normal',
}) {
  const sizeClasses = {
    small: 'scale-75',
    normal: 'scale-100',
    large: 'scale-125',
  }[size] || 'scale-100'

  const content = (
    <div className={`nexus-loader-container flex flex-col items-center justify-center bg-transparent ${className}`}>
      <div className={`nexus-loader ${sizeClasses}`}>
        <svg className="absolute" width="0" height="0">
          <defs>
            {/* Letter N: Deep orange -> Bright orange */}
            <linearGradient id="grad-n" x1="0" y1="62" x2="0" y2="2" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FF3D00" />
              <stop offset="1" stopColor="#FF6D00" />
            </linearGradient>

            {/* Letter E: Burnt orange -> Gold rotating transform */}
            <linearGradient id="grad-e" x1="0" y1="64" x2="0" y2="0" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E65100" />
              <stop offset="1" stopColor="#FFB300" />
              <animateTransform
                attributeName="gradientTransform"
                type="rotate"
                values="0 32 32;-270 32 32;-540 32 32;-810 32 32;-1080 32 32"
                dur="8s"
                keyTimes="0;0.125;0.25;0.375;0.5;0.625;0.75;0.875;1"
                repeatCount="indefinite"
              />
            </linearGradient>

            {/* Letter X: Bright orange -> Amber gold */}
            <linearGradient id="grad-x" x1="0" y1="62" x2="0" y2="2" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FF6F00" />
              <stop offset="1" stopColor="#FFD54F" />
            </linearGradient>

            {/* Letter U: Coral orange -> Peach orange */}
            <linearGradient id="grad-u" x1="0" y1="62" x2="0" y2="2" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F4511E" />
              <stop offset="1" stopColor="#FFAB91" />
            </linearGradient>

            {/* Letter S: Deep orange -> Flame orange */}
            <linearGradient id="grad-s" x1="0" y1="62" x2="0" y2="2" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DD2C00" />
              <stop offset="1" stopColor="#FF9100" />
            </linearGradient>
          </defs>
        </svg>

        {/* Letter N */}
        <svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            pathLength="360"
            d="M3 38V4H11L27.5 26.5V4H35V38H27L10.5 15.5V38H3Z"
            className="dash gradient-n"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Letter E */}
        <svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            pathLength="360"
            d="M4 38V4H33V10.5H11.5V17.5H30V24H11.5V31.5H33.5V38H4Z"
            className="dash gradient-e"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Letter X */}
        <svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            pathLength="360"
            d="M3.5 4H12.5L19 14.5L25.5 4H34.5L23.5 20.5L35 38H26L19 27L12 38H3L14.5 20.5L3.5 4Z"
            className="dash gradient-x"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Letter U */}
        <svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            pathLength="360"
            d="M3.5 4H11.5V24.5Q11.5 31.5 19 31.5Q26.5 31.5 26.5 24.5V4H34.5V24.5Q34.5 38.5 19 38.5Q3.5 38.5 3.5 24.5V4Z"
            className="dash gradient-u"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Letter S */}
        <svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            pathLength="360"
            d="M26 13.5Q25.5 9.5 19 9.5Q12 9.5 12 13.2Q12 16.2 17.5 17.5L23.5 19Q34.5 21.5 34.5 28.5Q34.5 38.5 19.5 38.5Q4 38.5 3.5 27.5H11.5Q12 32.5 19.5 32.5Q26.5 32.5 26.5 28.8Q26.5 25.5 20.5 24L14.5 22.5Q4 20 4 13.2Q4 3.5 19 3.5Q33.5 3.5 34 13.5H26Z"
            className="dash gradient-s"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {showText && text && (
        <p className="mt-4 text-xs font-semibold tracking-wider text-[#E46E2E] uppercase animate-pulse">
          {text}
        </p>
      )}
    </div>
  )

  if (fullScreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Loading"
        className="fixed inset-0 z-50 flex items-center justify-center bg-transparent pointer-events-auto select-none"
      >
        {content}
      </div>
    )
  }

  return content
}

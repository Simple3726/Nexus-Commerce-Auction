/**
 * AnimatedCartIcon
 * Renders a shopping cart where the '+' sign animates and transforms into a checkmark (tick '✓')
 * when isAdded is true.
 */
export const AnimatedCartIcon = ({
  isAdded = false,
  className = 'w-[18px] h-[18px]',
}) => {
  return (
    <svg
      className={`${className} shrink-0 transition-transform duration-300 ${
        isAdded ? 'scale-105' : 'scale-100'
      }`}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      data-testid="animated-cart-icon"
      aria-hidden="true"
    >
      {/* Shopping Cart Body */}
      <circle cx="9" cy="20" r="1.5" fill="currentColor" />
      <circle cx="18" cy="20" r="1.5" fill="currentColor" />

      {/* Cart Basket Outline */}
      <path
        d="M1.5 2.5H4.2L6.8 14.2C6.9 14.8 7.4 15.2 8 15.2H18C18.6 15.2 19.1 14.8 19.2 14.2L20.8 6.5H5.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Dynamic Symbol Container: '+' transforms into '✓' (tick) */}
      <g className="transition-all duration-300">
        {/* Plus Sign (+) */}
        <g
          data-testid="cart-plus-icon"
          className={`transition-all duration-300 origin-[13.5px_8px] ${
            isAdded
              ? 'opacity-0 scale-0 rotate-90 pointer-events-none'
              : 'opacity-100 scale-100 rotate-0'
          }`}
        >
          <line
            x1="10.5"
            y1="8"
            x2="16.5"
            y2="8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <line
            x1="13.5"
            y1="5"
            x2="13.5"
            y2="11"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>

        {/* Tick Mark (✓) */}
        <g
          data-testid="cart-tick-icon"
          className={`transition-all duration-300 delay-75 origin-[13.5px_8px] ${
            isAdded
              ? 'opacity-100 scale-100 rotate-0'
              : 'opacity-0 scale-0 -rotate-45 pointer-events-none'
          }`}
        >
          <path
            d="M10 8.2L12.7 11L17.5 5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              strokeDasharray: 14,
              strokeDashoffset: isAdded ? 0 : 14,
              transition: 'stroke-dashoffset 0.35s ease-out 0.08s',
            }}
          />
        </g>
      </g>
    </svg>
  );
};

export default AnimatedCartIcon;

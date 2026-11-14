export const OutOfStockWatermark = ({ size = 'lg' }) => {
  const isSmall = size === 'sm';

  return (
    <div
      data-testid="out-of-stock-watermark"
      className="absolute inset-0 z-10 flex items-center justify-center bg-neutral-900/25 pointer-events-none select-none"
    >
      <div
        className={`rounded-full bg-neutral-600/85 border-2 border-neutral-300/90 ring-2 ring-neutral-700/40 flex flex-col items-center justify-center text-white text-center shadow-md backdrop-blur-[1px] ${
          isSmall ? 'w-14 h-14 sm:w-16 sm:h-16 px-1' : 'w-28 h-28 sm:w-32 sm:h-32 px-2'
        }`}
      >
        <span
          className={`font-bold tracking-wide leading-tight ${
            isSmall ? 'text-[10px] sm:text-[11px]' : 'text-sm sm:text-base'
          }`}
        >
          Hết hàng
        </span>
      </div>
    </div>
  );
};

export default OutOfStockWatermark;


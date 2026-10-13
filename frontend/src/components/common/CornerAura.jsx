/**
 * CornerAura component
 * Creates organic, animated ambient glow blobs at the top-left and bottom-right corners.
 *
 * Requirements for parent container:
 * - Must have `relative` and `overflow-hidden` classes.
 * - Content inside the parent should use `relative z-10` to sit above the glow.
 *
 * @param {Object} props
 * @param {string} [props.topLeftColor='bg-brand/55'] - Tailwind background color & opacity for top-left blob
 * @param {string} [props.bottomRightColor='bg-amber-400/60'] - Tailwind background color & opacity for bottom-right blob
 * @param {string} [props.topLeftSize='size-80'] - Tailwind size class for top-left blob
 * @param {string} [props.bottomRightSize='size-96'] - Tailwind size class for bottom-right blob
 * @param {string} [props.blur='blur-3xl'] - Tailwind blur filter class
 * @param {string} [props.className=''] - Additional classes for the wrapper
 */
function CornerAura({
  topLeftColor = 'bg-brand/55',
  bottomRightColor = 'bg-amber-400/60',
  topLeftSize = 'size-80',
  bottomRightSize = 'size-96',
  blur = 'blur-3xl',
  className = '',
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {/* Top-left animated blob */}
      <div
        className={`absolute -top-24 -left-24 rounded-full animate-blob-a ${topLeftSize} ${topLeftColor} ${blur}`}
      />

      {/* Bottom-right animated blob */}
      <div
        className={`absolute -right-24 -bottom-24 rounded-full animate-blob-b ${bottomRightSize} ${bottomRightColor} ${blur}`}
      />
    </div>
  )
}

export default CornerAura

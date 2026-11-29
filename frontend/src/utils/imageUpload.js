/**
 * Utilities for validating and normalizing user-selected images across browsers/OS
 * before uploading to backend Media / Chat APIs.
 */

const IMAGE_EXTENSION_RE =
  /\.(jpe?g|jfif|pjpeg|pjp|png|webp|gif|bmp|avif|heic|heif|tiff?|ico|svg)$/i

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const TRANSPARENCY_CAPABLE_MIMES = new Set([
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
])

/**
 * Checks if a File/Blob looks like an image by MIME type or well-known extension.
 * Handles cases where Windows/browsers leave `file.type` empty for `.heic`, `.avif`, `.jfif`, etc.
 */
export function isImageFileCandidate(fileOrBlob) {
  if (!fileOrBlob) return false
  const mime = String(fileOrBlob.type || '').trim().toLowerCase()
  if (mime.startsWith('image/')) return true
  const name = String(fileOrBlob.name || '').trim()
  if (name && IMAGE_EXTENSION_RE.test(name)) return true
  return typeof File !== 'undefined' && !(fileOrBlob instanceof File) && fileOrBlob instanceof Blob && mime === ''
}

function ascii4(bytes, offset) {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  )
}

function mapIsoBrand(brand) {
  if (brand === 'avif' || brand === 'avis') return 'image/avif'
  if (brand === 'heic' || brand === 'heix' || brand === 'hevc' || brand === 'hevx') return 'image/heic'
  if (brand === 'heif' || brand === 'mif1' || brand === 'msf1') return 'image/heif'
  return null
}

/**
 * Detects the true image MIME type from leading magic bytes.
 * Returns null when the bytes do not match a recognized image header.
 */
export function detectImageMagicMime(bytes) {
  if (!bytes || bytes.length === 0) return null
  const len = bytes.length

  // JPEG: FF D8 FF
  if (len >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    len >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  // WEBP: RIFF....WEBP
  if (
    len >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  // GIF: GIF87a / GIF89a
  if (
    len >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif'
  }
  // BMP: BM + 4 reserved zero bytes at offset 6..9
  if (
    len >= 10 &&
    bytes[0] === 0x42 &&
    bytes[1] === 0x4d &&
    bytes[6] === 0x00 &&
    bytes[7] === 0x00 &&
    bytes[8] === 0x00 &&
    bytes[9] === 0x00
  ) {
    return 'image/bmp'
  }
  // TIFF: II*\0 or MM\0*
  if (
    len >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
  ) {
    return 'image/tiff'
  }
  // ISO BMFF (AVIF / HEIC / HEIF)
  if (len >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const major = ascii4(bytes, 8)
    const direct = mapIsoBrand(major)
    if (direct && direct !== 'image/heif') return direct
    if (major === 'mif1' || major === 'msf1') {
      for (let offset = 16; offset + 4 <= len; offset += 4) {
        const compat = mapIsoBrand(ascii4(bytes, offset))
        if (compat === 'image/avif' || compat === 'image/heic') return compat
      }
    }
    return direct
  }

  return null
}

function normalizeDeclaredMime(mime) {
  const lower = String(mime || '').trim().toLowerCase()
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg'
  return lower
}

function replaceExtension(filename, newExt) {
  const safeName = String(filename || 'image').trim() || 'image'
  const stripped = safeName.replace(/\.[^/.]+$/, '')
  return `${stripped || 'image'}.${newExt}`
}

function buildNormalizedFile(blob, originalName, targetMime) {
  const ext = MIME_TO_EXT[targetMime] || 'jpg'
  const finalName = replaceExtension(originalName, ext)
  if (typeof File !== 'undefined') {
    return new File([blob], finalName, { type: targetMime })
  }
  return blob
}

async function readHeaderBytes(fileOrBlob) {
  if (typeof fileOrBlob?.slice !== 'function') return null
  const slice = fileOrBlob.slice(0, 32)
  if (typeof slice?.arrayBuffer !== 'function') return null
  const buf = await slice.arrayBuffer()
  return new Uint8Array(buf)
}

function canUseCanvasPipeline() {
  if (typeof document === 'undefined') return false
  try {
    const probe = document.createElement('canvas')
    return (
      typeof probe?.getContext === 'function' &&
      Boolean(probe.getContext('2d')) &&
      typeof probe.toBlob === 'function'
    )
  } catch {
    return false
  }
}

async function decodeDrawableImage(fileOrBlob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(fileOrBlob)
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close?.(),
      }
    } catch {
      // Fallback to <img> element below
    }
  }

  if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null
  }

  const objectUrl = URL.createObjectURL(fileOrBlob)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image decode failed'))
      el.src = objectUrl
    })
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => {},
    }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL?.(objectUrl)
  }
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality)
  })
}

async function encodeCanvasUnderLimit(decoded, { preferPng, maxSizeBytes }) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx || !decoded.width || !decoded.height) return null

  // Cap huge smartphone/camera resolutions slightly when re-encoding to keep payloads fast
  const maxDim = 2560
  let scale = Math.min(1, maxDim / Math.max(decoded.width, decoded.height))
  let width = Math.max(1, Math.round(decoded.width * scale))
  let height = Math.max(1, Math.round(decoded.height * scale))

  const drawAtSize = (w, h) => {
    canvas.width = w
    canvas.height = h
    ctx.clearRect(0, 0, w, h)
    decoded.draw(ctx, w, h)
  }

  if (preferPng) {
    drawAtSize(width, height)
    const pngBlob = await canvasToBlob(canvas, 'image/png')
    if (pngBlob && (!maxSizeBytes || pngBlob.size <= maxSizeBytes)) {
      return { blob: pngBlob, mime: 'image/png' }
    }
  }

  // Try JPEG at high quality first, stepping down quality and dimensions if over maxSizeBytes
  const qualities = [0.92, 0.85, 0.76, 0.65]
  for (let dimStep = 0; dimStep < 3; dimStep += 1) {
    drawAtSize(width, height)
    for (const q of qualities) {
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', q)
      if (!jpgBlob) continue
      if (!maxSizeBytes || jpgBlob.size <= maxSizeBytes) {
        return { blob: jpgBlob, mime: 'image/jpeg' }
      }
    }
    width = Math.max(320, Math.round(width * 0.75))
    height = Math.max(320, Math.round(height * 0.75))
  }

  return null
}

/**
 * Normalizes any browser-readable or mislabeled image file (e.g. Zalo `.png` containing AVIF/BMP,
 * GIF, TIFF, SVG, or oversized smartphone photo) into a clean JPEG/PNG/WEBP File within `maxSizeBytes`.
 *
 * Returns valid JPEG/PNG/WEBP files untouched when their magic bytes, MIME type, and size are already valid.
 */
export async function normalizeImageForUpload(
  fileOrBlob,
  {
    maxSizeBytes = 5 * 1024 * 1024,
    fallbackName = 'image.jpg',
    allowedMimes = ['image/jpeg', 'image/png', 'image/webp'],
  } = {}
) {
  if (!fileOrBlob) return fileOrBlob

  const originalName = fileOrBlob.name || fallbackName
  const declaredMime = normalizeDeclaredMime(fileOrBlob.type)

  let headerBytes = null
  try {
    headerBytes = await readHeaderBytes(fileOrBlob)
  } catch {
    // Ignore unreadable header slice; decode fallback will handle it if possible
  }

  const detectedMime = detectImageMagicMime(headerBytes)
  const isAllowedMagic = Boolean(detectedMime && allowedMimes.includes(detectedMime))
  const isWithinLimit = !maxSizeBytes || (typeof fileOrBlob.size === 'number' && fileOrBlob.size <= maxSizeBytes)

  if (isAllowedMagic && isWithinLimit) {
    // If extension/declared MIME didn't match true magic bytes (e.g. JPEG saved as .png),
    // re-wrap without losing pixels so strict Content-Type checks (e.g. chat attachments) also succeed.
    if (declaredMime && declaredMime !== 'application/octet-stream' && declaredMime !== detectedMime) {
      return buildNormalizedFile(fileOrBlob, originalName, detectedMime)
    }
    return fileOrBlob
  }

  if (!canUseCanvasPipeline()) {
    return fileOrBlob
  }

  const decoded = await decodeDrawableImage(fileOrBlob)
  if (!decoded) {
    return fileOrBlob
  }

  try {
    const preferPng =
      isWithinLimit &&
      (TRANSPARENCY_CAPABLE_MIMES.has(detectedMime) ||
        TRANSPARENCY_CAPABLE_MIMES.has(declaredMime) ||
        /\.png$/i.test(originalName))

    const encoded = await encodeCanvasUnderLimit(decoded, { preferPng, maxSizeBytes })
    if (!encoded?.blob) {
      return fileOrBlob
    }
    return buildNormalizedFile(encoded.blob, originalName, encoded.mime)
  } finally {
    decoded.cleanup?.()
  }
}

export async function normalizeImagesForUpload(files, options = {}) {
  const list = Array.from(files || [])
  return Promise.all(list.map((file) => normalizeImageForUpload(file, options)))
}

/**
 * Translates technical backend media upload error messages into clear Vietnamese guidance.
 */
export function formatImageUploadError(err, maxMb = 5) {
  const raw = String(err?.message || err || '').trim()
  const lower = raw.toLowerCase()
  if (
    lower.includes('cat_media_unsupported_type') ||
    lower.includes('only jpeg, png') ||
    lower.includes('unsupported media')
  ) {
    return 'Định dạng tệp ảnh không hợp lệ hoặc tệp bị lỗi. Vui lòng chọn ảnh PNG, JPG, WEBP, GIF, BMP, AVIF hoặc HEIC.'
  }
  if (
    lower.includes('cat_media_file_too_large') ||
    lower.includes('exceeds the maximum allowed size') ||
    lower.includes('at most')
  ) {
    return `Kích thước ảnh vượt quá giới hạn ${maxMb}MB. Vui lòng chọn ảnh nhẹ hơn.`
  }
  return raw || 'Không thể tải ảnh lên máy chủ. Vui lòng thử lại.'
}

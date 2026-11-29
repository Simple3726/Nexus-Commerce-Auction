import { request } from './client'
import { normalizeImageForUpload, normalizeImagesForUpload } from '../utils/imageUpload'

/** Maximum allowed size per uploaded image (5 MB), aligned with catalog-service MediaServiceImpl. */
export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024

/**
 * Upload multiple product images to MinIO storage via Backend Media API.
 * Returns array of { mediaId, url, name } objects.
 * Falls back gracefully to object preview URLs if backend media service is offline.
 *
 * @param {File[]} files
 * @returns {Promise<Array<{ mediaId: string, url: string, name: string }>>}
 */
export async function uploadProductImages(files) {
  if (!files || files.length === 0) return []

  const normalizedFiles = await normalizeImagesForUpload(files, {
    maxSizeBytes: MAX_IMAGE_FILE_SIZE_BYTES,
  })

  const formData = new FormData()
  normalizedFiles.forEach((file) => formData.append('files', file))

  try {
    const res = await request('/media/images', {
      method: 'POST',
      body: formData,
    })

    const data = res?.data !== undefined ? res.data : res
    if (Array.isArray(data)) {
      return data.map((item, i) => ({
        mediaId: item.mediaId || item.id || `media-${Date.now()}-${i}`,
        url: item.url || item.imageUrl || item.image_url,
        name: files[i]?.name || item.name || '',
      }))
    }
    if (data && (data.url || data.mediaId)) {
      return [
        {
          mediaId: data.mediaId || data.id || `media-${Date.now()}-0`,
          url: data.url || data.imageUrl || data.image_url,
          name: files[0]?.name || '',
        },
      ]
    }
  } catch (err) {
    console.info('Backend Media service notice (using client preview):', err?.message || err)
  }

  // Graceful fallback for offline / dev preview
  return files.map((file, i) => ({
    mediaId: `mock-media-${Date.now()}-${i}`,
    url: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '',
    name: file.name,
    isLocalFallback: true,
  }))
}

/**
 * Delete uploaded product image by media ID
 *
 * @param {string} mediaId
 * @returns {Promise<boolean>}
 */
export async function deleteUploadedImage(mediaId) {
  if (!mediaId) return false
  if (String(mediaId).startsWith('mock-media-')) return true

  try {
    await request(`/media/images/${encodeURIComponent(mediaId)}`, {
      method: 'DELETE',
    })
    return true
  } catch (err) {
    console.warn('Failed to delete media on backend:', err?.message || err)
    return false
  }
}

/**
 * Upload a single avatar image (File or Blob) to MinIO/S3 via Backend Media API.
 * Throws on failure so callers never persist base64/blob URLs into the database.
 *
 * @param {File|Blob} fileOrBlob
 * @param {string} [filename]
 * @returns {Promise<{ mediaId: string, url: string }>}
 */
export async function uploadAvatarImage(fileOrBlob, filename = 'avatar.jpg') {
  if (!fileOrBlob) {
    throw new Error('Avatar file is required')
  }

  const normalized = await normalizeImageForUpload(fileOrBlob, {
    maxSizeBytes: MAX_IMAGE_FILE_SIZE_BYTES,
    fallbackName: filename,
  })

  const formData = new FormData()
  if (typeof File !== 'undefined' && normalized instanceof File) {
    formData.append('file', normalized)
  } else {
    formData.append('file', normalized, filename)
  }

  const res = await request('/media/avatar', {
    method: 'POST',
    body: formData,
  })

  const data = res?.data !== undefined ? res.data : res
  const url = data?.url || data?.imageUrl || data?.image_url
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) {
    throw new Error('Backend did not return a valid object storage URL')
  }

  return {
    mediaId: data?.mediaId || data?.id || '',
    url,
  }
}

function isLocalHostName(host) {
  const normalized = String(host || '').trim().toLowerCase()
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '0.0.0.0' ||
    normalized === '::1' ||
    normalized === '[::1]' ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.localhost')
  )
}

function resolveBrowserOriginHost(explicitOriginHost) {
  if (explicitOriginHost !== undefined) {
    return String(explicitOriginHost || '').trim().toLowerCase()
  }
  if (typeof window !== 'undefined' && window.location) {
    return String(window.location.hostname || '').trim().toLowerCase()
  }
  return ''
}

/**
 * Checks whether a media URL is an invalid temporary/local browser URL
 * (blob:, data:, file:, javascript:, or localhost/loopback when running on a non-local origin)
 * that must never be persisted or rendered across origins.
 *
 * @param {string} url
 * @param {string} [currentOriginHost]
 * @returns {boolean}
 */
export function isInvalidLocalMediaUrl(url, currentOriginHost) {
  if (!url || typeof url !== 'string') return false
  const trimmed = url.trim()
  if (!trimmed) return false
  const lower = trimmed.toLowerCase()
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('javascript:')
  ) {
    return true
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return true
    }
    const host = (parsed.hostname || '').toLowerCase()
    if (!isLocalHostName(host)) {
      return false
    }
    // Allow local MinIO/Object Storage URLs (e.g. http://localhost:9000/...) during local dev
    return !isLocalHostName(resolveBrowserOriginHost(currentOriginHost))
  } catch {
    return true
  }
}

/**
 * Upload a single KYC verification document image to MinIO/S3 via Backend Media API.
 * Available to any authenticated user (including BUYER applying for Seller KYC).
 * Never falls back to blob:/data: URLs.
 *
 * @param {File|Blob} fileOrBlob
 * @param {string|{ filename?: string, documentType?: string, previousUrl?: string }} [filenameOrOptions='kyc-document.jpg']
 * @returns {Promise<{ mediaId: string, url: string, name: string }>}
 */
export async function uploadKycDocumentImage(fileOrBlob, filenameOrOptions = 'kyc-document.jpg') {
  if (!fileOrBlob) {
    throw new Error('Vui lòng chọn tệp ảnh giấy tờ KYC.')
  }

  const options =
    typeof filenameOrOptions === 'string'
      ? { filename: filenameOrOptions }
      : (filenameOrOptions || {})
  const filename = options.filename || 'kyc-document.jpg'
  const normalized = await normalizeImageForUpload(fileOrBlob, {
    maxSizeBytes: MAX_IMAGE_FILE_SIZE_BYTES,
    fallbackName: filename,
  })
  if (typeof normalized?.size === 'number' && normalized.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    throw new Error('Kích thước ảnh giấy tờ không được vượt quá 5MB.')
  }

  const formData = new FormData()
  if (typeof File !== 'undefined' && normalized instanceof File) {
    formData.append('file', normalized)
  } else {
    formData.append('file', normalized, filename)
  }
  if (options.documentType) {
    formData.append('documentType', options.documentType)
  }
  if (options.previousUrl && !isInvalidLocalMediaUrl(options.previousUrl)) {
    formData.append('previousUrl', options.previousUrl)
  }

  const res = await request('/media/kyc-documents', {
    method: 'POST',
    body: formData,
  })

  const data = res?.data !== undefined ? res.data : res
  const url = data?.url || data?.imageUrl || data?.image_url
  if (!url || isInvalidLocalMediaUrl(url)) {
    throw new Error('Hệ thống lưu trữ không trả về URL ảnh hợp lệ. Vui lòng thử lại.')
  }

  return {
    mediaId: data?.mediaId || data?.id || '',
    url,
    name: fileOrBlob?.name || data?.fileName || filename,
  }
}

/**
 * Best-effort deletion of a caller-owned KYC verification document from MinIO/S3.
 *
 * @param {string} targetUrlOrId
 * @returns {Promise<boolean>}
 */
export async function deleteKycDocumentImage(targetUrlOrId) {
  if (!targetUrlOrId || isInvalidLocalMediaUrl(targetUrlOrId)) return false

  try {
    await request(`/media/kyc-documents?target=${encodeURIComponent(targetUrlOrId)}`, {
      method: 'DELETE',
    })
    return true
  } catch (err) {
    console.warn('Failed to delete KYC media on backend:', err?.message || err)
    return false
  }
}

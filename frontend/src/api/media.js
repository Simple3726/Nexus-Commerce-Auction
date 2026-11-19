import { request } from './client'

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

  const formData = new FormData()
  files.forEach((file) => formData.append('files', file))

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

  const formData = new FormData()
  if (typeof File !== 'undefined' && fileOrBlob instanceof File) {
    formData.append('file', fileOrBlob)
  } else {
    formData.append('file', fileOrBlob, filename)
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

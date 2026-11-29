import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  uploadProductImages,
  deleteUploadedImage,
  uploadKycDocumentImage,
  deleteKycDocumentImage,
  isInvalidLocalMediaUrl,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from './media'
import * as clientModule from './client'

describe('Media API Utility', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('uploadProductImages', () => {
    it('returns empty array when files is null or empty', async () => {
      const res1 = await uploadProductImages(null)
      const res2 = await uploadProductImages([])
      expect(res1).toEqual([])
      expect(res2).toEqual([])
    })

    it('uploads files via POST /media/images and normalizes response', async () => {
      const mockFiles = [
        new File(['image-content-1'], 'item1.png', { type: 'image/png' }),
        new File(['image-content-2'], 'item2.jpg', { type: 'image/jpeg' }),
      ]

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        data: [
          { mediaId: 'med-001', url: 'https://minio.nexus.io/prod/item1.png' },
          { mediaId: 'med-002', url: 'https://minio.nexus.io/prod/item2.jpg' },
        ],
      })

      const results = await uploadProductImages(mockFiles)

      expect(requestSpy).toHaveBeenCalled()
      const call = requestSpy.mock.calls[0]
      expect(call[0]).toBe('/media/images')
      expect(call[1].method).toBe('POST')
      expect(call[1].body instanceof FormData).toBe(true)

      expect(results).toHaveLength(2)
      expect(results[0].mediaId).toBe('med-001')
      expect(results[0].url).toBe('https://minio.nexus.io/prod/item1.png')
      expect(results[1].mediaId).toBe('med-002')
    })

    it('gracefully falls back to preview URLs when backend media service is offline', async () => {
      const mockFiles = [
        new File(['sample-bytes'], 'fallback.png', { type: 'image/png' }),
      ]

      vi.spyOn(clientModule, 'request').mockRejectedValue(new Error('Connection refused'))

      const results = await uploadProductImages(mockFiles)
      expect(results).toHaveLength(1)
      expect(results[0].mediaId).toContain('mock-media-')
      expect(results[0].name).toBe('fallback.png')
      expect(results[0].isLocalFallback).toBe(true)
    })
  })

  describe('deleteUploadedImage', () => {
    it('returns false when mediaId is empty', async () => {
      const res = await deleteUploadedImage(null)
      expect(res).toBe(false)
    })

    it('returns true without network call for mock media fallback', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request')
      const res = await deleteUploadedImage('mock-media-12345678')
      expect(res).toBe(true)
      expect(requestSpy).not.toHaveBeenCalled()
    })

    it('calls DELETE /media/images/{id} for real uploaded media', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({ success: true })
      const res = await deleteUploadedImage('real-media-999')
      expect(res).toBe(true)
      expect(requestSpy).toHaveBeenCalledWith('/media/images/real-media-999', { method: 'DELETE' })
    })
  })

  describe('KYC media helpers & 5MB limit constant', () => {
    it('exports 5MB MAX_IMAGE_FILE_SIZE_BYTES aligned with backend', () => {
      expect(MAX_IMAGE_FILE_SIZE_BYTES).toBe(5 * 1024 * 1024)
    })

    it('sends documentType and previousUrl when replacing a KYC document', async () => {
      const file = new File(['kyc-bytes'], 'front.jpg', { type: 'image/jpeg' })
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        data: {
          mediaId: 'med_new',
          url: 'https://cdn.nexus.vn/kyc/u1/cccd_front/2026/11/new.jpg',
          fileName: 'front.jpg',
        },
      })

      const res = await uploadKycDocumentImage(file, {
        documentType: 'cccd_front',
        previousUrl: 'https://cdn.nexus.vn/kyc/u1/cccd_front/2026/11/old.jpg',
      })

      expect(res.url).toBe('https://cdn.nexus.vn/kyc/u1/cccd_front/2026/11/new.jpg')
      const [path, opts] = requestSpy.mock.calls[0]
      expect(path).toBe('/media/kyc-documents')
      expect(opts.method).toBe('POST')
      expect(opts.body.get('documentType')).toBe('cccd_front')
      expect(opts.body.get('previousUrl')).toBe('https://cdn.nexus.vn/kyc/u1/cccd_front/2026/11/old.jpg')
    })

    it('calls DELETE /media/kyc-documents for valid uploaded KYC URL', async () => {
      const url = 'https://cdn.nexus.vn/kyc/u1/cccd_front/2026/11/old.jpg'
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({ success: true })

      const ok = await deleteKycDocumentImage(url)
      expect(ok).toBe(true)
      expect(requestSpy).toHaveBeenCalledWith(
        `/media/kyc-documents?target=${encodeURIComponent(url)}`,
        { method: 'DELETE' }
      )
    })

    it('isInvalidLocalMediaUrl rejects blob/data/file/malformed URLs and allows localhost MinIO only on local origin', () => {
      expect(isInvalidLocalMediaUrl('blob:http://localhost:5173/123', 'localhost')).toBe(true)
      expect(isInvalidLocalMediaUrl('data:image/png;base64,abc', 'localhost')).toBe(true)
      expect(isInvalidLocalMediaUrl('file:///C:/test.png', 'localhost')).toBe(true)
      expect(isInvalidLocalMediaUrl('javascript:alert(1)', 'localhost')).toBe(true)
      expect(isInvalidLocalMediaUrl('not-a-url', 'localhost')).toBe(true)

      const minioLocalUrl = 'http://localhost:9000/nexus-product-images/kyc/u1/front.jpg'
      expect(isInvalidLocalMediaUrl(minioLocalUrl, 'localhost')).toBe(false)
      expect(isInvalidLocalMediaUrl(minioLocalUrl, '127.0.0.1')).toBe(false)
      expect(isInvalidLocalMediaUrl(minioLocalUrl, 'nexuscommerce.online')).toBe(true)
      expect(
        isInvalidLocalMediaUrl('https://nexuscommerce.online/nexus-product-images/kyc/u1/front.jpg', 'nexuscommerce.online')
      ).toBe(false)
    })
  })
})

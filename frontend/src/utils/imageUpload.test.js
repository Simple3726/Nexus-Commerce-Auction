import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  detectImageMagicMime,
  isImageFileCandidate,
  normalizeImageForUpload,
  normalizeImagesForUpload,
  formatImageUploadError,
} from './imageUpload'

describe('imageUpload utility', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    delete globalThis.createImageBitmap
  })

  it('detects magic bytes for all major image formats and rejects non-images', () => {
    expect(detectImageMagicMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(
      detectImageMagicMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe('image/png')
    expect(
      detectImageMagicMime(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])
      )
    ).toBe('image/webp')
    expect(detectImageMagicMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(
      'image/gif'
    )
    expect(
      detectImageMagicMime(new Uint8Array([0x42, 0x4d, 0x3a, 0, 0, 0, 0, 0, 0, 0]))
    ).toBe('image/bmp')
    expect(detectImageMagicMime(new Uint8Array([0x49, 0x49, 0x2a, 0x00]))).toBe('image/tiff')
    expect(
      detectImageMagicMime(
        new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66])
      )
    ).toBe('image/avif')
    expect(
      detectImageMagicMime(
        new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])
      )
    ).toBe('image/heic')
    // mif1 container with avif compatible brand
    expect(
      detectImageMagicMime(
        new Uint8Array([
          0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0, 0x61, 0x76,
          0x69, 0x66,
        ])
      )
    ).toBe('image/avif')
    // MP4 video & EXE must return null
    expect(
      detectImageMagicMime(
        new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
      )
    ).toBeNull()
    expect(detectImageMagicMime(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull()
  })

  it('accepts image candidates by MIME type or extension even when browser omits MIME type', () => {
    expect(isImageFileCandidate(new File(['x'], 'photo.heic', { type: '' }))).toBe(true)
    expect(isImageFileCandidate(new File(['x'], 'photo.avif', { type: '' }))).toBe(true)
    expect(isImageFileCandidate(new File(['x'], 'photo.jfif', { type: '' }))).toBe(true)
    expect(isImageFileCandidate(new File(['x'], 'photo.tiff', { type: '' }))).toBe(true)
    expect(isImageFileCandidate(new File(['x'], 'photo.bmp', { type: 'image/bmp' }))).toBe(true)
    expect(isImageFileCandidate(new File(['x'], 'doc.pdf', { type: 'application/pdf' }))).toBe(false)
    expect(isImageFileCandidate(new File(['x'], 'app.exe', { type: '' }))).toBe(false)
  })

  it('keeps valid PNG files untouched and re-wraps mislabeled JPEG-as-PNG with image/jpeg', async () => {
    const validPng = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])],
      'cccd.png',
      { type: 'image/png' }
    )
    expect(await normalizeImageForUpload(validPng)).toBe(validPng)

    const jpegAsPng = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46])],
      'z7981785687516.png',
      { type: 'image/png' }
    )
    const normalized = await normalizeImageForUpload(jpegAsPng)
    expect(normalized.type).toBe('image/jpeg')
    expect(normalized.name).toBe('z7981785687516.jpg')
  })

  it('converts non-standard/AVIF image via canvas into standard PNG/JPEG when canvas is available', async () => {
    const avifAsPng = new File(
      [new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66])],
      'z7981785687516.png',
      { type: 'image/png' }
    )

    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 800,
      height: 500,
      close: vi.fn(),
    })

    const fakeCtx = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    }
    const origCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName, ...args) => {
      if (tagName === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
          toBlob: (cb, mime) => {
            const bytes =
              mime === 'image/png'
                ? new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
                : new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
            cb(new Blob([bytes], { type: mime }))
          },
        }
      }
      return origCreateElement(tagName, ...args)
    })

    const [converted] = await normalizeImagesForUpload([avifAsPng])
    expect(converted.type).toBe('image/png')
    expect(converted.name).toBe('z7981785687516.png')
    expect(fakeCtx.drawImage).toHaveBeenCalledTimes(1)
  })

  it('formats backend unsupported and oversized errors into Vietnamese', () => {
    expect(formatImageUploadError(new Error('Only JPEG, PNG and WEBP images are supported'))).toContain(
      'Định dạng tệp ảnh không hợp lệ'
    )
    expect(
      formatImageUploadError(new Error('Image file exceeds the maximum allowed size'), 5)
    ).toContain('5MB')
  })
})

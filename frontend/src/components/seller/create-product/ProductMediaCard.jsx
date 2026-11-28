import { useState, useRef } from 'react'
import Icon from '../../common/Icon'
import { uploadProductImages, deleteUploadedImage } from '../../../api/media'

function ProductMediaCard({ formData, onChange }) {
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadWarning, setUploadWarning] = useState(null)
  const inputRef = useRef(null)
  const images = formData.images || []

  const cardTitle = 'Hình ảnh sản phẩm'
  const cardSubtitle = 'Tải lên tối đa 12 ảnh · Ảnh chính sẽ hiển thị làm ảnh bìa'
  const uploadPrompt = 'Nhấn để tải ảnh lên '
  const uploadIcon = 'cloud_upload'
  const primaryBadgeLabel = 'Ảnh bìa'
  const setPrimaryLabel = 'Đặt làm ảnh bìa'

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return
    const remainingSlots = Math.max(0, 12 - images.length)
    if (remainingSlots === 0) return

    const filesToUpload = Array.from(files).slice(0, remainingSlots)
    setIsUploading(true)

    try {
      const uploaded = await uploadProductImages(filesToUpload)
      const hasExistingPrimary = images.some((item) => Boolean(item?.is_primary ?? item?.isPrimary))
      const hasBlob = uploaded.some((item) => item.isLocalFallback || String(item.url || '').startsWith('blob:'))
      if (hasBlob) {
        setUploadWarning('Dịch vụ lưu trữ MinIO/S3 hiện chưa kết nối. Ảnh đang xem trước ở dạng blob: tạm thời và sẽ KHÔNG thể lưu vào cơ sở dữ liệu. Vui lòng bật MinIO và tải lại ảnh.')
      } else {
        setUploadWarning(null)
      }
      const newImages = uploaded.map((item, i) => ({
        media_id: item.mediaId,
        mediaId: item.mediaId,
        image_url: item.url,
        imageUrl: item.url,
        url: item.url,
        is_primary: !hasExistingPrimary && images.length === 0 && i === 0,
        isPrimary: !hasExistingPrimary && images.length === 0 && i === 0,
        sort_order: images.length + i,
        sortOrder: images.length + i,
        _file: item.name,
      }))
      onChange('images', [...images, ...newImages])
    } finally {
      setIsUploading(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const removeImage = (idx) => {
    const targetImage = images[idx]
    const mediaId = targetImage?.media_id || targetImage?.mediaId
    if (mediaId) {
      deleteUploadedImage(mediaId).catch(() => {})
    }

    const filtered = images.filter((_, i) => i !== idx)
    const remainingPrimaryIdx = filtered.findIndex((img) => Boolean(img?.is_primary ?? img?.isPrimary))
    const nextPrimaryIdx = remainingPrimaryIdx >= 0 ? remainingPrimaryIdx : 0

    const updated = filtered.map((img, i) => ({
      ...img,
      is_primary: i === nextPrimaryIdx,
      isPrimary: i === nextPrimaryIdx,
      sort_order: i,
      sortOrder: i,
    }))
    onChange('images', updated)
  }

  const setPrimary = (idx) => {
    const updated = images.map((img, i) => ({
      ...img,
      is_primary: i === idx,
      isPrimary: i === idx,
    }))
    onChange('images', updated)
  }

  const moveImage = (idx, direction) => {
    const swapIdx = idx + direction
    if (swapIdx < 0 || swapIdx >= images.length) return
    const updated = [...images]
    ;[updated[idx], updated[swapIdx]] = [updated[swapIdx], updated[idx]]
    onChange(
      'images',
      updated.map((img, i) => ({ ...img, sort_order: i, sortOrder: i }))
    )
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#222222]">{cardTitle}</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            {cardSubtitle}
          </p>
        </div>
        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs ${
            images.length > 0
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-[#FAF9F5] text-[#737373] border-[#DDD8CE]'
          }`}
        >
          Đã tải {images.length} / 12 ảnh
        </span>
      </div>

      {/* Uploading Progress Indicator */}
      {isUploading && (
        <div className="flex items-center justify-center gap-2 p-3 bg-orange-50 text-[#E46E2E] rounded-lg border border-orange-200 text-xs font-semibold mb-4 animate-in fade-in">
          <Icon name="progress_activity" className="size-4 animate-spin" />
          <span>Đang tải hình ảnh lên hệ thống lưu trữ...</span>
        </div>
      )}

      {uploadWarning && (
        <div className="flex items-start gap-2.5 p-3 bg-amber-50 text-amber-900 rounded-lg border border-amber-200 text-xs mb-4">
          <Icon name="warning" className="size-4.5 text-amber-600 shrink-0 mt-0.5" />
          <span>{uploadWarning}</span>
        </div>
      )}
      {images.length < 8 && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !isUploading && inputRef.current?.click()}
          onKeyDown={(e) => !isUploading && e.key === 'Enter' && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); if (!isUploading) setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer group mb-4 transition-all shadow-2xs ${
            isUploading ? 'opacity-60 pointer-events-none' : ''
          } ${
            isDragging
              ? 'border-[#E46E2E] bg-orange-50/30'
              : 'border-[#DDD8CE] bg-[#FAF9F5]/70 hover:bg-[#FAF9F5] hover:border-[#E46E2E]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            disabled={isUploading}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="flex flex-col items-center">
            <div className="size-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
              <Icon
                name={uploadIcon}
                className={`size-5 transition-colors ${
                  isDragging ? 'text-[#E46E2E]' : 'text-[#737373] group-hover:text-[#E46E2E]'
                }`}
              />
            </div>
            <p className="text-xs font-semibold text-[#222222]">
              {uploadPrompt}
              <span className="font-normal text-[#737373]">hoặc kéo thả vào đây</span>
            </p>
            <p className="text-[10px] text-[#737373] mt-1">
              Hỗ trợ SVG, PNG, JPG hoặc WEBP (Tối đa 10MB / ảnh)
            </p>
          </div>
        </div>
      )}

      {/* Image Grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 mb-3">
          {images.map((img, idx) => (
            <div
              key={idx}
              className="relative group rounded-xl border border-[#E5E2DA] overflow-hidden bg-stone-100 aspect-square shadow-2xs"
            >
              <img
                loading="lazy"
decoding="async"
className="w-full h-full object-cover"
                src={
                  img?.image_url ||
                  img?.imageUrl ||
                  img?.url ||
                  (typeof img === 'string' ? img : '')
                }
                alt={`Media item ${idx + 1}`}
                onError={(e) => {
                  e.target.style.display = 'none'
                  e.target.nextSibling.style.display = 'flex'
                }}
              />
              {/* Fallback placeholder */}
              <div
                className="absolute inset-0 bg-[#FAF9F5] hidden items-center justify-center"
                aria-hidden="true"
              >
                <Icon name="image" className="size-6 text-[#E5E2DA]" />
              </div>

              {/* Badges */}
              <div className="absolute top-1.5 left-1.5 flex flex-col gap-1">
                {Boolean(img.is_primary ?? img.isPrimary) && (
                  <span className="bg-[#E46E2E] text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                    {primaryBadgeLabel}
                  </span>
                )}
                <span className="bg-black/60 backdrop-blur-xs text-white text-[9px] font-mono px-1.5 py-0.5 rounded-full">
                  #{img.sort_order ?? img.sortOrder ?? idx}
                </span>
              </div>

              {/* Hover Actions */}
              <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-2">
                {!(img.is_primary ?? img.isPrimary) && (
                  <button
                    type="button"
                    onClick={() => setPrimary(idx)}
                    className="px-2 py-1 bg-[#E46E2E] hover:bg-[#d05c1e] rounded-md text-white text-[10px] font-bold shadow-xs cursor-pointer transition-colors"
                    title={setPrimaryLabel}
                  >
                    {setPrimaryLabel}
                  </button>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveImage(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 bg-white/95 rounded-md text-[#222222] hover:bg-white disabled:opacity-30 transition-colors shadow-2xs"
                    title="Move left"
                  >
                    <Icon name="chevron_left" className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(idx)}
                    className="p-1.5 bg-white/95 rounded-md text-red-600 hover:bg-white hover:text-red-700 transition-colors shadow-2xs"
                    title="Remove"
                  >
                    <Icon name="delete" className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveImage(idx, 1)}
                    disabled={idx === images.length - 1}
                    className="p-1.5 bg-white/95 rounded-md text-[#222222] hover:bg-white disabled:opacity-30 transition-colors shadow-2xs"
                    title="Move right"
                  >
                    <Icon name="chevron_right" className="size-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProductMediaCard

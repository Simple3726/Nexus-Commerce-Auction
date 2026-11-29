import { useEffect, useState } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import { Button, Card } from '../../components/ui'
import { AdminComingSoonBadge } from '../../components/admin/common/AdminComingSoon'
import {
  ADMIN_COMING_SOON_FEATURES,
  DEFAULT_COMING_SOON_FEATURE,
} from '../../constants/adminComingSoon'
import { navigate } from '../../utils/navigation'

function getFeatureSlugFromUrl() {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  return (params.get('feature') || '').trim()
}

export default function AdminComingSoonPage() {
  const [featureSlug, setFeatureSlug] = useState(getFeatureSlugFromUrl)

  useEffect(() => {
    const syncSlug = () => setFeatureSlug(getFeatureSlugFromUrl())
    window.addEventListener('popstate', syncSlug)
    return () => window.removeEventListener('popstate', syncSlug)
  }, [])

  const feature =
    ADMIN_COMING_SOON_FEATURES[featureSlug] || DEFAULT_COMING_SOON_FEATURE

  return (
    <div
      className="min-h-screen bg-[#FAF9F5] flex flex-col font-nimbus text-[#1B1C1A]"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <AdminHeader activeNav={feature.id} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex items-center justify-center">
        <Card className="w-full bg-white border border-[#E5E2DA] rounded-3xl p-8 sm:p-10 shadow-sm text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F4F1EA] border border-[#E5E2DA] flex items-center justify-center text-[#8C847C] opacity-85 mb-5">
            <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
              {feature.icon || 'construction'}
            </span>
          </div>

          <div className="flex items-center justify-center gap-2 mb-3 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C847C]">
              {feature.group}
            </span>
            <AdminComingSoonBadge label="Đang hoàn thiện" />
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-[#1B1C1A] tracking-tight mb-3">
            {feature.title}
          </h1>

          <p className="text-sm text-[#574239] max-w-xl mx-auto leading-relaxed mb-6">
            {feature.description}
          </p>

          <div className="max-w-lg mx-auto mb-8 px-4 py-3 rounded-2xl border border-dashed border-[#D8D3C8] bg-[#FAF9F5] text-xs text-[#7A6F66]">
            Tính năng này đang trong giai đoạn phát triển và kết nối hệ thống. Dữ liệu thực sẽ tự động hiển thị ngay khi phân hệ hoàn tất.
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate('/admin/dashboard')}
              className="border-[#E5E2DA] bg-white text-[#1B1C1A] hover:bg-[#F4F1EA] rounded-xl px-4 h-10 text-xs font-semibold gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                dashboard
              </span>
              <span>Quay lại Tổng Quan</span>
            </Button>

            {feature.relatedRoute && feature.relatedRoute !== '/admin/dashboard' && (
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={() => navigate(feature.relatedRoute)}
                className="bg-[#E46E2E] hover:bg-[#d46323] text-white rounded-xl px-4 h-10 text-xs font-bold gap-1.5"
              >
                <span>Mở {feature.relatedLabel}</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            )}
          </div>
        </Card>
      </main>

      <AdminFooter />
    </div>
  )
}

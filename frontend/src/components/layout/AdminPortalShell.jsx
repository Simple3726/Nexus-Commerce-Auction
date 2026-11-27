import { Suspense } from 'react'
import AdminHeader from './AdminHeader'
import { AdminPortalShellContext } from './adminPortalContext'
import { Card, Skeleton } from '../ui'

export function AdminContentSkeleton() {
  return (
    <main
      role="status"
      aria-label="Đang tải nội dung quản trị"
      className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 font-nimbus"
    >
      <span className="sr-only">Đang tải nội dung...</span>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-28 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, idx) => (
          <Card key={idx} className="bg-white border-[#E5E5E0] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="w-8 h-8 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3.5 w-36" />
          </Card>
        ))}
      </div>

      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 space-y-3">
        <Skeleton className="h-9 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </Card>
    </main>
  )
}

export default function AdminPortalShell({ activeNav = 'dashboard', currentUrl = '', children }) {
  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-nimbus">
      <AdminHeader activeNav={activeNav} currentUrl={currentUrl} />
      <AdminPortalShellContext.Provider value={true}>
        <Suspense fallback={<AdminContentSkeleton />}>
          {children}
        </Suspense>
      </AdminPortalShellContext.Provider>
    </div>
  )
}

import Icon from '../../components/common/Icon'
import SignUpShowcase from '../../components/auth/SignUpShowcase'
import SignUpForm from '../../components/auth/SignUpForm'
import { navigate } from '../../utils/navigation'

function SignUpPage() {
  return (
    <div className="font-nimbus flex min-h-screen flex-col justify-between bg-[#FAF9F5] text-[#222222] selection:bg-[#E46E2E] selection:text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* Top Header */}
      <header className="sticky top-0 z-30 w-full border-b border-[#E5E2DA]/60 bg-[#FAF9F5]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-12">
          <a
            href="/marketplace"
            onClick={(e) => {
              e.preventDefault()
              navigate('/marketplace')
            }}
            className="group flex items-center gap-1.5 text-sm font-medium text-[#434343] transition-colors hover:text-[#222222] whitespace-nowrap"
          >
            <Icon
              name="arrow_back"
              className="size-[18px] transition-transform group-hover:-translate-x-0.5 shrink-0"
            />
            <span>Quay lại Cửa hàng</span>
          </a>

          <a
            href="/marketplace"
            onClick={(e) => {
              e.preventDefault()
              navigate('/marketplace')
            }}
            className="flex items-center gap-2 whitespace-nowrap"
          >
            <span className="text-base font-bold tracking-widest text-[#222222] uppercase">
              NEXUS
            </span>
            <span className="size-1.5 rounded-full bg-[#E46E2E] shrink-0" />
            <span className="rounded bg-[#E5E2DA]/70 px-2 py-0.5 text-xs font-semibold tracking-wider text-[#222222] uppercase whitespace-nowrap">
              ĐẤU GIÁ
            </span>
          </a>

          <div className="flex w-24 items-center justify-end gap-1.5 text-xs text-[#434343]">
            <Icon name="lock" className="size-[18px]" />
            <span className="hidden font-medium sm:inline">Bảo mật</span>
          </div>
        </div>
      </header>

      {/* Main Registration Content */}
      <main id="main-content" className="flex flex-1 items-center justify-center bg-[#FAF9F5] px-4 py-8 sm:px-6 lg:py-12">
        <div className="w-full max-w-5xl">
          <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white shadow-xl shadow-black/[0.03] lg:flex-row">
            <SignUpShowcase />
            <SignUpForm />
          </div>

        </div>
      </main>

      {/* Page Footer */}
      <footer className="w-full border-t border-[#E5E2DA] bg-[#FAF9F5] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 sm:flex-row lg:px-12">
          <p className="text-xs text-[#434343]">
            © {new Date().getFullYear()} NEXUS Đấu Giá Trực Tuyến. Bảo lưu mọi quyền.
          </p>
          <nav className="flex items-center gap-6 text-xs font-medium">
            <a href="/terms" className="text-[#434343] transition-colors hover:text-[#222222]">
              Điều khoản dịch vụ
            </a>
            <a href="/privacy" className="text-[#434343] transition-colors hover:text-[#222222]">
              Chính sách bảo mật
            </a>
            <a href="/help" className="text-[#434343] transition-colors hover:text-[#222222]">
              Trung tâm trợ giúp
            </a>
          </nav>
        </div>
      </footer>
    </div>
  )
}

export default SignUpPage

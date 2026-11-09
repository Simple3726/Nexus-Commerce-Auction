import Icon from '../common/Icon'

function AuthHeader() {
  const handleNavigateMarketplace = (e) => {
    e.preventDefault();
    window.history.pushState({}, '', '/products');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <header className="fixed top-0 z-50 w-full bg-surface/80 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <a
          href="/products"
          onClick={handleNavigateMarketplace}
          className="text-2xl font-semibold tracking-tight text-primary uppercase sm:text-[32px] sm:leading-10 cursor-pointer"
        >
          NEXUS
        </a>

        <nav>
          <a
            href="/products"
            onClick={handleNavigateMarketplace}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-on-surface cursor-pointer"
          >
            <Icon name="arrow_back" className="size-4" />
            <span className="hidden sm:inline">Quay lại Sàn giao dịch NEXUS</span>
            <span className="sm:hidden">Quay lại</span>
          </a>
        </nav>

        <div className="flex size-8 items-center justify-center rounded-full bg-primary">
          <Icon name="person" className="size-[18px] text-on-primary" />
        </div>
      </div>
    </header>
  )
}

export default AuthHeader

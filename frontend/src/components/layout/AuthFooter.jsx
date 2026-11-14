function AuthFooter() {
  return (
    <footer className="w-full bg-surface py-6">
      <div className="mx-auto max-w-7xl px-6 text-center text-xs font-medium text-on-surface-variant">
        © {new Date().getFullYear()} NEXUS. Bảo lưu mọi quyền. | Điều khoản &amp;
        Bảo mật
      </div>
    </footer>
  )
}

export default AuthFooter

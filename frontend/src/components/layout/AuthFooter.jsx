function AuthFooter() {
  return (
    <footer className="w-full bg-surface py-6">
      <div className="mx-auto max-w-7xl px-6 text-center text-xs font-medium text-on-surface-variant">
        © {new Date().getFullYear()} NEXUS. All rights reserved. | Terms &amp;
        Privacy
      </div>
    </footer>
  )
}

export default AuthFooter

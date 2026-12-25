import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-bg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <img
            src="/images/tsw-logo.png"
            alt="TSW Auto AI"
            className="h-9 w-auto object-contain"
          />
          <div>
            <p className="font-display font-semibold text-sm text-white">TSW Auto AI</p>
            <p className="text-xs text-text-muted">Remove. Replace. Transform.</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-secondary">
          <Link href="/dashboard" className="hover:text-white">
            Dashboard
          </Link>
          <Link href="/editor" className="hover:text-white">
            Editor
          </Link>
          <Link href="/projects" className="hover:text-white">
            My Projects
          </Link>
          <Link href="/contact" className="hover:text-white">
            Contact Us
          </Link>
          <Link href="/privacy-policy" className="hover:text-white">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-white">
            Terms
          </Link>
          <Link href="/admin" className="hover:text-white">
            Admin
          </Link>
        </nav>

        <p className="text-xs text-text-muted">
          &copy; {new Date().getFullYear()} TSW Auto AI
        </p>
      </div>
    </footer>
  );
}

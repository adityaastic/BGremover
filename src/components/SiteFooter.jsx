import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center bg-[#070B14] px-2.5 py-1 rounded-lg">
            <img
              src="/images/tsw-logo.png"
              alt="TSW Auto AI"
              className="h-7 w-auto object-contain"
            />
          </span>
          <div>
            <p className="font-display font-semibold text-sm text-text-primary">TSW Auto AI</p>
            <p className="text-xs text-text-muted">Remove. Replace. Transform.</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-secondary">
          <Link href="/dashboard" className="hover:text-text-primary">
            Dashboard
          </Link>
          <Link href="/editor" className="hover:text-text-primary">
            Editor
          </Link>
          <Link href="/projects" className="hover:text-text-primary">
            My Projects
          </Link>
          <Link href="/contact" className="hover:text-text-primary">
            Contact Us
          </Link>
          <Link href="/privacy-policy" className="hover:text-text-primary">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-text-primary">
            Terms
          </Link>
          <Link href="/admin" className="hover:text-text-primary">
            Admin
          </Link>
        </nav>

        <p className="text-xs text-text-muted">&copy; {new Date().getFullYear()} TSW Auto AI</p>
      </div>
    </footer>
  );
}

import Link from 'next/link';
import { Scissors } from 'lucide-react';

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-bg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <span className="w-7 h-7 rounded-md bg-accent text-[#06090F] flex items-center justify-center">
            <Scissors className="w-3.5 h-3.5" strokeWidth={2.5} />
          </span>
          <div>
            <p className="font-display font-semibold text-sm text-white">AutoCut Studio</p>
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
          &copy; {new Date().getFullYear()} AutoCut Studio
        </p>
      </div>
    </footer>
  );
}

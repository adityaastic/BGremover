'use client';

import { usePathname } from 'next/navigation';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';
import FloatingWidgets from './FloatingWidgets';

export default function SiteShell({ children, settings }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text-primary">
      <SiteHeader />
      <main className="flex-1 pt-[84px]">{children}</main>
      <SiteFooter settings={settings} />
      <FloatingWidgets settings={settings} />
    </div>
  );
}

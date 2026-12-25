'use client';

import { usePathname } from 'next/navigation';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';

export default function SiteShell({ children, initialUser }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');
  const isEditor = pathname?.startsWith('/editor');

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text-primary">
      <SiteHeader initialUser={initialUser} />
      <main className="flex-1 pt-16">{children}</main>
      {!isEditor ? <SiteFooter /> : null}
    </div>
  );
}

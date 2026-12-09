'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

type MeResponse = {
  team: { slug: string; name: string };
  role: string;
};

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);

  const loadMe = useCallback(async () => {
    const res = await fetch('/api/session/me');
    if (res.status === 401) {
      router.replace('/login');
      return;
    }
    if (res.ok) {
      setMe((await res.json()) as MeResponse);
    }
  }, [router]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const logout = async () => {
    await fetch('/api/session/logout', { method: 'POST' });
    router.replace('/login');
  };

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <Link href="/">Secure Knowledge Assistant</Link>
      </div>
      <nav className="app-header__nav" aria-label="Main">
        <Link href="/" className={pathname === '/' ? 'active' : undefined}>
          Chat
        </Link>
        <Link href="/sources" className={pathname === '/sources' ? 'active' : undefined}>
          Sources
        </Link>
      </nav>
      <div className="app-header__meta">
        {me ? (
          <span className="team-badge" title={`Role: ${me.role}`}>
            {me.team.name}
          </span>
        ) : (
          <span className="team-badge team-badge--loading">…</span>
        )}
        <button type="button" className="btn btn--ghost" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </header>
  );
}
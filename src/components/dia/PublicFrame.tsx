import type { ReactNode } from 'react';
import Link from 'next/link';
import type { LiveSponsor } from '@/lib/club-day-data';

/** Marco de las páginas públicas del club. */
export function PublicFrame({ clubName, clubLogoUrl, sponsors = [], children }: {
  clubName: string;
  clubLogoUrl: string | null;
  sponsors?: LiveSponsor[];
  children: ReactNode;
}) {
  return (
    <div className="portal-dashboard dark min-h-screen bg-background text-foreground [color-scheme:dark]">
      <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 px-4 py-6">
        <header className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {clubLogoUrl ? <img src={clubLogoUrl} alt="" className="size-11 shrink-0 object-contain" /> : null}
          <p className="min-w-0 truncate text-lg font-semibold">{clubName}</p>
        </header>
        <main className="flex-1 space-y-6">{children}</main>
        {sponsors.length ? (
          <section className="space-y-3">
            <h2 className="text-center text-xs text-muted-foreground">Con el apoyo de</h2>
            <ul className="flex flex-wrap items-center justify-center gap-3">
              {sponsors.map((sponsor) => {
                const content = sponsor.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sponsor.logo_url} alt={sponsor.name} className="h-10 max-w-32 object-contain" />
                ) : (
                  <span className="text-sm font-semibold">{sponsor.name}</span>
                );
                const className = 'flex h-14 items-center rounded-xl border border-primary/15 bg-white/5 px-4';
                return (
                  <li key={sponsor.name}>
                    {sponsor.url && /^https?:\/\//.test(sponsor.url) ? (
                      <a href={sponsor.url} target="_blank" rel="noreferrer sponsored" className={className}>{content}</a>
                    ) : (
                      <span className={className}>{content}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        <footer className="text-center text-xs text-muted-foreground">
          <Link href="/" className="hover:text-primary">Hecho con SynqAI Sports</Link>
        </footer>
      </div>
    </div>
  );
}

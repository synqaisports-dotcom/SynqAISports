import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DayEmpty } from '@/components/dia/fields';
import { PublicFrame } from '@/components/dia/PublicFrame';
import { loadClubLivePage, type LiveMatch } from '@/lib/club-day-data';
import { eventSides } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';
import { periodLabel } from '@/lib/sport-scoring';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await loadClubLivePage((await params).slug);
  return { title: page ? `Partidos · ${page.club.name}` : 'Partidos · SynqAI' };
}

export default async function ClubLivePage({ params }: Props) {
  const page = await loadClubLivePage((await params).slug);
  if (!page) notFound();
  const { club, matches } = page;
  const groups: [string, LiveMatch[]][] = [
    ['En juego', matches.filter((match) => match.status === 'live')],
    ['Próximos', matches.filter((match) => match.status === 'scheduled')],
    ['Resultados', matches.filter((match) => match.status === 'finished').reverse()],
  ];

  return (
    <PublicFrame clubName={club.name} clubLogoUrl={club.logo_url} sponsors={club.sponsors}>
      <h1 className="text-2xl font-semibold tracking-tight">Partidos</h1>
      {matches.length === 0 ? <DayEmpty>El club no ha publicado partidos esta semana.</DayEmpty> : null}
      {groups.map(([title, items]) =>
        items.length ? (
          <section key={title} className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
            {items.map((match) => {
              const [home, away] = eventSides(match);
              return (
                <Link
                  key={match.live_token} href={`/directo/${match.live_token}`}
                  className="flex items-center gap-3 rounded-xl border border-primary/20 bg-card/60 p-3"
                >
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium">{home}</span>
                    <span className="block font-medium">{away}</span>
                    <span className="block text-xs text-muted-foreground">
                      {match.status === 'live'
                        ? periodLabel(match.sport, match.current_period)
                        : `${clubDayLabel(match.starts_at, club.time_zone)}, ${clubHour(match.starts_at, club.time_zone)}`}
                    </span>
                  </span>
                  {match.score_home !== null ? (
                    <span className="text-right text-lg font-bold leading-tight tabular-nums">
                      <span className="block">{match.score_home}</span>
                      <span className="block">{match.score_away}</span>
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </section>
        ) : null
      )}
    </PublicFrame>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FamilyAgenda } from '@/components/dia/FamilyAgenda';
import { loadFamilyAnnouncements, loadFamilyEvents, loadTimeZone } from '@/lib/club-day-data';
import { clubDayLabel } from '@/lib/club-time';
import { getFamilyContext } from '@/lib/family-auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default async function FamiliasHomePage() {
  const family = await getFamilyContext();
  if (!family) redirect('/familias/login');

  const [events, announcements, timeZone] = await Promise.all([
    loadFamilyEvents(family),
    loadFamilyAnnouncements(family),
    loadTimeZone(family.club.id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Hola, {family.account.display_name ?? family.account.email}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Portal de familias de {family.club.name}
        </p>
      </div>

      {announcements.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Avisos</h2>
          <ul className="space-y-2">
            {announcements.slice(0, 4).map((item) => (
              <li key={item.id} className="rounded-xl border border-primary/20 bg-card/60 p-3">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {item.team_name ?? 'Todo el club'} · {clubDayLabel(item.created_at, timeZone)}
                </p>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Próximos días</h2>
        <FamilyAgenda items={events} timeZone={timeZone} severalPlayers={family.players.length > 1} />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border border-primary/25">
          <CardHeader>
            <CardTitle className="text-base">Mis jugadores</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {family.players.map((player) => (
              <div
                key={player.id}
                className="rounded-lg border border-primary/15 bg-muted/5 px-3 py-3 text-sm"
              >
                <p className="font-medium text-foreground">{player.display_name}</p>
                <p className="text-xs text-muted-foreground">{player.team_name}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border border-primary/25">
          <CardHeader>
            <CardTitle className="text-base">Reservas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Reserva el gimnasio al instante si hay aforo, o solicita cita de fisioterapia
              para que el fisio la apruebe.
            </p>
            <Button asChild>
              <Link href="/familias/reservas">Gestionar reservas</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

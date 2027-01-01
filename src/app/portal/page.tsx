import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Smartphone,
  Trophy,
  Users,
} from 'lucide-react';
import { loadClubEvents, loadTimeZone } from '@/lib/club-day-data';
import { eventTitle } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';
import { createClient } from '@/lib/supabase/server';
import { clubPrice, countActivePlayers, getStaffContext } from '@/lib/portal';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/portal/PageContainer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default async function PortalHomePage() {
  const supabase = await createClient();
  const ctx = await getStaffContext(supabase);
  if (!ctx) redirect('/login');

  const now = new Date();
  const [activePlayers, timeZone, events] = await Promise.all([
    countActivePlayers(supabase, ctx.club.id),
    loadTimeZone(ctx.club.id),
    loadClubEvents(ctx.club.id, null, now.toISOString(), new Date(now.getTime() + 30 * 86_400_000).toISOString()),
  ]);
  const nextMatch = events.find((event) => event.kind === 'match' && (event.status === 'scheduled' || event.status === 'live'));
  const foundingBadge = ctx.club.is_founding
    ? 'Founding — año 1 sin cuota'
    : 'Club socio';

  const price = clubPrice(ctx.club);
  const kpis = [
    {
      label: 'Jugadores activos',
      value: String(activePlayers),
      hint: `${ctx.club.players_count} de referencia`,
      icon: Users,
    },
    {
      label: 'Próximo partido',
      value: nextMatch ? `${clubDayLabel(nextMatch.starts_at, timeZone)}, ${clubHour(nextMatch.starts_at, timeZone)}` : 'Sin fecha',
      hint: nextMatch ? eventTitle(nextMatch) : 'Créalo en la agenda',
      icon: Trophy,
    },
    {
      label: 'Tarifa SynqAI',
      value: price.rate,
      hint: price.cap ? `Por jugador y mes, máximo ${price.cap}` : 'Por jugador activo y mes',
      icon: Smartphone,
    },
    {
      label: 'Estado club',
      value: foundingBadge,
      hint: ctx.club.founding_until
        ? `Hasta ${new Date(ctx.club.founding_until).toLocaleDateString('es-ES')}`
        : 'Temporada actual',
      icon: Calendar,
    },
  ];

  const quickLinks = [
    { href: '/portal/agenda', title: 'Agenda', text: 'Partidos, convocatorias, asistencia y marcador.' },
    { href: '/portal/avisos', title: 'Avisos', text: 'Mensajes para las familias.' },
    { href: '/portal/cantera', title: 'Cantera', text: 'Equipos, jugadores y categorías.' },
    { href: '/portal/metodologia/resumen', title: 'Metodología', text: 'Ejercicios, microciclos y PDF.' },
    { href: '/portal/club', title: 'Datos del club', text: 'Perfil y contacto.' },
  ];

  return (
    <PageContainer>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{value}</div>
              <p className="text-xs text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {quickLinks.map(({ href, title, text }) => (
          <Card key={href} className="transition-colors hover:border-primary/40">
            <CardHeader>
              <CardTitle className="text-base">{title}</CardTitle>
              <CardDescription>{text}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" size="sm" asChild>
                <Link href={href}>
                  Abrir
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </PageContainer>
  );
}

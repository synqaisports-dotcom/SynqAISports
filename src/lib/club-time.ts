export const DEFAULT_TIME_ZONE = 'Europe/Madrid';

export const CLUB_TIME_ZONES: { value: string; label: string }[] = [
  { value: 'Europe/Madrid', label: 'España peninsular y Baleares' },
  { value: 'Atlantic/Canary', label: 'Canarias' },
  { value: 'Europe/Lisbon', label: 'Portugal' },
  { value: 'Europe/Paris', label: 'Francia' },
  { value: 'Europe/Rome', label: 'Italia' },
  { value: 'America/Mexico_City', label: 'México (centro)' },
  { value: 'America/Bogota', label: 'Colombia' },
  { value: 'America/Lima', label: 'Perú' },
  { value: 'America/Guayaquil', label: 'Ecuador' },
  { value: 'America/Santiago', label: 'Chile' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Argentina' },
  { value: 'America/Montevideo', label: 'Uruguay' },
];

function offsetMs(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, part.value])
  );
  const local = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return local - Math.floor(instant / 1000) * 1000;
}

/** Fecha (AAAA-MM-DD) y hora (HH:MM) del club a instante UTC. Null si no son válidas. */
export function clubTimeToIso(date: string, time: string, timeZone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const naive = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(naive)) return null;
  // Segunda pasada: cerca del cambio de hora el primer desfase puede ser el del otro lado.
  const first = naive - offsetMs(naive, timeZone);
  return new Date(naive - offsetMs(first, timeZone)).toISOString();
}

export function clubDate(iso: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(iso)
  );
}

export function clubHour(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(iso)
  );
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** «Hoy», «Mañana» o «sábado, 16 de enero». */
export function clubDayLabel(iso: string, timeZone: string): string {
  const day = clubDate(iso, timeZone);
  const today = clubDate(new Date(), timeZone);
  if (day === today) return 'Hoy';
  if (day === addDays(today, 1)) return 'Mañana';
  const label = new Intl.DateTimeFormat('es-ES', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(iso)
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

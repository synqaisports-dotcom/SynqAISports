import { loadBilling } from '@/lib/club-billing';

const number = (value: number) => value.toFixed(2).replace('.', ',');
// Excel ejecuta como fórmula las celdas que empiezan por estos signos.
const text = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export async function GET(request: Request) {
  const billing = await loadBilling();
  if (!billing) return new Response('Sin permiso', { status: 403 });
  const month = new URL(request.url).searchParams.get('month') ?? '';
  const closed = billing.closed.find((row) => row.month === month);
  if (!closed) return new Response('Mes sin cerrar', { status: 404 });
  const lines = [
    'Mes;Club;Jugadores activos;Tarifa (EUR);Tope (EUR);Importe sin impuestos (EUR);Año gratuito',
    ...closed.rows.map((row) =>
      [month.slice(0, 7), text(row.name), row.active_players, number(row.rate_eur), row.cap_eur === null ? '' : number(row.cap_eur), number(row.amount_eur), row.free ? 'Sí' : 'No'].join(';')
    ),
  ];
  return new Response(`\uFEFF${lines.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="synqai-clubes-${month.slice(0, 7)}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

import { redirect } from 'next/navigation';
import { ClubPriceForm } from '@/components/admin/ClubPriceForm';
import { CloseMonthForm } from '@/components/admin/CloseMonthForm';
import { billingMonth, loadBilling, type UsageRow } from '@/lib/club-billing';

export const dynamic = 'force-dynamic';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month));

function UsageList({ rows, editable = false }: { rows: UsageRow[]; editable?: boolean }) {
  const total = rows.reduce((sum, row) => sum + row.amount_eur, 0);
  return (
    <div className="synq-card divide-y divide-white/10 px-4">
      {rows.map((row) => (
        <div key={row.club_id}>
          <div className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-white">{row.name}</p>
              <p className="text-sm text-synq-muted">
                {row.active_players} activos × {euros.format(row.rate_eur)}
                {row.cap_eur === null ? '' : ` · Tope ${euros.format(row.cap_eur)}`}
              </p>
            </div>
            <p className="shrink-0 font-semibold tabular-nums text-white">{row.free ? 'Año gratuito' : euros.format(row.amount_eur)}</p>
          </div>
          {editable ? <ClubPriceForm clubId={row.club_id} rate={row.rate_eur} cap={row.cap_eur} /> : null}
        </div>
      ))}
      <div className="flex justify-between py-3 font-semibold text-white">
        <span>Total sin impuestos</span>
        <span className="tabular-nums">{euros.format(total)}</span>
      </div>
    </div>
  );
}

export default async function BillingPage() {
  const billing = await loadBilling();
  if (!billing) redirect('/login?next=/admin/facturacion');
  const pending = [billingMonth(-1), billingMonth()].filter((month) => !billing.closed.some((row) => row.month === month));

  return (
    <div>
      <h1 className="font-serif-display text-3xl text-white">Facturación a clubes</h1>
      <p className="mt-2 max-w-2xl text-sm text-synq-muted">
        Jugadores activos de cada club, para preparar la factura de SynqAI. Aquí no aparece nada de lo que el club cobra a sus familias.
      </p>
      {billing.mode === 'demo' ? <p className="mt-2 text-sm text-synq-muted">Clubes de ejemplo.</p> : null}

      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold text-white">Hoy</h2>
        {billing.current.length ? <UsageList rows={billing.current} editable /> : <p className="text-sm text-synq-muted">Todavía no hay clubes.</p>}
        {billing.current.length ? (
          <div className="flex flex-wrap gap-3">
            {pending.map((month) => <CloseMonthForm key={month} month={month} label={monthLabel(month)} />)}
          </div>
        ) : null}
      </section>

      {billing.closed.map(({ month, rows }) => (
        <section key={month} className="mt-10 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-white first-letter:uppercase">{monthLabel(month)}</h2>
            <a href={`/admin/facturacion/csv?month=${month}`} download className="synq-btn-ghost !px-4 !py-2">Descargar CSV</a>
          </div>
          <UsageList rows={rows} />
        </section>
      ))}
    </div>
  );
}

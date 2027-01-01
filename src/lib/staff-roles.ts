/** Mismo criterio que synq_user_clubs_can('cantera') en la base de datos. */
export function canManageCantera(role: string | null): boolean {
  return ['admin', 'president', 'sport_director', 'coordinator'].includes(role ?? '');
}

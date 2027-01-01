-- Permisos por rol, accesos de familias y archivos privados.
-- Sustituye las políticas «todo el staff puede todo» de las migraciones anteriores.

alter table public.synq_staff drop constraint if exists synq_staff_role_check;
alter table public.synq_staff add constraint synq_staff_role_check check (
  role in (
    'president', 'sport_director', 'methodology', 'coordinator', 'treasurer',
    'coach', 'delegate', 'physio', 'admin'
  )
);

alter table public.synq_founding_leads
  add column if not exists club_id uuid references public.synq_clubs (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

/* Clubes en los que el usuario puede gestionar un área. */
create or replace function public.synq_user_clubs_can(area text)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.club_id
  from public.synq_staff s
  where s.user_id = auth.uid()
    and s.role = any (
      case area
        when 'club' then array['admin', 'president']
        when 'people' then array['admin', 'president', 'sport_director']
        when 'cantera' then array['admin', 'president', 'sport_director', 'coordinator']
        when 'players_read' then array['admin', 'president', 'sport_director', 'coordinator', 'methodology', 'treasurer', 'physio']
        when 'facilities' then array['admin', 'president', 'sport_director', 'coordinator']
        when 'reservations' then array['admin', 'president', 'sport_director', 'coordinator', 'physio']
        when 'methodology' then array['admin', 'president', 'sport_director', 'methodology']
        when 'requests' then array['admin', 'president', 'sport_director', 'methodology', 'coordinator']
        when 'material' then array['admin', 'president', 'sport_director', 'coordinator', 'treasurer']
        when 'signage' then array['admin', 'president', 'sport_director', 'coordinator', 'treasurer']
        when 'tournaments' then array['admin', 'president', 'sport_director', 'coordinator']
        when 'media' then array['admin', 'president', 'sport_director', 'coordinator', 'methodology', 'treasurer']
        else array[]::text[]
      end
    );
$$;

/* Equipos asignados al usuario, directamente o por su categoría. */
create or replace function public.synq_user_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct t.id
  from public.synq_staff s
  join public.synq_person_assignments a
    on a.person_id = s.person_id and a.club_id = s.club_id
  join public.synq_teams t
    on t.club_id = s.club_id
   and (
     t.id = a.team_id
     or (a.team_id is null and lower(trim(a.category)) in (lower(t.category), lower(t.category_slug)))
   )
  where s.user_id = auth.uid();
$$;

create or replace function public.synq_user_team_player_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id from public.synq_players p
  where p.team_id in (select public.synq_user_team_ids())
  union
  select m.player_id from public.synq_player_team_memberships m
  where m.active and m.team_id in (select public.synq_user_team_ids());
$$;

/* Personas del cuerpo técnico que comparten equipo con el usuario, y él mismo. */
create or replace function public.synq_user_team_person_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.person_id from public.synq_staff s
  where s.user_id = auth.uid() and s.person_id is not null
  union
  select a.person_id from public.synq_person_assignments a
  where a.team_id in (select public.synq_user_team_ids());
$$;

create or replace function public.synq_user_family_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.team_id from public.synq_players p
  where p.team_id is not null and p.id in (select public.synq_user_linked_player_ids())
  union
  select m.team_id from public.synq_player_team_memberships m
  where m.active and m.player_id in (select public.synq_user_linked_player_ids());
$$;

-- ---------------------------------------------------------------------------
-- 2. Retirar las políticas anteriores de las tablas que se rehacen
-- ---------------------------------------------------------------------------
do $$
declare
  p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'synq_clubs', 'synq_staff', 'synq_teams', 'synq_players', 'synq_player_team_memberships',
        'synq_club_people', 'synq_person_assignments', 'synq_facilities',
        'synq_exercises', 'synq_category_goals', 'synq_microcycles', 'synq_microcycle_slots',
        'synq_methodology_objectives', 'synq_periodization_plans',
        'synq_change_requests', 'synq_notifications',
        'synq_club_materials', 'synq_club_material_stock', 'synq_club_material_handovers',
        'synq_family_accounts', 'synq_family_player_links', 'synq_facility_reservations',
        'synq_sponsors', 'synq_signage_assets', 'synq_signage_devices', 'synq_signage_playlists',
        'synq_signage_schedules', 'synq_signage_pairing_sessions',
        'synq_tournaments', 'synq_tournament_categories', 'synq_tournament_fields',
        'synq_tournament_sponsors', 'synq_tournament_teams', 'synq_tournament_phases',
        'synq_tournament_groups', 'synq_tournament_matches', 'synq_tournament_dossiers',
        'synq_tournament_ticket_types', 'synq_tournament_tickets', 'synq_tournament_access_tokens'
      )
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Club y usuarios
-- ---------------------------------------------------------------------------
create policy synq_clubs_select on public.synq_clubs for select to authenticated
  using (id in (select public.synq_user_club_ids()));
create policy synq_clubs_update on public.synq_clubs for update to authenticated
  using (id in (select public.synq_user_clubs_can('club')))
  with check (id in (select public.synq_user_clubs_can('club')));

/* La tarifa y la condición de fundador las fija SynqAI, no el club. */
create or replace function public.synq_clubs_guard_commercial()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.synq_rate_per_user_eur is distinct from old.synq_rate_per_user_eur
    or new.is_founding is distinct from old.is_founding
    or new.founding_until is distinct from old.founding_until
    or new.slug is distinct from old.slug
  ) then
    raise exception 'commercial_fields_locked' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists synq_clubs_guard_commercial on public.synq_clubs;
create trigger synq_clubs_guard_commercial
  before update on public.synq_clubs
  for each row execute function public.synq_clubs_guard_commercial();

create policy synq_staff_select on public.synq_staff for select to authenticated
  using (user_id = auth.uid() or club_id in (select public.synq_user_clubs_can('club')));
create policy synq_staff_update on public.synq_staff for update to authenticated
  using (user_id <> auth.uid() and club_id in (select public.synq_user_clubs_can('club')))
  with check (user_id <> auth.uid() and club_id in (select public.synq_user_clubs_can('club')));
create policy synq_staff_delete on public.synq_staff for delete to authenticated
  using (user_id <> auth.uid() and club_id in (select public.synq_user_clubs_can('club')));

-- ---------------------------------------------------------------------------
-- 4. Tablas con club_id: lee todo el staff, escribe el área
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('synq_teams', 'cantera'),
      ('synq_person_assignments', 'people'),
      ('synq_facilities', 'facilities'),
      ('synq_exercises', 'methodology'),
      ('synq_category_goals', 'methodology'),
      ('synq_microcycles', 'methodology'),
      ('synq_methodology_objectives', 'methodology'),
      ('synq_periodization_plans', 'methodology'),
      ('synq_sponsors', 'signage'),
      ('synq_signage_assets', 'signage'),
      ('synq_signage_playlists', 'signage'),
      ('synq_signage_schedules', 'signage')
    ) as x(tbl, area)
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (club_id in (select public.synq_user_club_ids()))',
      t.tbl || '_select', t.tbl);
    execute format(
      'create policy %I on public.%I for all to authenticated using (club_id in (select public.synq_user_clubs_can(%L))) with check (club_id in (select public.synq_user_clubs_can(%L)))',
      t.tbl || '_write', t.tbl, t.area, t.area);
  end loop;

  for t in
    select * from (values
      ('synq_club_materials', 'material'),
      ('synq_club_material_stock', 'material'),
      ('synq_club_material_handovers', 'material'),
      ('synq_signage_devices', 'signage'),
      ('synq_family_accounts', 'cantera'),
      ('synq_family_player_links', 'cantera'),
      ('synq_tournaments', 'tournaments')
    ) as x(tbl, area)
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated using (club_id in (select public.synq_user_clubs_can(%L))) with check (club_id in (select public.synq_user_clubs_can(%L)))',
      t.tbl || '_manage', t.tbl, t.area, t.area);
  end loop;
end;
$$;

create policy synq_microcycle_slots_select on public.synq_microcycle_slots for select to authenticated
  using (microcycle_id in (select id from public.synq_microcycles where club_id in (select public.synq_user_club_ids())));
create policy synq_microcycle_slots_write on public.synq_microcycle_slots for all to authenticated
  using (microcycle_id in (select id from public.synq_microcycles where club_id in (select public.synq_user_clubs_can('methodology'))))
  with check (microcycle_id in (select id from public.synq_microcycles where club_id in (select public.synq_user_clubs_can('methodology'))));

-- ---------------------------------------------------------------------------
-- 5. Jugadores y personas: el entrenador solo ve sus equipos
-- ---------------------------------------------------------------------------
create policy synq_players_select on public.synq_players for select to authenticated
  using (
    club_id in (select public.synq_user_clubs_can('players_read'))
    or id in (select public.synq_user_team_player_ids())
    or id in (select public.synq_user_linked_player_ids())
  );
create policy synq_players_write on public.synq_players for all to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')))
  with check (club_id in (select public.synq_user_clubs_can('cantera')));

create policy synq_player_team_memberships_select on public.synq_player_team_memberships for select to authenticated
  using (
    club_id in (select public.synq_user_clubs_can('players_read'))
    or team_id in (select public.synq_user_team_ids())
    or player_id in (select public.synq_user_linked_player_ids())
  );
create policy synq_player_team_memberships_write on public.synq_player_team_memberships for all to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')))
  with check (club_id in (select public.synq_user_clubs_can('cantera')));

create policy synq_club_people_select on public.synq_club_people for select to authenticated
  using (
    club_id in (select public.synq_user_clubs_can('media'))
    or id in (select public.synq_user_team_person_ids())
  );
create policy synq_club_people_write on public.synq_club_people for all to authenticated
  using (club_id in (select public.synq_user_clubs_can('people')))
  with check (club_id in (select public.synq_user_clubs_can('people')));

-- ---------------------------------------------------------------------------
-- 6. Solicitudes y avisos internos
-- ---------------------------------------------------------------------------
create policy synq_change_requests_select on public.synq_change_requests for select to authenticated
  using (requested_by = auth.uid() or club_id in (select public.synq_user_clubs_can('requests')));
create policy synq_change_requests_insert on public.synq_change_requests for insert to authenticated
  with check (requested_by = auth.uid() and club_id in (select public.synq_user_club_ids()));
create policy synq_change_requests_update on public.synq_change_requests for update to authenticated
  using (club_id in (select public.synq_user_clubs_can('requests')))
  with check (club_id in (select public.synq_user_clubs_can('requests')));

create policy synq_notifications_select on public.synq_notifications for select to authenticated
  using (
    recipient_user_id = auth.uid()
    or (recipient_user_id is null and club_id in (select public.synq_user_club_ids()))
  );
create policy synq_notifications_insert on public.synq_notifications for insert to authenticated
  with check (club_id in (select public.synq_user_club_ids()));
create policy synq_notifications_update on public.synq_notifications for update to authenticated
  using (recipient_user_id = auth.uid())
  with check (recipient_user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 7. Familias
-- ---------------------------------------------------------------------------
create policy synq_family_accounts_self on public.synq_family_accounts for select to authenticated
  using (user_id = auth.uid());
create policy synq_family_player_links_self on public.synq_family_player_links for select to authenticated
  using (family_account_id in (select public.synq_user_family_account_ids()));
create policy synq_teams_select_family on public.synq_teams for select to authenticated
  using (id in (select public.synq_user_family_team_ids()));
create policy synq_facilities_select_family on public.synq_facilities for select to authenticated
  using (club_id in (select public.synq_user_family_club_ids()));

/* Datos mínimos del club para la cabecera, sin exponer tarifa ni condiciones. */
create or replace function public.synq_family_club(target uuid)
returns table (id uuid, name text, slug text, logo_url text)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.name, c.slug, c.logo_url
  from public.synq_clubs c
  where c.id = target and c.id in (select public.synq_user_family_club_ids());
$$;

/* Vincula la cuenta con todos los hijos cuyo tutor tiene ese email. */
create or replace function public.synq_join_club(p_code text, p_email text, p_name text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_club uuid;
  v_email text := lower(trim(p_email));
  v_account uuid;
  v_type text;
  v_players uuid[];
  v_self uuid[];
begin
  select id into v_club from public.synq_clubs where invite_code = upper(trim(p_code));
  if v_club is null or v_email = '' then
    return 'invalid_code';
  end if;

  select array_agg(p.id) into v_self
  from public.synq_players p
  where p.club_id = v_club and p.active and not p.is_minor and lower(p.contact_email) = v_email;

  select array_agg(distinct p.id) into v_players
  from public.synq_players p
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(p.guardians_json) = 'array' then p.guardians_json else '[]'::jsonb end
  ) g
  where p.club_id = v_club and p.active and p.is_minor and lower(trim(g ->> 'email')) = v_email;

  if v_self is null and v_players is null then
    return 'email_not_registered';
  end if;

  v_type := case when v_players is null then 'player' else 'tutor' end;

  insert into public.synq_family_accounts (club_id, email, display_name, account_type, status)
  values (v_club, v_email, nullif(trim(p_name), ''), v_type, 'invited')
  on conflict (club_id, email) do nothing;

  select id into v_account from public.synq_family_accounts
  where club_id = v_club and email = v_email and status <> 'disabled';
  if v_account is null then
    return 'disabled';
  end if;

  insert into public.synq_family_player_links (club_id, family_account_id, player_id, relationship, is_primary)
  select v_club, v_account, x.player_id, x.relationship, true
  from (
    select unnest(coalesce(v_players, array[]::uuid[])) as player_id, 'tutor' as relationship
    union all
    select unnest(coalesce(v_self, array[]::uuid[])), 'self'
  ) x
  on conflict (family_account_id, player_id) do nothing;

  return 'ok';
end;
$$;

/* Activa las invitaciones del email verificado en la sesión. */
create or replace function public.synq_activate_family_accounts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_count integer;
begin
  select lower(email) into v_email
  from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  update public.synq_family_accounts
  set user_id = auth.uid(),
      status = 'active',
      activated_at = coalesce(activated_at, now()),
      updated_at = now()
  where email = v_email
    and status in ('invited', 'active')
    and (user_id is null or user_id = auth.uid());
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Reservas: aforo y estado los decide la base de datos
-- ---------------------------------------------------------------------------
create policy synq_facility_reservations_staff on public.synq_facility_reservations for all to authenticated
  using (club_id in (select public.synq_user_clubs_can('reservations')))
  with check (club_id in (select public.synq_user_clubs_can('reservations')));
create policy synq_facility_reservations_family_select on public.synq_facility_reservations for select to authenticated
  using (player_id in (select public.synq_user_linked_player_ids()));
create policy synq_facility_reservations_family_insert on public.synq_facility_reservations for insert to authenticated
  with check (
    club_id in (select public.synq_user_family_club_ids())
    and player_id in (select public.synq_user_linked_player_ids())
    and booked_by_family_account_id in (select public.synq_user_family_account_ids())
    and booking_source in ('families_web', 'families_app')
    and reviewed_by_user_id is null
    and (
      status = 'pending'
      or (status = 'confirmed' and facility_id in (
        select f.id from public.synq_facilities f where f.booking_mode = 'instant'
      ))
    )
  );
create policy synq_facility_reservations_family_cancel on public.synq_facility_reservations for update to authenticated
  using (player_id in (select public.synq_user_linked_player_ids()) and status in ('pending', 'confirmed'))
  with check (player_id in (select public.synq_user_linked_player_ids()) and status = 'cancelled');

create or replace function public.synq_reservation_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_capacity integer;
  v_club uuid;
  v_taken integer;
begin
  if new.status not in ('pending', 'confirmed') then
    return new;
  end if;

  select club_id, reservation_capacity into v_club, v_capacity
  from public.synq_facilities where id = new.facility_id for update;
  if v_club is distinct from new.club_id then
    raise exception 'facility_club_mismatch' using errcode = '23514';
  end if;

  select count(*) into v_taken
  from public.synq_facility_reservations r
  where r.facility_id = new.facility_id
    and r.id <> new.id
    and r.status in ('pending', 'confirmed')
    and tstzrange(r.start_at, r.end_at) && tstzrange(new.start_at, new.end_at);
  if v_taken >= v_capacity then
    raise exception 'slot_full' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists synq_reservation_guard on public.synq_facility_reservations;
create trigger synq_reservation_guard
  before insert or update of status, start_at, end_at, facility_id on public.synq_facility_reservations
  for each row execute function public.synq_reservation_guard();

/* Huecos ocupados, sin decir quién los ocupa. */
create or replace function public.synq_facility_busy(target uuid)
returns table (start_at timestamptz, end_at timestamptz, status text)
language sql
stable
security definer
set search_path = public
as $$
  select r.start_at, r.end_at, r.status
  from public.synq_facility_reservations r
  where r.facility_id = target
    and r.status in ('pending', 'confirmed')
    and r.end_at > now()
    and (
      r.club_id in (select public.synq_user_family_club_ids())
      or r.club_id in (select public.synq_user_club_ids())
    );
$$;

-- ---------------------------------------------------------------------------
-- 9. Torneos: la web pública lee por el servidor, nunca directamente
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'synq_tournament_categories', 'synq_tournament_fields', 'synq_tournament_sponsors',
    'synq_tournament_teams', 'synq_tournament_phases', 'synq_tournament_groups',
    'synq_tournament_matches', 'synq_tournament_dossiers', 'synq_tournament_ticket_types',
    'synq_tournament_tickets', 'synq_tournament_access_tokens'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (tournament_id in (select id from public.synq_tournaments where club_id in (select public.synq_user_clubs_can(''tournaments''))))
         with check (tournament_id in (select id from public.synq_tournaments where club_id in (select public.synq_user_clubs_can(''tournaments''))))',
      tbl || '_manage', tbl);
  end loop;
end;
$$;

-- synq_signage_pairing_sessions queda sin políticas: solo la usa el servidor.

-- ---------------------------------------------------------------------------
-- 10. Archivos
-- ---------------------------------------------------------------------------
drop policy if exists "club_media_public_read" on storage.objects;
drop policy if exists "club_media_authenticated_upload" on storage.objects;
drop policy if exists "club_media_authenticated_update" on storage.objects;
drop policy if exists "club_media_authenticated_delete" on storage.objects;
drop policy if exists signage_media_public_read on storage.objects;
drop policy if exists signage_media_authenticated_upload on storage.objects;
drop policy if exists signage_media_authenticated_update on storage.objects;
drop policy if exists signage_media_authenticated_delete on storage.objects;

-- Los dos cubos siguen sirviendo por URL pública; solo se cierra listar y escribir.
create policy club_media_manage on storage.objects for all to authenticated
  using (
    bucket_id = 'club-media'
    and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('media') c)
  )
  with check (
    bucket_id = 'club-media'
    and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('media') c)
  );
create policy signage_media_manage on storage.objects for all to authenticated
  using (
    bucket_id = 'signage-media'
    and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('signage') c)
  )
  with check (
    bucket_id = 'signage-media'
    and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('signage') c)
  );

-- La app acepta SVG y audio, pero el cubo los rechazaba.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
  'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp3', 'audio/wav'
]
where id = 'signage-media';

-- Fotos de jugadores y documentos: {club}/players/{jugador}/… y {club}/people/{persona}/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'club-private',
  'club-private',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

create policy club_private_read on storage.objects for select to authenticated
  using (
    bucket_id = 'club-private'
    and (
      (
        split_part(name, '/', 2) = 'players'
        and (
          split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('cantera') c)
          or split_part(name, '/', 3) in (select p::text from public.synq_user_team_player_ids() p)
          or split_part(name, '/', 3) in (select p::text from public.synq_user_linked_player_ids() p)
        )
      )
      or (
        split_part(name, '/', 2) = 'people'
        and (
          split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('people') c)
          or split_part(name, '/', 3) in (
            select s.person_id::text from public.synq_staff s where s.user_id = auth.uid()
          )
        )
      )
    )
  );
create policy club_private_write on storage.objects for all to authenticated
  using (
    bucket_id = 'club-private'
    and (
      (split_part(name, '/', 2) = 'players' and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('cantera') c))
      or (split_part(name, '/', 2) = 'people' and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('people') c))
    )
  )
  with check (
    bucket_id = 'club-private'
    and (
      (split_part(name, '/', 2) = 'players' and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('cantera') c))
      or (split_part(name, '/', 2) = 'people' and split_part(name, '/', 1) in (select c::text from public.synq_user_clubs_can('people') c))
    )
  );

-- ---------------------------------------------------------------------------
-- 11. Quién puede ejecutar las funciones
-- ---------------------------------------------------------------------------
revoke execute on function public.synq_user_clubs_can(text) from public, anon;
revoke execute on function public.synq_user_team_ids() from public, anon;
revoke execute on function public.synq_user_team_player_ids() from public, anon;
revoke execute on function public.synq_user_team_person_ids() from public, anon;
revoke execute on function public.synq_user_family_team_ids() from public, anon;
revoke execute on function public.synq_family_club(uuid) from public, anon;
revoke execute on function public.synq_activate_family_accounts() from public, anon;
revoke execute on function public.synq_facility_busy(uuid) from public, anon;
revoke execute on function public.synq_join_club(text, text, text) from public, anon, authenticated;

grant execute on function public.synq_user_clubs_can(text) to authenticated;
grant execute on function public.synq_user_team_ids() to authenticated;
grant execute on function public.synq_user_team_player_ids() to authenticated;
grant execute on function public.synq_user_team_person_ids() to authenticated;
grant execute on function public.synq_user_family_team_ids() to authenticated;
grant execute on function public.synq_family_club(uuid) to authenticated;
grant execute on function public.synq_activate_family_accounts() to authenticated;
grant execute on function public.synq_facility_busy(uuid) to authenticated;
-- El alta con código pasa por el servidor, que puede limitar intentos.
grant execute on function public.synq_join_club(text, text, text) to service_role;

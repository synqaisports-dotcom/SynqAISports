-- Día a día del club: agenda, convocatorias, asistencia, marcador, avisos, inscripciones y recuento mensual.
-- SynqAI no guarda ni mueve dinero de las familias: aquí no hay importes cobrados ni datos bancarios.

alter table public.synq_clubs add column if not exists timezone text not null default 'Europe/Madrid';

-- ---------------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------------
create table public.synq_events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.synq_clubs (id) on delete cascade,
  team_id uuid not null references public.synq_teams (id) on delete cascade,
  kind text not null check (kind in ('training', 'match', 'other')),
  sport text not null default 'football' check (
    sport in ('football', 'futsal', 'basketball', 'volleyball', 'handball', 'waterpolo')
  ),
  title text check (char_length(title) <= 120),
  opponent text check (char_length(opponent) <= 80),
  is_home boolean not null default true,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  meet_at timestamptz,
  location text check (char_length(location) <= 160),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'finished', 'cancelled')),
  callup_published_at timestamptz,
  score_home integer check (score_home between 0 and 999),
  score_away integer check (score_away between 0 and 999),
  current_period integer not null default 1 check (current_period between 1 and 20),
  periods jsonb not null default '[]'::jsonb,
  scored_live boolean not null default false,
  live_public boolean not null default false,
  live_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint synq_events_time check (ends_at > starts_at and ends_at < starts_at + interval '3 days'),
  constraint synq_events_match_opponent check (kind <> 'match' or opponent is not null),
  -- Generar dos veces los entrenos de un mes no los duplica.
  constraint synq_events_unique_slot unique (team_id, kind, starts_at)
);
create index synq_events_club_starts_idx on public.synq_events (club_id, starts_at);

create table public.synq_event_players (
  event_id uuid not null references public.synq_events (id) on delete cascade,
  player_id uuid not null references public.synq_players (id) on delete cascade,
  club_id uuid not null references public.synq_clubs (id) on delete cascade,
  called boolean not null default false,
  response text check (response in ('yes', 'no')),
  response_note text check (char_length(response_note) <= 200),
  responded_at timestamptz,
  attendance text check (attendance in ('present', 'late', 'absent', 'excused')),
  primary key (event_id, player_id)
);
create index synq_event_players_player_idx on public.synq_event_players (player_id);

/* El id lo pone el móvil: reenviar un tanto tras perder la cobertura no lo suma dos veces. */
create table public.synq_event_scores (
  id uuid primary key,
  event_id uuid not null references public.synq_events (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  points integer not null check (points between 1 and 3),
  period integer not null check (period between 1 and 20),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index synq_event_scores_event_idx on public.synq_event_scores (event_id, created_at);

create table public.synq_announcements (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.synq_clubs (id) on delete cascade,
  team_id uuid references public.synq_teams (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index synq_announcements_club_idx on public.synq_announcements (club_id, created_at desc);

create table public.synq_registration_forms (
  club_id uuid primary key references public.synq_clubs (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  title text not null check (char_length(title) between 1 and 120),
  intro text check (char_length(intro) <= 2000),
  payment_instructions text check (char_length(payment_instructions) <= 2000),
  privacy_text text check (char_length(privacy_text) <= 6000),
  open boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint synq_registration_forms_privacy check (not open or coalesce(char_length(trim(privacy_text)), 0) >= 40)
);

create table public.synq_registrations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.synq_clubs (id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 80),
  birth_date date not null,
  sport text not null,
  is_minor boolean not null,
  contact_first_name text not null check (char_length(contact_first_name) between 1 and 60),
  contact_last_name text not null check (char_length(contact_last_name) between 1 and 80),
  contact_email text not null check (char_length(contact_email) <= 160),
  contact_phone text not null check (char_length(contact_phone) <= 30),
  notes text check (char_length(notes) <= 500),
  image_consent boolean not null default false,
  privacy_text text not null,
  privacy_accepted_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'accepted')),
  player_id uuid references public.synq_players (id) on delete set null,
  created_at timestamptz not null default now()
);
create index synq_registrations_club_idx on public.synq_registrations (club_id, created_at desc);

/* Foto fija del mes para que SynqAI facture al club. La escribe solo el servidor. */
/* Máximo que paga el club al mes. Nulo: sin tope. */
alter table public.synq_clubs add column synq_monthly_cap_eur numeric(7, 2)
  check (synq_monthly_cap_eur > 0);

create or replace function public.synq_clubs_guard_commercial()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.synq_rate_per_user_eur is distinct from old.synq_rate_per_user_eur
    or new.synq_monthly_cap_eur is distinct from old.synq_monthly_cap_eur
    or new.is_founding is distinct from old.is_founding
    or new.founding_until is distinct from old.founding_until
    or new.slug is distinct from old.slug
  ) then
    raise exception 'commercial_fields_locked' using errcode = '42501';
  end if;
  return new;
end;
$$;

create table public.synq_monthly_usage (
  club_id uuid not null references public.synq_clubs (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  active_players integer not null,
  rate_eur numeric(4, 2) not null,
  cap_eur numeric(7, 2),
  amount_eur numeric(10, 2) not null,
  free boolean not null,
  closed_at timestamptz not null default now(),
  primary key (club_id, month)
);

-- ---------------------------------------------------------------------------
-- 2. Marcador: se calcula siempre a partir de los tantos
-- ---------------------------------------------------------------------------
create or replace function public.synq_event_recompute()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_home integer;
  v_away integer;
  v_sets_home integer;
  v_sets_away integer;
  v_periods jsonb;
begin
  if not new.scored_live then
    return new;
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object('period', p.period, 'home', p.home, 'away', p.away) order by p.period), '[]'::jsonb),
    coalesce(sum(p.home), 0),
    coalesce(sum(p.away), 0),
    count(*) filter (where p.home > p.away and (p.period < new.current_period or new.status = 'finished')),
    count(*) filter (where p.away > p.home and (p.period < new.current_period or new.status = 'finished'))
  into v_periods, v_home, v_away, v_sets_home, v_sets_away
  from (
    select s.period,
      coalesce(sum(s.points) filter (where s.side = 'home'), 0)::integer as home,
      coalesce(sum(s.points) filter (where s.side = 'away'), 0)::integer as away
    from public.synq_event_scores s
    where s.event_id = new.id
    group by s.period
  ) p;

  new.periods := v_periods;
  -- En voleibol el resultado son los sets ganados, no los puntos.
  new.score_home := case when new.sport = 'volleyball' then v_sets_home else v_home end;
  new.score_away := case when new.sport = 'volleyball' then v_sets_away else v_away end;
  return new;
end;
$$;
create trigger synq_event_recompute
  before update on public.synq_events
  for each row execute function public.synq_event_recompute();

create or replace function public.synq_event_score_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.synq_events set scored_live = true where id = coalesce(new.event_id, old.event_id);
  return null;
end;
$$;
create trigger synq_event_score_changed
  after insert or delete on public.synq_event_scores
  for each row execute function public.synq_event_score_changed();

-- ---------------------------------------------------------------------------
-- 3. Permisos
-- ---------------------------------------------------------------------------
/* Equipos del usuario: todos los del club si gestiona la cantera; si no, los asignados. */
create or replace function public.synq_user_managed_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id from public.synq_teams t
  where t.club_id in (select public.synq_user_clubs_can('cantera'))
  union
  select public.synq_user_team_ids();
$$;

alter table public.synq_events enable row level security;
alter table public.synq_event_players enable row level security;
alter table public.synq_event_scores enable row level security;
alter table public.synq_announcements enable row level security;
alter table public.synq_registration_forms enable row level security;
alter table public.synq_registrations enable row level security;
alter table public.synq_monthly_usage enable row level security;

create policy synq_events_staff on public.synq_events for select to authenticated
  using (club_id in (select public.synq_user_club_ids()));
create policy synq_events_family on public.synq_events for select to authenticated
  using (team_id in (select public.synq_user_family_team_ids()));
create policy synq_events_manage on public.synq_events for all to authenticated
  using (team_id in (select public.synq_user_managed_team_ids()))
  with check (
    team_id in (select public.synq_user_managed_team_ids())
    and club_id = (select t.club_id from public.synq_teams t where t.id = team_id)
  );

create policy synq_event_players_manage on public.synq_event_players for all to authenticated
  using (event_id in (select e.id from public.synq_events e where e.team_id in (select public.synq_user_managed_team_ids())))
  with check (
    club_id = (
      select e.club_id from public.synq_events e
      where e.id = event_id and e.team_id in (select public.synq_user_managed_team_ids())
    )
    and club_id = (select p.club_id from public.synq_players p where p.id = player_id)
  );
/* La familia no ve la convocatoria hasta que se publica. */
create policy synq_event_players_family on public.synq_event_players for select to authenticated
  using (
    player_id in (select public.synq_user_linked_player_ids())
    and event_id in (
      select e.id from public.synq_events e where e.kind <> 'match' or e.callup_published_at is not null
    )
  );

create policy synq_event_scores_manage on public.synq_event_scores for all to authenticated
  using (event_id in (select e.id from public.synq_events e where e.team_id in (select public.synq_user_managed_team_ids())))
  with check (event_id in (select e.id from public.synq_events e where e.team_id in (select public.synq_user_managed_team_ids())));

create policy synq_announcements_staff on public.synq_announcements for select to authenticated
  using (club_id in (select public.synq_user_club_ids()));
create policy synq_announcements_family on public.synq_announcements for select to authenticated
  using (
    (team_id is null and club_id in (select public.synq_user_family_club_ids()))
    or team_id in (select public.synq_user_family_team_ids())
  );
create policy synq_announcements_manage on public.synq_announcements for all to authenticated
  using (
    club_id in (select public.synq_user_clubs_can('cantera'))
    or team_id in (select public.synq_user_managed_team_ids())
  )
  with check (
    (team_id is null and club_id in (select public.synq_user_clubs_can('cantera')))
    or (
      team_id in (select public.synq_user_managed_team_ids())
      and club_id = (select t.club_id from public.synq_teams t where t.id = team_id)
    )
  );

create policy synq_registration_forms_manage on public.synq_registration_forms for all to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')))
  with check (club_id in (select public.synq_user_clubs_can('cantera')));
/* Las solicitudes las crea el servidor tras validarlas; el club solo las revisa. */
create policy synq_registrations_read on public.synq_registrations for select to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')));
create policy synq_registrations_update on public.synq_registrations for update to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')))
  with check (club_id in (select public.synq_user_clubs_can('cantera')));
create policy synq_registrations_delete on public.synq_registrations for delete to authenticated
  using (club_id in (select public.synq_user_clubs_can('cantera')));

create policy synq_monthly_usage_read on public.synq_monthly_usage for select to authenticated
  using (club_id in (select public.synq_user_clubs_can('club')));

-- ---------------------------------------------------------------------------
-- 4. Respuesta de la familia
-- ---------------------------------------------------------------------------
create or replace function public.synq_respond_event(
  p_event uuid, p_player uuid, p_response text, p_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.synq_events;
begin
  if p_response not in ('yes', 'no') or p_player not in (select public.synq_user_linked_player_ids()) then
    return 'forbidden';
  end if;

  select e.* into v_event from public.synq_events e where e.id = p_event;
  if v_event.id is null or not exists (
    select 1 from public.synq_players p
    where p.id = p_player and p.club_id = v_event.club_id and (
      p.team_id = v_event.team_id
      or exists (
        select 1 from public.synq_player_team_memberships m
        where m.player_id = p.id and m.team_id = v_event.team_id and m.active
      )
    )
  ) then
    return 'forbidden';
  end if;
  if v_event.status <> 'scheduled' or v_event.starts_at <= now() then
    return 'closed';
  end if;

  if v_event.kind = 'match' then
    update public.synq_event_players
    set response = p_response, response_note = left(nullif(trim(p_note), ''), 200), responded_at = now()
    where event_id = p_event and player_id = p_player and called and v_event.callup_published_at is not null;
    if not found then
      return 'not_called';
    end if;
  else
    insert into public.synq_event_players (event_id, player_id, club_id, response, response_note, responded_at)
    values (p_event, p_player, v_event.club_id, p_response, left(nullif(trim(p_note), ''), 200), now())
    on conflict (event_id, player_id) do update
    set response = excluded.response, response_note = excluded.response_note, responded_at = excluded.responded_at;
  end if;
  return 'ok';
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Recuento para facturar al club
-- ---------------------------------------------------------------------------
create or replace function public.synq_club_usage()
returns table (
  club_id uuid, name text, active_players bigint, rate_eur numeric, cap_eur numeric, founding_until timestamptz, is_founding boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.name, count(p.id) filter (where p.active), c.synq_rate_per_user_eur,
    c.synq_monthly_cap_eur, c.founding_until, c.is_founding
  from public.synq_clubs c
  left join public.synq_players p on p.club_id = c.id
  group by c.id
  order by c.name;
$$;

revoke execute on function public.synq_user_managed_team_ids() from public, anon;
revoke execute on function public.synq_respond_event(uuid, uuid, text, text) from public, anon;
revoke execute on function public.synq_club_usage() from public, anon, authenticated;
grant execute on function public.synq_user_managed_team_ids() to authenticated;
grant execute on function public.synq_respond_event(uuid, uuid, text, text) to authenticated;
grant execute on function public.synq_club_usage() to service_role;

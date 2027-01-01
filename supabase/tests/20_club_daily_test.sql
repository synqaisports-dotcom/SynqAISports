\set QUIET on
begin;

create function pg_temp.login(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
end $$;
create function pg_temp.ok(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is not true then raise exception 'FALLA: %', label; end if;
end $$;
create function pg_temp.try(command text) returns integer language plpgsql as $$
declare n integer;
begin
  execute command;
  get diagnostics n = row_count;
  return n;
exception when insufficient_privilege or check_violation then
  return -1;
end $$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'director@uno.test', now()),
  ('a0000000-0000-0000-0000-000000000002', 'entrenador@uno.test', now()),
  ('a0000000-0000-0000-0000-000000000003', 'director@dos.test', now()),
  ('a0000000-0000-0000-0000-000000000004', 'madre@uno.test', now()),
  ('a0000000-0000-0000-0000-000000000006', 'tesorera@uno.test', now());
insert into public.synq_clubs (id, name, slug) values
  ('c0000000-0000-0000-0000-000000000001', 'Uno', 'uno'),
  ('c0000000-0000-0000-0000-000000000002', 'Dos', 'dos');
insert into public.synq_club_people (id, club_id, full_name) values
  ('b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Entrenador');
insert into public.synq_staff (club_id, user_id, role, person_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'admin', null),
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'coach', 'b0000000-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000006', 'treasurer', null),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'admin', null);
insert into public.synq_teams (id, club_id, name, category, sport) values
  ('70000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Alevín A', 'Alevín', 'volleyball'),
  ('70000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Cadete A', 'Cadete', 'basketball'),
  ('70000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', 'Alevín Dos', 'Alevín', 'football');
insert into public.synq_person_assignments (club_id, person_id, team_id, assignment_role) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', 'coach');
insert into public.synq_players (id, club_id, team_id, display_name, is_minor, active) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Hija', true, true),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Compañera', true, true),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'Cadete', true, false),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000003', 'Del dos', true, true);
insert into public.synq_family_accounts (id, club_id, user_id, email, status) values
  ('fa000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 'madre@uno.test', 'active');
insert into public.synq_family_player_links (club_id, family_account_id, player_id) values
  ('c0000000-0000-0000-0000-000000000001', 'fa000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001');

create function pg_temp.event(id text, club text, team text, kind text, sport text) returns integer language sql as $$
  select pg_temp.try(format(
    $q$insert into public.synq_events (id, club_id, team_id, kind, sport, opponent, starts_at, ends_at)
    values (%L, %L, %L, %L, %L, 'Rival', now() + interval '1 day', now() + interval '1 day 2 hours')$q$, id, club, team, kind, sport));
$$;

-- Entrenador: solo su equipo
set local role authenticated;
select pg_temp.login('a0000000-0000-0000-0000-000000000002');
select pg_temp.ok(pg_temp.event('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'match', 'volleyball') = 1, 'entrenador crea partido de su equipo');
select pg_temp.ok(pg_temp.event('e0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'training', 'volleyball') = 1, 'entrenador crea entreno');
select pg_temp.ok(pg_temp.event('e0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'match', 'basketball') = -1, 'entrenador no crea partidos de otro equipo');
select pg_temp.ok(pg_temp.event('e0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', 'other', 'volleyball') = -1, 'el equipo debe ser del club');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_event_players (event_id, player_id, club_id, called) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', true),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', true)$q$) = 2, 'entrenador convoca');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_event_players (event_id, player_id, club_id) values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001')$q$) = -1, 'no convoca a jugadores de otro club');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_announcements (club_id, team_id, title, body) values ('c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Equipo', 'Hola')$q$) = 1, 'entrenador avisa a su equipo');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_announcements (club_id, title, body) values ('c0000000-0000-0000-0000-000000000001', 'Club', 'Hola')$q$) = -1, 'entrenador no avisa a todo el club');
select pg_temp.ok((select count(*) from public.synq_registrations) = 0, 'entrenador no ve inscripciones');

-- Familia
select pg_temp.login('a0000000-0000-0000-0000-000000000004');
select pg_temp.ok((select count(*) from public.synq_events) = 2, 'familia ve la agenda de su equipo');
select pg_temp.ok((select count(*) from public.synq_event_players) = 0, 'familia no ve la convocatoria sin publicar');
select pg_temp.ok(public.synq_respond_event('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'yes') = 'not_called', 'no responde antes de publicar');
select pg_temp.ok(public.synq_respond_event('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'no', 'Examen') = 'ok', 'avisa de que falta al entreno');
select pg_temp.ok(public.synq_respond_event('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'no') = 'forbidden', 'no responde por otra jugadora');
select pg_temp.ok(pg_temp.try($q$update public.synq_event_players set attendance = 'present'$q$) = 0, 'familia no cambia la asistencia');
select pg_temp.ok(pg_temp.try($q$update public.synq_events set score_home = 9$q$) = 0, 'familia no cambia el resultado');
select pg_temp.ok((select count(*) from public.synq_announcements) = 1, 'familia ve el aviso de su equipo');

select pg_temp.login('a0000000-0000-0000-0000-000000000002');
update public.synq_events set callup_published_at = now() where id = 'e0000000-0000-0000-0000-000000000001';
select pg_temp.login('a0000000-0000-0000-0000-000000000004');
select pg_temp.ok(public.synq_respond_event('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'yes') = 'ok', 'confirma tras publicar');
select pg_temp.ok((select count(*) from public.synq_event_players where event_id = 'e0000000-0000-0000-0000-000000000001') = 1, 'solo ve a su hija en la convocatoria');

-- Marcador por sets, con reenvío
select pg_temp.login('a0000000-0000-0000-0000-000000000002');
create function pg_temp.score(n integer, side text, points integer, period integer) returns void language sql as $$
  insert into public.synq_event_scores (id, event_id, side, points, period)
  values (('50000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'e0000000-0000-0000-0000-000000000001', side, points, period)
  on conflict (id) do nothing;
$$;
select pg_temp.score(1, 'home', 1, 1), pg_temp.score(2, 'home', 1, 1), pg_temp.score(2, 'home', 1, 1), pg_temp.score(3, 'away', 1, 1);
create function pg_temp.result() returns text language sql as $$
  select score_home || '-' || score_away from public.synq_events where id = 'e0000000-0000-0000-0000-000000000001';
$$;
select pg_temp.ok(pg_temp.result() = '0-0', 'set en juego no cuenta');
select pg_temp.ok((select periods -> 0 ->> 'home' from public.synq_events where id = 'e0000000-0000-0000-0000-000000000001') = '2', 'un tanto reenviado no suma dos veces');
update public.synq_events set current_period = 2 where id = 'e0000000-0000-0000-0000-000000000001';
select pg_temp.ok(pg_temp.result() = '1-0', 'set cerrado cuenta');
select pg_temp.score(4, 'away', 1, 2);
update public.synq_events set status = 'finished' where id = 'e0000000-0000-0000-0000-000000000001';
select pg_temp.ok(pg_temp.result() = '1-1', 'al terminar cuenta el último set');
delete from public.synq_event_scores where id = '50000000-0000-0000-0000-000000000004';
select pg_temp.ok(pg_temp.result() = '1-0', 'deshacer recalcula');

-- Director: baloncesto suma puntos; otro club no ve nada
select pg_temp.login('a0000000-0000-0000-0000-000000000001');
select pg_temp.ok(pg_temp.event('e0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'match', 'basketball') = 1, 'director crea partido de cualquier equipo');
insert into public.synq_event_scores (id, event_id, side, points, period) values
  (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000005', 'home', 3, 1),
  (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000005', 'home', 2, 2),
  (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000005', 'away', 1, 2);
select pg_temp.ok((select score_home = 5 and score_away = 1 from public.synq_events where id = 'e0000000-0000-0000-0000-000000000005'), 'baloncesto suma puntos');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_registration_forms (club_id, title, open) values ('c0000000-0000-0000-0000-000000000001', 'Temporada', true)$q$) = -1, 'no se abre la inscripción sin texto de privacidad');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_registrations (club_id, first_name, last_name, birth_date, sport, is_minor, contact_first_name, contact_last_name, contact_email, contact_phone, privacy_text) values ('c0000000-0000-0000-0000-000000000001', 'A', 'B', '2015-01-01', 'football', true, 'C', 'D', 'c@d.test', '600000000', 'x')$q$) = -1, 'las inscripciones solo entran por el servidor');
select pg_temp.ok(pg_temp.try($q$select * from public.synq_club_usage()$q$) = -1, 'el club no consulta el uso de los demás');
select pg_temp.ok(pg_temp.try($q$update public.synq_clubs set synq_monthly_cap_eur = 1 where slug = 'uno'$q$) = -1, 'el club no cambia su tope');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_monthly_usage (club_id, month, active_players, rate_eur, amount_eur, free) values ('c0000000-0000-0000-0000-000000000001', '2027-01-01', 0, 0, 0, true)$q$) = -1, 'el club no escribe su recuento');

select pg_temp.login('a0000000-0000-0000-0000-000000000003');
select pg_temp.ok((select count(*) from public.synq_events) = 0 and (select count(*) from public.synq_announcements) = 0, 'otro club no ve la agenda ni los avisos');
select pg_temp.login('a0000000-0000-0000-0000-000000000006');
select pg_temp.ok((select count(*) from public.synq_events) = 3, 'tesorería ve la agenda');
select pg_temp.ok((select count(*) from public.synq_event_players) = 0, 'tesorería no ve los motivos de ausencia');

reset role; set local role anon;
select pg_temp.login(null);
select pg_temp.ok((select count(*) from public.synq_events) = 0, 'anónimo no lee la agenda');
select pg_temp.ok(pg_temp.try($q$select public.synq_respond_event('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'yes')$q$) = -1, 'anónimo no responde');

reset role; set local role service_role;
select pg_temp.ok((select active_players from public.synq_club_usage() where name = 'Uno') = 2, 'solo cuentan los jugadores activos');
select pg_temp.ok(pg_temp.try($q$update public.synq_clubs set synq_monthly_cap_eur = 20 where slug = 'uno'$q$) = 1, 'SynqAI fija el tope');
select pg_temp.ok((select cap_eur from public.synq_club_usage() where name = 'Uno') = 20, 'el recuento lleva el tope');

rollback;

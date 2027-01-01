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
/* Ejecuta la orden y devuelve las filas afectadas, o -1 si la base de datos la rechaza. */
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
  ('a0000000-0000-0000-0000-000000000005', 'otra@uno.test', null);
insert into public.synq_clubs (id, name, slug, invite_code) values
  ('c0000000-0000-0000-0000-000000000001', 'Uno', 'uno', 'UNO11111'),
  ('c0000000-0000-0000-0000-000000000002', 'Dos', 'dos', 'DOS22222');
insert into public.synq_club_people (id, club_id, full_name) values
  ('b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Entrenador'),
  ('b0000000-0000-0000-0000-000000000009', 'c0000000-0000-0000-0000-000000000001', 'Tesorera');
insert into public.synq_staff (club_id, user_id, role, person_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'admin', null),
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'coach', 'b0000000-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'admin', null);
insert into public.synq_teams (id, club_id, name, category) values
  ('70000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Alevín A', 'Alevín'),
  ('70000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Cadete A', 'Cadete'),
  ('70000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', 'Alevín Dos', 'Alevín');
insert into public.synq_person_assignments (club_id, person_id, team_id, assignment_role) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', 'coach');
insert into public.synq_players (id, club_id, team_id, display_name, is_minor, guardians_json) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Hija', true, '[{"email":"Madre@uno.test"}]'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'Hijo', true, '[{"email":"madre@uno.test"}]'),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'Ajeno', true, '[{"email":"otra@uno.test"}]'),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000003', 'Del dos', true, null);
insert into public.synq_facilities (id, club_id, name, reservation_capacity, booking_mode) values
  ('f0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Gimnasio', 1, 'instant'),
  ('f0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Fisio', 1, 'approval');
insert into public.synq_tournaments (id, club_id, name, slug, public_enabled, status)
  values ('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Copa', 'copa', true, 'in_progress');
insert into storage.objects (bucket_id, name) values
  ('club-private', 'c0000000-0000-0000-0000-000000000001/players/d0000000-0000-0000-0000-000000000001/documents/1.pdf'),
  ('club-private', 'c0000000-0000-0000-0000-000000000001/players/d0000000-0000-0000-0000-000000000003/documents/2.pdf'),
  ('club-private', 'c0000000-0000-0000-0000-000000000001/people/b0000000-0000-0000-0000-000000000009/documents/3.pdf'),
  ('club-media', 'c0000000-0000-0000-0000-000000000001/logo.png');

-- Sin sesión
set local role anon;
select pg_temp.login(null);
select pg_temp.ok((select count(*) from public.synq_players) = 0, 'anónimo no ve jugadores');
select pg_temp.ok((select count(*) from public.synq_tournaments) = 0, 'anónimo no lee torneos directamente');
select pg_temp.ok((select count(*) from public.synq_tournament_teams) = 0, 'anónimo no ve contactos ni plantillas de torneo');
select pg_temp.ok((select count(*) from public.synq_signage_devices) = 0, 'anónimo no ve tokens de pantallas');
select pg_temp.ok((select count(*) from storage.objects) = 0, 'anónimo no lista archivos');
select pg_temp.ok(pg_temp.try($q$delete from storage.objects$q$) = 0, 'anónimo no borra archivos');
select pg_temp.ok(pg_temp.try($q$insert into storage.objects (bucket_id, name) values ('club-media', 'x/y.png')$q$) = -1, 'anónimo no sube archivos');
select pg_temp.ok(pg_temp.try($q$select public.synq_join_club('UNO11111', 'madre@uno.test')$q$) = -1, 'el alta con código no se llama desde el navegador');

-- Director
reset role; set local role authenticated;
select pg_temp.login('a0000000-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*) from public.synq_players) = 3, 'director ve solo su club');
select pg_temp.ok((select count(*) from public.synq_staff) = 2, 'director ve los usuarios de su club');
select pg_temp.ok(pg_temp.try($q$update public.synq_clubs set name = 'Uno CF' where slug = 'uno'$q$) = 1, 'director edita su club');
select pg_temp.ok(pg_temp.try($q$update public.synq_clubs set synq_rate_per_user_eur = 0 where slug = 'uno'$q$) = -1, 'director no cambia la tarifa');
select pg_temp.ok(pg_temp.try($q$update public.synq_clubs set name = 'X' where slug = 'dos'$q$) = 0, 'director no toca otro club');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_club_materials (club_id, name, category) values ('c0000000-0000-0000-0000-000000000001', 'Conos', 'training')$q$) = 1, 'material utilizable');
select pg_temp.ok(pg_temp.try($q$delete from public.synq_staff where user_id = 'a0000000-0000-0000-0000-000000000001'$q$) = 0, 'director no se borra a sí mismo');

-- Entrenador
select pg_temp.login('a0000000-0000-0000-0000-000000000002');
select pg_temp.ok((select count(*) from public.synq_players) = 1, 'entrenador ve solo a sus jugadores');
select pg_temp.ok((select count(*) from public.synq_club_people) = 1, 'entrenador no ve la ficha del resto del personal');
select pg_temp.ok((select count(*) from storage.objects) = 1, 'entrenador solo ve documentos de sus jugadores');
select pg_temp.ok(pg_temp.try($q$update public.synq_players set display_name = 'X'$q$) = 0, 'entrenador no edita fichas');
select pg_temp.ok(pg_temp.try($q$delete from public.synq_teams$q$) = 0, 'entrenador no borra equipos');
select pg_temp.ok(pg_temp.try($q$update public.synq_staff set role = 'admin'$q$) = 0, 'entrenador no se asciende');
select pg_temp.ok(pg_temp.try($q$insert into public.synq_exercises (club_id, title) values ('c0000000-0000-0000-0000-000000000001', 'X')$q$) = -1, 'entrenador no cambia la metodología');

-- Familia: alta, activación y alcance
reset role; set local role service_role;
select pg_temp.ok(public.synq_join_club('uno11111', 'MADRE@uno.test', 'Madre') = 'ok', 'alta con código');
select pg_temp.ok(public.synq_join_club('uno11111', 'nadie@uno.test') = 'email_not_registered', 'email desconocido rechazado');
select pg_temp.ok(public.synq_join_club('uno11111', 'otra@uno.test') = 'ok', 'segunda familia');
reset role; set local role authenticated;
select pg_temp.login('a0000000-0000-0000-0000-000000000005');
select pg_temp.ok(public.synq_activate_family_accounts() = 0, 'un email sin verificar no activa la cuenta');
select pg_temp.login('a0000000-0000-0000-0000-000000000004');
select pg_temp.ok((select count(*) from public.synq_players) = 0, 'familia sin activar no ve nada');
select pg_temp.ok(public.synq_activate_family_accounts() = 1, 'activación');
select pg_temp.ok((select count(*) from public.synq_players) = 2, 'familia ve a sus dos hijos y a nadie más');
select pg_temp.ok((select count(*) from public.synq_clubs) = 0, 'familia no lee la ficha comercial del club');
select pg_temp.ok((select name from public.synq_family_club('c0000000-0000-0000-0000-000000000001')) = 'Uno CF', 'familia ve el nombre del club');
select pg_temp.ok(pg_temp.try($q$update public.synq_family_accounts set club_id = 'c0000000-0000-0000-0000-000000000002'$q$) = 0, 'familia no se cambia de club');
select pg_temp.ok((select count(*) from storage.objects) = 1, 'familia solo ve los documentos de sus hijos');

-- Reservas
create function pg_temp.book(facility text, player text, state text) returns integer language sql as $$
  select pg_temp.try(format(
    $q$insert into public.synq_facility_reservations (club_id, facility_id, player_id, booked_by_family_account_id, start_at, end_at, status, booking_source)
    values ('c0000000-0000-0000-0000-000000000001', %L, %L, (select id from public.synq_family_accounts limit 1), '2030-01-01 10:00+00', '2030-01-01 11:00+00', %L, 'families_web')$q$,
    facility, player, state));
$$;
select pg_temp.ok(pg_temp.book('f0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003', 'confirmed') = -1, 'no reserva para un menor ajeno');
select pg_temp.ok(pg_temp.book('f0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'confirmed') = -1, 'no se autoconfirma una cita de fisio');
select pg_temp.ok(pg_temp.book('f0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'confirmed') = 1, 'reserva instantánea');
select pg_temp.ok(pg_temp.book('f0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'confirmed') = -1, 'aforo completo');
select pg_temp.ok((select count(*) from public.synq_facility_busy('f0000000-0000-0000-0000-000000000001')) = 1, 've el hueco ocupado');
select pg_temp.ok(pg_temp.try($q$update public.synq_facility_reservations set status = 'cancelled'$q$) = 1, 'cancela su reserva');

rollback;

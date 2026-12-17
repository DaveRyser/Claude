-- Prüft die Regeln direkt in der Datenbank: Uhrzeiten und wer was darf. Bricht bei der ersten Abweichung ab.
\set QUIET on
create or replace function pg_temp.gleich(was text, ist text, soll text) returns void language plpgsql as $$ begin if ist is distinct from soll then raise exception '% : % statt %', was, ist, soll; end if; end $$;
create or replace function pg_temp.als(n int, q text) returns text language plpgsql as $$ declare r text; begin
  perform set_config('request.jwt.claim.sub', case when n > 0 then '00000000-0000-4000-8000-00000000000' || n else '' end, true);
  execute 'set local role ' || case when n > 0 then 'authenticated' else 'anon' end;
  begin execute q into r; exception when insufficient_privilege then r := 'verboten'; end; reset role; return r; end $$;
select pg_temp.gleich(tag || ' ' || uhr || ' ' || coalesce(e, '-') || ' ' || n, private.status((tag || ' 19:30 Europe/Zurich')::timestamptz, e, n, (tag || ' ' || uhr || ' Europe/Zurich')::timestamptz), soll)
from unnest(array['2026-12-22', '2027-03-28', '2027-07-06']) tag, (values
  ('11:59', null, 10, 'offen'), ('12:00', null, 9, 'wartet'), ('12:00', null, 10, 'statt'), ('12:00', 'zugesagt', 0, 'statt'), ('17:59', null, 9, 'wartet'), ('18:00', null, 0, 'statt'),
  ('08:00', 'abgesagt', 12, 'abgesagt'), ('18:30', 'abgesagt', 12, 'abgesagt')) v(uhr, e, n, soll);
select pg_temp.gleich('Beginn', min((starts_at at time zone 'Europe/Zurich')::time)::text || max((ends_at at time zone 'Europe/Zurich')::time)::text, '19:30:0021:00:00') from public.trainings;
insert into auth.users (id, email) select ('00000000-0000-4000-8000-00000000000' || i)::uuid, i || '@test' from generate_series(1, 3) i;
insert into public.profiles (id, name, number, team, role) values ('00000000-0000-4000-8000-000000000001', 'Coach', 1, 'black', 'coach'), ('00000000-0000-4000-8000-000000000002', 'Mitglied', 2, 'black', 'mitglied'), ('00000000-0000-4000-8000-000000000003', 'Andere', 3, 'white', 'mitglied');
insert into public.trainings (team, starts_at, ends_at, place) values ('black', now() + interval '3 days', now() + interval '4 days', 'A'), ('white', now() + interval '3 days', now() + interval '4 days', 'B'), ('black', now() - interval '1 hour', now() + interval '1 hour', 'C');
select pg_temp.gleich(was, pg_temp.als(n, replace(replace(replace(q, '$A', a::text), '$B', b::text), '$C', c::text)), soll) from
  (select (select id from public.trainings where place = 'A') a, (select id from public.trainings where place = 'B') b, (select id from public.trainings where place = 'C') c) t,
  (values (1, 'Mitglied sagt ab', 2, 'select public.decide($A, ''abgesagt'')', 'kein_coach'), (2, 'ohne Login', 0, 'select public.decide($A, ''abgesagt'')', 'verboten'), (3, 'ohne Login lesen', 0, 'select public.overview()', 'verboten'),
    (4, 'Rolle ändern', 2, 'update public.profiles set role = ''coach'' returning role', 'verboten'), (5, 'Training direkt ändern', 1, 'update public.trainings set place = '''' returning place', 'verboten'), (6, 'Passwort lesen', 2, 'select hash from private.club', 'verboten'),
    (7, 'anderes Team absagen', 1, 'select public.decide($B, ''abgesagt'')', 'nicht_gefunden'), (8, 'Unsinn', 1, 'select public.decide($A, ''x'')', 'nicht_gefunden'), (9, 'läuft schon', 1, 'select public.decide($C, ''abgesagt'')', 'vorbei'),
    (10, 'anderes Team lesen', 3, 'select count(*) from public.profiles', '1'), (11, 'anmelden', 2, 'select public.vote($A, true)', 'ok'), (12, 'absagen', 1, 'select public.decide($A, ''abgesagt'')', 'ok'), (13, 'abgesagt ist zu', 2, 'select public.vote($A, false)', 'abgesagt'),
    (14, 'zurücknehmen', 1, 'select public.decide($A, null)', 'ok'), (15, 'Antwort noch da', 2, 'select coming from public.votes where training_id = $A', 'true')) v(nr, was, n, q, soll);
\echo Regeln: alles ok

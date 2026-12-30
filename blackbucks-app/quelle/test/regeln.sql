-- Prüft die Regeln direkt in der Datenbank: Uhrzeiten und wer was darf. Bricht bei der ersten Abweichung ab.
\set QUIET on
create or replace function pg_temp.gleich(was text, ist text, soll text) returns void language plpgsql as $$ begin if ist is distinct from soll then raise exception '% : % statt %', was, ist, soll; end if; end $$;
create or replace function pg_temp.als(n int, q text) returns text language plpgsql as $$ declare r text; begin
  perform set_config('request.jwt.claim.sub', case when n > 0 then '00000000-0000-4000-8000-00000000000' || n else '' end, true);
  perform set_config('request.jwt.claims', case when n > 0 then json_build_object('sub', '00000000-0000-4000-8000-00000000000' || n, 'role', 'authenticated', 'aal', coalesce(nullif(current_setting('test.aal', true), ''), 'aal2'))::text else '' end, true);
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
    (7, 'anderes Team: alle Coaches dürfen (Schritt 13)', 1, 'select public.decide($B, null)', 'ok'), (8, 'Unsinn', 1, 'select public.decide($A, ''x'')', 'nicht_gefunden'), (9, 'läuft schon', 1, 'select public.decide($C, ''abgesagt'')', 'vorbei'),
    (10, 'Profile direkt lesen', 3, 'select count(*) from public.profiles', 'verboten'), (11, 'anmelden', 2, 'select public.vote($A, true)', 'ok'), (12, 'absagen', 1, 'select public.decide($A, ''abgesagt'')', 'ok'), (13, 'abgesagt ist zu', 2, 'select public.vote($A, false)', 'abgesagt'),
    (14, 'zurücknehmen', 1, 'select public.decide($A, null)', 'ok'), (15, 'Antwort noch da', 2, 'select x->>''mine'' from json_array_elements(public.overview()->''trainings'') x where x->>''id'' = ''$A''', 'true'), (16, 'Antworten direkt lesen', 2, 'select count(*) from public.votes', 'verboten')) v(nr, was, n, q, soll);
-- Schritt 3: Anmeldeschluss am Vortag, wenn das Training vor 18:00 beginnt
select pg_temp.gleich('Schluss ' || s, to_char(private.closes_at((s || ' Europe/Zurich')::timestamptz) at time zone 'Europe/Zurich', 'YYYY-MM-DD HH24:MI'), soll)
from (values ('2026-12-22 19:30', '2026-12-22 12:00'), ('2026-12-22 18:00', '2026-12-22 12:00'), ('2026-12-26 17:59', '2026-12-25 12:00'), ('2027-01-01 10:00', '2026-12-31 12:00'), ('2027-03-28 10:00', '2027-03-27 12:00'), ('2027-03-28 19:30', '2027-03-28 12:00')) v(s, soll);
create or replace function pg_temp.tag(n int) returns text language sql as $$ select quote_literal(((now() at time zone 'Europe/Zurich')::date + n)::text) $$;
select pg_temp.gleich(was, pg_temp.als(n, replace(replace(replace(q, '$A', a::text), '$B', b::text), '$C', c::text)), soll) from
  (select (select id from public.trainings where place = 'A') a, (select id from public.trainings where place = 'B') b, (select id from public.trainings where place = 'C') c) t,
  (values (1, 'Mitglied erstellt', 2, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'')->>''r''', 'kein_coach'), (2, 'Mitglied ändert', 2, 'select public.change_training($A, ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'')', 'kein_coach'),
    (3, 'Mitglied löscht', 2, 'select public.remove_training($A)->>''r''', 'kein_coach'), (4, 'ohne Login erstellen', 0, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'')', 'verboten'), (5, 'ohne Login löschen', 0, 'select public.remove_training($A)', 'verboten'),
    (6, 'interne Funktion', 1, 'select private.tidy(''x'')', 'verboten'), (7, 'anderes Team ändern: darf, prüft die Zeit', 1, 'select public.change_training($B, ' || pg_temp.tag(5) || ', ''20:00'', ''20:00'', ''Halle'')', 'zeit'), (8, 'Training, das es nicht gibt', 1, 'select public.remove_training(-1, true)->>''r''', 'nicht_gefunden'),
    (9, 'laufendes ändern', 1, 'select public.change_training($C, ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'')', 'vorbei'), (10, 'laufendes löschen', 1, 'select public.remove_training($C)->>''r''', 'vorbei'),
    (11, 'gestern', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(-1) || ', ''20:00'', ''21:00'', ''Halle'')->>''r''', 'vergangen'), (12, 'Ende vor Beginn', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''20:00'', ''Halle'')->>''r''', 'zeit'),
    (13, 'ohne Ort', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''  '')->>''r''', 'ort'), (14, 'ohne Datum', 1, 'select public.add_trainings_for(''black'', null, ''20:00'', ''21:00'', ''Halle'')->>''r''', 'fehlt'),
    (15, 'letztes vor erstem', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'', ' || pg_temp.tag(4) || ')->>''r''', 'letztes'), (16, 'zu viele', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'', ' || pg_temp.tag(5000) || ')->>''r''', 'zu_weit'),
    (17, 'ganzes Jahr', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:15'', ''21:45'', '' Halle '', ' || pg_temp.tag(369) || ')->>''n''', '53'), (18, 'nochmals', 1, 'select public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:15'', ''21:45'', ''Halle'')->>''r''', 'schon_da'),
    (19, 'alle Zeiten gleich, auch im Sommer', 1, 'select string_agg(distinct (starts_at at time zone ''Europe/Zurich'')::time || ''-'' || (ends_at at time zone ''Europe/Zurich'')::time || place, '','') from public.trainings where place = ''Halle''', '20:15:00-21:45:00Halle'),
    (20, 'nie mehr als 60', 1, 'select json_array_length(public.overview_more(1000)->''trainings'')', '60'), (21, 'normal 5', 1, 'select json_array_length(public.overview()->''trainings'')', '5'),
    (22, 'ab dem dritten löschen', 1, 'select public.remove_training((select id from public.trainings where place = ''Halle'' order by starts_at offset 2 limit 1), true)->>''n''', '51'), (23, 'Rest da', 1, 'select count(*) from public.trainings where place = ''Halle''', '2'),
    (24, 'auf belegte Zeit schieben', 1, 'select public.change_training((select max(id) from public.trainings where place = ''Halle''), ' || pg_temp.tag(5) || ', ''20:15'', ''21:45'', ''Halle'')', 'schon_da'), (25, 'Antwort vor Änderung', 2, 'select public.vote((select min(id) from public.trainings where place = ''Halle''), true)', 'ok'),
    (26, 'nur Ort und Zeit', 1, 'select public.change_training((select min(id) from public.trainings where place = ''Halle''), ' || pg_temp.tag(5) || ', ''20:30'', ''22:00'', ''Halle 2'')', 'ok'), (27, 'Antwort bleibt', 2, 'select count(x->>''mine'') from json_array_elements(public.overview_more(60)->''trainings'') x where x->>''place'' = ''Halle 2''', '1'),
    (28, 'neues Datum', 1, 'select public.change_training((select id from public.trainings where place = ''Halle 2''), ' || pg_temp.tag(6) || ', ''20:30'', ''22:00'', ''Halle 2'')', 'ok'), (29, 'Antwort weg', 2, 'select count(x->>''mine'') from json_array_elements(public.overview_more(60)->''trainings'') x where x->>''place'' = ''Halle 2''', '0')) v(nr, was, n, q, soll)
order by nr;
-- Schritt 4: Rollen. 1 Coach Black, 2 Mitglied Black, 3 Mitglied White, 4 Globaladmin Black, 5 Admin White
insert into auth.users (id, email) select ('00000000-0000-4000-8000-00000000000' || i)::uuid, i || '@test' from generate_series(4, 5) i;
insert into public.profiles (id, name, number, team, role, roles) values ('00000000-0000-4000-8000-000000000004', 'Global', 4, 'black', 'globaladmin', '{}'), ('00000000-0000-4000-8000-000000000005', 'Admin', 5, 'white', 'admin', '{admin}');
delete from public.votes;
create or replace function pg_temp.p(n int) returns text language sql as $$ select '''00000000-0000-4000-8000-00000000000' || n || '''' $$;
create or replace function pg_temp.setze(wer int, wen int, teams text, rollen text) returns text language sql as $$ select pg_temp.als(wer, 'select public.save_person(' || pg_temp.p(wen) || ', ' || quote_literal(teams) || ', ' || quote_literal(rollen) || ', false)') $$;
do $x$
declare a text := (select id from public.trainings where place = 'A'); b text := (select id from public.trainings where place = 'B'); tag text := pg_temp.tag(9);
begin
  perform pg_temp.gleich('Mitglied liest alle', pg_temp.als(2, 'select public.people()'), null), pg_temp.gleich('Coach liest alle', pg_temp.als(1, 'select public.people()'), null),
    pg_temp.gleich('ohne Login alle lesen', pg_temp.als(0, 'select public.people()'), 'verboten'), pg_temp.gleich('ohne Login Rolle geben', pg_temp.setze(0, 2, '{black}', '{admin}'), 'verboten'),
    pg_temp.gleich('Admin liest alle', pg_temp.als(5, 'select json_array_length(public.people())'), '5'), pg_temp.gleich('Coach liest Profile nicht direkt', pg_temp.als(1, 'select string_agg(name, '','' order by name) from public.profiles'), 'verboten');
  perform pg_temp.gleich('Mitglied macht sich zum Admin', pg_temp.setze(2, 2, '{black}', '{admin}'), 'kein_admin'), pg_temp.gleich('Coach macht sich zum Admin', pg_temp.setze(1, 1, '{black}', '{coach,admin}'), 'kein_admin'),
    pg_temp.gleich('Admin ändert Globaladmin', pg_temp.setze(5, 4, '{black}', '{}'), 'globaladmin'), pg_temp.gleich('Admin nimmt sich selbst die Rolle', pg_temp.setze(5, 5, '{white}', '{}'), 'selbst'),
    pg_temp.gleich('Globaladmin als Rolle vergeben', pg_temp.setze(5, 2, '{black}', '{globaladmin}'), 'rolle_unbekannt'), pg_temp.gleich('erfundenes Team', pg_temp.setze(5, 2, '{gold}', '{}'), 'team_weg'),
    pg_temp.gleich('Admin schreibt direkt', pg_temp.als(5, 'update public.profiles set role = ''globaladmin'' returning role'), 'verboten'), pg_temp.gleich('unbekannte Person', pg_temp.setze(5, 9, '{black}', '{}'), 'person_weg');
  perform pg_temp.gleich('White vorher', pg_temp.als(2, 'select public.vote(' || b || ', true)'), 'nicht_gefunden'); perform pg_temp.gleich('beide Teams', pg_temp.setze(5, 2, '{white,black,white}', '{}'), 'ok');
  perform pg_temp.gleich('sieht beide', pg_temp.als(2, 'select string_agg(distinct team, '','' order by team) from public.trainings'), 'black,white'), pg_temp.gleich('antwortet bei White', pg_temp.als(2, 'select public.vote(' || b || ', true)'), 'ok'), pg_temp.gleich('und bei Black', pg_temp.als(2, 'select public.vote(' || a || ', true)'), 'ok');
  perform pg_temp.gleich('White sieht ihn in der Liste, ab Schritt 30 nur, wer dabei ist', pg_temp.als(3, 'select (select json_array_length(x->''people'') from json_array_elements(public.overview()->''trainings'') x where x->>''id'' = ''' || b || ''')'), '1'), pg_temp.gleich('der Admin sieht alle drei', pg_temp.als(5, 'select (select json_array_length(x->''people'') from json_array_elements(public.overview_team(''white'', 60)->''trainings'') x where x->>''id'' = ''' || b || ''')'), '3');
  perform pg_temp.gleich('wieder nur Black', pg_temp.setze(5, 2, '{black}', '{}'), 'ok'); perform pg_temp.gleich('nur die Antwort bei White ist weg', (select string_agg(training_id::text, ',') from public.votes), a);
  perform pg_temp.gleich('wird Coach', pg_temp.setze(5, 2, '{black}', '{coach}'), 'ok'); perform pg_temp.gleich('neuer Coach sagt ab', pg_temp.als(2, 'select public.decide(' || a || ', ''abgesagt'')'), 'ok'), pg_temp.gleich('ab Schritt 13 auch bei White', pg_temp.als(2, 'select public.decide(' || b || ', null)'), 'ok'),
    pg_temp.gleich('Coach gibt keine Rollen', pg_temp.setze(2, 3, '{white}', '{coach}'), 'kein_admin'), pg_temp.gleich('Coach darf für White, prüft den Ort', pg_temp.als(2, 'select public.add_trainings_for(''white'', ' || tag || ', ''20:00'', ''21:00'', ''X'')->>''r'''), 'ort');
  perform pg_temp.gleich('wieder Mitglied', pg_temp.setze(4, 2, '{black}', '{}'), 'ok'); perform pg_temp.gleich('darf nichts mehr', pg_temp.als(2, 'select public.decide(' || a || ', null)'), 'kein_coach');
  perform pg_temp.gleich('Admin erstellt für ' || x, pg_temp.als(5, 'select public.add_trainings_for(''' || x || ''', ' || tag || ', ''20:00'', ''21:00'', ''Zwei'')->>''r'''), 'ok') from unnest(array['black', 'white']) x;
  perform pg_temp.gleich('erfundenes Team', pg_temp.als(5, 'select public.add_trainings_for(''gold'', ' || tag || ', ''20:00'', ''21:00'', ''X'')->>''r'''), 'kein_coach'), pg_temp.gleich('Mitglied schaut White an', pg_temp.als(2, 'select (select string_agg(distinct x->>''team'', '','') from json_array_elements(public.overview_team(''white'', 60)->''trainings'') x)'), 'black'),
    pg_temp.gleich('Admin schaut Black an', pg_temp.als(5, 'select (select string_agg(distinct x->>''team'' || (x->>''member''), '','') from json_array_elements(public.overview_team(''black'', 60)->''trainings'') x)'), 'blackfalse'), pg_temp.gleich('Admin antwortet nicht für Black', pg_temp.als(5, 'select public.vote(' || a || ', true)'), 'nicht_gefunden');
  perform pg_temp.gleich('Globaladmin bleibt es', pg_temp.setze(4, 4, '{black,white}', '{coach}'), 'ok'); perform pg_temp.gleich('Stufe', (select role || teams::text || roles::text from public.profiles where number = 4), 'globaladmin{black,white}{coach}');
end $x$;
-- Schritt 5: Teams, alle Rollen, Kontakte, Tacho
create or replace function pg_temp.sp(wer int, wen int, teams text, rollen text, kontakt boolean default false) returns text language sql as $$ select pg_temp.als(wer, 'select public.save_person(' || pg_temp.p(wen) || ', ' || quote_literal(teams) || ', ' || quote_literal(rollen) || ', ' || kontakt || ')') $$;
do $x$
declare g text; tag text := pg_temp.tag(12); n int;
begin
  update public.profiles set roles = '{coach}' where number = 1;
  for n in 0..2 loop
    perform pg_temp.gleich('Team erstellen als ' || n, pg_temp.als(n, 'select public.add_team(''Team X'')'), case n when 0 then 'verboten' else 'kein_admin' end), pg_temp.gleich('Team löschen als ' || n, pg_temp.als(n, 'select public.remove_team(''white'')'), case n when 0 then 'verboten' else 'kein_admin' end),
      pg_temp.gleich('Person speichern als ' || n, pg_temp.sp(n, 2, '{black}', '{admin}'), case n when 0 then 'verboten' else 'kein_admin' end);
  end loop;
  perform pg_temp.gleich('Admin schreibt direkt', pg_temp.als(5, 'insert into public.teams (key, name) values (''x'', ''Team X'') returning key'), 'verboten'), pg_temp.gleich('Name zu kurz', pg_temp.als(5, 'select public.add_team('' x '')'), 'teamname'), pg_temp.gleich('Name gibt es', pg_temp.als(5, 'select public.add_team(''team  black'')'), 'team_gibt_es');
  perform pg_temp.gleich('neues Team', pg_temp.als(5, 'select public.add_team(''  Team   Gold '')'), 'ok'); select key into g from public.teams where name = 'Team Gold'; perform pg_temp.gleich('Name aufgeräumt', (g is not null)::text, 'true');
  perform pg_temp.gleich('Ämtli geben keine Rechte', pg_temp.sp(5, 2, '{black,' || g || '}', '{vorstand,finanzen,spielervertretung}', true), 'ok'); perform pg_temp.gleich('Stufe', (select role || roles::text || in_contacts from public.profiles where number = 2), 'mitglied{finanzen,spielervertretung,vorstand}true'), pg_temp.gleich('darf nichts', pg_temp.als(2, 'select public.add_trainings_for(''black'', ' || tag || ', ''20:00'', ''21:00'', ''X'')->>''r'''), 'kein_coach');
  perform pg_temp.gleich('Training für neues Team', pg_temp.als(5, 'select public.add_trainings_for(' || quote_literal(g) || ', ' || tag || ', ''20:00'', ''21:00'', ''Gold'')->>''r'''), 'ok'); perform pg_temp.gleich('sieht es', pg_temp.als(2, 'select count(*) from public.trainings where place = ''Gold'''), '1'), pg_temp.gleich('sieht es nicht', pg_temp.als(3, 'select count(*) from public.trainings where place = ''Gold'''), '0');
  perform pg_temp.gleich('antwortet', pg_temp.als(2, 'select public.vote((select id from public.trainings where place = ''Gold''), true)'), 'ok');
  perform pg_temp.gleich('Kontakte im ganzen Verein', pg_temp.als(3, 'select (select string_agg(x->>''name'' || (select string_agg(k, '','' order by k) from json_object_keys(x) k), '';'') from json_array_elements(public.overview()->''contacts'') x)'), (select string_agg(wer || 'global,look,me,name,number,photo,roles,teams,tel,wa', ';') from unnest(array['Global', 'Mitglied']) wer)), pg_temp.gleich('mehr aber nicht', pg_temp.als(3, 'select count(*) from public.profiles where number = 2'), 'verboten');
  perform pg_temp.gleich('Spielervertretung bei den Coaches', pg_temp.als(1, 'select (select string_agg(x->>''name'', '','') from json_array_elements(public.overview()->''coaches'') x)'), 'Coach,Global,Mitglied');
  perform pg_temp.gleich('Rolle Globaladmin', pg_temp.sp(5, 2, '{black}', '{globaladmin}'), 'rolle_unbekannt'), pg_temp.gleich('erfundenes Team', pg_temp.sp(5, 2, '{xyz}', '{}'), 'team_weg'), pg_temp.gleich('Admin ändert Globaladmin', pg_temp.sp(5, 4, '{black}', '{}'), 'globaladmin'), pg_temp.gleich('nimmt sich selbst Admin', pg_temp.sp(5, 5, '{white}', '{}'), 'selbst');
  -- nur noch im neuen Team, dann wird es gelöscht
  perform pg_temp.gleich('nur Gold', pg_temp.sp(5, 2, '{' || g || '}', '{}'), 'ok'); perform pg_temp.gleich('Team löschen', pg_temp.als(5, 'select public.remove_team(' || quote_literal(g) || ')'), 'ok');
  perform pg_temp.gleich('Trainings und Antworten weg', (select count(*)::text from public.trainings where place = 'Gold'), '0'), pg_temp.gleich('hat kein Team mehr', (select coalesce(team, '-') || teams::text from public.profiles where number = 2), '-{}');
  perform pg_temp.gleich('sieht sich selbst noch', pg_temp.als(2, 'select (public.overview()->''me''->>''name'') || (public.overview()->>''total'') || coalesce(public.overview()->>''next'', ''-'')'), 'Mitglied0-'), pg_temp.gleich('und sonst niemanden', pg_temp.als(2, 'select json_array_length(public.overview()->''trainings'') + json_array_length(public.overview()->''coaches'')'), '0'), pg_temp.gleich('steht zuoberst', pg_temp.als(5, 'select public.people()->0->>''name'''), 'Mitglied');
  perform pg_temp.gleich('wieder Black', pg_temp.sp(4, 2, '{black}', '{}'), 'ok');
  -- eigenes Profil
  perform pg_temp.gleich('Name', pg_temp.als(2, 'select public.update_me(''x'', 2)'), 'name'), pg_temp.gleich('Nummer', pg_temp.als(2, 'select public.update_me(''Neu'', 100)'), 'number'), pg_temp.gleich('ohne Login', pg_temp.als(0, 'select public.update_me(''Neu'', 1)'), 'verboten'), pg_temp.gleich('Profil', pg_temp.als(2, 'select public.update_me(''  Neuer   Name '', null)'), 'ok');
  perform pg_temp.gleich('gespeichert', (select name || coalesce(number::text, '-') from public.profiles where id = '00000000-0000-4000-8000-000000000002'), 'Neuer Name-');
  -- Tacho: 5 vergangene, eines davon abgesagt, eines vor dem Beitritt; zweimal dabei
  update public.profiles set created_at = now() - interval '30 days' where id = '00000000-0000-4000-8000-000000000002';
  insert into public.trainings (team, starts_at, ends_at, place, decision) select 'black', now() - d * interval '1 day', now() - d * interval '1 day' + interval '1 hour', 'Tacho' || d, case d when 4 then 'abgesagt' end from unnest(array[2, 3, 4, 5, 40]) d;
  insert into public.votes (training_id, user_id, coming) select id, '00000000-0000-4000-8000-000000000002', place <> 'Tacho5' from public.trainings where place in ('Tacho2', 'Tacho3', 'Tacho5');
  perform pg_temp.gleich('Tacho', pg_temp.als(2, 'select (public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')'), '2/3');
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000006', '6@test'); perform pg_temp.gleich('beitreten ohne gültiges Team', pg_temp.als(6, 'select public.join_club(''nur-fuer-den-test'', ''Sechs'', 6, ''gold'')'), 'team_weg'), pg_temp.gleich('vor dem Beitritt nur Teamnamen', pg_temp.als(6, 'select json_array_length(public.overview()->''teams'') || coalesce(public.overview()->>''me'', '''') || coalesce(public.overview()->>''contacts'', '''') || json_array_length(public.overview()->''coaches'') || (public.overview()->>''total'')'), '200');
  perform pg_temp.gleich('beitreten', pg_temp.als(6, 'select public.join_club(''nur-fuer-den-test'', ''Sechs'', 6, ''white'')'), 'wartet'); perform pg_temp.gleich('sieht noch nichts', pg_temp.als(6, 'select coalesce(public.overview()->>''me'', '''') || (public.overview()->>''total'') || json_array_length(public.overview()->''trainings'')'), '00'), pg_temp.gleich('Admin gibt frei', pg_temp.als(5, 'select public.join_accept(' || pg_temp.p(6) || ')'), 'ok'), pg_temp.gleich('ist dabei', pg_temp.als(6, 'select public.overview()->''me''->>''name'''), 'Sechs');
  perform pg_temp.gleich('White löschen', pg_temp.als(4, 'select public.remove_team(''white'')'), 'ok'); perform pg_temp.gleich('das letzte Team bleibt', pg_temp.als(4, 'select public.remove_team(''black'')'), 'letztes_team');
end $x$;
-- Schritt 6: Events, Kurse, Fotos, Handynummern. 1 Coach Black, 2 Mitglied Black, 3 ohne Team, 4 Globaladmin, 5 Admin ohne Team, 6 ohne Team
create or replace function pg_temp.sag(was text, wer int, q text, soll text) returns void language sql as $$ select pg_temp.gleich(was, pg_temp.als(wer, 'select ' || q), soll) $$;
create or replace function pg_temp.ev(wer int, was text, team text, tag int, bis int, id text default 'null', foto text default 'null', letzter text default 'null', art text default 'gameday') returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_event(%s, %L, %s, %L, ''Allmend'', %s, ''10:00'', %s, %s, '' Text '', %s)->>''r''', id, art, team, was, pg_temp.tag(tag), letzter, case when bis is null then 'null' else pg_temp.tag(bis) end, foto)) $$;
do $x$
declare b text := '''black'''; w text; v text; g text; t text; jpg text := quote_literal('/9j/' || repeat('A', 400)); ids text; n int;
begin
  perform pg_temp.gleich('neues Team', pg_temp.als(4, 'select public.add_team(''Team Blau'')'), 'ok'); select quote_literal(key) into w from public.teams where name = 'Team Blau';
  perform pg_temp.gleich('3 ist bei Blau', pg_temp.sp(4, 3, '{' || trim(w, '''') || '}', '{}'), 'ok'); update public.profiles set roles = '{coach}', role = 'coach' where id::text like '%01';
  -- ohne Login und ohne Beitritt
  perform pg_temp.sag('ohne Login: ' || q, 0, q, 'verboten') from unnest(array['public.courses()', 'public.photos(null)', 'public.event_people(1)', 'public.vote_event(1, true)', 'public.cancel_event(1, true)', 'public.remove_event(1)', 'public.save_me(''A'', ''B'', 1, '''', true, null)', 'public.save_page(''ref'', ''{}'')']) q;
  perform pg_temp.gleich('ohne Login Event', pg_temp.ev(0, 'X1', b, 5, 3), 'verboten'); insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000007', '7@test');
  -- direkt in die Tabellen schauen geht für niemanden
  perform pg_temp.gleich('direkt: ' || q, pg_temp.als(i, q), 'verboten') from unnest(array['select phone from private.phones', 'select data from private.photos', 'select title from public.events', 'select coming from public.event_votes', 'select data from public.pages', 'select private.person_json(p) from public.profiles p limit 1', 'select private.clean_phone(''1'')',
    'update public.profiles set photo = null returning name', 'insert into public.events (kind, title, place, starts_at) values (''hv'', ''XX'', ''YY'', now()) returning title']) q, unnest(array[0, 2, 5]) i;
  -- Events erstellen: wer darf was
  perform pg_temp.gleich('Mitglied', pg_temp.ev(2, 'X1', b, 5, 3), 'kein_coach'), pg_temp.gleich('Coach für anderes Team', pg_temp.ev(1, 'X1', w, 5, 3), 'event_recht'), pg_temp.gleich('Coach für den Verein', pg_temp.ev(1, 'X1', 'null', 5, 3), 'event_recht'),
    pg_temp.gleich('erfundenes Team', pg_temp.ev(5, 'X1', '''gold''', 5, 3), 'team_weg'), pg_temp.gleich('erfundene Art', pg_temp.ev(1, 'X1', b, 5, 3, art => 'ref'), 'fehlt_event');
  perform pg_temp.gleich(was, pg_temp.ev(1, ti, b, tag, bis, letzter => la), soll) from (values ('ohne Titel', ' ', 5, 3, 'null', 'titel'), ('gestern', 'X1', -1, null, 'null', 'vergangen'), ('in drei Jahren', 'X1', 1100, null, 'null', 'zu_weit_event'), ('Schluss nachher', 'X1', 5, 6, 'null', 'schluss_spaet'),
    ('Schluss gestern', 'X1', 5, -1, 'null', 'schluss_vorbei'), ('letzter Tag vorher', 'X1', 5, 3, pg_temp.tag(4), 'letzter_tag'), ('viel zu lang', 'X1', 5, 3, pg_temp.tag(50), 'letzter_tag')) x(was, ti, tag, bis, la, soll);
  perform pg_temp.gleich('kein Foto', pg_temp.ev(1, 'X1', b, 5, 3, foto => '''<svg>'''), 'foto'), pg_temp.gleich('zu gross', pg_temp.ev(1, 'X1', b, 5, 3, foto => quote_literal('/9j/' || repeat('A', 120000))), 'foto'); perform pg_temp.gleich('nichts davon gespeichert', (select count(*)::text from public.events), '0');
  perform pg_temp.gleich('Coach für sein Team', pg_temp.ev(1, '  Gameday   1 ', b, 5, 3, foto => jpg), 'ok'), pg_temp.gleich('Admin für den Verein', pg_temp.ev(5, 'Weekend', 'null', 8, 8, letzter => pg_temp.tag(9), art => 'weekend'), 'ok'), pg_temp.gleich('Admin für Blau', pg_temp.ev(5, 'Blau-Essen', w, 6, null, art => 'event'), 'ok');
  select id::text into g from public.events where title = 'Gameday 1'; select id::text into v from public.events where title = 'Weekend'; select id::text into t from public.events where title = 'Blau-Essen';
  -- wer sieht was
  perform pg_temp.sag('sieht Events: ' || i, i, '(select string_agg((x->>''title'') || (x->>''can'') || (x->>''member''), '','') from json_array_elements(public.overview()->''events'') x)', soll) from (values (1, 'Gameday 1truetrue,Weekendfalsetrue'), (2, 'Gameday 1falsetrue,Weekendfalsetrue'),
    (3, 'Blau-Essenfalsetrue,Weekendfalsetrue'), (6, 'Weekendfalsetrue'), (7, null), (5, 'Gameday 1truefalse,Blau-Essentruefalse,Weekendtruetrue')) x(i, soll);
  perform pg_temp.sag('vor dem Beitritt: ' || q, 7, q, soll) from (values ('public.courses()', null), ('public.event_people(' || v || ')', '[]'), ('public.vote_event(' || v || ', true)', 'event_weg'), ('public.photos(array[''' || coalesce((select id from private.photos limit 1), gen_random_uuid()) || ''']::uuid[])', '[]'), ('public.overview()->>''contacts''', null), ('public.save_me(''Sieben'', '''', 7, '''', true, null)', 'person_weg')) x(q, soll);
  -- antworten
  perform pg_temp.sag('Antwort', 2, 'public.vote_event(' || g || ', true)', 'ok'), pg_temp.sag('anderes Team', 3, 'public.vote_event(' || g || ', true)', 'event_weg'), pg_temp.sag('Admin ohne Team', 5, 'public.vote_event(' || g || ', true)', 'event_weg'), pg_temp.sag('Vereinsevent auch ohne Team', 6, 'public.vote_event(' || v || ', false)', 'ok'),
    pg_temp.sag('ohne Anmeldung', 3, 'public.vote_event(' || t || ', true)', 'event_weg'), pg_temp.sag('leer', 2, 'public.vote_event(' || g || ', null)', 'event_weg');
  perform pg_temp.sag('Zahlen', 1, '(select (x->>''yes'') || ''/'' || (x->>''no'') || ''/'' || (x->>''wait'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = ''' || g || ''')', '1/0/2'), pg_temp.sag('Zahlen Verein', 5, '(select (x->>''yes'') || ''/'' || (x->>''no'') || ''/'' || (x->>''wait'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = ''' || v || ''')', '0/1/5'),
    pg_temp.sag('Coach ohne Recht darauf sieht die Zahlen auch', 1, '(select (x->>''can'') || (x->>''yes'') || ''/'' || (x->>''no'') || ''/'' || (x->>''wait'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = ''' || v || ''')', 'false0/1/5'),
    pg_temp.sag('Mitglied: nur, wie viele dabei sind', 2, '(select string_agg((x->>''yes'') || ''/'' || coalesce(x->>''no'', ''-'') || ''/'' || coalesce(x->>''wait'', ''-''), '','') from json_array_elements(public.overview()->''events'') x)', '1/-/-,0/-/-');
  perform pg_temp.sag('wer kommt', 1, '(select string_agg((x->>''name'') || coalesce(x->>''coming'', ''?''), '','') from json_array_elements(public.event_people(' || g || ')) x)', 'Coach?,Global?,Neuer Nametrue'), pg_temp.sag('Mitglied: nur, wer dabei ist', 2, '(select string_agg((x->>''name'') || coalesce(x->>''coming'', ''?''), '','') from json_array_elements(public.event_people(' || g || ')) x)', 'Neuer Nametrue'), pg_temp.sag('anderes Team sieht die Liste nicht', 3, 'public.event_people(' || g || ')', '[]'), pg_temp.sag('keine Liste ohne Anmeldung', 3, 'public.event_people(' || t || ')', '[]');
  -- Anmeldeschluss: bis Ende Tag, höchstens bis zum Beginn
  perform pg_temp.gleich('Schluss ' || bis, to_char(private.event_closes(jsonb_populate_record(null::public.events, jsonb_build_object('signup_until', bis, 'starts_at', '2027-03-28T10:00:00+02:00'))) at time zone 'Europe/Zurich', 'MM-DD HH24:MI'), soll) from (values ('2027-03-27', '03-28 00:00'), ('2027-03-28', '03-28 10:00'), ('2027-03-20', '03-21 00:00')) x(bis, soll);
  update public.events set signup_until = (now() at time zone 'Europe/Zurich')::date - 1 where id = g::bigint; perform pg_temp.sag('nach Schluss', 2, 'public.vote_event(' || g || ', false)', 'zu_spaet'); perform pg_temp.gleich('Text ändern geht trotzdem', pg_temp.ev(1, 'Gameday 1', 'null', 5, -1, id => g), 'ok');
  perform pg_temp.gleich('Foto blieb', (select (e.photo = f.id)::text from public.events e join private.photos f on f.event_id = e.id), 'true'), pg_temp.gleich('Team lässt sich nicht verschieben', (select team from public.events where id = g::bigint), 'black'), pg_temp.gleich('Antwort noch da', (select count(*)::text from public.event_votes where event_id = g::bigint), '1');
  perform pg_temp.gleich('Verlängern', pg_temp.ev(1, 'Gameday 1', b, 5, 2, id => g, foto => ''''''), 'ok'); perform pg_temp.gleich('Foto weg', (select coalesce(photo::text, '-') || (select count(*) from private.photos) from public.events where id = g::bigint), '-0');
  -- ändern, absagen, löschen: nur wer darf
  perform pg_temp.gleich('ändern als ' || i, pg_temp.ev(i, 'Neu', b, 7, 5, id => v), soll) from (values (1, 'event_weg'), (2, 'kein_coach')) x(i, soll); perform pg_temp.sag('absagen als ' || i, i, 'public.cancel_event(' || v || ', true)', 'event_weg'), pg_temp.sag('löschen als ' || i, i, 'public.remove_event(' || v || ')', 'event_weg') from unnest(array[1, 2, 7]) i;
  perform pg_temp.sag('Coach sagt ab', 1, 'public.cancel_event(' || g || ', true)', 'ok'); perform pg_temp.sag('abgesagt ist zu', 2, 'public.vote_event(' || g || ', false)', 'event_abgesagt'); perform pg_temp.gleich('neues Datum: findet wieder statt', pg_temp.ev(1, 'Gameday 1', b, 6, 4, id => g), 'ok'); perform pg_temp.gleich('und die Antworten sind weg', (select cancelled::text || (select count(*) from public.event_votes where event_id = g::bigint) from public.events where id = g::bigint), 'false0');
  -- Team wechseln, Team löschen, Vergangenes
  perform pg_temp.sag('2 kommt', 2, 'public.vote_event(' || g || ', true)', 'ok'), pg_temp.sag('und beim Weekend', 2, 'public.vote_event(' || v || ', true)', 'ok'); perform pg_temp.gleich('2 wechselt zu Blau', pg_temp.sp(5, 2, '{' || trim(w, '''') || '}', '{}'), 'ok'); perform pg_temp.gleich('nur die Antwort fürs Vereinsevent bleibt', (select string_agg(event_id::text, ',') from public.event_votes where user_id::text like '%02'), v);
  perform pg_temp.gleich('2 wieder Black', pg_temp.sp(5, 2, '{black}', '{}'), 'ok'); perform pg_temp.sag('Blau löschen', 5, 'public.remove_team(' || w || ')', 'ok'); perform pg_temp.gleich('Event von Blau ist weg', (select count(*)::text from public.events where id = t::bigint), '0');
  update public.events set starts_at = now() - interval '1 day', last_day = (now() at time zone 'Europe/Zurich')::date where id = v::bigint; perform pg_temp.sag('am letzten Tag noch da, aber zu', 2, '(select (x->>''open'') || (x->>''before_start'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = ''' || v || ''')', 'falsefalse');
  update public.events set starts_at = now() - interval '3 days', last_day = (now() at time zone 'Europe/Zurich')::date - 1 where id = v::bigint; perform pg_temp.sag('danach nicht mehr', 6, 'json_array_length(public.overview()->''events'')', '0');
  -- Handynummern
  perform pg_temp.gleich('Nummer ' || ein, coalesce(private.clean_phone(ein), 'leer'), soll) from (values ('079 555 01 24', '+41795550124'), ('0041 79 555 01 24', '+41795550124'), ('+41 (0)79 555 01 24', '+41795550124'), ('41795550124', '+41795550124'), ('79 555 01 24', '+41795550124'), ('079/555.01-24', '+41795550124'), ('+49 170 1234567', '+491701234567'), ('  ', 'leer'),
    ('0170 1234567', '?'), ('079 555', '?'), ('abc', '?'), ('+0795550124', '?'), ('079 555 01 24 x', '?')) x(ein, soll);
  perform pg_temp.sag(was, 1, 'public.save_me(' || a || ')', soll) from (values ('Vorname fehlt', ''''', ''B'', 1, '''', true, null', 'name'), ('Nummer', '''A'', ''B'', 100, '''', true, null', 'number'), ('Telefon', '''A'', ''B'', 1, ''12'', true, null', 'telefon'), ('Foto', '''A'', ''B'', 1, '''', true, ''x''', 'foto'), ('alles gut', ''' Cora  Maria '', ''Coach'', 1, ''079 555 01 24'', false, ' || jpg, 'ok')) x(was, a, soll);
  perform pg_temp.sag('eigene Nummer und Vorname', 1, '(public.overview()->''me''->>''phone'') || (public.overview()->''me''->>''first_name'') || (public.overview()->''me''->>''name'')', '+41795550124Cora MariaCora Maria Coach');
  perform pg_temp.sag('Team: WhatsApp ja, Nummer nein', 2, '(select (x->>''wa'') || coalesce(x->>''tel'', ''-'') from json_array_elements(public.overview()->''coaches'') x where x->>''name'' like ''Cora%'')', '41795550124-'); perform pg_temp.sag('Coaches nicht bei den Kontakten aller', 6, '(select string_agg((x->>''name'') || (x->>''wa'') || coalesce(x->>''tel'', ''-''), '','') from json_array_elements(public.overview()->''contacts'') x where x->>''wa'' is not null)', null);
  perform pg_temp.sag('Nummer zeigen', 1, 'public.save_me(''Cora'', ''Coach'', 1, ''0795550124'', true, null)', 'ok'); perform pg_temp.sag('jetzt mit Nummer', 2, '(select x->>''tel'' from json_array_elements(public.overview()->''coaches'') x where x->>''name'' like ''Cora%'')', '+41795550124');
  perform pg_temp.sag('Mitglied ohne Rolle trägt eine Nummer ein', 2, 'public.save_me(''Neuer'', ''Name'', 2, ''079 111 22 33'', true, ' || jpg || ')', 'ok');
  perform pg_temp.gleich('die sieht sonst niemand: ' || i, case when coalesce(pg_temp.als(i, 'select public.overview()::text || coalesce(public.people()::text, '''') || public.event_people(' || g || ')::text'), 'leer') like any (array['%791112233%', 'leer', 'verboten']) then 'sichtbar' else 'nein' end, 'nein') from unnest(array[1, 3, 4, 5, 6]) i; perform pg_temp.gleich('nur er selbst', case when pg_temp.als(2, 'select public.overview()::text') like '%+41791112233%' then 'ja' end, 'ja');
  -- Fotos: alle Mitglieder sehen sie, das alte verschwindet
  select string_agg(quote_literal(photo), ',') into ids from public.profiles where photo is not null; perform pg_temp.sag('Fotos für ' || i, i, 'json_array_length(public.photos(array[' || ids || ']::uuid[]))', soll) from (values (3, '2'), (6, '2'), (7, '0')) x(i, soll);
  perform pg_temp.sag('neues Foto', 1, 'public.save_me(''Cora'', ''Coach'', 1, '''', true, ' || quote_literal('/9j/' || repeat('B', 400)) || ')', 'ok'); perform pg_temp.gleich('nur eines pro Person, Nummer gelöscht', (select count(*) from private.photos where owner::text like '%01') || '/' || (select count(*) from private.phones where user_id::text like '%01'), '1/0');
  perform pg_temp.sag('alte Funktion fürs Profil läuft weiter', 1, 'public.update_me(''Cornelia Coach'', 1)', 'ok'); perform pg_temp.sag('Vorname passt nicht mehr und fällt weg', 1, 'coalesce(public.overview()->''me''->>''first_name'', ''-'')', '-');
  -- Kontakte: jede Rolle, Admins nicht. Ab Schritt 15 steht ein Globaladmin als Ansprechperson für die App da
  update public.profiles set roles = '{admin}' where role = 'globaladmin'; update public.profiles set roles = '{}' where id::text like '%02'; perform pg_temp.sag('Admin allein steht nicht dort, der Globaladmin schon', 6, '(select string_agg(x->>''name'', '','') from json_array_elements(public.overview()->''contacts'') x)', 'Global');
  update public.profiles set roles = '{admin,finanzen}' where role = 'globaladmin'; perform pg_temp.sag('mit einer weiteren Rolle schon, ohne «Admin»', 6, '(select (x->''roles'')::text from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Global'')', '["finanzen"]');
  -- Kurse
  for n in 0..2 loop perform pg_temp.sag('Kurs als ' || n, n, 'public.save_course(null, ''Refkurs'', ''Olten'', ' || pg_temp.tag(5) || ', ''09:00'', ''https://a.ch'')', case n when 0 then 'verboten' else 'kein_admin' end); end loop; perform pg_temp.sag('Seite als Coach', 1, 'public.save_page(''ref'', ''{}'')', 'kein_admin');
  perform pg_temp.sag('Kurs ' || li, 5, 'public.save_course(null, ''Refkurs'', ''Olten'', ' || pg_temp.tag(5) || ', ''09:00'', ' || quote_literal(li) || ')', soll) from (values ('', 'link'), ('javascript:alert(1)', 'link'), ('https://x', 'link'), ('https://a.ch/"><b>', 'link'), ('https://a.ch/kurs?id=1&b=2', 'ok')) x(li, soll);
  select id::text into t from public.events where kind = 'ref'; perform pg_temp.sag('alle sehen ihn', 6, '(public.courses()->''courses''->0->>''link'') || (public.courses()->>''pages'')', 'https://a.ch/kurs?id=1&b=2{}'), pg_temp.sag('nicht bei den Events', 5, '(select count(*) from json_array_elements(public.overview()->''events'') x where x->>''id'' = ''' || t || ''')', '0');
  perform pg_temp.sag('Coach löscht ihn nicht', 1, 'public.remove_event(' || t || ')', 'event_weg'), pg_temp.sag('Kurs ist kein Event', 5, 'public.cancel_event(' || t || ', true)', 'event_weg'), pg_temp.sag('Seite', 5, 'public.save_page(''ref'', ''{"need": 5}'')', 'ok'), pg_temp.sag('nochmals', 5, 'public.save_page(''ref'', ''{"need": 6}'')', 'ok'), pg_temp.sag('erfundene Seite', 5, 'public.save_page(''x'', ''{}'')', 'fehlt_event'), pg_temp.sag('kein Objekt', 5, 'public.save_page(''ref'', ''[]'')', 'fehlt_event');
  perform pg_temp.sag('gelesen', 2, 'public.courses()->''pages''->''ref''->>''need''', '6'); perform pg_temp.sag('Admin löscht den Kurs', 5, 'public.remove_event(' || t || ')', 'ok');
  -- Konto löschen nimmt alles mit
  perform pg_temp.sag('vorher', 2, 'public.save_me(''Neuer'', ''Name'', 2, ''079 111 22 33'', true, ' || jpg || ')', 'ok'); perform pg_temp.als(2, 'select public.delete_me()'); perform pg_temp.gleich('nichts bleibt übrig', ((select count(*) from private.phones where user_id::text like '%02') + (select count(*) from private.photos where owner::text like '%02') + (select count(*) from public.event_votes where user_id::text like '%02'))::text, '0');
end $x$;
-- Schritt 7: Archiv, Neumitglied, Seiten. 1 Coach Black, 3 ohne Team, 4 Globaladmin Black, 5 Admin ohne Team, 6 ohne Team, 7 nicht beigetreten, neu 8 Mitglied Black
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000008', '8@test');
insert into public.profiles (id, name, number, team, teams, created_at) values ('00000000-0000-4000-8000-000000000008', 'Acht', 8, 'black', '{black}', now() - interval '10 days');
create or replace function pg_temp.dabei(wer int, typ text, id text, leute text) returns text language sql as $$ select pg_temp.als(wer, format('select public.save_archive(%L, %s, array[%s]::uuid[])', typ, id, (select string_agg(pg_temp.p(x::int), ',') from unnest(string_to_array(nullif(leute, ''), ',')) x))) $$;
do $x$
declare t1 text; t2 text; t3 text; e1 text; e2 text; n int; jpg text := quote_literal('/9j/' || repeat('A', 400)); gross text := quote_literal('/9j/' || repeat('A', 300000)); f text; nr int;
begin
  delete from public.trainings; delete from public.events; update public.profiles set created_at = now() - interval '10 days', teams = '{black}', team = 'black' where number in (1, 4, 8) or id::text like '%01';
  insert into public.trainings (team, starts_at, ends_at, place, decision) select 'black', now() - d * interval '1 day', now() - d * interval '1 day' + interval '1 hour', 'T' || d, case d when 3 then 'abgesagt' end from unnest(array[1, 2, 3, 20, 25]) d;
  insert into public.trainings (team, starts_at, ends_at, place) values ('black', now() + interval '1 day', now() + interval '2 days', 'Morgen'), ('black', now() - interval '1 hour', now() + interval '1 hour', 'Jetzt');
  insert into public.events (kind, team, title, place, starts_at, last_day, signup_until) values ('gameday', 'black', 'Altes Event', 'Ort', now() - interval '3 days', null, current_date - 5), ('hv', null, 'Alte HV', 'Ort', now() - interval '4 days', current_date - 3, null), ('hv', null, 'Neue HV', 'Ort', now() + interval '4 days', null, null), ('ref', null, 'Alter Kurs', 'Ort', now() - interval '4 days', null, null), ('weekend', null, 'Läuft noch', 'Ort', now() - interval '1 day', current_date + 1, null);
  select id into t1 from public.trainings where place = 'T1'; select id into t2 from public.trainings where place = 'T20'; select id into t3 from public.trainings where place = 'T3'; select id into e1 from public.events where title = 'Altes Event'; select id into e2 from public.events where title = 'Alte HV';
  -- Rechte
  perform pg_temp.sag('ohne Login: ' || q, 0, q, 'verboten') from unnest(array['public.archive(10)', 'public.archive_people(''t'', 1)', 'public.save_archive(''t'', 1, ''{}'')', 'public.remove_past(''t'', 1)', 'public.be_new(true)', 'public.tick_step(''a'', true)', 'public.add_page_photo(''info'', ''x'')']) q;
  perform pg_temp.sag('kein Admin ' || i || ': ' || q, i, q, soll) from unnest(array[1, 8, 7]) i, (values ('public.archive(10)', null, true), ('public.archive_people(''t'', ' || t1 || ')', null, false), ('public.save_archive(''t'', ' || t1 || ', ''{}'')', 'kein_admin', false), ('public.remove_past(''t'', ' || t1 || ')', 'kein_admin', false), ('public.add_page_photo(''info'', ' || jpg || ')->>''r''', 'kein_admin', true), ('public.save_page(''info'', ''{}'')', 'kein_admin', true)) x(q, soll, coach) where i <> 1 or coach;
  perform pg_temp.gleich('intern ' || q, pg_temp.als(i, 'select ' || q), 'verboten') from unnest(array['private.today()', 'private.is_over(null)']) q, unnest(array[0, 8]) i;
  -- Archiv: nur Vergangenes, das Neueste zuerst
  perform pg_temp.sag('Archiv', 5, '(select string_agg((x->>''title'') || (x->>''place'') || case when (x->>''cancelled'')::boolean then ''!'' else '''' end, '','') from json_array_elements(public.archive(50)->''items'') x)', 'TrainingT1,TrainingT2,Altes EventOrt,TrainingT3!,Alte HVOrt,TrainingT20,TrainingT25'), pg_temp.sag('Anzahl', 4, '(public.archive(2)->>''total'') || ''/'' || json_array_length(public.archive(2)->''items'')', '7/2');
  perform pg_temp.sag('Team zur Auswahl', 5, '(select string_agg(x->>''name'', '','') from json_array_elements(public.archive_people(''t'', ' || t1 || ')) x)', 'Acht,Cornelia Coach,Global'), pg_temp.sag('Verein zur Auswahl', 5, 'json_array_length(public.archive_people(''e'', ' || e2 || '))::text', (select count(*)::text from public.profiles)), pg_temp.sag('Zukünftiges nicht', 5, 'public.archive_people(''t'', (select id from public.trainings where place = ''Morgen''))', '[]');
  -- nachtragen und wegnehmen, die Statistik stimmt danach
  perform pg_temp.sag('vorher', 8, '(public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')', '0/2'); perform pg_temp.gleich('8 und 1 waren da', pg_temp.dabei(5, 't', t1, '8,1'), 'ok'); perform pg_temp.sag('eins von zwei', 8, '(public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')', '1/2'), pg_temp.sag('Zahl im Archiv', 5, 'public.archive(1)->''items''->0->>''yes''', '2');
  perform pg_temp.gleich('vor dem Beitritt da gewesen', pg_temp.dabei(5, 't', t2, '8'), 'ok'); perform pg_temp.sag('zählt ab diesem Training', 8, '(public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')', '2/3'), pg_temp.sag('für 1 zählt weiter erst ab dem Beitritt', 1, '(public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')', '1/2');
  perform pg_temp.gleich('1 doch nicht', pg_temp.dabei(4, 't', t1, '8'), 'ok'); perform pg_temp.gleich('steht als nicht dabei', (select string_agg(coming::text, ',' order by user_id) from public.votes where training_id = t1::bigint), 'false,true'); perform pg_temp.gleich('niemand war da', pg_temp.dabei(5, 't', t1, ''), 'ok'); perform pg_temp.sag('0 von 2, und das alte', 8, '(public.overview()->''stats''->>''mine'') || ''/'' || (public.overview()->''stats''->>''total'')', '1/3');
  perform pg_temp.gleich('abgesagt lässt sich nicht nachtragen', pg_temp.dabei(5, 't', t3, '8'), 'nicht_gefunden'), pg_temp.gleich('Zukünftiges auch nicht', pg_temp.dabei(5, 't', (select id::text from public.trainings where place = 'Morgen'), '8'), 'nicht_gefunden'), pg_temp.gleich('Laufendes auch nicht', pg_temp.dabei(5, 't', (select id::text from public.trainings where place = 'Jetzt'), '8'), 'nicht_gefunden'),
    pg_temp.gleich('Event', pg_temp.dabei(5, 'e', e1, '8,4'), 'ok'), pg_temp.gleich('Event ohne Anmeldung', pg_temp.dabei(5, 'e', e2, '3'), 'ok'), pg_temp.gleich('laufendes Event', pg_temp.dabei(5, 'e', (select id::text from public.events where title = 'Läuft noch'), '8'), 'event_weg'), pg_temp.gleich('Kurs', pg_temp.dabei(5, 'e', (select id::text from public.events where kind = 'ref'), '8'), 'event_weg'), pg_temp.gleich('Unsinn', pg_temp.dabei(5, 'x', e1, '8'), 'event_weg'), pg_temp.gleich('unbekannte Person', pg_temp.dabei(5, 't', t1, '9'), 'ok');
  perform pg_temp.sag('wer war da', 5, '(select string_agg(x->>''name'', '','') from json_array_elements(public.archive_people(''e'', ' || e1 || ')) x where (x->>''there'')::boolean)', 'Acht,Global'), pg_temp.sag('Unbekannte zählen nicht', 5, '(select count(*) from json_array_elements(public.archive_people(''t'', ' || t1 || ')) x where (x->>''there'')::boolean)', '0');
  perform pg_temp.sag('löschen', 5, 'public.remove_past(''t'', ' || t1 || ')', 'ok'), pg_temp.sag('nochmals', 5, 'public.remove_past(''t'', ' || t1 || ')', 'event_weg'), pg_temp.sag('Zukünftiges bleibt', 5, 'public.remove_past(''t'', (select id from public.trainings where place = ''Morgen''))', 'event_weg'), pg_temp.sag('zukünftiges Event bleibt', 5, 'public.remove_past(''e'', (select id from public.trainings where place = ''Morgen''))', 'event_weg'), pg_temp.sag('altes Event', 5, 'public.remove_past(''e'', ' || e2 || ')', 'ok');
  -- nach zwei Jahren weg
  insert into private.tries (user_id, at) values ('00000000-0000-4000-8000-000000000007', now() - interval '2 days'), ('00000000-0000-4000-8000-000000000007', now()); insert into public.events (kind, title, place, starts_at) values ('hv', 'Uralt', 'Ort', now() - interval '3 years'); insert into public.trainings (team, starts_at, ends_at, place) values ('black', now() - interval '25 months', now() - interval '25 months', 'Uralt'), ('black', now() - interval '23 months', now() - interval '23 months', 'Alt');
  perform pg_temp.gleich('aufgeräumt', (select count(*) from public.events where title = 'Uralt') || ',' || (select string_agg(place, ',') from public.trainings where place in ('Uralt', 'Alt')) || ',' || (select count(*) from private.tries where at < now() - interval '1 day') || (select (count(*) > 0)::text from private.tries), '0,Alt,0true');
  -- Neumitglied
  perform pg_temp.sag('nach einer Woche nicht mehr selbst', 8, 'public.be_new(true)', 'nur_admin'), pg_temp.sag('vor dem Beitritt', 7, 'public.be_new(true)', 'person_weg'); update public.profiles set created_at = now() - interval '1 day' where number = 8; perform pg_temp.sag('frisch dabei', 8, 'public.be_new(true)', 'ok'); perform pg_temp.sag('60 Tage', 8, '(public.overview()->''me''->>''new_days'') || (public.overview()->''me''->>''fresh'')', '60true');
  perform pg_temp.sag('kein Kontakt deswegen', 6, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Acht'')', '0'), pg_temp.sag('Admin sieht es', 5, '(select x->>''new_days'' from json_array_elements(public.people()) x where x->>''name'' = ''Acht'')', '60');
  update public.profiles set new_until = private.today() + 10 where number = 8; perform pg_temp.gleich('speichern ändert daran nichts', pg_temp.sp(5, 8, '{black}', '{coach,neu}'), 'ok'); perform pg_temp.sag('Tage laufen weiter', 8, '(public.overview()->''me''->>''new_days'') || (public.overview()->''me''->>''roles'')', '10["coach"]'); perform pg_temp.gleich('alte App weiss nichts davon', pg_temp.sp(5, 8, '{black}', '{}'), 'ok'); perform pg_temp.sag('bleibt auch dann', 8, 'public.overview()->''me''->>''new_days''', '10');
  update public.profiles set new_until = private.today() where number = 8; perform pg_temp.sag('letzter Tag', 8, 'public.overview()->''me''->>''new_days''', '0'); update public.profiles set new_until = private.today() - 1, created_at = now() - interval '61 days' where number = 8; perform pg_temp.sag('danach verschwindet der Reiter', 8, 'public.overview()->''me''->>''new_days''', null), pg_temp.sag('und selbst verlängern geht nicht', 8, 'public.be_new(true)', 'nur_admin');
  perform pg_temp.gleich('Admin teilt es neu zu', pg_temp.sp(5, 8, '{black}', '{neu}'), 'ok'); perform pg_temp.sag('wieder 60', 8, 'public.overview()->''me''->>''new_days''', '60'); perform pg_temp.gleich('und nimmt es weg', pg_temp.sp(5, 8, '{black}', '{nicht_neu}'), 'ok'); perform pg_temp.sag('weg', 8, 'public.overview()->''me''->>''new_days''', null); perform pg_temp.gleich('erfundene Rolle', pg_temp.sp(5, 8, '{black}', '{neu,chef}'), 'rolle_unbekannt');
  perform pg_temp.sag('abhaken', 8, 'public.tick_step(''a1'', true) || public.tick_step(''b2'', true) || public.tick_step(''a1'', true) || public.tick_step(''b2'', false)', 'okokokok'); perform pg_temp.sag('gemerkt', 8, 'public.overview()->''me''->>''done''', '["a1"]'), pg_temp.sag('Unsinn', 8, 'public.tick_step(''A B'', true)', 'nicht_gefunden'); for nr in 1..120 loop perform pg_temp.als(8, 'select public.tick_step(''s' || nr || ''', true)'); end loop; perform pg_temp.gleich('nie mehr als 100', (select cardinality(done)::text from public.profiles where number = 8), '100');
  -- Seiten und Bilder
  perform pg_temp.sag('Bild gross', 5, 'public.add_page_photo(''info'', ' || gross || ')->>''r''', 'ok'), pg_temp.sag('kein Bild', 5, 'public.add_page_photo(''info'', ''<svg>'')->>''r''', 'foto'), pg_temp.sag('falsche Seite', 5, 'public.add_page_photo(''x'', ' || jpg || ')->>''r''', 'fehlt_event'), pg_temp.sag('als Porträt zu gross', 8, 'public.save_me(''A'', ''B'', 8, '''', true, ' || gross || ')', 'foto');
  select id::text into f from private.photos where page = 'info'; perform pg_temp.sag('Seite speichern', 5, 'public.save_page(''info'', ''{"blocks": [{"t": "bild", "photo": "' || f || '"}]}'')', 'ok'), pg_temp.sag('Seite von anderen unberührt', 5, 'public.save_page(''neu'', ''{"blocks": []}'')', 'ok'), pg_temp.sag('alle lesen sie', 6, '(public.courses()->''pages''->''info''->''blocks''->0->>''photo'' = ''' || f || ''')::text || (public.courses()->''updated''->>''info'' is not null)', 'truetrue'), pg_temp.sag('und sehen das Bild', 6, 'json_array_length(public.photos(array[''' || f || ''']::uuid[]))', '1'), pg_temp.sag('vor dem Beitritt nicht', 7, 'public.courses()', null);
  perform pg_temp.sag('Baustein weg', 5, 'public.save_page(''info'', ''{"blocks": []}'')', 'ok'); perform pg_temp.gleich('Bild bleibt noch zehn Minuten', (select count(*)::text from private.photos where page = 'info'), '1'); update private.photos set created_at = now() - interval '11 minutes' where page = 'info'; perform pg_temp.sag('danach gespeichert', 5, 'public.save_page(''info'', ''{"blocks": []}'')', 'ok'); perform pg_temp.gleich('Bild auch weg', (select count(*)::text from private.photos where page = 'info'), '0'); perform pg_temp.sag('viel zu lang', 5, 'public.save_page(''info'', jsonb_build_object(''a'', repeat(''x'', 40001)))', 'text_lang'); delete from public.pages;
end $x$;
-- Schritt 8: Zwei-Faktor, Sperren, Vereinspasswort, eigene Rollen. 1 Coach Black, 2 Mitglied Black, 4 Globaladmin Black, 5 Admin Black, 7 nicht beigetreten, 8 Mitglied Black
create or replace function pg_temp.ohne_code(wer int, q text) returns text language plpgsql as $$ declare r text; begin perform set_config('test.aal', 'aal1', true); r := pg_temp.als(wer, 'select ' || q); perform set_config('test.aal', '', true); return r; end $$;
create or replace function pg_temp.anz(wer int, q text) returns text language sql as $$ select pg_temp.als(wer, 'select count(*)::text from (' || q || ') x') $$;
do $x$
declare t text; p text; e text; f text;
begin
  delete from public.trainings; delete from public.events; delete from private.roles; delete from auth.mfa_factors; delete from auth.sessions;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000002', '2@test') on conflict do nothing;
  insert into public.profiles (id, name, number, team, teams) values ('00000000-0000-4000-8000-000000000002', 'Mitglied', 2, 'black', '{black}') on conflict (id) do nothing;
  insert into public.teams (key, name, look) values ('black', 'Team Black', 'black') on conflict (key) do nothing;
  update public.profiles set teams = '{black}', team = 'black', blocked_at = null, roles = case number when 1 then '{coach}'::text[] when 5 then '{admin}'::text[] else '{}'::text[] end,
    role = case number when 1 then 'coach' when 4 then 'globaladmin' when 5 then 'admin' else 'mitglied' end where number in (1, 2, 4, 5, 8);
  insert into public.trainings (team, starts_at, ends_at, place) values ('black', now() + interval '2 days', now() + interval '2 days 1 hour', 'Bald'), ('black', now() - interval '2 days', now() - interval '47 hours', 'War');
  insert into public.events (kind, team, title, place, starts_at, signup_until) values ('gameday', null, 'Fest', 'Ort', now() + interval '5 days', current_date + 3);
  select id into t from public.trainings where place = 'Bald'; select id into p from public.trainings where place = 'War'; select id into e from public.events where title = 'Fest';
  insert into public.votes (training_id, user_id, coming) select t::bigint, id, true from public.profiles where number in (2, 8);
  insert into public.votes (training_id, user_id, coming) select p::bigint, id, true from public.profiles where number = 8;
  insert into public.event_votes (event_id, user_id, coming) select e::bigint, id, true from public.profiles where number in (2, 8);
  -- Rechte
  perform pg_temp.sag('ohne Login: ' || q, 0, q, 'verboten') from unnest(array['public.block_list()', 'public.block_person(null, true)', 'public.set_club_code(''x'')', 'public.admins_2fa()', 'public.reset_2fa(null)', 'public.save_role(null, ''x'', true)', 'public.remove_role(''x'')']) q;
  perform pg_temp.gleich('intern ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['private.is_global()', 'private.has_2fa(null)', 'private.shown_roles(null)']) q;
  perform pg_temp.sag('nur Globaladmin ' || i || ': ' || q, i, q, soll) from unnest(array[1, 2, 5]) i, (values ('public.block_list()', null), ('public.block_person(' || pg_temp.p(8) || ', true)', 'kein_globaladmin'), ('public.set_club_code(''Ein-neues-Passwort'')', 'kein_globaladmin'),
    ('public.admins_2fa()', null), ('public.reset_2fa(' || pg_temp.p(5) || ')', 'kein_globaladmin'), ('public.save_role(null, ''Social Media'', true)', 'kein_globaladmin'), ('public.remove_role(''xabcdefg'')', 'kein_globaladmin')) v(q, soll);
  -- Ohne Code aus der Authenticator-App: Admins sind wie Mitglieder, Coaches bleiben Coaches
  perform pg_temp.gleich('Admin ohne Code: ' || q, pg_temp.ohne_code(5, q), soll) from (values ('public.people()', null), ('public.save_person(' || pg_temp.p(2) || ', ''{black}'', ''{}'', false)', 'kein_admin'), ('public.archive(10)', null),
    ('public.save_page(''info'', ''{"blocks": []}'')', 'kein_admin'), ('public.add_team(''Gold'')', 'kein_admin'), ('public.overview()->>''manages''', null), ('public.overview()->''me''->>''aal''', 'aal1'), ('public.overview()->''me''->>''mfa''', 'false'),
    ('(select x->>''can'' from json_array_elements(public.overview()->''events'') x)', 'false'), ('public.remove_training(' || t || ')->>''r''', 'kein_coach'), ('public.cancel_event(' || e || ', true)', 'event_weg')) v(q, soll);
  perform pg_temp.gleich('Admin ohne Code sieht nur das eigene Team', pg_temp.ohne_code(5, '(select (select count(*) from public.trainings where not ''black'' = any (teams))::text || coalesce(public.people()::text, ''-'') || coalesce(public.overview()->>''manages'', ''-''))'), '0--');
  perform pg_temp.gleich('Globaladmin ohne Code: ' || q, pg_temp.ohne_code(4, q), soll) from (values ('public.block_person(' || pg_temp.p(8) || ', true)', 'kein_globaladmin'), ('public.set_club_code(''Ein-neues-Passwort'')', 'kein_globaladmin'), ('public.admins_2fa()', null),
    ('public.save_role(null, ''Social Media'', true)', 'kein_globaladmin'), ('public.people()', null), ('public.overview()->''me''->>''code_age''', '0')) v(q, soll);
  perform pg_temp.gleich('Coach ohne Code bleibt Coach', pg_temp.ohne_code(1, 'public.overview()->>''manages'''), '["black"]'), pg_temp.gleich('Mitglied ohne Code', pg_temp.ohne_code(2, 'json_array_length(public.overview()->''trainings'')::text'), '1');
  perform pg_temp.sag('Admin mit Code', 5, 'json_array_length(public.people()) > 3', 'true'), pg_temp.sag('mit Code: aal2', 5, 'public.overview()->''me''->>''aal''', 'aal2'), pg_temp.sag('kein Zwei-Faktor bei Mitgliedern', 2, 'public.overview()->''me''->>''mfa''', null);
  -- Zwei-Faktor zurücksetzen
  insert into auth.mfa_factors (id, user_id, status) values (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 'verified'), (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 'unverified');
  insert into auth.sessions (id, user_id) values (gen_random_uuid(), '00000000-0000-4000-8000-000000000005'), (gen_random_uuid(), '00000000-0000-4000-8000-000000000005'), (gen_random_uuid(), '00000000-0000-4000-8000-000000000004');
  perform pg_temp.sag('eingerichtet', 5, 'public.overview()->''me''->>''mfa''', 'true'), pg_temp.sag('nur angefangen zählt nicht', 4, 'public.overview()->''me''->>''mfa''', 'false');
  perform pg_temp.sag('Liste der Admins', 4, '(select string_agg((x->>''name'') || ''='' || (x->>''mfa'') || (x->>''me''), '','') from json_array_elements(public.admins_2fa()) x)', 'Global=falsetrue,Admin=truefalse');
  perform pg_temp.sag('Mitglied ist kein Ziel', 4, 'public.reset_2fa(' || pg_temp.p(2) || ')', 'kein_ziel'), pg_temp.sag('Unbekannt', 4, 'public.reset_2fa(gen_random_uuid())', 'person_weg');
  perform pg_temp.sag('zurücksetzen', 4, 'public.reset_2fa(' || pg_temp.p(5) || ')', 'ok'); perform pg_temp.gleich('weg, auch alle Geräte abgemeldet', (select count(*) from auth.mfa_factors where user_id::text like '%5')::text || (select count(*) from auth.sessions where user_id::text like '%5'), '00');
  perform pg_temp.sag('sich selbst', 4, 'public.reset_2fa(' || pg_temp.p(4) || ')', 'ok'); perform pg_temp.gleich('selbst bleibt angemeldet', (select count(*) from auth.mfa_factors where user_id::text like '%4')::text || (select count(*) from auth.sessions where user_id::text like '%4'), '01');
  -- Sperren
  update public.profiles set roles = '{vorstand}' where number = 8;
  perform pg_temp.sag('vorher bei den Kontakten', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Acht'')::text', '1');
  perform pg_temp.sag('sich selbst sperren', 4, 'public.block_person(' || pg_temp.p(4) || ', true)', 'selbst'), pg_temp.sag('Unbekannt sperren', 4, 'public.block_person(gen_random_uuid(), true)', 'person_weg');
  -- gäbe es einen zweiten Globaladmin, könnte man ihn nicht sperren
  update public.profiles set role = 'globaladmin' where number = 6;
  perform pg_temp.sag('anderen Globaladmin sperren', 4, 'public.block_person(' || pg_temp.p(6) || ', true)', 'globaladmin');
  update public.profiles set role = 'mitglied' where number = 6;
  perform pg_temp.sag('sperren', 4, 'public.block_person(' || pg_temp.p(8) || ', true)', 'ok'), pg_temp.sag('nochmals', 4, 'public.block_person(' || pg_temp.p(8) || ', true)', 'ok');
  perform pg_temp.gleich('kommende Antworten weg, alte bleiben', (select string_agg(training_id::text, ',') from public.votes where user_id::text like '%8') || '/' || (select count(*) from public.event_votes where user_id::text like '%8'), p || '/0');
  perform pg_temp.gleich('Gesperrt sieht: ' || q, pg_temp.als(8, 'select ' || q), soll) from (values ('public.overview()->''me''->>''blocked''', 'true'), ('json_array_length(public.overview()->''trainings'')::text', '0'), ('json_array_length(public.overview()->''events'')::text', '0'),
    ('public.overview()->>''contacts''', null), ('json_array_length(public.overview()->''coaches'')::text', '0'), ('public.overview()->>''next''', null), ('public.overview()->>''jobs''', null), ('public.courses()::text', null),
    ('public.vote(' || t || ', true)', 'nicht_gefunden'), ('public.vote_event(' || e || ', true)', 'event_weg'), ('json_array_length(public.event_people(' || e || '))::text', '0'), ('public.photos(array[gen_random_uuid()])::text', '[]'),
    ('(select count(*) from public.profiles)::text', 'verboten'), ('(select count(*) from public.trainings)::text', '0'), ('(select count(*) from public.votes)::text', 'verboten'), ('public.join_club(''nur-fuer-den-test'', ''Acht'', 8, ''black'')', 'ok'), ('public.overview()->''me''->>''blocked''', 'true')) v(q, soll);
  perform pg_temp.gleich('andere sehen sie nicht: ' || i || ' ' || q, pg_temp.als(i, 'select ' || q), '0') from unnest(array[2, 5]) i, unnest(array['(select count(*) from json_array_elements(public.overview()->''trainings''->0->''people'') x where x->>''name'' = ''Acht'')::text', '(select count(*) from json_array_elements(public.event_people(' || e || ')) x where x->>''name'' = ''Acht'')::text',
    '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Acht'')::text']) q;
  perform pg_temp.sag('wer noch antworten muss, ohne Gesperrte', 5, '(select (x->>''yes'') || ''/'' || (x->>''wait'') from json_array_elements(public.overview()->''events'') x)', '1/' || (select count(*) - 1 from public.profiles where blocked_at is null)); -- Vereinsevent: alle ausser Acht, eine Zusage
  perform pg_temp.sag('Admins sehen sie nicht in der Liste', 5, '(select count(*) from json_array_elements(public.people()) x where x->>''name'' = ''Acht'')::text', '0'), pg_temp.sag('und ändern sie nicht', 5, 'public.save_person(' || pg_temp.p(8) || ', ''{black}'', ''{}'', false)', 'gesperrt');
  perform pg_temp.sag('Admin sieht sie bei den Trainings nicht', 5, '(select count(*) from json_array_elements(public.overview()->''trainings''->0->''people'') x where x->>''name'' = ''Acht'')::text', '0');
  perform pg_temp.sag('im Archiv, wo sie dabei war', 5, '(select string_agg(x->>''name'', '','') from json_array_elements(public.archive_people(''t'', ' || p || ')) x where x->>''name'' = ''Acht'')', 'Acht'),
    pg_temp.sag('sonst nicht', 5, '(select count(*) from json_array_elements(public.archive_people(''t'', ' || t || ')) x where x->>''name'' = ''Acht'')::text', '0');
  perform pg_temp.sag('Liste zum Sperren', 4, '(select string_agg((x->>''name'') || case when x->>''blocked'' is null then '''' else ''!'' end, '','') from json_array_elements(public.block_list()) x where x->>''name'' in (''Acht'', ''Mitglied'', ''Global''))', 'Acht!,Mitglied');
  perform pg_temp.sag('Admin sperren', 4, 'public.block_person(' || pg_temp.p(5) || ', true)', 'ok'), pg_temp.sag('gesperrter Admin hat keine Rechte', 5, 'coalesce(public.people()::text, ''-'') || public.save_page(''info'', ''{}'') || coalesce(public.overview()->>''manages'', ''-'')', '-kein_admin-');
  perform pg_temp.sag('freigeben', 4, 'public.block_person(' || pg_temp.p(5) || ', false) || public.block_person(' || pg_temp.p(8) || ', false)', 'okok'), pg_temp.sag('wieder da', 5, '(select count(*) from json_array_elements(public.overview()->''trainings''->0->''people'') x where x->>''name'' = ''Acht'')::text', '1'),
    pg_temp.sag('Rollen noch da', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Acht'')::text', '1'), pg_temp.sag('darf wieder antworten', 8, 'public.vote(' || t || ', true)', 'ok'), pg_temp.sag('Admin wieder Admin', 5, 'json_typeof(public.people())', 'array');
  -- Vereinspasswort
  perform pg_temp.sag('zu kurz', 4, 'public.set_club_code('' kurz  '')', 'kurz'), pg_temp.sag('zu lang', 4, 'public.set_club_code(repeat(''x'', 61))', 'lang'), pg_temp.sag('gleich wie bisher', 4, 'public.set_club_code('' nur-fuer-den-test '')', 'gleich');
  update private.club set set_at = ((private.today() - 61) + time '12:00') at time zone 'Europe/Zurich'; perform pg_temp.sag('seit 61 Tagen', 4, 'public.overview()->''me''->>''code_age''', '61'), pg_temp.sag('nur der Globaladmin sieht das', 5, 'public.overview()->''me''->>''code_age''', null);
  perform pg_temp.sag('neues Passwort', 4, 'public.set_club_code(''  Zebra-Streifen 2027 '')', 'ok'), pg_temp.sag('wieder frisch', 4, 'public.overview()->''me''->>''code_age''', '0');
  delete from private.tries; perform pg_temp.sag('altes gilt nicht mehr', 7, 'public.join_club(''nur-fuer-den-test'', ''Sieben'', 7, ''black'')', 'falsch'), pg_temp.sag('neues gilt', 7, 'public.join_club(''Zebra-Streifen 2027'', ''Sieben'', 7, ''black'')', 'wartet');
  delete from private.antraege;
  -- Eigene Rollen
  perform pg_temp.sag('Rolle erfassen', 4, 'public.save_role(null, ''  Social   Media '', true)', 'ok'), pg_temp.sag('gibt es schon', 4, 'public.save_role(null, ''social media'', false)', 'rolle_gibt_es'), pg_temp.sag('feste Rolle', 4, 'public.save_role(null, ''Präsident:in'', true)', 'rolle_gibt_es'),
    pg_temp.sag('zu kurz', 4, 'public.save_role(null, ''x'', true)', 'name'), pg_temp.sag('zu lang', 4, 'public.save_role(null, repeat(''x'', 31), true)', 'name'), pg_temp.sag('unbekannte ändern', 4, 'public.save_role(''xabcdefg'', ''Fotos'', true)', 'rolle_weg');
  select key into f from private.roles where name = 'Social Media';
  perform pg_temp.sag('alle sehen den Namen', 2, '(select string_agg((x->>''name'') || (x->>''contact''), '','') from json_array_elements(public.overview()->''jobs'') x)', 'Social Mediatrue'), pg_temp.sag('vor dem Beitritt nicht', 7, 'public.overview()->>''jobs''', null);
  perform pg_temp.gleich('Admin vergibt sie', pg_temp.sp(5, 2, '{black}', '{' || f || '}'), 'ok'), pg_temp.gleich('erfundene nicht', pg_temp.sp(5, 2, '{black}', '{xzzzzzzz}'), 'rolle_unbekannt');
  perform pg_temp.sag('bei den Kontakten', 8, '(select x->>''roles'' from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Mitglied'')', '["' || f || '"]');
  perform pg_temp.sag('nicht mehr bei den Kontakten', 4, 'public.save_role(''' || f || ''', ''Social Media'', false)', 'ok'), pg_temp.sag('weg', 8, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Mitglied'')::text', '0');
  update public.profiles set roles = array['vorstand', f] where number = 2; perform pg_temp.sag('mit anderer Rolle: nur diese steht da', 8, '(select x->>''roles'' from json_array_elements(public.overview()->''contacts'') x where x->>''name'' = ''Mitglied'')', '["vorstand"]');
  perform pg_temp.sag('umbenennen', 4, 'public.save_role(''' || f || ''', ''Medien'', true)', 'ok'), pg_temp.sag('löschen', 4, 'public.remove_role(''' || f || ''')', 'ok'), pg_temp.sag('nochmals', 4, 'public.remove_role(''' || f || ''')', 'rolle_weg');
  perform pg_temp.gleich('bei allen entfernt', (select array_to_string(roles, ',') from public.profiles where number = 2), 'vorstand');
  perform pg_temp.gleich('höchstens 30', (select string_agg(pg_temp.als(4, 'select public.save_role(null, ''Rolle ' || i || ''', true)'), '' order by i) from generate_series(1, 31) i), repeat('ok', 30) || 'zu_viele');
  delete from private.roles;
end $x$;
-- Schritt 9: Trainingsordner, Farbe der Teams, Kontakte ohne Coaches. 1 Coach, 2 und 8 Mitglieder, 4 Globaladmin, 5 Admin
create or replace function pg_temp.ohne_q(wer int, q text) returns text language plpgsql as $$ declare r text; begin perform set_config('test.aal', 'aal1', true); r := pg_temp.als(wer, q); perform set_config('test.aal', '', true); return r; end $$;
do $x$
declare a text; b text; c text; e text; f text; g text; h text; k text; jpg text := '/9j/' || repeat('A', 100); v text := gen_random_uuid() || '.mp4';
begin
  delete from private.themen; delete from private.ordner_tries; delete from storage.objects; delete from private.photos where ordner;
  update public.profiles set ordner_at = null, blocked_at = null where true;
  update public.profiles set roles = '{coach}' where number = 1;
  update private.club set ordner_code = '482731';
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.ordner()::text', 'public.ordner_thema(1)::text', 'public.open_ordner(''482731'')',
    'public.save_team(null, ''Team X'', ''black'')', 'public.new_ordner_code()', 'public.save_thema(null, null, ''Drills'', '''')::text', 'public.add_ordner_photo(' || quote_literal(jpg) || ')::text']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(1, 'select ' || q), 'verboten') from unnest(array['private.new_code()', '(select count(*) from private.themen)::text',
    '(select count(*) from private.eintraege)::text', '(select ordner_code from private.club)', '(select count(*) from private.ordner_tries)::text']) q;
  perform pg_temp.gleich('selbst freischalten geht nicht', pg_temp.als(2, 'with x as (update public.profiles set ordner_at = now() where id = auth.uid() returning 1) select count(*)::text from x'), 'verboten');
  -- Teams mit Farbe
  perform pg_temp.sag('Mitglied', 2, 'public.save_team(null, ''Team Gold'', ''verein'')', 'kein_admin'), pg_temp.gleich('Admin ohne Code', pg_temp.ohne_code(5, 'public.save_team(null, ''Team Gold'', ''verein'')'), 'kein_admin');
  perform pg_temp.sag('neues Team weiss', 5, 'public.save_team(null, ''  Team   Gold '', ''white'')', 'ok'), pg_temp.sag('Farbe gibt es nicht', 5, 'public.save_team(null, ''Team Rot'', ''red'')', 'farbe'),
    pg_temp.sag('ohne Farbe', 5, 'public.save_team(null, ''Team Rot'', null)', 'farbe'), pg_temp.sag('Name zu kurz', 5, 'public.save_team(null, ''x'', ''black'')', 'teamname'), pg_temp.sag('gibt es schon', 5, 'public.save_team(null, ''team gold'', ''black'')', 'team_gibt_es');
  select key into k from public.teams where name = 'Team Gold';
  perform pg_temp.gleich('gespeichert', (select look from public.teams where key = k), 'white');
  perform pg_temp.sag('Farbe ändern', 5, 'public.save_team(' || quote_literal(k) || ', ''Team Gold'', ''verein'')', 'ok'), pg_temp.sag('umbenennen auf ein anderes', 5, 'public.save_team(' || quote_literal(k) || ', ''Team Black'', ''verein'')', 'team_gibt_es'),
    pg_temp.sag('unbekanntes Team', 5, 'public.save_team(''tgibtsnicht'', ''Team Neu'', ''black'')', 'team_weg'), pg_temp.sag('Mitglied ändert nicht', 2, 'public.save_team(' || quote_literal(k) || ', ''Team Gold'', ''black'')', 'kein_admin');
  perform pg_temp.gleich('geändert', (select name || look from public.teams where key = k), 'Team Goldverein');
  delete from public.teams where key = k;
  -- Kontakte ohne Coaches
  perform pg_temp.sag('Coach nicht bei den Kontakten', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''1'')::text', '0');
  perform pg_temp.sag('aber bei den Coaches des Teams', 2, '(select count(*) from json_array_elements(public.overview()->''coaches'') x where x->>''number'' = ''1'')::text', '1');
  update public.profiles set roles = '{coach,vorstand}' where number = 1;
  perform pg_temp.sag('Coach im Vorstand schon', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''1'')::text', '1');
  update public.profiles set roles = '{spielervertretung}' where number = 8;
  perform pg_temp.sag('Spielervertretung ab Schritt 10 nicht mehr', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''8'')::text', '0');
  update public.profiles set roles = '{coach}' where number = 1; update public.profiles set roles = '{}' where number = 8;
  -- ab Schritt 11 ordnet nur die Verwaltung des Ordners: Coach 1 und Globaladmin 4 bekommen sie hier, damit alles wie bisher geht
  update public.profiles set roles = '{coach,ordner_verwaltung}' where number = 1; update public.profiles set roles = roles || '{ordner_verwaltung}' where number = 4;
  -- Wer den Ordner sieht
  perform pg_temp.sag('Mitglied: zu', 2, '(public.overview()->''me''->>''ordner'') || coalesce(public.ordner()::text, ''-'') || coalesce(public.ordner_thema(1)::text, ''-'')', 'false--');
  perform pg_temp.sag('Coach: offen und bearbeiten', 1, '(public.overview()->''me''->>''ordner'') || (public.overview()->''me''->>''ordner_edit'') || (public.ordner()->>''edit'') || (public.ordner()->>''code'')', 'truetruetrue482731');
  perform pg_temp.sag('Admin mit Code', 5, 'public.ordner()->>''edit''', 'true'), pg_temp.sag('Globaladmin', 4, 'public.ordner()->>''edit''', 'true');
  perform pg_temp.gleich('Admin ohne Code: wie ein Mitglied', pg_temp.ohne_code(5, 'coalesce(public.ordner()::text, ''-'') || (public.overview()->''me''->>''ordner_edit'')'), '-false');
  perform pg_temp.gleich('Coach ohne Code: bleibt Coach', pg_temp.ohne_code(1, 'public.ordner()->>''edit'''), 'true');
  update public.profiles set blocked_at = now() where number = 1;
  perform pg_temp.sag('gesperrter Coach', 1, 'coalesce(public.ordner()::text, ''-'') || (public.overview()->''me''->>''ordner'')', '-false');
  update public.profiles set blocked_at = null where number = 1;
  -- Themen
  perform pg_temp.sag('Mitglied erstellt kein Thema', 2, 'public.save_thema(null, null, ''Drills Defense'', '''')->>''r''', 'keine_verwaltung'), pg_temp.gleich('Admin ohne Code auch nicht', pg_temp.ohne_code(5, 'public.save_thema(null, null, ''Drills Defense'', '''')->>''r'''), 'keine_verwaltung');
  a := pg_temp.als(1, 'select public.save_thema(null, null, ''  Drills   Defense '', '''')->>''id''');
  b := pg_temp.als(1, 'select public.save_thema(null, ' || a || ', ''Speed & Agility'', ''Schnell starten'')->>''id''');
  c := pg_temp.als(4, 'select public.save_thema(null, null, ''Konditions-Drills'', '''')->>''id''');
  perform pg_temp.sag('Kapitel im Kapitel', 1, 'public.save_thema(null, ' || b || ', ''Tiefer'', '''')->>''r''', 'thema_weg'), pg_temp.sag('Name zu kurz', 1, 'public.save_thema(null, null, ''x'', '''')->>''r''', 'name'),
    pg_temp.sag('Text zu lang', 1, 'public.save_thema(null, null, ''Lang'', repeat(''x'', 1501))->>''r''', 'text_lang'), pg_temp.sag('Oberthema mit Kapiteln wird kein Kapitel', 1, 'public.save_thema(' || a || ', ' || c || ', ''Drills Defense'', '''')->>''r''', 'hat_kapitel'),
    pg_temp.sag('nicht in sich selbst', 1, 'public.save_thema(' || c || ', ' || c || ', ''Konditions-Drills'', '''')->>''r''', 'hat_kapitel'), pg_temp.sag('unbekanntes Thema', 1, 'public.save_thema(999999, null, ''Weg'', '''')->>''r''', 'thema_weg');
  perform pg_temp.sag('Inhaltsverzeichnis', 1, '(select string_agg((x->>''name'') || ''/'' || coalesce(x->>''parent'', ''-''), '','') from json_array_elements(public.ordner()->''themen'') x)', 'Drills Defense/-,Speed & Agility/' || a || ',Konditions-Drills/-');
  perform pg_temp.sag('Kapitel wird Oberthema', 1, 'public.save_thema(' || b || ', null, ''Speed & Agility'', ''Schnell starten'')->>''r''', 'ok'), pg_temp.sag('und wieder Kapitel', 1, 'public.save_thema(' || b || ', ' || a || ', ''Speed & Agility'', ''Schnell starten'')->>''r''', 'ok');
  -- Bilder
  perform pg_temp.sag('Mitglied lädt kein Bild hoch', 2, 'public.add_ordner_photo(' || quote_literal(jpg) || ')->>''r''', 'kein_coach'), pg_temp.sag('kein JPEG', 1, 'public.add_ordner_photo(''<svg>'')->>''r''', 'foto'),
    pg_temp.sag('zu gross', 1, 'public.add_ordner_photo(''/9j/'' || repeat(''A'', 400000))->>''r''', 'foto'), pg_temp.sag('gross geht', 1, 'public.add_ordner_photo(''/9j/'' || repeat(''A'', 399990))->>''r''', 'ok');
  f := pg_temp.als(1, 'select public.add_ordner_photo(' || quote_literal(jpg) || ')->>''id''');
  insert into private.photos (owner, data) values ('00000000-0000-4000-8000-000000000002', jpg) returning id into g;
  -- Einträge
  e := pg_temp.als(1, 'select public.save_eintrag(null, ' || b || ', ''Dave-Drill'', ''Mobilität'', ''Langsam und sauber'', array[''1-3 Readsteps'', ''  '', '' Backpedals ''], array[''5 Hütchen'', ''1 Ball''], ' || quote_literal(v) || ', 48, ' || quote_literal(f) || ')->>''id''');
  perform pg_temp.gleich('gespeichert', (select titel || '|' || array_to_string(schritte, ';') || '|' || array_to_string(material, ';') || '|' || video || '|' || dauer || '|' || bild from private.eintraege where id = e::bigint),
    'Dave-Drill|1-3 Readsteps;Backpedals|5 Hütchen;1 Ball|' || v || '|48|' || f);
  perform pg_temp.gleich('Fehler: ' || w, pg_temp.als(1, 'select public.save_eintrag(' || q || ')->>''r'''), w) from (values
    ('null, ' || b || ', ''x'', '''', '''', null, null, null, null, null', 'titel'), ('null, ' || b || ', ''Test'', repeat(''x'', 601), '''', null, null, null, null, null', 'text_lang'),
    ('null, ' || b || ', ''Test'', '''', '''', null, null, ''javascript:alert(1)'', null, null', 'video'), ('null, ' || b || ', ''Test'', '''', '''', null, null, ''http://hudl.com/x'', null, null', 'video'),
    ('null, ' || b || ', ''Test'', '''', '''', null, null, ''../../etc/passwd.mp4'', null, null', 'video'), ('null, ' || b || ', ''Test'', '''', '''', null, null, ''https://hudl.com/'' || repeat(''a'', 490), null, null', 'video'), ('null, ' || b || ', ''Test'', '''', '''', null, null, ''https://hudl.com/x'', 5000, null', 'video'),
    ('null, 999999, ''Test'', '''', '''', null, null, null, null, null', 'thema_weg'), ('null, ' || b || ', ''Test'', '''', '''', null, null, null, null, gen_random_uuid()', 'foto'),
    ('null, ' || b || ', ''Test'', '''', '''', null, null, null, null, ' || quote_literal(g), 'foto'), ('null, ' || b || ', ''Test'', '''', '''', array(select ''x'' from generate_series(1, 31)), null, null, null, null', 'zu_viel'),
    ('null, ' || b || ', ''Test'', '''', '''', array[repeat(''x'', 301)], null, null, null, null', 'zu_viel'), ('null, ' || b || ', ''Test'', '''', '''', null, array[repeat(''x'', 61)], null, null, null', 'zu_viel'),
    ('999999, ' || b || ', ''Test'', '''', '''', null, null, null, null, null', 'eintrag_weg')) t(q, w);
  perform pg_temp.sag('Mitglied speichert nicht', 2, 'public.save_eintrag(null, ' || b || ', ''Test'', '''', '''', null, null, null, null, null)->>''r''', 'kein_coach'), pg_temp.sag('und löscht nicht', 2, 'public.remove_eintrag(' || e || ')->>''r''', 'kein_coach');
  perform pg_temp.sag('Zahl im Inhaltsverzeichnis', 1, '(select x->>''n'' from json_array_elements(public.ordner()->''themen'') x where x->>''id'' = ' || quote_literal(b) || ')', '1');
  perform pg_temp.sag('Einträge des Kapitels', 1, '(select string_agg((x->>''titel'') || (x->>''dauer''), '','') from json_array_elements(public.ordner_thema(' || b || ')) x)', 'Dave-Drill48');
  -- Code für Mitglieder
  perform pg_temp.sag('falscher Code', 2, 'public.open_ordner(''000000'')', 'code_falsch'), pg_temp.sag('leerer Code', 2, 'public.open_ordner(null)', 'code_falsch');
  perform pg_temp.als(2, 'select public.open_ordner(''111111'')') from generate_series(1, 3);
  perform pg_temp.sag('nach 5 Fehlern ist Pause', 2, 'public.open_ordner(''482731'')', 'zu_viele'), pg_temp.sag('anderes Mitglied nicht', 8, 'public.open_ordner(''000001'')', 'code_falsch');
  delete from private.ordner_tries where user_id = '00000000-0000-4000-8000-000000000002';
  perform pg_temp.sag('richtiger Code, mit Leerzeichen', 2, 'public.open_ordner('' 482 731 '')', 'ok'), pg_temp.sag('nochmals', 2, 'public.open_ordner(''x'')', 'ok');
  perform pg_temp.sag('Mitglied liest, sieht den Code nicht', 2, '(public.overview()->''me''->>''ordner'') || (public.ordner()->>''edit'') || coalesce(public.ordner()->>''code'', ''-'') || json_array_length(public.ordner_thema(' || b || '))', 'truefalse-1');
  perform pg_temp.sag('Bilder aus dem Ordner', 2, 'json_array_length(public.photos(array[' || quote_literal(f) || ']::uuid[]))::text', '1'), pg_temp.sag('nicht für andere', 8, 'json_array_length(public.photos(array[' || quote_literal(f) || ']::uuid[]))::text', '0');
  perform pg_temp.sag('kein neuer Code für Mitglieder', 2, 'coalesce(public.new_ordner_code(), ''-'')', '-');
  h := pg_temp.als(1, 'select public.new_ordner_code()');
  perform pg_temp.gleich('neuer Code', (h ~ '^[0-9]{6}$' and h <> '482731')::text, 'true');
  perform pg_temp.sag('alter Code gilt nicht mehr', 8, 'public.open_ordner(''482731'')', 'code_falsch'), pg_temp.sag('neuer gilt', 8, 'public.open_ordner(' || quote_literal(h) || ')', 'ok'), pg_temp.sag('wer schon drin ist, bleibt', 2, 'public.ordner()->>''edit''', 'false');
  update public.profiles set blocked_at = now() where number = 2;
  perform pg_temp.sag('gesperrt: zu', 2, 'coalesce(public.ordner()::text, ''-'') || public.open_ordner(' || quote_literal(h) || ')', '-person_weg');
  update public.profiles set blocked_at = null where number = 2;
  perform pg_temp.sag('freigegeben: wieder offen', 2, 'public.ordner()->>''edit''', 'false');
  -- Speicher für Videos: nur Coaches laden hoch und löschen, lesen dürfen alle mit Zugang
  perform pg_temp.gleich('Coach lädt hoch', pg_temp.als(1, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ' || quote_literal(v) || ') returning 1) select count(*)::text from x'), '1');
  perform pg_temp.gleich('Mitglied nicht', pg_temp.als(2, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ''x.mp4'') returning 1) select count(*)::text from x'), 'verboten');
    perform pg_temp.gleich('Admin ohne Code lädt nicht hoch', pg_temp.ohne_q(5, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ''y.mp4'') returning 1) select count(*)::text from x'), 'verboten');
  perform pg_temp.sag('Mitglied mit Zugang sieht es', 2, '(select count(*)::text from storage.objects where bucket_id = ''ordner'')', '1');
  update public.profiles set ordner_at = null where number = 8;
  perform pg_temp.sag('ohne Zugang nicht', 8, '(select count(*)::text from storage.objects where bucket_id = ''ordner'')', '0');
  perform pg_temp.gleich('Mitglied löscht nicht', pg_temp.als(2, 'with x as (delete from storage.objects where bucket_id = ''ordner'' returning 1) select count(*)::text from x'), '0');
  -- Ändern, verschieben, löschen
  h := pg_temp.als(1, 'select public.add_ordner_photo(' || quote_literal(jpg) || ')->>''id''');
  perform pg_temp.sag('Video durch Link ersetzt: altes Video weg', 1, 'public.save_eintrag(' || e || ', ' || b || ', ''Dave-Drill'', '''', '''', null, null, ''https://www.hudl.com/video/1'', 48, ' || quote_literal(h) || ')::text',
    '{"r" : "ok", "id" : ' || e || ', "frei" : true, "weg" : ["' || v || '"]}');
  perform pg_temp.gleich('altes Bild gelöscht', (select count(*)::text from private.photos where id = f::uuid), '0');
  perform pg_temp.sag('gleiches Video: nichts weg', 1, 'public.save_eintrag(' || e || ', ' || c || ', ''Dave-Drill'', '''', '''', null, null, ''https://www.hudl.com/video/1'', null, ' || quote_literal(h) || ')->>''weg''', '[]');
  perform pg_temp.gleich('verschoben, Link ohne Dauer', (select thema::text || '/' || coalesce(dauer::text, '-') from private.eintraege where id = e::bigint), c || '/-');
  e := pg_temp.als(1, 'select public.save_eintrag(null, ' || b || ', ''W-Drill'', '''', '''', null, null, ' || quote_literal(v) || ', 42, null)->>''id''');
  perform pg_temp.sag('Thema löschen: Kapitel und Videos mit', 1, 'public.remove_thema(' || a || ')::text', '{"r" : "ok", "weg" : ["' || v || '"]}');
  perform pg_temp.gleich('weg', (select count(*)::text from private.themen where id in (a::bigint, b::bigint)) || (select count(*) from private.eintraege where id = e::bigint), '00');
  perform pg_temp.sag('Mitglied löscht kein Thema', 2, 'public.remove_thema(' || c || ')->>''r''', 'keine_verwaltung');
  e := (select id::text from private.eintraege where thema = c::bigint);
  perform pg_temp.sag('Eintrag löschen', 1, 'public.remove_eintrag(' || e || ')::text', '{"r" : "ok", "weg" : []}'), pg_temp.sag('nochmals', 1, 'public.remove_eintrag(' || e || ')->>''r''', 'eintrag_weg');
  perform pg_temp.gleich('sein Bild auch', (select count(*)::text from private.photos where id = h::uuid), '0');
  -- Bilder, die nie gespeichert wurden, verschwinden nach einem Tag
  update private.photos set created_at = now() - interval '2 days' where ordner;
  perform pg_temp.als(1, 'select public.add_ordner_photo(' || quote_literal(jpg) || ')');
  perform pg_temp.gleich('alte weg', (select count(*)::text from private.photos where ordner), '1');
  delete from private.themen; delete from private.photos where ordner or id = g::uuid; delete from storage.objects; update public.profiles set ordner_at = null where true;
  update public.profiles set roles = array_remove(roles, 'ordner_verwaltung') where true;
end $x$;
-- Schritt 10: Events für mehrere Teams, WhatsApp, Kontakte, Mitteilungen, Grau. 1 Coach Black, 2 Mitglied Black, 4 Globaladmin, 5 Admin, 6 Team Drei, 8 Team Grau
create or replace function pg_temp.evt(wer int, teams text, was text, tag int, id text default 'null', bis text default 'null') returns json language plpgsql as $$ declare r text; begin
  r := pg_temp.als(wer, format('select public.save_event_for(%s, ''gameday'', %s, %L, ''Allmend'', %s, ''10:00'', null, %s, '''', null)::text', id, teams, was, pg_temp.tag(tag), bis));
  return (case when r = 'verboten' then '{"r":"verboten"}' else r end)::json; end $$;
do $x$
declare g text; d text; e text; f text; h text; n text; ga text; bg text;
begin
  delete from public.events; delete from private.notices; delete from private.phones;
  update public.profiles set blocked_at = null where true;
  update public.profiles set roles = '{coach}', role = 'coach', teams = '{black}', team = 'black' where number = 1;
  update public.profiles set roles = '{}', teams = '{black}', team = 'black' where number = 2;
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.set_whatsapp(true)', 'public.remove_phone()', 'public.dismiss_notice(1)', 'public.notices_admin()::text',
    'public.save_notice(''Hallo'', '''', null)::text', 'public.remove_notice(1)', 'public.save_event_for(null, ''gameday'', null, ''X'', ''Y'', current_date + 3, ''10:00'', null, null, '''', null)::text']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['(select count(*) from private.notices)::text', '(select count(*) from private.notice_seen)::text', 'private.can_teams(null)::text',
    'private.sees_teams(null)::text', '(select count(*) from public.events)::text']) q;
  -- Grau
  perform pg_temp.sag('graues Team', 5, 'public.save_team(null, ''Team Grau'', ''grau'')', 'ok'), pg_temp.sag('drittes Team', 5, 'public.save_team(null, ''Team Drei'', ''white'')', 'ok'), pg_temp.sag('Rot gibt es nicht', 5, 'public.save_team(null, ''Team Rot'', ''rot'')', 'farbe');
  select key into g from public.teams where name = 'Team Grau'; select key into d from public.teams where name = 'Team Drei';
  perform pg_temp.gleich('grau gespeichert', (select look from public.teams where key = g), 'grau');
  update public.profiles set teams = array[g], team = g, roles = '{}' where number = 8; update public.profiles set teams = array[d], team = d, roles = '{}' where number = 6;
  ga := format('array[''black'', %L]', g); bg := format('array[%L, ''black'']', g);
  -- Events für mehrere Teams: wer sie sieht, wer sie verwaltet
  -- Ab Schritt 33 lädt ein Coach auch andere Teams ein, sein eigenes ist immer dabei (mehr dazu ganz unten)
  perform pg_temp.gleich('Coach nur für ein fremdes Team', pg_temp.evt(1, format('array[%L]', g), 'Zwei', 5)->>'r', 'event_recht'), pg_temp.gleich('Coach für den Verein', pg_temp.evt(1, 'null', 'Alle', 5)->>'r', 'event_recht'),
    pg_temp.gleich('Mitglied', pg_temp.evt(2, 'array[''black'']', 'Black', 5)->>'r', 'kein_coach'), pg_temp.gleich('erfundenes Team', pg_temp.evt(5, 'array[''black'', ''gibtsnicht'']', 'Zwei', 5)->>'r', 'team_weg'),
    pg_temp.gleich('Admin ohne Code', pg_temp.ohne_code(5, format('public.save_event_for(null, ''gameday'', %s, ''Zwei'', ''Allmend'', %s, ''10:00'', null, null, '''', null)->>''r''', ga, pg_temp.tag(5))), 'kein_coach');
  e := pg_temp.evt(5, bg, '  Black   und Grau ', 5, bis => pg_temp.tag(3))->>'id';
  perform pg_temp.gleich('gespeichert, Teams in ihrer Reihenfolge', (select title || ' ' || teams::text || ' ' || team from public.events where id = e::bigint), format('Black und Grau {black,%s} black', g));
  perform pg_temp.sag('Black sieht es', 2, format('(select (x->>''member'') || (x->>''can'') || (x->>''teams'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = %L)', e), format('truefalse["black","%s"]', g));
  perform pg_temp.sag('Grau auch', 8, format('(select (x->>''member'') || (x->>''team'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = %L)', e), 'trueblack');
  perform pg_temp.sag('Team Drei nicht', 6, 'json_array_length(public.overview()->''events'')::text', '0'), pg_temp.sag('und nicht wer kommt', 6, 'public.event_people(' || e || ')::text', '[]');
  perform pg_temp.sag('Coach von Black verwaltet es nicht', 1, format('(select x->>''can'' from json_array_elements(public.overview()->''events'') x where x->>''id'' = %L)', e), 'false'),
    pg_temp.sag('sagt nicht ab', 1, 'public.cancel_event(' || e || ', true)', 'event_weg'), pg_temp.sag('löscht nicht', 1, 'public.remove_event(' || e || ')', 'event_weg'), pg_temp.gleich('ändert nicht', pg_temp.evt(1, 'array[''black'']', 'Nur Black', 5, e)->>'r', 'event_weg');
  perform pg_temp.sag('Black antwortet', 2, 'public.vote_event(' || e || ', true)', 'ok'), pg_temp.sag('Grau antwortet', 8, 'public.vote_event(' || e || ', false)', 'ok'), pg_temp.sag('Drei nicht', 6, 'public.vote_event(' || e || ', true)', 'event_weg');
  perform pg_temp.sag('Zahlen', 5, format('(select (x->>''yes'') || (x->>''no'') || (x->>''wait'') from json_array_elements(public.overview()->''events'') x where x->>''id'' = %L)', e),
    '11' || ((select count(*) from public.profiles where blocked_at is null and coalesce(teams, array[team]) && array['black', g]) - 2));
  -- Der Coach von Black darf es nicht ändern, sieht aber wie alle Coaches, wer nicht kommt
  perform pg_temp.sag('wer kommt: beide Teams', 1, '(select string_agg(x->>''name'', '','' order by x->>''name'') from json_array_elements(public.event_people(' || e || ')) x where x->>''coming'' is not null)', (select string_agg(name, ',' order by name) from public.profiles where number in (2, 8))),
    pg_temp.sag('Mitglied: nur wer dabei ist', 2, '(select string_agg((x->>''name'') || (x->>''coming''), '','') from json_array_elements(public.event_people(' || e || ')) x)', (select name || 'true' from public.profiles where number = 2));
  -- Teams ändern: wer nicht mehr eingeladen ist, verliert seine Antwort
  perform pg_temp.gleich('nur noch Grau', pg_temp.evt(5, format('array[%L]', g), 'Black und Grau', 5, e, pg_temp.tag(3))->>'r', 'ok');
  perform pg_temp.gleich('Antwort von Black weg, Grau bleibt', (select string_agg(p.number::text || v.coming, ',') from public.event_votes v join public.profiles p on p.id = v.user_id where v.event_id = e::bigint), '8false');
  perform pg_temp.sag('Black sieht es nicht mehr', 2, 'json_array_length(public.overview()->''events'')::text', '0');
  perform pg_temp.gleich('ganzer Verein', pg_temp.evt(5, '''{}''', 'Black und Grau', 5, e, pg_temp.tag(3))->>'r', 'ok');
  perform pg_temp.gleich('ohne Teams', (select coalesce(teams::text, '-') || coalesce(team, '-') from public.events where id = e::bigint), '--');
  perform pg_temp.sag('jetzt sieht es auch Drei', 6, '(public.overview()->''events''->0->>''member'')', 'true'), pg_temp.gleich('Antwort von Grau bleibt', (select count(*)::text from public.event_votes where event_id = e::bigint), '1');
  -- eine ältere App ändert nur den Titel, die Teams bleiben
  perform pg_temp.gleich('alte App ändert', pg_temp.ev(5, 'Neuer Titel', '''black''', 5, 3, id => e), 'ok');
  perform pg_temp.gleich('Teams geblieben', (select title || coalesce(teams::text, '-') from public.events where id = e::bigint), 'Neuer Titel-');
  f := pg_temp.als(5, format('select public.save_event(null, ''event'', ''black'', ''Alt'', ''Halle'', %s, ''18:00'', null, %s, '''', null)->>''id''', pg_temp.tag(6), pg_temp.tag(4)));
  perform pg_temp.gleich('alte App erstellt für ein Team', (select teams::text || team from public.events where id = f::bigint), '{black}black');
  -- Coach: eigene Teams ja, beim Ändern auch
  h := pg_temp.evt(1, 'array[''black'', ''black'']', 'Coach', 7)->>'id';
  perform pg_temp.gleich('Coach für sein Team', (select teams::text from public.events where id = h::bigint), '{black}');
  perform pg_temp.gleich('Admin nimmt Grau dazu', pg_temp.evt(5, bg, 'Coach', 7, h)->>'r', 'ok'), pg_temp.gleich('dann darf der Coach nicht mehr', pg_temp.evt(1, 'array[''black'']', 'Coach', 7, h)->>'r', 'event_weg');
  -- Ein Team löschen: Events mehrerer Teams bleiben, Events nur dieses Teams verschwinden
  perform pg_temp.gleich('Event nur für Grau', pg_temp.evt(5, format('array[%L]', g), 'Nur Grau', 8)->>'r', 'ok');
  perform pg_temp.sag('Grau löschen', 5, 'public.remove_team(' || quote_literal(g) || ')', 'ok');
  perform pg_temp.gleich('übrig', (select string_agg(title || teams::text, ',' order by title) from public.events where teams is not null), 'Alt{black},Coach{black}');
  -- Archiv: vergangenes Event zweier Teams
  insert into public.events (kind, teams, title, place, starts_at, signup_until) values ('event', array['black', d], 'Vorbei', 'Halle', now() - interval '3 days', ((now() - interval '4 days') at time zone 'Europe/Zurich')::date) returning id::text into n;
  perform pg_temp.gleich('Trigger setzt team', (select team from public.events where id = n::bigint), 'black');
  perform pg_temp.sag('Archiv kennt die Teams', 5, format('(select x->>''teams'' from json_array_elements(public.archive(50)->''items'') x where x->>''id'' = %L and x->>''type'' = ''e'')', n), format('["black","%s"]', d));
  perform pg_temp.sag('zum Nachtragen: beide Teams', 5, format('(select count(*)::text from json_array_elements(public.archive_people(''e'', %s)) x)', n), (select count(*)::text from public.profiles where blocked_at is null and coalesce(teams, array[team]) && array['black', d]));
  insert into public.events (kind, team, title, place, starts_at) values ('event', d, 'Alt eingefügt', 'Halle', now() + interval '9 days') returning id::text into n;
  perform pg_temp.gleich('alter Weg: teams kommt mit', (select teams::text from public.events where id = n::bigint), format('{%s}', d));
  -- Person aus dem Team genommen: Antworten bei Teamevents weg, bei Vereinsevents nicht
  perform pg_temp.sag('2 antwortet Verein', 2, 'public.vote_event(' || e || ', true)', 'ok'), pg_temp.sag('2 antwortet Black', 2, 'public.vote_event(' || f || ', true)', 'ok');
  perform pg_temp.gleich('2 nach Drei', pg_temp.sp(5, 2, format('{%s}', d), '{}'), 'ok');
  perform pg_temp.gleich('nur die Antwort beim Verein bleibt', (select string_agg(event_id::text, ',') from public.event_votes v join public.profiles p on p.id = v.user_id where p.number = 2), e);
  perform pg_temp.gleich('wieder Black', pg_temp.sp(5, 2, '{black}', '{}'), 'ok');
  -- WhatsApp und Handynummer
  perform pg_temp.sag('2 trägt Nummer ein', 2, 'public.save_me(''Mitglied'', '''', 2, ''079 555 01 24'', false, null)', 'ok'), pg_temp.gleich('2 im Vorstand', pg_temp.sp(5, 2, '{black}', '{vorstand,finanzen}'), 'ok');
  perform pg_temp.sag('WhatsApp an', 8, '(select coalesce(x->>''wa'', ''-'') || coalesce(x->>''tel'', ''-'') from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''2'')', '41795550124-');
  perform pg_temp.sag('selbst: an', 2, 'public.overview()->''me''->>''wa_on''', 'true'), pg_temp.sag('ausschalten', 2, 'public.set_whatsapp(false)', 'ok'), pg_temp.sag('selbst: aus', 2, 'public.overview()->''me''->>''wa_on''', 'false');
  perform pg_temp.sag('andere sehen keine Nummer mehr', 8, '(select coalesce(x->>''wa'', ''-'') || coalesce(x->>''tel'', ''-'') from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''2'')', '--');
  perform pg_temp.sag('Nummer zeigen geht weiter', 2, 'public.save_me(''Mitglied'', '''', 2, ''079 555 01 24'', true, null)', 'ok');
  perform pg_temp.sag('dann nur die Nummer', 8, '(select coalesce(x->>''wa'', ''-'') || coalesce(x->>''tel'', ''-'') from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''2'')', '-+41795550124');
  perform pg_temp.sag('wieder an', 2, 'public.set_whatsapp(true)', 'ok'), pg_temp.sag('ohne Nummer', 8, 'public.set_whatsapp(true)', 'keine_nummer');
  perform pg_temp.sag('8 hat auch eine Nummer', 8, 'public.save_me(''Acht'', '''', 8, ''079 555 01 08'', false, null)', 'ok');
  perform pg_temp.sag('Nummer löschen', 2, 'public.remove_phone()', 'ok');
  perform pg_temp.gleich('die Nummer von 8 bleibt', (select count(*)::text from private.phones p join public.profiles x on x.id = p.user_id where x.number = 8), '1');
  perform pg_temp.gleich('ganz weg', (select count(*)::text from private.phones p join public.profiles x on x.id = p.user_id where x.number = 2), '0');
  perform pg_temp.sag('nirgends mehr', 8, '(select coalesce(x->>''wa'', ''-'') || coalesce(x->>''tel'', ''-'') from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''2'')', '--'),
    pg_temp.sag('auch nicht im Profil', 2, 'coalesce(public.overview()->''me''->>''phone'', ''-'')', '-'), pg_temp.sag('nochmals löschen geht', 2, 'public.remove_phone()', 'ok');
  -- Kontakte: Spielervertretung und Coaches nur auf der Startseite
  update public.profiles set roles = '{spielervertretung}', teams = '{black}', team = 'black' where number = 8; update public.profiles set roles = '{coach,material}' where number = 1;
  perform pg_temp.sag('Kontakte (ab Schritt 15 der Globaladmin statt der Admins)', 2, '(select string_agg(x->>''number'', '','' order by x->>''number'') from json_array_elements(public.overview()->''contacts'') x)', '1,2,4');
  perform pg_temp.sag('Startseite: Coach und Spielervertretung', 2, '(select string_agg(x->>''number'', '','' order by x->>''number'') from json_array_elements(public.overview()->''coaches'') x)', '1,8');
  update public.profiles set roles = '{coach}' where number = 1;
  perform pg_temp.sag('Coach allein nicht', 2, '(select string_agg(x->>''number'', '','' order by x->>''number'') from json_array_elements(public.overview()->''contacts'') x)', '2,4');
  -- Mitteilungen
  update public.profiles set roles = '{finanzen}' where number = 2; -- ab Schritt 27 darf der Vorstand Mitteilungen schreiben, das prüft der Block dazu
  perform pg_temp.sag('Mitglied schreibt keine', 2, 'public.save_notice(''Hallo'', '''', null)->>''r''', 'kein_admin'), pg_temp.gleich('Admin ohne Code auch nicht', pg_temp.ohne_code(5, 'public.save_notice(''Hallo'', '''', null)->>''r'''), 'kein_admin'),
    pg_temp.sag('Coach auch nicht', 1, 'public.save_notice(''Hallo'', '''', null)->>''r''', 'kein_admin');
  perform pg_temp.gleich('Fehler: ' || w, pg_temp.als(5, 'select public.save_notice(' || q || ')->>''r'''), w) from (values ('''x'', '''', null', 'titel'), ('''Hallo'', repeat(''x'', 801), null', 'text_lang'),
    ('''Hallo'', '''', ' || pg_temp.tag(-1), 'bis_vorbei'), ('''Hallo'', '''', ' || pg_temp.tag(400), 'zu_weit')) t(q, w);
  n := pg_temp.als(5, 'select public.save_notice(''  Winterpause  '', ''Ab nächster Woche ist Pause. Man sieht sich im Januar!'', ' || pg_temp.tag(20) || ')->>''id''');
  perform pg_temp.sag('alle sehen sie', 2, '(public.overview()->''notices''->0->>''title'') || json_array_length(public.overview()->''notices'')', 'Winterpause1'), pg_temp.sag('auch Admins', 4, 'json_array_length(public.overview()->''notices'')::text', '1');
  perform pg_temp.sag('wegklicken', 2, 'public.dismiss_notice(' || n || ')', 'ok'), pg_temp.sag('nochmals geht', 2, 'public.dismiss_notice(' || n || ')', 'ok'), pg_temp.sag('unbekannt', 2, 'public.dismiss_notice(999999)', 'mitteilung_weg');
  perform pg_temp.sag('weg für 2', 2, 'json_array_length(public.overview()->''notices'')::text', '0'), pg_temp.sag('nicht für 8', 8, 'json_array_length(public.overview()->''notices'')::text', '1');
  perform pg_temp.sag('Admin sieht, wer sie gelesen hat', 5, '(public.notices_admin()->''items''->0->>''seen'') || (public.notices_admin()->''items''->0->>''live'')', '1true'), pg_temp.sag('Mitglied nicht', 2, 'coalesce(public.notices_admin()::text, ''-'')', '-');
  update public.profiles set blocked_at = now() where number = 8;
  perform pg_temp.sag('gesperrt sieht keine', 8, 'coalesce(public.overview()->>''notices'', ''-'')', '-'), pg_temp.sag('und klickt keine weg', 8, 'public.dismiss_notice(' || n || ')', 'person_weg');
  update public.profiles set blocked_at = null where number = 8;
  update private.notices set until = private.today() - 1 where id = n::bigint;
  perform pg_temp.sag('abgelaufen: weg', 8, 'json_array_length(public.overview()->''notices'')::text', '0'), pg_temp.sag('beim Admin noch da, nicht mehr aktiv', 5, '(public.notices_admin()->''items''->0->>''live'')', 'false');
  perform pg_temp.als(5, 'select public.save_notice(''Nummer ' || i || ''', '''', null)') from generate_series(1, 10) i;
  perform pg_temp.sag('höchstens 10 aufs Mal', 5, 'public.save_notice(''Elf'', '''', null)->>''r''', 'zu_viele'), pg_temp.sag('neueste zuerst, höchstens 5', 2, '(public.overview()->''notices''->0->>''title'') || json_array_length(public.overview()->''notices'')', 'Nummer 105');
  perform pg_temp.sag('Mitglied löscht nicht', 2, 'public.remove_notice(' || n || ')', 'kein_admin'), pg_temp.sag('Admin löscht', 5, 'public.remove_notice(' || n || ')', 'ok'), pg_temp.sag('nochmals', 5, 'public.remove_notice(' || n || ')', 'mitteilung_weg');
  perform pg_temp.gleich('weggeklickt auch weg', (select count(*)::text from private.notice_seen where notice = n::bigint), '0');
  delete from private.notices; delete from public.events; update public.profiles set roles = '{}' where number in (2, 8);
end $x$;
-- Schritt 11: Übungen von Coaches warten auf die Prüfung. 1 Coach Black, 2 Mitglied mit Code, 5 Admin, 8 Mitglied mit der Rolle «Trainingsordner (Verwaltung)»
do $x$
declare a text; b text; e text; f text; k text; v text := gen_random_uuid() || '.mp4'; w text := gen_random_uuid() || '.mp4'; jpg text := '/9j/' || repeat('B', 100);
begin
  delete from private.themen; delete from storage.objects; delete from private.photos where ordner;
  update public.profiles set blocked_at = null, ordner_at = null where true;
  update public.profiles set roles = '{coach}', role = 'coach', teams = '{black}', team = 'black' where number = 1;
  update public.profiles set roles = '{}', teams = '{black}', team = 'black', ordner_at = now() where number = 2;
  update public.profiles set roles = '{}', teams = '{black}', team = 'black' where number = 8;
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.ordner_offen()::text', 'public.approve_eintrag(1)']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['private.ordner_chef()::text', '(select count(*) from private.eintraege)::text']) q;
  -- Die Rolle: Admins geben sie, sie steht nirgends
  perform pg_temp.gleich('Mitglied gibt sie nicht', pg_temp.sp(2, 8, '{black}', '{ordner_verwaltung}'), 'kein_admin');
  perform pg_temp.gleich('Admin gibt sie', pg_temp.sp(5, 8, '{black}', '{ordner_verwaltung,spielervertretung}'), 'ok');
  perform pg_temp.gleich('unbekannte Rolle weiter nicht', pg_temp.sp(5, 8, '{black}', '{ordner_chef}'), 'rolle_unbekannt');
  perform pg_temp.sag('8 ist Verwaltung', 8, '(public.overview()->''me''->>''ordner_chef'') || (public.overview()->''me''->>''ordner'') || (public.overview()->''me''->>''ordner_edit'') || (public.ordner()->>''chef'') || (public.ordner()->>''edit'')', 'truetruetruetruetrue');
  perform pg_temp.sag('Coach nicht', 1, '(public.overview()->''me''->>''ordner_chef'') || (public.ordner()->>''chef'')', 'falsefalse');
  perform pg_temp.sag('Mitglied mit Code nicht', 2, '(public.overview()->''me''->>''ordner_chef'') || (public.ordner()->>''chef'') || (public.ordner()->>''offen'')', 'falsefalse0');
  perform pg_temp.sag('steht nirgends für Mitglieder', 2, 'position(''ordner_verwaltung'' in public.overview()::text)::text', '0');
  perform pg_temp.sag('8 steht bei der Spielervertretung, ohne die Rolle', 2, '(select x->>''roles'' from json_array_elements(public.overview()->''coaches'') x where x->>''number'' = ''8'')', '["spielervertretung"]');
  perform pg_temp.sag('und nicht bei den Kontakten', 2, '(select count(*) from json_array_elements(public.overview()->''contacts'') x where x->>''number'' = ''8'')::text', '0');
  perform pg_temp.sag('Admin sieht sie in der Liste', 5, '(select x->>''roles'' from json_array_elements(public.people()) x where x->>''name'' = ''Acht'')', '["ordner_verwaltung","spielervertretung"]');
  update public.profiles set roles = '{ordner_verwaltung}' where number = 8;
  -- Themen: nur die Verwaltung
  perform pg_temp.sag('Coach erstellt kein Thema', 1, 'public.save_thema(null, null, ''Basics'', '''')->>''r''', 'keine_verwaltung'), pg_temp.sag('Admin auch nicht', 5, 'public.save_thema(null, null, ''Basics'', '''')->>''r''', 'keine_verwaltung');
  a := pg_temp.als(8, 'select public.save_thema(null, null, ''Basics'', '''')->>''id''');
  perform pg_temp.sag('Coach ändert kein Thema', 1, 'public.save_thema(' || a || ', null, ''Anders'', '''')->>''r''', 'keine_verwaltung'), pg_temp.sag('und löscht keines', 1, 'public.remove_thema(' || a || ')->>''r''', 'keine_verwaltung');
  perform pg_temp.sag('Verwaltung ändert', 8, 'public.save_thema(' || a || ', null, ''Basics'', ''Die Grundlagen'')->>''r''', 'ok');
  -- Eine Übung vom Coach wartet
  f := pg_temp.als(1, 'select public.add_ordner_photo(' || quote_literal(jpg) || ')->>''id''');
  perform pg_temp.gleich('Coach lädt ein Video hoch', pg_temp.als(1, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ' || quote_literal(v) || ') returning 1) select count(*)::text from x'), '1');
  perform pg_temp.sag('Coach erstellt', 1, 'public.save_eintrag(null, ' || a || ', ''Coach-Drill'', ''Kurz'', '''', array[''Start''], null, ' || quote_literal(v) || ', 12, ' || quote_literal(f) || ')::jsonb - ''id''', '{"r": "ok", "weg": [], "frei": false}');
  e := (select id::text from private.eintraege where titel = 'Coach-Drill');
  perform pg_temp.gleich('wartet', (select (approved_at is null)::text || (created_by = '00000000-0000-4000-8000-000000000001')::text from private.eintraege where id = e::bigint), 'truetrue');
  perform pg_temp.sag('Mitglied sieht sie nicht', 2, '(select x->>''n'' from json_array_elements(public.ordner()->''themen'') x) || json_array_length(public.ordner_thema(' || a || '))', '00');
  perform pg_temp.sag('der Coach auch nicht im Ordner', 1, 'json_array_length(public.ordner_thema(' || a || '))::text || (public.ordner()->>''offen'')', '01');
  perform pg_temp.sag('aber in seiner Prüfung', 1, '(select string_agg((x->>''titel'') || (x->>''eigen'') || (x->>''von'') || (x->>''dauer''), '','') from json_array_elements(public.ordner_offen()) x)', 'Coach-Drilltrue' || (select name from public.profiles where number = 1) || '12');
  perform pg_temp.sag('Verwaltung sieht sie', 8, '(public.ordner()->>''offen'') || (select string_agg((x->>''titel'') || (x->>''eigen'') || (x->>''von''), '','') from json_array_elements(public.ordner_offen()) x)', '1Coach-Drillfalse' || (select name from public.profiles where number = 1));
  perform pg_temp.sag('anderer, der beiträgt, nicht', 5, '(public.ordner()->>''offen'') || json_array_length(public.ordner_offen())', '00');
  perform pg_temp.sag('Mitglied gar nicht', 2, 'coalesce(public.ordner_offen()::text, ''-'')', '-');
  perform pg_temp.sag('Bild der Übung für die Verwaltung', 8, 'json_array_length(public.photos(array[' || quote_literal(f) || ']::uuid[]))::text', '1');
  -- Ändern und freigeben: nur die Verwaltung
  perform pg_temp.sag('Coach ändert sie nicht mehr', 1, 'public.save_eintrag(' || e || ', ' || a || ', ''Anders'', '''', '''', null, null, ' || quote_literal(v) || ', 12, ' || quote_literal(f) || ')->>''r''', 'keine_verwaltung');
  perform pg_temp.sag('anderer löscht sie nicht', 5, 'public.remove_eintrag(' || e || ')->>''r''', 'keine_verwaltung');
  perform pg_temp.gleich('freigeben: ' || n, pg_temp.als(n, 'select public.approve_eintrag(' || e || ')'), 'keine_verwaltung') from unnest(array[1, 2, 5]) n;
  perform pg_temp.sag('Verwaltung ändert', 8, 'public.save_eintrag(' || e || ', ' || a || ', ''Coach-Drill 2'', ''Kurz'', '''', array[''Start''], null, ' || quote_literal(v) || ', 12, ' || quote_literal(f) || ')::jsonb - ''id''', '{"r": "ok", "weg": [], "frei": false}');
  perform pg_temp.gleich('wartet weiter', (select (approved_at is null)::text || titel from private.eintraege where id = e::bigint), 'trueCoach-Drill 2');
  perform pg_temp.sag('freigeben', 8, 'public.approve_eintrag(' || e || ')', 'ok'), pg_temp.sag('nochmals geht', 8, 'public.approve_eintrag(' || e || ')', 'ok'), pg_temp.sag('unbekannt', 8, 'public.approve_eintrag(999999)', 'eintrag_weg');
  perform pg_temp.gleich('wer freigab', (select (approved_by = '00000000-0000-4000-8000-000000000008')::text || (approved_at is not null) from private.eintraege where id = e::bigint), 'truetrue');
  perform pg_temp.sag('jetzt sieht sie das Mitglied', 2, '(select x->>''n'' from json_array_elements(public.ordner()->''themen'') x) || (select string_agg(x->>''titel'', '','') from json_array_elements(public.ordner_thema(' || a || ')) x)', '1Coach-Drill 2');
  perform pg_temp.sag('ohne den Namen, wer sie eingereicht hat', 2, '((public.ordner_thema(' || a || ')->0)::jsonb ? ''von'')::text', 'false');
  perform pg_temp.sag('nicht mehr in der Prüfung', 1, '(public.ordner()->>''offen'') || json_array_length(public.ordner_offen())', '00');
  perform pg_temp.sag('Coach ändert die freigegebene nicht', 1, 'public.save_eintrag(' || e || ', ' || a || ', ''Anders'', '''', '''', null, null, null, null, null)->>''r''', 'keine_verwaltung');
  perform pg_temp.sag('und löscht sie nicht', 1, 'public.remove_eintrag(' || e || ')->>''r''', 'keine_verwaltung');
  perform pg_temp.gleich('Coach löscht ihr Video nicht', pg_temp.als(1, 'with x as (delete from storage.objects where name = ' || quote_literal(v) || ' returning 1) select count(*)::text from x'), '0');
  perform pg_temp.gleich('auch die Verwaltung nicht direkt', pg_temp.als(8, 'with x as (delete from storage.objects where name = ' || quote_literal(v) || ' returning 1) select count(*)::text from x'), '0');
  perform pg_temp.sag('Verwaltung ändert die freigegebene, sie bleibt frei', 8, 'public.save_eintrag(' || e || ', ' || a || ', ''Coach-Drill'', ''Kurz'', '''', array[''Start''], null, ' || quote_literal(v) || ', 12, ' || quote_literal(f) || ')->>''frei''', 'true');
  -- Übung der Verwaltung: gleich im Ordner
  perform pg_temp.sag('Verwaltung erstellt', 8, 'public.save_eintrag(null, ' || a || ', ''Chef-Drill'', '''', '''', null, null, null, null, null)->>''frei''', 'true');
  perform pg_temp.sag('gleich zu sehen', 2, '(select string_agg(x->>''titel'', '','') from json_array_elements(public.ordner_thema(' || a || ')) x)', 'Coach-Drill,Chef-Drill');
  -- Coach löscht seine wartende Übung, mit Video
  perform pg_temp.als(1, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ' || quote_literal(w) || ') returning 1) select count(*)::text from x');
  b := pg_temp.als(1, 'select public.save_eintrag(null, ' || a || ', ''Zweiter'', '''', '''', null, null, ' || quote_literal(w) || ', 9, null)->>''id''');
  perform pg_temp.gleich('Coach löscht das Video nicht, solange es zur Übung gehört', pg_temp.als(1, 'with x as (delete from storage.objects where name = ' || quote_literal(w) || ' returning 1) select count(*)::text from x'), '0');
  perform pg_temp.sag('Coach löscht seine', 1, 'public.remove_eintrag(' || b || ')::text', '{"r" : "ok", "weg" : ["' || w || '"]}');
  perform pg_temp.gleich('danach löscht die App das Video', pg_temp.als(1, 'with x as (delete from storage.objects where name = ' || quote_literal(w) || ' returning 1) select count(*)::text from x'), '1');
  perform pg_temp.gleich('Mitglied löscht kein Video', pg_temp.als(2, 'with x as (delete from storage.objects where bucket_id = ''ordner'' returning 1) select count(*)::text from x'), '0');
  -- Höchstens 30 warten pro Coach
  perform pg_temp.gleich('höchstens 30', (select string_agg(pg_temp.als(1, 'select public.save_eintrag(null, ' || a || ', ''Nummer ' || i || ''', '''', '''', null, null, null, null, null)->>''r'''), '' order by i) from generate_series(1, 31) i), repeat('ok', 30) || 'zu_viele_offen');
  perform pg_temp.sag('Verwaltung sieht alle 30', 8, 'public.ordner()->>''offen''', '30');
  -- Thema löschen: wartende Übungen mit
  perform pg_temp.sag('Thema weg', 8, 'public.remove_thema(' || a || ')->>''r''', 'ok');
  perform pg_temp.gleich('alles weg', (select count(*)::text from private.eintraege), '0');
  -- Gesperrt: keine Verwaltung mehr
  k := pg_temp.als(8, 'select public.save_thema(null, null, ''Basics'', '''')->>''id''');
  update public.profiles set blocked_at = now() where number = 8;
  perform pg_temp.sag('gesperrt', 8, 'coalesce(public.ordner()::text, ''-'') || (public.save_thema(null, null, ''Neu'', '''')->>''r'')', '-keine_verwaltung');
  update public.profiles set blocked_at = null where number = 8;
  -- Was ein Text im SQL Editor direkt einträgt, ist freigegeben, wie die Übungen von vorher
  insert into private.eintraege (thema, titel) values (k::bigint, 'Aus dem Text');
  perform pg_temp.sag('direkt eingetragen: frei', 2, '(select string_agg(x->>''titel'', '','') from json_array_elements(public.ordner_thema(' || k || ')) x)', 'Aus dem Text');
  delete from private.themen; delete from storage.objects; delete from private.photos where ordner;
  update public.profiles set roles = '{}', ordner_at = null where number in (2, 8);
end $x$;
-- Schritt 12: Trainings mehrerer Teams, Grün, Bilder bei Events, gesperrte Personen löschen. 1 Coach Black, 2 Mitglied Black, 3 Weiss, 4 Globaladmin, 5 Admin, 9 wird gelöscht
create or replace function pg_temp.tr(wer int, q text) returns text language sql as $$ select pg_temp.als(wer, 'select ' || q) $$;
do $x$
declare a text; b text; c text; g text; w text; e text; d9 text := pg_temp.p(9); u9 uuid := '00000000-0000-4000-8000-000000000009'; t5 text := pg_temp.tag(5); jpg text := '/9j/' || repeat('C', 100);
begin
  delete from public.trainings; delete from public.events; delete from private.notices;
  -- Team White gibt es hier nicht mehr: für diesen Teil kurz wieder, am Ende ist es wieder weg
  insert into public.teams (key, name, look, created_at) values ('white', 'Team Weiss', 'white', now()) on conflict (key) do nothing;
  update public.profiles set blocked_at = null where true;
  update public.profiles set roles = '{coach}', role = 'coach', teams = '{black}', team = 'black' where number = 1;
  update public.profiles set roles = '{}', teams = '{black}', team = 'black' where number = 2;
  update public.profiles set roles = '{}', teams = '{white}', team = 'white', role = 'mitglied' where number = 3;
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.delete_person(' || pg_temp.p(2) || ')',
    'public.add_trainings_teams(array[''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Halle'', null)::text', 'public.change_training_for(1, array[''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Halle'')',
    'public.save_event_pic(null, ''event'', null, ''X'', ''Y'', ' || t5 || ', ''10:00'', null, null, '''', null, null)::text']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['private.pic_ok(''hv'')::text', 'private.training_teams()::text']) q;
  -- Grün
  perform pg_temp.sag('grünes Team', 5, 'public.save_team(null, ''Team Women'', ''gruen'')', 'ok'), pg_temp.sag('Lila gibt es nicht', 5, 'public.save_team(null, ''Team Lila'', ''lila'')', 'farbe');
  select key into g from public.teams where name = 'Team Women';
  perform pg_temp.gleich('grün gespeichert', (select look from public.teams where key = g), 'gruen');
  -- Trainings mehrerer Teams: ab Schritt 13 dürfen das alle Coaches (die Prüfung des Orts zeigt, dass das Recht da ist)
  perform pg_temp.sag('Coach: mehrere Teams', 1, 'public.add_trainings_teams(array[''black'', ''white''], ' || t5 || ', ''19:30'', ''21:00'', ''H'', null)->>''r''', 'ort');
  perform pg_temp.sag('Coach: fremdes Team', 1, 'public.add_trainings_teams(array[''white''], ' || t5 || ', ''19:30'', ''21:00'', ''H'', null)->>''r''', 'ort');
  perform pg_temp.sag('Mitglied gar nicht', 2, 'public.add_trainings_teams(array[''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Halle'', null)->>''r''', 'kein_coach');
  perform pg_temp.sag('Coach: eigenes Team', 1, 'public.add_trainings_teams(array[''black''], ' || pg_temp.tag(4) || ', ''19:30'', ''21:00'', ''Halle'', null)->>''r''', 'ok');
  perform pg_temp.gleich('Admin ohne Code nicht', pg_temp.ohne_code(5, 'public.add_trainings_teams(array[''white'', ''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'', null)->>''r'''), 'kein_coach');
  perform pg_temp.sag('Admin: zwei Teams, drei Wochen', 5, 'public.add_trainings_teams(array[''white'', ''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'', ' || pg_temp.tag(19) || ')::text', '{"r" : "ok", "n" : 3}');
  perform pg_temp.gleich('Teams der Reihe nach, team ist das erste', (select string_agg(distinct array_to_string(teams, ',') || '/' || team, ';') from public.trainings where place = 'Allmend'), 'black,white/black');
  perform pg_temp.sag('unbekanntes Team', 5, 'public.add_trainings_teams(array[''black'', ''xx''], ' || pg_temp.tag(6) || ', ''19:30'', ''21:00'', ''Halle'', null)->>''r''', 'kein_coach');
  perform pg_temp.sag('gleiche Zeit: White hat schon', 5, 'public.add_trainings_teams(array[''white''], ' || t5 || ', ''19:30'', ''22:00'', ''Halle'', null)->>''r''', 'schon_da');
  perform pg_temp.sag('auch mit der alten Funktion', 5, 'public.add_trainings_for(''white'', ' || t5 || ', ''19:30'', ''21:00'', ''Halle'', null)->>''r''', 'schon_da');
  perform pg_temp.sag('alte Funktion für ein Team geht weiter', 1, 'public.add_trainings_for(''black'', ' || pg_temp.tag(6) || ', ''19:30'', ''21:00'', ''Halle'', null)::text', '{"r" : "ok", "n" : 1}');
  perform pg_temp.gleich('mit Team in teams', (select array_to_string(teams, ',') from public.trainings where (starts_at at time zone 'Europe/Zurich')::date = private.today() + 6 and place = 'Halle' limit 1), 'black');
  a := (select id::text from public.trainings where place = 'Allmend' order by starts_at limit 1);
  b := (select id::text from public.trainings where place = 'Halle' order by starts_at limit 1);
  -- Sehen und antworten: beide Teams, mit allen auf der Liste
  perform pg_temp.sag('Black sieht es', 2, '(select count(*) from json_array_elements(public.overview()->''trainings'') x where x->>''place'' = ''Allmend'')::text', '3');
  perform pg_temp.sag('White auch', 3, '(select count(*) from json_array_elements(public.overview()->''trainings'') x where x->>''place'' = ''Allmend'')::text || (public.overview()->>''total'')', '33');
  perform pg_temp.sag('mit beiden Teams', 3, '(select x->>''teams'' from json_array_elements(public.overview()->''trainings'') x where (x->>''id'')::bigint = ' || a || ')', '["black","white"]');
  perform pg_temp.sag('White antwortet', 3, 'public.vote(' || a || ', true)', 'ok'), pg_temp.sag('Black antwortet', 2, 'public.vote(' || a || ', false)', 'ok');
  perform pg_temp.sag('Weiss steht bei Black auf der Liste', 2, '(select p->>''coming'' from json_array_elements(public.overview()->''trainings'') x, json_array_elements(x->''people'') p where (x->>''id'')::bigint = ' || a || ' and p->>''name'' = ''Andere'')', 'true');
  perform pg_temp.sag('Black sieht nur Trainings seiner Teams', 2, 'public.overview()->>''total''', '5');
  perform pg_temp.sag('auch direkt keine Karten fremder Teams', 3, '(select count(*) from json_array_elements(private.cards(array[''black''], 60)) x where x->>''teams'' not like ''%white%'')::text', '0'), pg_temp.sag('Black hat eigene', 2, '(select (count(*) > 0)::text from json_array_elements(private.cards(array[''black''], 60)) x where x->>''teams'' not like ''%white%'')', 'true'), pg_temp.sag('direkt: White sieht seine', 3, '(select count(*) from json_array_elements(private.cards(array[''white''], 60)) x where x->>''place'' = ''Allmend'')::text', '3');
  perform pg_temp.sag('Admin sieht es bei White', 5, '(select count(*) from json_array_elements(public.overview_team(''white'', 10)->''trainings'') x where x->>''place'' = ''Allmend'')::text', '3');
  -- Ab Schritt 13 entscheidet auch Coach Black über das gemeinsame Training (die Prüfung der Zeit zeigt, dass das Recht da ist)
  perform pg_temp.sag('Coach Black: darf', 1, 'public.decide(' || a || ', null)', 'ok'), pg_temp.sag('ändern', 1, 'public.change_training(' || a || ', ' || t5 || ', ''19:00'', ''19:00'', ''Allmend'')', 'zeit');
  perform pg_temp.sag('auch mit der neuen Funktion', 1, 'public.change_training_for(' || a || ', array[''black'', ''white''], ' || t5 || ', ''19:00'', ''19:00'', ''Allmend'')', 'zeit');
  perform pg_temp.sag('Mitglied nicht', 2, 'public.remove_training(' || a || ', false)->>''r''', 'kein_coach'), pg_temp.sag('auf der Karte: kann', 1, '(select x->>''can'' from json_array_elements(public.overview()->''trainings'') x where (x->>''id'')::bigint = ' || a || ') || (select x->>''can'' from json_array_elements(public.overview()->''trainings'') x where (x->>''id'')::bigint = ' || b || ')', 'truetrue');
  perform pg_temp.sag('eigenes Training: Teams ändern darf der Coach', 1, 'public.change_training_for(' || b || ', array[''black'', ''white''], ' || pg_temp.tag(4) || ', ''19:30'', ''19:30'', ''Halle'')', 'zeit');
  perform pg_temp.sag('ohne neue Teams geht es', 1, 'public.change_training_for(' || b || ', array[''black''], ' || pg_temp.tag(4) || ', ''19:00'', ''21:00'', ''Halle'')', 'ok');
  update public.profiles set teams = '{black,white}' where number = 1;
  perform pg_temp.sag('Coach beider Teams darf', 1, 'public.decide(' || a || ', ''zugesagt'')', 'ok');
  update public.profiles set teams = '{black}' where number = 1;
  -- Admin ändert die Teams: Wer nicht mehr eingeladen ist, verliert die Antwort
  perform pg_temp.sag('leer', 5, 'public.change_training_for(' || a || ', ''{}'', ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'')', 'teams_leer'), pg_temp.sag('Team gibt es nicht', 5, 'public.change_training_for(' || a || ', array[''black'', ''xx''], ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'')', 'team_weg');
  perform pg_temp.sag('gleiche Zeit wie das Halle-Training von Black am Tag 4', 5, 'public.change_training_for(' || a || ', array[''black''], ' || pg_temp.tag(4) || ', ''19:00'', ''21:00'', ''Allmend'')', 'schon_da');
  perform pg_temp.sag('nur noch Black', 5, 'public.change_training_for(' || a || ', array[''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'')', 'ok');
  perform pg_temp.gleich('Antwort von White weg, Black bleibt', (select string_agg(user_id::text, ',') from public.votes where training_id = a::bigint), '00000000-0000-4000-8000-000000000002');
  perform pg_temp.gleich('Zusage bleibt', (select decision from public.trainings where id = a::bigint), 'zugesagt');
  perform pg_temp.sag('White sieht es nicht mehr', 3, '(select count(*) from json_array_elements(public.overview()->''trainings'') x where x->>''place'' = ''Allmend'')::text', '2');
  perform pg_temp.sag('und antwortet nicht mehr', 3, 'public.vote(' || a || ', true)', 'nicht_gefunden');
  perform pg_temp.sag('Admin nimmt Grün dazu', 5, 'public.change_training_for(' || a || ', array[' || quote_literal(g) || ', ''black''], ' || t5 || ', ''19:30'', ''21:00'', ''Allmend'')', 'ok');
  perform pg_temp.gleich('nach der Reihe der Teams', (select array_to_string(teams, ',') || '/' || team from public.trainings where id = a::bigint), 'black,' || g || '/black');
  perform pg_temp.sag('Grün allein am Tag 7', 5, 'public.add_trainings_teams(array[' || quote_literal(g) || '], ' || pg_temp.tag(7) || ', ''19:30'', ''21:00'', ''Grün'', null)->>''r''', 'ok');
  perform pg_temp.sag('gemeinsames auf diese Zeit: Grün hat schon', 5, 'public.change_training_for(' || a || ', array[''black'', ' || quote_literal(g) || '], ' || pg_temp.tag(7) || ', ''19:30'', ''21:00'', ''Allmend'')', 'schon_da');
  delete from public.trainings where place = 'Grün';
  -- Wer das Team wechselt, verliert nur Antworten zu Trainings, zu denen er nicht mehr eingeladen ist
  c := (select id::text from public.trainings where place = 'Allmend' and id <> a::bigint order by starts_at limit 1);
  perform pg_temp.als(3, 'select public.vote(' || c || ', true)');
  perform pg_temp.gleich('3 bekommt Grün dazu', pg_temp.sp(5, 3, '{white,' || g || '}', '{}'), 'ok');
  perform pg_temp.gleich('gemeinsames Training: Antwort bleibt, auch wenn das erste Team nicht seines ist', (select coming::text from public.votes where training_id = c::bigint and user_id = '00000000-0000-4000-8000-000000000003'), 'true');
  perform pg_temp.gleich('3 wechselt zu Grün', pg_temp.sp(5, 3, '{' || g || '}', '{}'), 'ok');
  perform pg_temp.gleich('jetzt weg', (select count(*)::text from public.votes where training_id = c::bigint and user_id = '00000000-0000-4000-8000-000000000003'), '0');
  update public.profiles set teams = '{white}', team = 'white' where number = 3;
  -- Team löschen: das gemeinsame Training bleibt für die anderen Teams
  perform pg_temp.sag('Team Weg', 5, 'public.save_team(null, ''Team Weg'', ''black'')', 'ok');
  select key into w from public.teams where name = 'Team Weg';
  perform pg_temp.sag('gemeinsam mit White', 5, 'public.add_trainings_teams(array[' || quote_literal(w) || ', ''white''], ' || pg_temp.tag(30) || ', ''19:30'', ''21:00'', ''Weg'', null)->>''r''', 'ok');
  perform pg_temp.sag('allein für Weg', 5, 'public.add_trainings_teams(array[' || quote_literal(w) || '], ' || pg_temp.tag(31) || ', ''19:30'', ''21:00'', ''Weg allein'', null)->>''r''', 'ok');
  perform pg_temp.sag('Team löschen', 5, 'public.remove_team(' || quote_literal(w) || ')', 'ok');
  perform pg_temp.gleich('gemeinsames bleibt bei White, das andere ist weg', (select string_agg(place || ':' || array_to_string(teams, ',') || '/' || team, ';') from public.trainings where place like 'Weg%'), 'Weg:white/white');
  -- Archiv mit allen Teams
  update public.trainings set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = c::bigint;
  perform pg_temp.sag('Archiv: beide Teams', 5, '(select x->>''teams'' from json_array_elements(public.archive(50)->''items'') x where x->>''type'' = ''t'' and (x->>''id'')::bigint = ' || c || ')', '["black","white"]');
  perform pg_temp.sag('Leute im Archiv: auch White', 5, '(select count(*) from json_array_elements(public.archive_people(''t'', ' || c || ')) x where x->>''name'' = ''Andere'')::text', '1');
  update public.profiles set created_at = now() - interval '10 days' where number = 3;
  perform pg_temp.sag('Statistik von White zählt es', 3, 'public.overview()->''stats''->>''total''', '1');
  -- Bilder bei Events
  perform pg_temp.sag('Event mit Bild', 5, 'public.save_event_pic(null, ''gameday'', null, ''Bowl'', ''Bern'', ' || pg_temp.tag(9) || ', ''10:00'', null, null, '''', null, ''bowls'')->>''r''', 'ok');
  e := (select id::text from public.events where title = 'Bowl');
  perform pg_temp.gleich('gespeichert', (select pic from public.events where id = e::bigint), 'bowls');
  perform pg_temp.sag('Bild gibt es nicht', 5, 'public.save_event_pic(' || e || ', ''gameday'', null, ''Bowl'', ''Bern'', ' || pg_temp.tag(9) || ', ''10:00'', null, null, '''', null, ''lila'')->>''r''', 'bild');
  perform pg_temp.sag('in der Liste für alle', 2, '(select x->>''pic'' from json_array_elements(public.overview()->''events'') x where x->>''title'' = ''Bowl'')', 'bowls');
  perform pg_temp.sag('Mitglied ändert kein Bild', 2, 'public.save_event_pic(' || e || ', ''gameday'', null, ''Bowl'', ''Bern'', ' || pg_temp.tag(9) || ', ''10:00'', null, null, '''', null, ''hv'')->>''r''', 'kein_coach');
  perform pg_temp.gleich('Bild bleibt', (select pic from public.events where id = e::bigint), 'bowls');
  perform pg_temp.sag('ohne Bild', 5, 'public.save_event_pic(' || e || ', ''gameday'', null, ''Bowl'', ''Bern'', ' || pg_temp.tag(9) || ', ''10:00'', null, null, '''', null, null)->>''r''', 'ok');
  perform pg_temp.gleich('weg', coalesce((select pic from public.events where id = e::bigint), '-'), '-');
  perform pg_temp.sag('Team-Bild', 5, 'public.save_event_pic(null, ''event'', array[' || quote_literal(g) || '], ''Teamabend'', ''Bern'', ' || pg_temp.tag(9) || ', ''18:00'', null, null, '''', null, ''event-gruen'')->>''r''', 'ok');
  perform pg_temp.gleich('direkt ein falsches Bild geht nicht', (select count(*)::text from (select 1 where private.pic_ok('lila')) x), '0');
  -- Person 9 ganz löschen: vorher überall Spuren legen
  insert into auth.users (id, email) values (u9, '9@test');
  insert into public.profiles (id, name, number, team, teams) values (u9, 'Neun', 9, 'black', '{black}');
  insert into private.phones (user_id, phone) values (u9, '+41790000009');
  insert into private.photos (owner, data) values (u9, jpg) returning id::text into b;
  update public.profiles set photo = b::uuid where id = u9;
  insert into public.votes (training_id, user_id, coming) values (a::bigint, u9, true);
  insert into public.event_votes (event_id, user_id, coming) values (e::bigint, u9, true);
  insert into private.notices (title, created_by) values ('Von Neun', u9) returning id::text into c;
  insert into private.notice_seen (notice, user_id) values (c::bigint, u9);
  insert into private.tries (user_id) values (u9); insert into private.ordner_tries (user_id) values (u9);
  insert into auth.sessions (id, user_id) values (gen_random_uuid(), u9) returning id::text into c;
  insert into auth.refresh_tokens (token, user_id, session_id) values ('t9', u9::text, c::uuid), ('alt9', u9::text, null), ('andere', '00000000-0000-4000-8000-000000000002', null);
  insert into auth.mfa_factors (id, user_id) values (gen_random_uuid(), u9); insert into auth.identities (user_id) values (u9);
  insert into auth.audit_log_entries (payload) values (json_build_object('actor_id', u9, 'actor_username', '9@test')), (json_build_object('actor_id', '00000000-0000-4000-8000-000000000002'));
  insert into storage.objects (bucket_id, name, owner, owner_id) values ('ordner', 'neun.mp4', u9, u9::text);
  insert into private.themen (name) values ('Neun') returning id::text into c;
  insert into private.eintraege (thema, titel, created_by, approved_by, updated_by) values (c::bigint, 'Von Neun', u9, u9, u9);
  insert into public.events (kind, title, place, starts_at, created_by) values ('event', 'Event von Neun', 'Bern', now() + interval '20 days', u9);
  update public.trainings set decided_by = u9 where id = a::bigint;
  -- wer darf
  perform pg_temp.sag('Admin löscht nicht', 5, 'public.delete_person(' || d9 || ')', 'kein_globaladmin'), pg_temp.gleich('Globaladmin ohne Code nicht', pg_temp.ohne_code(4, 'public.delete_person(' || d9 || ')'), 'kein_globaladmin');
  perform pg_temp.sag('nicht gesperrt: nicht löschen', 4, 'public.delete_person(' || d9 || ')', 'nicht_gesperrt');
  update public.profiles set blocked_at = now() where id = u9;
  perform pg_temp.sag('sich selbst nicht', 4, 'public.delete_person(' || pg_temp.p(4) || ')', 'selbst'), pg_temp.sag('unbekannt', 4, 'public.delete_person(gen_random_uuid())', 'person_weg');
  perform pg_temp.sag('Mitglied nicht', 2, 'public.delete_person(' || d9 || ')', 'kein_globaladmin');
  perform pg_temp.sag('Globaladmin löscht', 4, 'public.delete_person(' || d9 || ')', 'ok');
  perform pg_temp.gleich('alles weg', (select count(*) from auth.users where id = u9) || '/' || (select count(*) from public.profiles where id = u9) || '/' || (select count(*) from private.phones where user_id = u9)
    || '/' || (select count(*) from private.photos where id = b::uuid) || '/' || (select count(*) from public.votes where user_id = u9) || '/' || (select count(*) from public.event_votes where user_id = u9)
    || '/' || (select count(*) from private.notice_seen where user_id = u9) || '/' || (select count(*) from private.tries where user_id = u9) || '/' || (select count(*) from private.ordner_tries where user_id = u9)
    || '/' || (select count(*) from auth.sessions where user_id = u9) || '/' || (select count(*) from auth.mfa_factors where user_id = u9) || '/' || (select count(*) from auth.identities where user_id = u9)
    || '/' || (select count(*) from auth.refresh_tokens where user_id = u9::text) || '/' || (select count(*) from auth.audit_log_entries where payload ->> 'actor_id' = u9::text), '0/0/0/0/0/0/0/0/0/0/0/0/0/0');
  perform pg_temp.gleich('Spuren anderer bleiben', (select count(*) from auth.refresh_tokens where user_id = '00000000-0000-4000-8000-000000000002') || '/' || (select count(*) from auth.audit_log_entries), '1/1');
  perform pg_temp.gleich('was dem Verein gehört, bleibt ohne sie', (select count(*) from storage.objects where name = 'neun.mp4' and owner is null and owner_id is null) || '/'
    || (select count(*) from private.eintraege where titel = 'Von Neun' and created_by is null and approved_by is null and updated_by is null) || '/' || (select count(*) from public.events where title = 'Event von Neun' and created_by is null)
    || '/' || (select count(*) from private.notices where title = 'Von Neun' and created_by is null) || '/' || (select count(*) from public.trainings where id = a::bigint and decided_by is null), '1/1/1/1/1');
  perform pg_temp.sag('nochmals', 4, 'public.delete_person(' || d9 || ')', 'person_weg');
  update public.profiles set role = 'globaladmin', blocked_at = now() where number = 8;
  perform pg_temp.sag('ein anderer Globaladmin ist geschützt', 4, 'public.delete_person(' || pg_temp.p(8) || ')', 'globaladmin');
  update public.profiles set role = 'mitglied', blocked_at = null where number = 8;
  perform pg_temp.sag('Stand der Datenbank', 2, 'public.overview()->''me''->>''db''', private.stand()::text);
  delete from public.trainings; delete from public.events; delete from private.notices; delete from private.themen; delete from storage.objects; delete from auth.audit_log_entries; delete from auth.refresh_tokens;
  update public.profiles set roles = '{}' where number in (2, 3);
  update public.profiles set teams = '{black}', team = 'black' where 'white' = any (coalesce(teams, array[team])) or team = 'white';
  delete from public.teams where key in (g, 'white');
end $x$;
-- Schritt 13: alle Coaches planen Trainings für alle Teams, Archiv und Präsenz für Coaches. 1 Coach Black, 2 Mitglied Black, 3 Weiss, 5 Admin
do $x$
declare w text; p1 text; p2 text; p3 text; p4 text; p5 text; pw text; t5 text := pg_temp.tag(5);
begin
  delete from public.trainings; delete from public.events;
  insert into public.teams (key, name, look, created_at) values ('white', 'Team Weiss', 'white', now()) on conflict (key) do nothing;
  update public.profiles set blocked_at = null where true;
  update public.profiles set roles = '{coach}', role = 'coach', teams = '{black}', team = 'black', created_at = now() - interval '60 days' where number = 1;
  update public.profiles set roles = '{}', role = 'mitglied', teams = '{black}', team = 'black', created_at = now() - interval '60 days' where number = 2;
  update public.profiles set roles = '{}', role = 'mitglied', teams = '{white}', team = 'white' where number = 3;
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.team_stats(''black'', current_date)::text', 'public.archive_team(''black'', 3)::text']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['private.can_train(array[''black''])::text', 'private.own_team(''black'')::text', 'private.archive_ok(''t'', 1)::text']) q;
  -- Coach Black plant für White, nimmt Black dazu, sagt zu, löscht
  perform pg_temp.sag('Coach Black erstellt für White', 1, 'public.add_trainings_teams(array[''white''], ' || t5 || ', ''19:30'', ''21:00'', ''Weissplatz'', null)->>''r''', 'ok');
  w := (select id::text from public.trainings where place = 'Weissplatz');
  perform pg_temp.sag('Mitglied: kann auf der Karte nicht', 3, '(select x->>''can'' from json_array_elements(public.overview()->''trainings'') x where x->>''place'' = ''Weissplatz'')', 'false');
  perform pg_temp.sag('sieht es bei White', 1, '(select count(*) from json_array_elements(public.overview_team(''white'', 10)->''trainings'') x where x->>''place'' = ''Weissplatz'')::text', '1');
  perform pg_temp.sag('darf es auf der Karte', 1, '(select x->>''can'' from json_array_elements(public.overview_team(''white'', 10)->''trainings'') x where x->>''place'' = ''Weissplatz'')', 'true');
  perform pg_temp.sag('Mitglied Black sieht White nicht', 2, '(select count(*) from json_array_elements(public.overview_team(''white'', 10)->''trainings'') x where x->>''place'' = ''Weissplatz'')::text', '0');
  perform pg_temp.sag('auch nicht in der Tabelle', 2, '(select count(*) from public.trainings where place = ''Weissplatz'')::text', '0');
  perform pg_temp.sag('der Coach schon', 1, '(select count(*) from public.trainings where place = ''Weissplatz'')::text', '1');
  perform pg_temp.sag('White sieht es', 3, '(select count(*) from json_array_elements(public.overview()->''trainings'') x where x->>''place'' = ''Weissplatz'')::text', '1');
  perform pg_temp.sag('Coach nimmt Black dazu', 1, 'public.change_training_for(' || w || ', array[''black'', ''white''], ' || t5 || ', ''19:30'', ''21:00'', ''Weissplatz'')', 'ok');
  perform pg_temp.gleich('jetzt beide Teams', (select array_to_string(teams, ',') from public.trainings where id = w::bigint), 'black,white');
  perform pg_temp.sag('sagt zu', 1, 'public.decide(' || w || ', ''zugesagt'')', 'ok');
  perform pg_temp.sag('Mitglied nicht', 2, 'public.decide(' || w || ', ''abgesagt'')', 'kein_coach');
  perform pg_temp.sag('Coach löscht', 1, 'public.remove_training(' || w || ')->>''r''', 'ok');
  -- Vergangene Trainings: P1 vor 40, P2 vor 20, P3 vor 10, P4 vor 5 Tagen (abgesagt), P5 vor 3 Tagen, PW von White
  insert into public.trainings (team, starts_at, ends_at, place, decision) values
    ('black', now() - interval '40 days', now() - interval '40 days' + interval '1 hour', 'P1', null), ('black', now() - interval '20 days', now() - interval '20 days' + interval '1 hour', 'P2', null),
    ('black', now() - interval '10 days', now() - interval '10 days' + interval '1 hour', 'P3', null), ('black', now() - interval '5 days', now() - interval '5 days' + interval '1 hour', 'P4', 'abgesagt'),
    ('black', now() - interval '3 days', now() - interval '3 days' + interval '1 hour', 'P5', null), ('white', now() - interval '5 days', now() - interval '5 days' + interval '1 hour', 'PW', null);
  select id::text into p1 from public.trainings where place = 'P1'; select id::text into p2 from public.trainings where place = 'P2'; select id::text into p3 from public.trainings where place = 'P3';
  select id::text into p4 from public.trainings where place = 'P4'; select id::text into p5 from public.trainings where place = 'P5'; select id::text into pw from public.trainings where place = 'PW';
  insert into public.votes (training_id, user_id, coming) values (p1::bigint, '00000000-0000-4000-8000-000000000002', true), (p3::bigint, '00000000-0000-4000-8000-000000000002', true), (pw::bigint, '00000000-0000-4000-8000-000000000003', true);
  -- Archiv eines Teams
  perform pg_temp.sag('Coach: Archiv Black, die letzten 3', 1, '(select string_agg(x->>''place'' || ''/'' || (x->>''checked''), '','') from json_array_elements(public.archive_team(''black'', 3)->''items'') x) || '' von '' || (public.archive_team(''black'', 3)->>''total'')', 'P5/false,P4/false,P3/false von 5');
  perform pg_temp.sag('Coach: White nicht', 1, 'public.archive_team(''white'', 3)::text', null);
  perform pg_temp.sag('Mitglied: gar nicht', 2, 'public.archive_team(''black'', 3)::text', null);
  perform pg_temp.sag('Admin: auch White', 5, 'public.archive_team(''white'', 3)->>''total''', '1');
  perform pg_temp.sag('Coach: Leute von P1', 1, '(select string_agg(p->>''number'' || ''='' || (p->>''there''), '','' order by p->>''number'') from json_array_elements(public.archive_people(''t'', ' || p1 || ')) p where p->>''number'' in (''1'', ''2''))', '1=false,2=true');
  perform pg_temp.sag('Coach: Leute von White nicht', 1, 'public.archive_people(''t'', ' || pw || ')::text', null);
  perform pg_temp.sag('Mitglied: nicht speichern', 2, 'public.save_archive(''t'', ' || p1 || ', ''{}'')', 'kein_admin');
  perform pg_temp.sag('Coach: White nicht speichern', 1, 'public.save_archive(''t'', ' || pw || ', ''{}'')', 'nicht_gefunden');
  perform pg_temp.sag('Coach: Event nicht', 1, 'public.save_archive(''e'', 1, ''{}'')', 'nicht_gefunden');
  perform pg_temp.sag('Coach: auch kein Event mit der Nummer eines Trainings', 1, 'public.save_archive(''e'', ' || p1 || ', ''{}'')', 'nicht_gefunden');
  perform pg_temp.sag('Coach: P1 bestätigen', 1, 'public.save_archive(''t'', ' || p1 || ', array[' || pg_temp.p(2) || ']::uuid[])', 'ok');
  perform pg_temp.gleich('P1 ausgefüllt, von 1', (select (checked_at is not null) || '/' || right(checked_by::text, 1) from public.trainings where id = p1::bigint), 'true/1');
  perform pg_temp.sag('Coach: P2, beide da', 1, 'public.save_archive(''t'', ' || p2 || ', array[' || pg_temp.p(1) || ', ' || pg_temp.p(2) || ']::uuid[])', 'ok');
  perform pg_temp.sag('Coach: P3, niemand', 1, 'public.save_archive(''t'', ' || p3 || ', ''{}'')', 'ok');
  perform pg_temp.gleich('Zusage von 2 bei P3 weg', (select coming::text from public.votes where training_id = p3::bigint and user_id = '00000000-0000-4000-8000-000000000002'), 'false');
  perform pg_temp.sag('Admin-Archiv zeigt ausgefüllt', 5, '(select string_agg(x->>''place'' || ''/'' || coalesce(x->>''checked'', ''-''), '','' order by x->>''place'') from json_array_elements(public.archive(10)->''items'') x where x->>''type'' = ''t'')', 'P1/true,P2/true,P3/true,P4/false,P5/false,PW/false');
  -- Präsenz: nur ausgefüllte, nicht abgesagte Trainings
  perform pg_temp.sag('Coach: Black seit 60 Tagen', 1, '(select string_agg(p->>''number'' || '':'' || (p->>''there'') || ''/'' || (p->>''total''), '','') from json_array_elements(public.team_stats(''black'', current_date - 60)->''people'') p where p->>''number'' in (''1'',''2''))', '2:2/3,1:1/3');
  perform pg_temp.sag('offen und ausgefüllt', 1, '(public.team_stats(''black'', current_date - 60)->>''checked'') || ''/'' || (public.team_stats(''black'', current_date - 60)->>''open'')', '3/1');
  perform pg_temp.sag('seit 15 Tagen', 1, '(select string_agg(p->>''number'' || '':'' || (p->>''there'') || ''/'' || (p->>''total''), '','') from json_array_elements(public.team_stats(''black'', current_date - 15)->''people'') p where p->>''number'' in (''1'',''2''))', '1:0/1,2:0/1');
  update public.profiles set created_at = now() - interval '15 days' where number = 1;
  perform pg_temp.sag('ab dem Beitritt, oder ab dem ersten Mal da', 1, '(select string_agg(p->>''number'' || '':'' || (p->>''there'') || ''/'' || (p->>''total''), '','') from json_array_elements(public.team_stats(''black'', current_date - 60)->''people'') p where p->>''number'' in (''1''))', '1:1/2');
  update public.profiles set created_at = now() - interval '60 days' where number = 1;
  perform pg_temp.sag('Coach: White nicht', 1, 'public.team_stats(''white'', current_date - 60)::text', null);
  perform pg_temp.sag('Mitglied: nicht', 2, 'public.team_stats(''black'', current_date - 60)::text', null);
  perform pg_temp.sag('ohne Zeitraum nicht', 1, 'public.team_stats(''black'', null)::text', null);
  perform pg_temp.sag('Admin: White', 5, '(select string_agg(p->>''name'' || '':'' || (p->>''there'') || ''/'' || (p->>''total''), '','') from json_array_elements(public.team_stats(''white'', current_date - 60)->''people'') p)', 'Andere:0/0');
  update public.profiles set blocked_at = now() where number = 2;
  perform pg_temp.sag('gesperrte nicht', 1, '(select string_agg(p->>''number'' || '':'' || (p->>''there'') || ''/'' || (p->>''total''), '','') from json_array_elements(public.team_stats(''black'', current_date - 60)->''people'') p where p->>''number'' in (''1'',''2''))', '1:1/3');
  update public.profiles set blocked_at = null where number = 2;
  perform pg_temp.sag('Coach: White nicht löschen', 1, 'public.remove_past(''t'', ' || pw || ')', 'event_weg');
  perform pg_temp.sag('Coach: P5 löschen', 1, 'public.remove_past(''t'', ' || p5 || ')', 'ok');
  perform pg_temp.sag('Stand 13', 2, 'public.overview()->''me''->>''db''', private.stand()::text);
  -- Aufräumen wie am Ende von Schritt 12
  delete from public.trainings;
  update public.profiles set roles = '{}' where number in (2, 3);
  update public.profiles set teams = '{black}', team = 'black' where 'white' = any (coalesce(teams, array[team])) or team = 'white';
  delete from public.teams where key = 'white';
end $x$;
-- Schritt 14: Push-Nachrichten. 1 Coach Black, 2 Mitglied Black, 3 Weiss, 4 Globaladmin, 5 Admin
create or replace function pg_temp.claim() returns json language sql as $$ select private.push_claim((select cron_key from private.push_config)) $$;
create or replace function pg_temp.anm() returns text language sql as $$ select string_agg(right(m ->> 'endpoint', 1) || ':' || (m ->> 'body') || ':' || (m ->> 'ttl'), ' | ' order by m ->> 'endpoint') from json_array_elements(pg_temp.claim() -> 'messages') m where m ->> 'title' = 'Neue Anmeldung' $$;
create or replace function pg_temp.msgs() returns text language sql as $$
  select coalesce(string_agg(right(s.user_id::text, 1) || ':' || (m->>'tag') || ':' || (m->>'title') || ':' || (m->>'body'), ' | ' order by right(s.user_id::text, 1), m->>'tag', (m->>'sub')::bigint), '-')
  from json_array_elements(pg_temp.claim()->'messages') m join private.push_subs s on s.id = (m->>'sub')::bigint $$;
do $x$
declare t1 text; e1 text; ck text := (select cron_key from private.push_config); j json;
begin
  delete from public.trainings; delete from public.events; delete from private.push_subs; delete from private.push_queue; delete from private.push_log;
  insert into public.teams (key, name, look, created_at) values ('white', 'Team Weiss', 'white', now()) on conflict (key) do nothing;
  update public.profiles set blocked_at = null where true;
  update public.profiles set roles = '{coach}', role = 'coach', teams = '{black}', team = 'black', name = 'Coach', first_name = 'Coach' where number = 1;
  update public.profiles set roles = '{}', role = 'mitglied', teams = '{black}', team = 'black', name = 'Mitglied', first_name = 'Mitglied' where number = 2;
  update public.profiles set roles = '{}', role = 'mitglied', teams = '{white}', team = 'white' where number = 3;
  -- 9: Mitglied Black, das sein Handy erst nach 10:00 anmeldet
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000009', '9@push') on conflict do nothing;
  insert into public.profiles (id, name, first_name, number, team, teams, role) values ('00000000-0000-4000-8000-000000000009', 'Neun', 'Neun', 9, 'black', '{black}', 'mitglied')
    on conflict (id) do update set name = 'Neun', first_name = 'Neun', team = 'black', teams = '{black}', role = 'mitglied', roles = '{}', blocked_at = null;
  -- Rechte
  perform pg_temp.gleich('ohne Login: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.save_push(''x'', ''y'', ''z'')', 'public.delete_push(''x'')', 'public.push_state(''x'')::text', 'public.push_test()',
    'public.save_event_push(1, true, now(), ''x'')']) q;
  perform pg_temp.gleich('intern: ' || q, pg_temp.als(2, 'select ' || q), 'verboten') from unnest(array['private.push_claim(''x'')::text', 'private.push_due()::text', 'private.push_tick()::text', 'private.push_done(''x'', null, null)',
    'private.push_set_vapid(''x'', ''y'', ''z'')::text', 'private.push_host_ok(''x'')::text', 'private.push_member()::text', 'private.push_now()::text']) q;
  perform pg_temp.gleich('Tabellen zu: ' || q, pg_temp.als(2, 'select count(*)::text from ' || q), 'verboten') from unnest(array['private.push_subs', 'private.push_config', 'private.push_log', 'private.push_queue']) q;
  -- Handys anmelden: nur echte Push-Dienste, saubere Schlüssel
  perform pg_temp.sag('fremde Adresse', 2, 'public.save_push(''https://evil.example/fcm/send/abcdefgh'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'push_ungueltig');
  perform pg_temp.sag('ohne https', 2, 'public.save_push(''http://fcm.googleapis.com/fcm/send/abcdefgh'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'push_ungueltig');
  perform pg_temp.sag('Google im Pfad versteckt', 2, 'public.save_push(''https://evil.example/https://fcm.googleapis.com/x'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'push_ungueltig');
  perform pg_temp.sag('Schlüssel falsch', 2, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'', ''CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'push_ungueltig');
  perform pg_temp.sag('auth falsch', 2, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''kurz'')', 'push_ungueltig');
  perform pg_temp.sag('Google', 2, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  perform pg_temp.sag('Apple', 2, 'public.save_push(''https://web.push.apple.com/QGeraet2xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='', ''aaaaaaaaaaaaaaaaaaaaaa=='')', 'ok');
  perform pg_temp.sag('Microsoft', 1, 'public.save_push(''https://wns2-par02p.notify.windows.com/w/?token=abc'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  perform pg_temp.sag('Firefox', 4, 'public.save_push(''https://updates.push.services.mozilla.com/wpush/v2/gAAA'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  delete from private.push_subs where user_id = '00000000-0000-4000-8000-000000000004';
  perform pg_temp.gleich('Gleichheitszeichen weg', (select p256dh || auth from private.push_subs where endpoint = 'https://web.push.apple.com/QGeraet2xyz'), 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAaaaaaaaaaaaaaaaaaaaaaa');
  perform pg_temp.sag('Zustand: hier, ohne Schlüssel', 2, 'public.push_state(''https://fcm.googleapis.com/fcm/send/geraet1xyz'')::text', '{"key" : null, "here" : true, "devices" : 2}');
  perform pg_temp.sag('Weiss sieht es nicht als seines', 3, '(public.push_state(''https://fcm.googleapis.com/fcm/send/geraet1xyz'')->>''here'')', 'false');
  for i in 1..11 loop perform pg_temp.als(3, 'select public.save_push(''https://fcm.googleapis.com/fcm/send/weiss' || i || 'xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')'); end loop;
  perform pg_temp.gleich('höchstens 10 Handys, die neuesten', (select count(*) || '/' || min(endpoint) from private.push_subs where user_id = '00000000-0000-4000-8000-000000000003'), '10/https://fcm.googleapis.com/fcm/send/weiss10xyz');
  perform pg_temp.sag('fremdes Handy nicht löschen', 3, 'public.delete_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'')', 'ok');
  perform pg_temp.gleich('noch da', (select count(*)::text from private.push_subs where endpoint = 'https://fcm.googleapis.com/fcm/send/geraet1xyz'), '1');
  perform pg_temp.sag('dasselbe Handy, anderes Konto', 3, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  perform pg_temp.gleich('gehört jetzt 3', (select right(user_id::text, 1) from private.push_subs where endpoint = 'https://fcm.googleapis.com/fcm/send/geraet1xyz'), '3');
  perform pg_temp.sag('3 löscht es', 3, 'public.delete_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'')', 'ok');
  perform pg_temp.sag('2 meldet es wieder an', 2, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet1xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  delete from private.push_subs where user_id = '00000000-0000-4000-8000-000000000003';
  update public.profiles set blocked_at = now() where number = 3;
  perform pg_temp.sag('gesperrt: nicht', 3, 'public.save_push(''https://fcm.googleapis.com/fcm/send/geraet9xyz'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'kein_profil');
  perform pg_temp.sag('gesperrt: kein Zustand', 3, 'public.push_state(''https://fcm.googleapis.com/fcm/send/geraet9xyz'')::text', null);
  update public.profiles set blocked_at = null where number = 3;
  -- Testnachricht
  perform pg_temp.sag('ohne Handy', 3, 'public.push_test()', 'push_kein_geraet');
  perform pg_temp.sag('Test', 2, 'public.push_test()', 'ok');
  perform pg_temp.sag('nur eine pro Minute', 2, 'public.push_test()', 'push_warte');
  -- Die Funktion «push»: falscher Schlüssel, nichts
  perform pg_temp.gleich('falscher Schlüssel', private.push_claim('falsch')::text, null);
  perform pg_temp.gleich('ohne Schlüssel', private.push_claim(null)::text, null);
  perform pg_temp.gleich('fällig: Schlüssel fehlen noch', private.push_due()::text, 'true');
  perform pg_temp.gleich('Testnachricht an beide Handys von 2', pg_temp.msgs(), '2:q' || (select id from private.push_queue limit 1) || ':Push-Nachrichten sind eingeschaltet:So sieht eine Nachricht aus. | 2:q' || (select id from private.push_queue limit 1) || ':Push-Nachrichten sind eingeschaltet:So sieht eine Nachricht aus.');
  perform pg_temp.gleich('nur einmal', pg_temp.msgs(), '-');
  insert into private.push_queue (user_id, title, body, created_at) values ('00000000-0000-4000-8000-000000000002', 'Blackbucks App', 'Alt', now() - interval '2 hours');
  perform pg_temp.gleich('Testnachricht älter als eine Stunde: nicht mehr', pg_temp.msgs(), '-');
  perform pg_temp.gleich('noch ohne VAPID', (pg_temp.claim()->>'vapid'), null);
  perform pg_temp.gleich('VAPID: falscher Schlüssel', private.push_set_vapid('falsch', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '{"d":"x"}')::text, null);
  perform pg_temp.gleich('VAPID: kaputt', private.push_set_vapid(ck, 'kaputt', '{"d":"x"}')::text, null);
  perform pg_temp.gleich('VAPID ablegen', private.push_set_vapid(ck, 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '{"d":"geheim"}')->>'pub', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  perform pg_temp.gleich('ein zweites Mal gilt das erste', private.push_set_vapid(ck, 'BCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', '{"d":"anders"}')->'jwk'->>'d', 'geheim');
  perform pg_temp.gleich('VAPID beim Abholen', pg_temp.claim()->'vapid'->'jwk'->>'d', 'geheim');
  perform pg_temp.sag('App sieht nur den öffentlichen Schlüssel', 2, 'public.push_state(''https://fcm.googleapis.com/fcm/send/geraet1xyz'')::text', '{"key" : "BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "here" : true, "devices" : 2}');
  perform pg_temp.gleich('nichts mehr fällig', private.push_due()::text, 'false');
  perform pg_temp.sag('Weiss mit Handy', 3, 'public.save_push(''https://fcm.googleapis.com/fcm/send/weissxyz1'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  -- Trainings: um 10:00 (ab Schritt 20, vorher 11:00), zwei Stunden vor dem Anmeldeschluss, an alle Eingeladenen ohne Antwort (Weiss und 9 ohne Handy nicht)
  insert into public.trainings (team, starts_at, ends_at, place) values ('black', (private.today() + 3 + time '19:30') at time zone 'Europe/Zurich', (private.today() + 3 + time '21:00') at time zone 'Europe/Zurich', 'Push');
  t1 := (select id::text from public.trainings where place = 'Push');
  perform set_config('test.push_now', ((private.today() + 3 + time '09:59') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('09:59: noch nicht', pg_temp.msgs(), '-');
  perform set_config('test.push_now', ((private.today() + 3 + time '10:00') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('fällig um 10:00', private.push_due()::text, 'true');
  perform pg_temp.gleich('10:00: Coach und Mitglied, alle Handys', pg_temp.msgs(), '1:t' || t1 || ':Meld dich an!:Hey Coach, melde dich noch für das Training an! Mir fröiie üs uf di! | 2:t' || t1 || ':Meld dich an!:Hey Mitglied, melde dich noch für das Training an! Mir fröiie üs uf di! | 2:t' || t1 || ':Meld dich an!:Hey Mitglied, melde dich noch für das Training an! Mir fröiie üs uf di!');
  perform pg_temp.gleich('10:05: nicht nochmals', pg_temp.msgs(), '-');
  perform pg_temp.gleich('nicht mehr fällig', private.push_due()::text, 'false');
  perform pg_temp.sag('9 meldet um 11:20 ein Handy an', 9, 'public.save_push(''https://fcm.googleapis.com/fcm/send/neunxyz1'', ''BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'', ''aaaaaaaaaaaaaaaaaaaaaa'')', 'ok');
  perform set_config('test.push_now', ((private.today() + 3 + time '11:20') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('später angemeldet: kommt noch', pg_temp.msgs(), '9:t' || t1 || ':Meld dich an!:Hey Neun, melde dich noch für das Training an! Mir fröiie üs uf di!');
  delete from private.push_subs where user_id = '00000000-0000-4000-8000-000000000009';
  delete from private.push_log;
  perform pg_temp.als(2, 'select public.vote(' || t1 || ', true)');
  perform set_config('test.push_now', ((private.today() + 3 + time '11:30') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('wer geantwortet hat, nicht', pg_temp.msgs(), '1:t' || t1 || ':Meld dich an!:Hey Coach, melde dich noch für das Training an! Mir fröiie üs uf di!');
  perform pg_temp.gleich('Lebensdauer bis zum Schluss', (select count(*)::text from json_array_elements((select pg_temp.claim())->'messages')), '0');
  delete from private.push_log;
  perform set_config('test.push_now', ((private.today() + 3 + time '12:00') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('12:00: Anmeldeschluss, nichts mehr', pg_temp.msgs(), '-');
  perform set_config('test.push_now', ((private.today() + 3 + time '11:59') at time zone 'Europe/Zurich')::text, true);
  update public.trainings set decision = 'abgesagt' where id = t1::bigint;
  perform pg_temp.gleich('abgesagt: nichts', pg_temp.msgs(), '-');
  update public.trainings set decision = null where id = t1::bigint;
  update public.profiles set blocked_at = now() where number = 1;
  perform pg_temp.gleich('gesperrt: nichts', pg_temp.msgs(), '-');
  update public.profiles set blocked_at = null where number = 1;
  delete from private.push_log;
  -- Training vor 18:00: Schluss am Vortag um 12:00, Erinnerung am Vortag um 10:00
  delete from public.trainings;
  insert into public.trainings (team, starts_at, ends_at, place) values ('black', (private.today() + 3 + time '10:00') at time zone 'Europe/Zurich', (private.today() + 3 + time '12:00') at time zone 'Europe/Zurich', 'Morgen');
  t1 := (select id::text from public.trainings where place = 'Morgen');
  perform set_config('test.push_now', ((private.today() + 2 + time '10:10') at time zone 'Europe/Zurich')::text, true);
  perform pg_temp.gleich('Vortag 10:10', (select count(*)::text from json_array_elements(pg_temp.claim()->'messages')), '3');
  perform set_config('test.push_now', '', true);
  delete from public.trainings; delete from private.push_log;
  -- Events: eine Push-Nachricht, geplant von wem das Event ändern darf
  insert into public.events (kind, teams, team, title, place, starts_at) values ('event', '{black}', 'black', 'Grillabend', 'Neufeld', now() + interval '5 days'), ('hv', null, null, 'HV', 'Aula', now() + interval '6 days');
  e1 := (select id::text from public.events where title = 'Grillabend');
  perform pg_temp.sag('Mitglied nicht', 2, 'public.save_event_push(' || e1 || ', true, now() + interval ''1 day'', ''Hallo'')', 'kein_coach');
  perform pg_temp.sag('Coach Black: Vereins-HV nicht', 1, 'public.save_event_push(' || (select id from public.events where title = 'HV') || ', true, now() + interval ''1 day'', ''Hallo'')', 'event_weg');
  perform pg_temp.sag('Text zu kurz', 1, 'public.save_event_push(' || e1 || ', true, now() + interval ''1 day'', '' x '')', 'push_text');
  perform pg_temp.sag('Text zu lang', 1, 'public.save_event_push(' || e1 || ', true, now() + interval ''1 day'', repeat(''x'', 161))', 'push_text');
  perform pg_temp.sag('Zeit vorbei', 1, 'public.save_event_push(' || e1 || ', true, now() - interval ''1 hour'', ''Hallo'')', 'push_zeit');
  perform pg_temp.sag('nach dem Event', 1, 'public.save_event_push(' || e1 || ', true, now() + interval ''7 days'', ''Hallo'')', 'push_spaet');
  perform pg_temp.sag('Coach plant', 1, 'public.save_event_push(' || e1 || ', true, now() + interval ''1 day'', ''  Bring   Grillgut mit! '')', 'ok');
  perform pg_temp.gleich('gespeichert, Leerzeichen sauber', (select push_text || '/' || (push_at = date_trunc('minute', push_at)) from public.events where id = e1::bigint), 'Bring Grillgut mit!/true');
  perform pg_temp.sag('Mitglied sieht den Plan nicht', 2, '(select (x->''push'')::text from json_array_elements(public.overview()->''events'') x where x->>''title'' = ''Grillabend'')', 'null');
  perform pg_temp.sag('Coach schon', 1, '(select x->''push''->>''text'' from json_array_elements(public.overview()->''events'') x where x->>''title'' = ''Grillabend'')', 'Bring Grillgut mit!');
  perform pg_temp.gleich('noch nicht fällig', pg_temp.msgs(), '-');
  perform set_config('test.push_now', (now() + interval '1 day 1 minute')::text, true);
  perform pg_temp.gleich('fällig: an alle Eingeladenen mit Handy', pg_temp.msgs(), '1:e' || e1 || ':Grillabend:Bring Grillgut mit! | 2:e' || e1 || ':Grillabend:Bring Grillgut mit! | 2:e' || e1 || ':Grillabend:Bring Grillgut mit!');
  perform pg_temp.gleich('nur einmal', pg_temp.msgs(), '-');
  perform set_config('test.push_now', '', true);
  perform pg_temp.gleich('verschickt vermerkt', (select (push_sent_at is not null)::text from public.events where id = e1::bigint), 'true');
  perform pg_temp.sag('danach nicht mehr änderbar', 1, 'public.save_event_push(' || e1 || ', false, null, null)', 'push_schon');
  perform pg_temp.sag('Admin: Vereins-HV', 5, 'public.save_event_push(' || (select id from public.events where title = 'HV') || ', true, now() + interval ''2 hours'', ''Kommt alle'')', 'ok');
  perform pg_temp.sag('und wieder aus', 5, 'public.save_event_push(' || (select id from public.events where title = 'HV') || ', false, null, null)', 'ok');
  insert into public.events (kind, teams, team, title, place, starts_at) values ('ref', null, null, 'Refkurs', 'Magglingen', now() + interval '8 days');
  perform pg_temp.sag('Refkurs: keine Push-Nachricht', 5, 'public.save_event_push(' || (select id from public.events where title = 'Refkurs') || ', true, now() + interval ''2 hours'', ''Hallo'')', 'event_weg');
  perform pg_temp.gleich('aus ist leer', (select coalesce(push_text, '-') || coalesce(push_at::text, '-') from public.events where title = 'HV'), '--');
  update public.events set push_at = now() - interval '1 minute', push_text = 'Abgesagt' where title = 'HV'; update public.events set cancelled = true where title = 'HV';
  perform pg_temp.gleich('abgesagtes Event: nichts', pg_temp.msgs(), '-');
  perform pg_temp.gleich('aber erledigt', (select (push_sent_at is not null)::text from public.events where title = 'HV'), 'true');
  update public.events set push_at = now() - interval '2 days', push_text = 'Alt', push_sent_at = null, cancelled = false where title = 'HV';
  perform pg_temp.gleich('zu alt: nichts', pg_temp.msgs(), '-');
  -- Rückmeldung der Funktion
  perform pg_temp.gleich('Rückmeldung: falscher Schlüssel', private.push_done('falsch', null, null), 'nein');
  perform pg_temp.gleich('ok und weg', private.push_done(ck, array[(select id from private.push_subs where endpoint like 'https://web.push.apple.com/%')], array[(select id from private.push_subs where endpoint like 'https://fcm.googleapis.com/fcm/send/geraet1%')]), 'ok');
  perform pg_temp.gleich('Apple ok, Google weg', (select string_agg(left(endpoint, 24) || '=' || (ok_at is not null), ',' order by endpoint) from private.push_subs where user_id = '00000000-0000-4000-8000-000000000002'), 'https://web.push.apple.c=true');
  -- Wer gelöscht wird, verliert auch seine Handys und Nachrichten
  perform pg_temp.gleich('Verknüpfung löscht mit', (select string_agg(conrelid::regclass::text || '=' || confdeltype::text, ',' order by conrelid::regclass::text) from pg_constraint where confrelid = 'public.profiles'::regclass and conrelid::regclass::text like 'private.push%'), 'private.push_log=c,private.push_queue=c,private.push_subs=c');
  perform pg_temp.sag('Stand 15', 2, 'public.overview()->''me''->>''db''', private.stand()::text);
  -- Aufräumen
  delete from public.events; delete from private.push_subs; delete from private.push_queue; delete from private.push_log;
  update private.push_config set vapid_public = null, vapid_private = null;
  update public.profiles set roles = '{}' where number in (2, 3);
  update public.profiles set teams = '{black}', team = 'black' where 'white' = any (coalesce(teams, array[team])) or team = 'white';
  delete from public.teams where key = 'white';
end $x$;
-- Schritt 15: Bei Kontakt keine Admins mehr, dafür ein Globaladmin (der mit dem ältesten Konto)
create or replace function pg_temp.kontakte() returns text language sql as $$
  select coalesce(pg_temp.als(2, 'select string_agg((x->>''number'') || case when (x->>''global'')::boolean then ''=global'' else '''' end, '','' order by (x->>''number'')::int) from json_array_elements(public.overview()->''contacts'') x where (x->>''number'')::int in (4, 5, 9)'), '-') $$;
do $x$
begin
  update public.profiles set blocked_at = null where number in (4, 5, 9);
  update public.profiles set role = 'globaladmin', roles = '{}', created_at = now() - interval '300 days' where number = 4;
  update public.profiles set role = 'admin', roles = '{admin}', created_at = now() - interval '400 days' where number = 5;
  update public.profiles set role = 'globaladmin', roles = '{}', created_at = now() - interval '10 days' where number = 9;
  perform pg_temp.gleich('Kontakt: ein Globaladmin, kein Admin', pg_temp.kontakte(), '4=global');
  update public.profiles set roles = '{admin,material}' where number = 5;
  perform pg_temp.gleich('Admin mit Amt: wegen des Amts da', pg_temp.kontakte(), '4=global,5');
  update public.profiles set blocked_at = now() where number = 4;
  perform pg_temp.gleich('erster Globaladmin gesperrt: der nächste', pg_temp.kontakte(), '5,9=global');
  update public.profiles set blocked_at = null where number = 4;
  update public.profiles set roles = '{praesidium,vorstand}' where number = 9;
  perform pg_temp.gleich('zweiter Globaladmin mit Amt: da, aber nicht als Globaladmin', pg_temp.kontakte(), '4=global,5,9');
  update public.profiles set roles = '{}' where number in (5, 9);
  update public.profiles set role = 'mitglied' where number = 9;
end $x$;
-- Schritt 16: Speicher «kalender» für das iPhone. Jede Person nur im eigenen Ordner, nur .ics, höchstens 10 Dateien.
create or replace function pg_temp.kal(n int, datei text) returns text language sql as $$
  select pg_temp.als(n, 'with x as (insert into storage.objects (bucket_id, name) values (''kalender'', ' || quote_literal(datei) || ') returning 1) select count(*)::text from x') $$;
do $x$
declare a text := '00000000-0000-4000-8000-000000000002'; b text := '00000000-0000-4000-8000-000000000003';
begin
  update public.profiles set blocked_at = null where number in (2, 3);
  delete from storage.objects where bucket_id = 'kalender';
  perform pg_temp.gleich('Speicher kalender: privat, nur Kalender-Dateien, 256 KB', (select public::text || ' ' || array_to_string(allowed_mime_types, ',') || ' ' || file_size_limit from storage.buckets where id = 'kalender'), 'false text/calendar 262144');
  perform pg_temp.gleich('legt im eigenen Ordner ab', pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e-9f10-2a3b4c5d6e7f.ics'), '1');
  perform pg_temp.gleich('nicht im Ordner einer anderen Person', pg_temp.kal(2, b || '/0e5f2c1a-7b3d-4c8e-9f10-2a3b4c5d6e70.ics'), 'verboten');
  perform pg_temp.gleich('nicht ohne Ordner', pg_temp.kal(2, '0e5f2c1a-7b3d-4c8e.ics'), 'verboten');
  perform pg_temp.gleich('nur .ics', pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e.html'), 'verboten');
  perform pg_temp.gleich('nicht tiefer', pg_temp.kal(2, a || '/x/0e5f2c1a-7b3d-4c8e.ics'), 'verboten');
  perform pg_temp.gleich('ohne Login nicht', pg_temp.kal(0, a || '/0e5f2c1a-7b3d-4c8f.ics'), 'verboten');
  perform pg_temp.gleich('andere sieht die Datei nicht', pg_temp.als(3, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '0');
  perform pg_temp.gleich('auch der Globaladmin nicht', pg_temp.als(4, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '0');
  perform pg_temp.gleich('ohne Login nichts zu sehen', pg_temp.als(0, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '0');
  perform pg_temp.gleich('selbst sieht sie', pg_temp.als(2, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '1');
  perform pg_temp.gleich('andere löscht sie nicht', pg_temp.als(3, 'with x as (delete from storage.objects where bucket_id = ''kalender'' returning 1) select count(*)::text from x'), '0');
  -- auch dann nicht, wenn sie die Datei sehen könnte: das Löschen prüft den Ordner selbst (danach wird alles zurückgenommen)
  begin
    alter policy "Kalender ansehen" on storage.objects using (bucket_id = 'kalender');
    perform pg_temp.gleich('andere sähe sie jetzt', pg_temp.als(3, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '1');
    perform pg_temp.gleich('andere löscht sie trotzdem nicht', pg_temp.als(3, 'with x as (delete from storage.objects where bucket_id = ''kalender'' returning 1) select count(*)::text from x'), '0');
    raise exception using errcode = 'BB001', message = 'zurücknehmen';
  exception when sqlstate 'BB001' then null;
  end;
  perform pg_temp.gleich('wieder wie vorher: andere sieht sie nicht', pg_temp.als(3, 'select count(*)::text from storage.objects where bucket_id = ''kalender'''), '0');
  perform pg_temp.gleich('keine Kalender-Datei im Speicher der Videos', pg_temp.als(2, 'with x as (insert into storage.objects (bucket_id, name) values (''ordner'', ' || quote_literal(a || '/0e5f2c1a-7b3d-4c8e.ics') || ') returning 1) select count(*)::text from x'), 'verboten');
  for i in 2..10 loop perform pg_temp.gleich('Datei ' || i, pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e-' || i || '.ics'), '1'); end loop;
  perform pg_temp.gleich('höchstens 10 pro Person', pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e-11.ics'), 'verboten');
  perform pg_temp.gleich('die andere Person hat trotzdem Platz', pg_temp.kal(3, b || '/0e5f2c1a-7b3d-4c8e-1.ics'), '1');
  perform pg_temp.gleich('löscht die eigenen', pg_temp.als(2, 'with x as (delete from storage.objects where bucket_id = ''kalender'' returning 1) select count(*)::text from x'), '10');
  perform pg_temp.gleich('danach wieder Platz', pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e-12.ics'), '1');
  update public.profiles set blocked_at = now() where number = 2;
  perform pg_temp.gleich('gesperrt: legt nichts ab', pg_temp.kal(2, a || '/0e5f2c1a-7b3d-4c8e-13.ics'), 'verboten');
  update public.profiles set blocked_at = null where number = 2;
  delete from storage.objects where bucket_id = 'kalender';
end $x$;
-- Schritt 17: Kalender-Abo. Ein geheimer Link pro Person, die Termine dazu nur über private.abo_feed (für die Funktion «kalender»).
create or replace function pg_temp.feed(t text) returns text language sql as $$
  select coalesce((select string_agg(x->>'place', ',' order by x->>'place') from json_array_elements(private.abo_feed(t)->'trainings') x), '-') || ' / '
      || coalesce((select string_agg(x->>'title', ',' order by x->>'title') from json_array_elements(private.abo_feed(t)->'events') x), '-') $$;
do $x$
declare t2 text; t3 text; neu text;
begin
  update public.profiles set blocked_at = null, teams = '{black}', team = 'black' where number = 2;
  delete from public.trainings where place like 'Abo-%'; delete from public.events where title like 'Abo-%';
  insert into public.teams (key, name) values ('abo', 'Team Abo') on conflict do nothing;
  update public.profiles set teams = '{abo}', team = 'abo' where number = 3;
  insert into public.trainings (team, teams, starts_at, ends_at, place) values ('black', '{black}', now() + interval '3 days', now() + interval '3 days 2 hours', 'Abo-Black'),
    ('abo', '{abo}', now() + interval '3 days', now() + interval '3 days 2 hours', 'Abo-Andere'), ('black', '{black,abo}', now() + interval '4 days', now() + interval '4 days 2 hours', 'Abo-Beide'),
    ('black', '{black}', now() - interval '90 days', now() - interval '89 days', 'Abo-Alt');
  insert into public.events (kind, teams, team, title, place, starts_at) values ('event', null, null, 'Abo-Verein', 'Bern', now() + interval '5 days'),
    ('event', '{black}', 'black', 'Abo-Black-Event', 'Bern', now() + interval '6 days'), ('event', '{abo}', 'abo', 'Abo-Andere-Event', 'Bern', now() + interval '6 days'),
    ('ref', null, null, 'Abo-Refkurs', 'Olten', now() + interval '7 days');
  t2 := pg_temp.als(2, 'select public.abo_link()');
  perform pg_temp.gleich('Link: 64 Zeichen, zufällig', (t2 ~ '^[0-9a-f]{64}$')::text, 'true');
  perform pg_temp.gleich('beim zweiten Mal derselbe', pg_temp.als(2, 'select public.abo_link()'), t2);
  t3 := pg_temp.als(3, 'select public.abo_link()');
  perform pg_temp.gleich('jede Person ihren eigenen', (t3 <> t2)::text, 'true');
  perform pg_temp.gleich('ohne Login kein Link', pg_temp.als(0, 'select public.abo_link()'), 'verboten');
  perform pg_temp.gleich('Termine von Black: eigene Trainings, Events von Black und Verein, keine Refkurse, nichts Altes', pg_temp.feed(t2), 'Abo-Beide,Abo-Black / Abo-Black-Event,Abo-Verein');
  perform pg_temp.gleich('Termine vom anderen Team', pg_temp.feed(t3), 'Abo-Andere,Abo-Beide / Abo-Andere-Event,Abo-Verein');
  update public.trainings set decision = 'abgesagt' where place = 'Abo-Black';
  perform pg_temp.gleich('abgesagt: bleibt drin, als abgesagt', (select string_agg(x->>'cancelled', ',' order by x->>'place') from json_array_elements(private.abo_feed(t2)->'trainings') x), 'false,true');
  perform pg_temp.gleich('falscher Link: nichts', coalesce(private.abo_feed(repeat('0', 64))::text, 'nichts'), 'nichts');
  perform pg_temp.gleich('kein Link: nichts', coalesce(private.abo_feed('')::text, 'nichts') || coalesce(private.abo_feed(null)::text, 'nichts'), 'nichtsnichts');
  perform pg_temp.gleich('die Termine gibt es nicht über die App', pg_temp.als(2, 'select private.abo_feed(' || quote_literal(t2) || ')::text'), 'verboten');
  perform pg_temp.gleich('ohne Login auch nicht', pg_temp.als(0, 'select private.abo_feed(' || quote_literal(t2) || ')::text'), 'verboten');
  perform pg_temp.gleich('die Links liest niemand direkt', pg_temp.als(2, 'select count(*)::text from private.abos'), 'verboten');
  perform pg_temp.gleich('keine Namen im Abo', (private.abo_feed(t2)::text like '%Mitglied%' or private.abo_feed(t2)::text like '%Andere%Andere%Andere%Andere%')::text, 'false');
  update public.profiles set blocked_at = now() where number = 2;
  perform pg_temp.gleich('gesperrt: nichts mehr', coalesce(private.abo_feed(t2)::text, 'nichts'), 'nichts');
  perform pg_temp.gleich('gesperrt: kein Link', coalesce(pg_temp.als(2, 'select public.abo_link()'), 'nichts'), 'nichts');
  update public.profiles set blocked_at = null where number = 2;
  neu := pg_temp.als(2, 'select public.abo_link(true)');
  perform pg_temp.gleich('neuer Link: anders, der alte geht nicht mehr', ((neu <> t2) and private.abo_feed(t2) is null and private.abo_feed(neu) is not null)::text, 'true');
  delete from public.trainings where place like 'Abo-%'; delete from public.events where title like 'Abo-%';
  update public.profiles set teams = '{black}', team = 'black' where number = 3; delete from public.teams where key = 'abo';
end $x$;
-- Schritt 18: Ref-Einsätze. 1 Coach Black, 2 / 6 / 7 Mitglieder Black, 3 in einem anderen Team, 4 Globaladmin, 8 gesperrt
create or replace function pg_temp.u(n int) returns text language sql as $$ select '00000000-0000-4000-8000-00000000000' || n $$;
-- ein Spiel als JSON: Zeit, Name, vier Plätze (Zahl = Person, 0 = leer), dazu die Kennung des Spiels, wenn es das schon gibt
create or replace function pg_temp.sp(at text, nm text, a int, b int, c int, d int, gid bigint default null) returns text language sql as $$
  select json_build_object('id', gid, 'at', at, 'name', nm, 'slots', json_build_array(case when a > 0 then pg_temp.u(a) end, case when b > 0 then pg_temp.u(b) end,
    case when c > 0 then pg_temp.u(c) end, case when d > 0 then pg_temp.u(d) end))::text $$;
create or replace function pg_temp.save(wer int, id bigint, team text, tag int, titel text, ort text, spiele text) returns text language sql as $$
  select pg_temp.als(wer, format('select public.ref_save(%s, %L, %s, %L, %L, %L::jsonb)->>%L', coalesce(id::text, 'null'), team,
    case when tag is null then 'null' else pg_temp.tag(tag) end, titel, ort, spiele, 'r')) $$;
create or replace function pg_temp.pq() returns text language sql as $$
  select coalesce(string_agg(right(user_id::text, 1) || ':' || title || ':' || body, ' | ' order by id), '-') from private.push_queue $$;
create or replace function pg_temp.refs(wer int, q text default 'public.overview()') returns json language plpgsql as $$
  declare r text; begin r := pg_temp.als(wer, 'select (' || q || ' -> ' || quote_literal('refs') || ')::text'); return r::json; end $$;
do $x$
declare e1 bigint; e2 bigint; g1 bigint; g2 bigint; j json; tg text := private.ref_tag(private.today() + 5); tg6 text := private.ref_tag(private.today() + 6); t2 text;
begin
  delete from private.push_queue; delete from private.push_subs; delete from private.push_log;
  insert into public.teams (key, name, look, created_at) values ('refx', 'Team Refx', 'verein', now()) on conflict (key) do nothing;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@ref' from unnest(array[6, 7, 8]) i on conflict do nothing;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(i)::uuid, n, n, i, 'black', '{black}', 'mitglied', '{}'
    from (values (6, 'Sechs'), (7, 'Sieben'), (8, 'Acht')) v(i, n)
    on conflict (id) do update set name = excluded.name, first_name = excluded.first_name, team = 'black', teams = '{black}', role = 'mitglied', roles = '{}', blocked_at = null;
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{black}', team = 'black', name = 'Coach', blocked_at = null where number = 1;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', name = 'Mitglied', blocked_at = null where number = 2;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{refx}', team = 'refx', name = 'Andere', blocked_at = null where number = 3;
  update public.profiles set role = 'globaladmin', blocked_at = null, name = 'Global' where number = 4;
  update public.profiles set blocked_at = now() where number in (5, 8, 9);
  update public.profiles set teams = '{black}', team = 'black' where number = 4;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) select pg_temp.u(i)::uuid, 'https://fcm.googleapis.com/fcm/send/ref' || i, 'B' || repeat('A', 86), repeat('a', 22)
    from unnest(array[1, 2, 6, 7]) i;
  perform pg_temp.gleich('Stand der Datenbank', (pg_temp.als(2, 'select public.overview()::text')::json -> 'me' ->> 'db'), private.stand()::text);
  -- Rechte: ohne Login nichts, Mitglieder planen nicht, interne Teile zu
  perform pg_temp.sag('ohne Login: ' || q, 0, q, 'verboten') from unnest(array['public.ref_save(null, ''black'', current_date, '''', '''', ''[]'')::text', 'public.ref_remove(1)',
    'public.ref_answer(1, 1, true)', 'public.ref_leute(''black'')::text', 'private.refs_json(null)::text']) q;
  perform pg_temp.sag('intern: ' || q, 2, q, 'verboten') from unnest(array['private.ref_push(null, ''x'', ''y'')::text', 'private.ref_can(''black'')::text', 'private.ref_tag(current_date)',
    'private.ref_pos(1)']) q;
  perform pg_temp.gleich('Tabellen zu: ' || q, pg_temp.als(2, 'select count(*)::text from ' || q), 'verboten') from unnest(array['private.ref_einsaetze', 'private.ref_spiele', 'private.ref_slots']) q;
  perform pg_temp.gleich('Mitglied plant nicht', pg_temp.save(2, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 2, 0, 0, 0) || ']'), 'kein_coach');
  perform pg_temp.sag('Mitglied sieht keine Liste zum Einteilen', 2, 'coalesce(public.ref_leute(''black'')::text, ''nichts'')', 'nichts');
  perform pg_temp.gleich('Admin ohne Code sieht keine Liste', pg_temp.ohne_q(4, 'select coalesce(public.ref_leute(''black'')::text, ''nichts'')'), 'nichts');
  perform pg_temp.gleich('Admin ohne Code plant nicht', pg_temp.ohne_q(4, 'select public.ref_save(null, ''black'', current_date + 5, '''', '''', ''[]'')->>''r'''), 'kein_coach');
  -- Prüfungen beim Speichern
  perform pg_temp.gleich('gestern', pg_temp.save(1, null, 'black', -1, '', '', '[' || pg_temp.sp('10:00', '', 2, 0, 0, 0) || ']'), 'vergangen');
  perform pg_temp.gleich('ohne Datum', pg_temp.save(1, null, 'black', null, '', '', '[' || pg_temp.sp('10:00', '', 2, 0, 0, 0) || ']'), 'fehlt_datum');
  perform pg_temp.gleich('zu weit', pg_temp.save(1, null, 'black', 400, '', '', '[' || pg_temp.sp('10:00', '', 2, 0, 0, 0) || ']'), 'zu_weit');
  perform pg_temp.gleich('ohne Spiel', pg_temp.save(1, null, 'black', 5, '', '', '[]'), 'ref_kein_spiel');
  perform pg_temp.gleich('13 Spiele', pg_temp.save(1, null, 'black', 5, '', '', '[' || (select string_agg(pg_temp.sp(lpad(i::text, 2, '0') || ':00', '', 0, 0, 0, 0), ',') from generate_series(8, 20) i) || ']'), 'ref_zu_viele');
  perform pg_temp.gleich('Zeit 25:00', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('25:00', '', 2, 0, 0, 0) || ']'), 'ref_zeit');
  perform pg_temp.gleich('ohne Zeit', pg_temp.save(1, null, 'black', 5, '', '', '[{"name": "x", "slots": [null, null, null, null]}]'), 'ref_zeit');
  perform pg_temp.gleich('nur 3 Plätze', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "slots": [null, null, null]}]'), 'ref_person');
  perform pg_temp.gleich('keine Kennung', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "slots": ["x", null, null, null]}]'), 'ref_person');
  perform pg_temp.gleich('anderes Team', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 3, 0, 0, 0) || ']'), 'ref_person');
  perform pg_temp.gleich('gesperrt', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 8, 0, 0, 0) || ']'), 'ref_person');
  perform pg_temp.gleich('unbekannte Person', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "slots": ["00000000-0000-4000-8000-000000000999", null, null, null]}]'), 'ref_person');
  perform pg_temp.gleich('zweimal im selben Spiel', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 2, 2, 0, 0) || ']'), 'ref_doppelt');
  perform pg_temp.gleich('zur gleichen Zeit in zwei Spielen', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 2, 0, 0, 0) || ',' || pg_temp.sp('10:00', '', 0, 2, 0, 0) || ']'), 'ref_doppelt');
  perform pg_temp.gleich('Titel zu lang', pg_temp.save(1, null, 'black', 5, repeat('x', 41), '', '[' || pg_temp.sp('10:00', '', 0, 0, 0, 0) || ']'), 'ref_titel');
  perform pg_temp.gleich('Ort zu lang', pg_temp.save(1, null, 'black', 5, '', repeat('x', 81), '[' || pg_temp.sp('10:00', '', 0, 0, 0, 0) || ']'), 'ref_ort');
  perform pg_temp.gleich('Name zu lang', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', repeat('x', 61), 0, 0, 0, 0) || ']'), 'ref_name');
  perform pg_temp.gleich('erfundenes Team', pg_temp.save(1, null, 'xyz', 5, '', '', '[' || pg_temp.sp('10:00', '', 0, 0, 0, 0) || ']'), 'team_weg');
  perform pg_temp.gleich('fremdes Spiel bei neuem Einsatz', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 0, 0, 0, 0, 1) || ']'), 'ref_weg');
  perform pg_temp.gleich('nichts gespeichert', (select count(*)::text from private.ref_einsaetze), '0');
  -- Der Coach plant: zwei Spiele, er selbst im zweiten
  perform pg_temp.gleich('erstellen', pg_temp.save(1, null, 'black', 5, '  Turnier   Zürich ', ' Halle ', '[' || pg_temp.sp('10:00', 'A – B', 2, 6, 0, 0) || ',' || pg_temp.sp('15:00', ' Final ', 1, 2, 0, 0) || ']'), 'ok');
  e1 := (select id from private.ref_einsaetze); g1 := (select id from private.ref_spiele where at = '10:00'); g2 := (select id from private.ref_spiele where at = '15:00');
  perform pg_temp.gleich('sauber gespeichert', (select title || '|' || place || '|' || (select string_agg(name, ',' order by at) from private.ref_spiele) from private.ref_einsaetze), 'Turnier Zürich|Halle|A – B,Final');
  perform pg_temp.gleich('Push an die Eingeteilten, nicht an den Coach selbst', pg_temp.pq(),
    '2:Ref-Einsatz: Turnier Zürich:Du pfeifst am ' || tg || ': Head Ref 10:00, Down Judge 15:00. Sag bitte in der App zu oder ab. | 6:Ref-Einsatz: Turnier Zürich:Du pfeifst am ' || tg || ': Down Judge 10:00. Sag bitte in der App zu oder ab.');
  -- Wer was sieht
  j := pg_temp.refs(2);
  perform pg_temp.gleich('Mitglied: der Einsatz seines Teams', json_array_length(j)::text || ' ' || (j -> 0 ->> 'title') || ' ' || (j -> 0 ->> 'member') || ' ' || (j -> 0 ->> 'can'), '1 Turnier Zürich true false');
  perform pg_temp.gleich('Mitglied: Namen und eigene Plätze, keine Kennungen', (select string_agg(coalesce(s ->> 'name', '-') || '/' || coalesce(s ->> 'mine', '-') || '/' || coalesce(s ->> 'uid', '-'), ',')
    from json_array_elements(j -> 0 -> 'games') g, json_array_elements(g -> 'slots') s), 'Mitglied/true/-,Sechs/false/-,-/-/-,-/-/-,Coach/false/-,Mitglied/true/-,-/-/-,-/-/-');
  perform pg_temp.gleich('anderes Team sieht nichts', pg_temp.refs(3)::text, '[]');
  perform pg_temp.gleich('anderes Team auch nicht mit fremdem Team', pg_temp.als(3, 'select private.refs_json(array[''black''])::text'), '[]');
  perform pg_temp.gleich('Coach: mit Kennungen', (select count(*)::text from json_array_elements(pg_temp.refs(1) -> 0 -> 'games') g, json_array_elements(g -> 'slots') s where s ->> 'uid' is not null), '4');
  perform pg_temp.gleich('Globaladmin wählt das Team', (pg_temp.refs(4, 'public.overview_team(''black'', 5)') -> 0 ->> 'can'), 'true');
  perform pg_temp.gleich('Admin ohne Code: sieht, plant nicht, keine Kennungen', (select (x -> 0 ->> 'can') || ' ' || (select count(*) from json_array_elements(x -> 0 -> 'games') g, json_array_elements(g -> 'slots') s where s ->> 'uid' is not null)
    from (select pg_temp.ohne_q(4, 'select (public.overview_team(''black'', 5) -> ''refs'')::text')::json x) y), 'false 0');
  perform pg_temp.sag('Liste zum Einteilen: das Team ohne Gesperrte', 1, '(select string_agg(x->>''name'', '','') from json_array_elements(public.ref_leute(''black'')) x)', 'Coach,Global,Mitglied,Sechs,Sieben');
  perform pg_temp.sag('Coach plant nur für die eigenen Teams (ab Schritt 20)', 1, 'coalesce(public.ref_leute(''refx'')::text, ''nichts'')', 'nichts');
  perform pg_temp.gleich('Coach: kein Einsatz für ein anderes Team', pg_temp.save(1, null, 'refx', 3, '', '', '[' || pg_temp.sp('09:00', '', 0, 0, 0, 0) || ']'), 'kein_coach');
  perform pg_temp.sag('Globaladmin plant für alle Teams', 4, '(select string_agg(x->>''name'', '','') from json_array_elements(public.ref_leute(''refx'')) x)', 'Andere');
  -- Antworten
  delete from private.push_queue;
  perform pg_temp.sag('zusagen', 2, format('public.ref_answer(%s, 1, true)', g1), 'ok');
  perform pg_temp.sag('fremder Platz', 2, format('public.ref_answer(%s, 2, true)', g1), 'ref_weg');
  perform pg_temp.sag('anderes Team', 3, format('public.ref_answer(%s, 1, false)', g1), 'ref_weg');
  perform pg_temp.sag('ohne Antwort', 2, format('public.ref_answer(%s, 1, null)', g1), 'ref_weg');
  perform pg_temp.sag('absagen', 6, format('public.ref_answer(%s, 2, false)', g1), 'ok');
  perform pg_temp.sag('nochmals absagen', 6, format('public.ref_answer(%s, 2, false)', g1), 'ok');
  perform pg_temp.gleich('Absage: eine Push an den Coach', pg_temp.pq(), '1:Ref-Einsatz: Absage:Sechs kann am ' || tg || ' nicht pfeifen (Down Judge, 10:00). Teil jemand anderen ein.');
  perform pg_temp.gleich('Antworten sichtbar', (select string_agg(coalesce(s ->> 'answer', '-'), ',') from json_array_elements(pg_temp.refs(2) -> 0 -> 'games') g, json_array_elements(g -> 'slots') s), 'true,false,-,-,-,-,-,-');
  -- Kalender-Abo: nur die eigenen, ohne Absagen, ohne Namen
  t2 := pg_temp.als(2, 'select public.abo_link()');
  j := private.abo_feed(t2) -> 'refs';
  perform pg_temp.gleich('Abo: der eigene Einsatz', json_array_length(j)::text || ' ' || (j -> 0 ->> 'title') || ' ' || (select string_agg((g ->> 'at') || ' ' || (g ->> 'pos'), ',') from json_array_elements(j -> 0 -> 'games') g), '1 Turnier Zürich 10:00 1,15:00 2');
  perform pg_temp.gleich('Abo: Beginn beim ersten eigenen Spiel, Ende eine Stunde nach dem letzten', to_char(((j -> 0 ->> 'starts_at')::timestamptz) at time zone 'Europe/Zurich', 'HH24:MI') || '-' || to_char(((j -> 0 ->> 'ends_at')::timestamptz) at time zone 'Europe/Zurich', 'HH24:MI'), '10:00-16:00');
  perform pg_temp.gleich('Abo: keine Namen', (private.abo_feed(t2)::text like '%Sechs%' or private.abo_feed(t2)::text like '%Coach%')::text, 'false');
  t2 := pg_temp.als(6, 'select public.abo_link()');
  perform pg_temp.gleich('Abo: abgesagt fällt weg', json_array_length(private.abo_feed(t2) -> 'refs')::text, '0');
  -- Ändern: neue Zeit, die Antworten dazu sind wieder offen, mit Push. Wer nichts ändert, schickt keine.
  perform pg_temp.gleich('Zeit ändern', pg_temp.save(1, e1, 'black', 5, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 6, 0, 0, g1) || ',' || pg_temp.sp('15:00', 'Final', 1, 2, 0, 0, g2) || ']'), 'ok');
  perform pg_temp.gleich('Antworten beim geänderten Spiel offen, beim anderen nicht', (select string_agg(coalesce(answer::text, '-'), ',' order by spiel_id, pos) from private.ref_slots), '-,-,-,-');
  update private.ref_slots set answer = true where spiel_id = g2 and pos = 2;
  perform pg_temp.gleich('Push nur zum geänderten Spiel', pg_temp.pq(), '1:Ref-Einsatz: Absage:Sechs kann am ' || tg || ' nicht pfeifen (Down Judge, 10:00). Teil jemand anderen ein. | 2:Ref-Einsatz: Turnier Zürich:Du pfeifst am '
    || tg || ': Head Ref 11:00. Sag bitte in der App zu oder ab. | 6:Ref-Einsatz: Turnier Zürich:Du pfeifst am ' || tg || ': Down Judge 11:00. Sag bitte in der App zu oder ab.');
  perform pg_temp.gleich('nichts geändert: Antwort bleibt', pg_temp.save(1, e1, 'black', 5, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 6, 0, 0, g1) || ',' || pg_temp.sp('15:00', 'Final', 1, 2, 0, 0, g2) || ']')
    || (select answer::text from private.ref_slots where spiel_id = g2 and pos = 2) || (select count(*) from private.push_queue), 'oktrue3');
  delete from private.push_queue;
  -- neues Datum, 7 statt 6, Spiel 2 bleibt: alle Antworten offen, Push an alle Eingeteilten, 6 ist nicht mehr dabei
  perform pg_temp.gleich('Datum ändern und umbesetzen', pg_temp.save(1, e1, 'black', 6, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 7, 0, 0, g1) || ',' || pg_temp.sp('15:00', 'Final', 1, 2, 0, 0, g2) || ']'), 'ok');
  perform pg_temp.gleich('neues Datum: alles offen', (select string_agg(coalesce(answer::text, '-'), ',' order by spiel_id, pos) from private.ref_slots), '-,-,-,-');
  perform pg_temp.gleich('Push: neu eingeteilt, neues Datum, nicht mehr eingeteilt', pg_temp.pq(),
    '2:Ref-Einsatz: Turnier Zürich:Du pfeifst am ' || tg6 || ': Head Ref 11:00, Down Judge 15:00. Sag bitte in der App zu oder ab. | 7:Ref-Einsatz: Turnier Zürich:Du pfeifst am ' || tg6 || ': Down Judge 11:00. Sag bitte in der App zu oder ab. | 6:Ref-Einsatz: Turnier Zürich:Du bist am ' || tg6 || ' nicht mehr eingeteilt. Du musst nicht pfeifen.');
  perform pg_temp.gleich('das Team bleibt', pg_temp.save(1, e1, 'refx', 6, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 7, 0, 0, g1) || ']') || (select team from private.ref_einsaetze where id = e1), 'okblack');
  perform pg_temp.gleich('Spiel 2 ist weg', (select count(*)::text from private.ref_spiele), '1');
  perform pg_temp.gleich('Spiel aus einem anderen Einsatz', pg_temp.save(1, e1, 'black', 6, '', '', '[' || pg_temp.sp('11:00', '', 0, 0, 0, 0, g2) || ']'), 'ref_weg');
  perform pg_temp.gleich('dasselbe Spiel zweimal', pg_temp.save(1, e1, 'black', 6, '', '', '[' || pg_temp.sp('11:00', '', 0, 0, 0, 0, g1) || ',' || pg_temp.sp('12:00', '', 0, 0, 0, 0, g1) || ']'), 'ref_weg');
  -- wer das Team wechselt, bleibt eingeteilt, bis der Coach ihn ändert
  update public.profiles set teams = '{refx}', team = 'refx' where number = 7;
  perform pg_temp.gleich('nach Teamwechsel: bleibt am selben Platz', pg_temp.save(1, e1, 'black', 6, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 7, 0, 0, g1) || ']'), 'ok');
  perform pg_temp.gleich('nach Teamwechsel: nicht an einen anderen Platz', pg_temp.save(1, e1, 'black', 6, 'Turnier Zürich', 'Halle', '[' || pg_temp.sp('11:00', 'A – B', 2, 0, 7, 0, g1) || ']'), 'ref_person');
  perform pg_temp.gleich('nach Teamwechsel: sieht seinen Einsatz noch', (pg_temp.refs(7) -> 0 ->> 'member'), 'false');
  update public.profiles set teams = '{black}', team = 'black' where number = 7;
  -- gesperrt: fällt aus der Anzeige, sieht selbst nichts mehr
  update public.profiles set blocked_at = now() where number = 7;
  perform pg_temp.gleich('gesperrt: Platz erscheint leer', (select string_agg(coalesce(s ->> 'name', '-'), ',') from json_array_elements(pg_temp.refs(2) -> 0 -> 'games') g, json_array_elements(g -> 'slots') s), 'Mitglied,-,-,-');
  perform pg_temp.gleich('gesperrt: sieht nichts', pg_temp.refs(7)::text, '[]');
  update public.profiles set blocked_at = null where number = 7;
  -- vorbei: nicht mehr sichtbar, nicht mehr änderbar, keine Antwort mehr
  insert into private.ref_einsaetze (team, day, title) values ('black', private.today() - 1, 'Alt') returning id into e2;
  insert into private.ref_spiele (einsatz_id, at) values (e2, '10:00') returning id into g2;
  insert into private.ref_slots (spiel_id, pos, user_id) values (g2, 1, pg_temp.u(2)::uuid);
  perform pg_temp.gleich('gestern: nicht in der Liste', (select count(*)::text from json_array_elements(pg_temp.refs(2)) x where x ->> 'title' = 'Alt'), '0');
  perform pg_temp.gleich('gestern: nicht änderbar', pg_temp.save(1, e2, 'black', 5, '', '', '[' || pg_temp.sp('10:00', '', 0, 0, 0, 0, g2) || ']'), 'vorbei');
  perform pg_temp.sag('gestern: keine Antwort', 2, format('public.ref_answer(%s, 1, true)', g2), 'vorbei');
  update private.ref_einsaetze set day = private.today() where id = e2; update private.ref_spiele set at = '00:00' where id = g2;
  perform pg_temp.sag('heute, Spiel hat begonnen: keine Antwort', 2, format('public.ref_answer(%s, 1, true)', g2), 'vorbei');
  perform pg_temp.gleich('heute: noch in der Liste', (select count(*)::text from json_array_elements(pg_temp.refs(2)) x where x ->> 'title' = 'Alt'), '1');
  delete from private.ref_einsaetze where id = e2;
  -- löschen: Push an alle, die nicht abgesagt hatten, nicht an den Coach
  delete from private.push_queue;
  perform pg_temp.sag('Mitglied löscht nicht', 2, format('public.ref_remove(%s)', e1), 'kein_coach');
  perform pg_temp.sag('Coach löscht', 1, format('public.ref_remove(%s)', e1), 'ok');
  perform pg_temp.sag('schon weg', 1, format('public.ref_remove(%s)', e1), 'ref_weg');
  perform pg_temp.gleich('Push: gestrichen', pg_temp.pq(), '2:Ref-Einsatz: Turnier Zürich:Der Ref-Einsatz am ' || tg6 || ' ist gestrichen. Du musst nicht pfeifen. | 7:Ref-Einsatz: Turnier Zürich:Der Ref-Einsatz am ' || tg6 || ' ist gestrichen. Du musst nicht pfeifen.');
  perform pg_temp.gleich('mit allen Spielen und Plätzen', (select count(*)::text from private.ref_spiele) || (select count(*)::text from private.ref_slots), '00');
  -- ein Team löschen nimmt seine Einsätze mit, eine Person löschen ihre Plätze
  perform pg_temp.gleich('Globaladmin: für ein anderes Team', pg_temp.save(4, null, 'refx', 3, '', '', '[' || pg_temp.sp('09:00', '', 3, 0, 0, 0) || ']'), 'ok');
  perform pg_temp.gleich('Coach von Black: sieht ihn nicht, ändert ihn nicht', (select count(*)::text from json_array_elements(pg_temp.refs(1, 'public.overview_team(''refx'', 5)'))) || ' '
    || pg_temp.save(1, (select id from private.ref_einsaetze where team = 'refx'), 'refx', 3, '', '', '[' || pg_temp.sp('09:00', '', 0, 0, 0, 0) || ']'), '0 ref_weg');
  perform pg_temp.gleich('anderes Team sieht ihn', json_array_length(pg_temp.refs(3))::text, '1');
  perform pg_temp.gleich('ohne Push auf dem Handy: keine Nachricht in der Warteschlange', (select count(*)::text from private.push_queue where user_id = pg_temp.u(3)::uuid), '0');
  perform private.ref_push(pg_temp.u(2)::uuid, 'Test', 'Gleich'); perform private.ref_push(pg_temp.u(2)::uuid, 'Test', 'Gleich'); perform private.ref_push(pg_temp.u(2)::uuid, 'Test', 'Anders');
  perform pg_temp.gleich('dieselbe Nachricht nur einmal in 10 Minuten', (select string_agg(body, ',' order by id) from private.push_queue where title = 'Test'), 'Gleich,Anders');
  perform pg_temp.gleich('für Black', pg_temp.save(1, null, 'black', 3, '', '', '[' || pg_temp.sp('09:00', '', 6, 0, 0, 0) || ']'), 'ok');
  delete from auth.users where id = pg_temp.u(6)::uuid;
  perform pg_temp.gleich('Person gelöscht: Platz weg', (select count(*)::text from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id join private.ref_einsaetze r on r.id = x.einsatz_id where r.team = 'black'), '0');
  perform pg_temp.sag('Team löschen', 4, 'public.remove_team(''refx'')', 'ok');
  perform pg_temp.gleich('Team gelöscht: Einsatz weg', (select count(*)::text from private.ref_einsaetze where team = 'refx'), '0');
  -- aufräumen
  delete from private.ref_einsaetze; delete from private.push_queue; delete from private.push_subs; delete from private.abos;
  update public.profiles set blocked_at = null, teams = '{black}', team = 'black' where number in (3, 8, 9);
  update public.profiles set blocked_at = null where number = 5;
end $x$;
-- Schritt 19: Junioren und Liga, Auswertung der Ref-Einsätze im Archiv. 1 Coach Black, 2 / 6 / 7 Mitglieder Black, 3 Coach von Refx, 4 Globaladmin
do $x$
declare e1 bigint; e2 bigint; e3 bigint; g1 bigint; g2 bigint; j json; s json;
begin
  delete from private.push_queue; delete from private.ref_einsaetze;
  insert into public.teams (key, name, look, created_at) values ('refx', 'Team Refx', 'verein', now()) on conflict (key) do nothing;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@ref' from unnest(array[6, 7]) i on conflict do nothing;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(i)::uuid, n, n, i, 'black', '{black}', 'mitglied', '{}'
    from (values (6, 'Sechs'), (7, 'Sieben')) v(i, n)
    on conflict (id) do update set name = excluded.name, first_name = excluded.first_name, team = 'black', teams = '{black}', role = 'mitglied', roles = '{}', blocked_at = null;
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{black}', team = 'black', name = 'Coach', blocked_at = null where number = 1;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', name = 'Mitglied', blocked_at = null where number = 2;
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{refx}', team = 'refx', name = 'Andere', blocked_at = null where number = 3;
  update public.profiles set role = 'globaladmin', blocked_at = null, name = 'Global', teams = '{black}', team = 'black' where number = 4;
  update public.profiles set blocked_at = now() where number in (5, 8, 9);
  perform pg_temp.gleich('Stand 19 und später', ((pg_temp.als(2, 'select public.overview()::text')::json -> 'me' ->> 'db')::int >= 19)::text, 'true');
  perform pg_temp.sag('intern: ' || q, 2, q, 'verboten') from unnest(array['private.ref_frei(''liga'', 1)::text', 'private.ref_vorbei(1)::text']) q;
  perform pg_temp.gleich('Tabelle zu', pg_temp.als(2, 'select count(*)::text from private.ref_da'), 'verboten');
  -- ---- Art eines Spiels ----
  perform pg_temp.gleich('unbekannte Art', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "art": "xyz", "slots": [null, null, null, null]}]'), 'ref_art');
  perform pg_temp.gleich('Junioren: kein Line Judge', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "art": "junioren", "slots": [null, null, "' || pg_temp.u(2) || '", null]}]'), 'ref_art');
  perform pg_temp.gleich('Liga: kein eigener Head Ref', pg_temp.save(1, null, 'black', 5, '', '', '[{"at": "10:00", "art": "liga", "slots": ["' || pg_temp.u(2) || '", null, null, null]}]'), 'ref_art');
  perform pg_temp.gleich('Junioren und Liga richtig', pg_temp.save(1, null, 'black', 5, 'Mix', '', '[{"at": "10:00", "art": "junioren", "slots": ["' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null, "' || pg_temp.u(7) || '"]}, {"at": "12:00", "art": "liga", "slots": [null, "' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null]}, {"at": "14:00", "slots": [null, null, null, null]}]'), 'ok');
  e1 := (select id from private.ref_einsaetze where title = 'Mix');
  perform pg_temp.gleich('Art gespeichert und sichtbar, ohne Angabe normal', (select string_agg(g ->> 'art', ',') from json_array_elements(pg_temp.refs(2) -> 0 -> 'games') g), 'junioren,liga,normal');
  g1 := (select id from private.ref_spiele where einsatz_id = e1 and at = '14:00');
  delete from private.push_queue;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) values (pg_temp.u(7)::uuid, 'https://fcm.googleapis.com/fcm/send/ref19', 'B' || repeat('A', 86), repeat('a', 22)) on conflict do nothing;
  -- aus normal wird Liga: der Head Ref fällt weg
  perform pg_temp.gleich('normal mit Head Ref', pg_temp.save(1, e1, 'black', 5, 'Mix', '', '[{"id": ' || (select id from private.ref_spiele where einsatz_id = e1 and at = '10:00') || ', "at": "10:00", "art": "junioren", "slots": ["' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null, null]}, {"id": ' || (select id from private.ref_spiele where einsatz_id = e1 and at = '12:00') || ', "at": "12:00", "art": "liga", "slots": [null, "' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null]}, {"id": ' || g1 || ', "at": "14:00", "art": "normal", "slots": ["' || pg_temp.u(7) || '", null, null, null]}]'), 'ok');
  perform pg_temp.gleich('nun Liga', pg_temp.save(1, e1, 'black', 5, 'Mix', '', '[{"id": ' || (select id from private.ref_spiele where einsatz_id = e1 and at = '10:00') || ', "at": "10:00", "art": "junioren", "slots": ["' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null, null]}, {"id": ' || (select id from private.ref_spiele where einsatz_id = e1 and at = '12:00') || ', "at": "12:00", "art": "liga", "slots": [null, "' || pg_temp.u(2) || '", "' || pg_temp.u(6) || '", null]}, {"id": ' || g1 || ', "at": "14:00", "art": "liga", "slots": [null, null, null, null]}]'), 'ok');
  perform pg_temp.gleich('Head Ref weg, Push an ihn', (select count(*)::text from private.ref_slots where spiel_id = g1) || ' ' || (select art from private.ref_spiele where id = g1) || ' ' || pg_temp.pq(),
    '0 liga 7:Ref-Einsatz: Mix:Du pfeifst am ' || private.ref_tag(private.today() + 5) || ': Head Ref 14:00. Sag bitte in der App zu oder ab. | 7:Ref-Einsatz: Mix:Du bist am ' || private.ref_tag(private.today() + 5) || ' nicht mehr eingeteilt. Du musst nicht pfeifen.');
  -- die App vor Version 23 schickt keine Art: bestehende Spiele behalten ihre, neue sind normal
  perform pg_temp.gleich('alte App ändert', pg_temp.save(1, e1, 'black', 5, 'Mix', 'Halle', '[{"id": ' || g1 || ', "at": "14:30", "slots": [null, null, null, null]}, {"at": "16:00", "slots": [null, null, null, null]}]'), 'ok');
  perform pg_temp.gleich('alte App: Art bleibt, neues Spiel normal', (select string_agg(art, ',' order by at) from private.ref_spiele where einsatz_id = e1), 'liga,normal');
  perform pg_temp.gleich('alte App: Head Ref bei Liga geht nicht', pg_temp.save(1, e1, 'black', 5, 'Mix', '', '[{"id": ' || g1 || ', "at": "14:30", "slots": ["' || pg_temp.u(2) || '", null, null, null]}]'), 'ref_art');
  -- ---- Archiv: erst eine Stunde nach dem letzten Spiel ----
  insert into private.ref_einsaetze (team, day, title, place) values ('black', private.today() - 3, 'Vorbei', 'Halle') returning id into e2;
  insert into private.ref_spiele (einsatz_id, at) values (e2, '10:00') returning id into g2;
  insert into private.ref_slots (spiel_id, pos, user_id, answer) values (g2, 1, pg_temp.u(2)::uuid, true), (g2, 2, pg_temp.u(6)::uuid, false), (g2, 3, pg_temp.u(7)::uuid, null);
  insert into private.ref_einsaetze (team, day, title) values ('black', private.today(), 'Heute spät') returning id into e3;
  insert into private.ref_spiele (einsatz_id, at) values (e3, '23:59');
  j := pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json;
  s := (select x from json_array_elements(j -> 'items') x where x ->> 'type' = 'r');
  perform pg_temp.gleich('im Archiv: der vergangene, nicht bestätigt, zwei eingeteilt ohne Absage', (s ->> 'title') || ' ' || (s ->> 'checked') || ' ' || (s ->> 'yes') || ' ' ||
    (select count(*) from json_array_elements(j -> 'items') x where x ->> 'type' = 'r'), 'Ref-Einsatz: Vorbei false 2 1');
  perform pg_temp.gleich('wer dabei war: Vorschlag aus der Einteilung', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''r'', %s)::text', e2))::json) x), 'Coach:false,Global:false,Mitglied:true,Sechs:false,Sieben:true');
  perform pg_temp.sag('Mitglied sieht das nicht', 2, format('coalesce(public.archive_people(''r'', %s)::text, ''nichts'')', e2), 'nichts');
  perform pg_temp.sag('Coach eines anderen Teams auch nicht', 3, format('coalesce(public.archive_people(''r'', %s)::text, ''nichts'')', e2), 'nichts');
  perform pg_temp.sag('anderes Team: kein Bestätigen', 3, format('public.save_archive(''r'', %s, array[%s]::uuid[])', e2, pg_temp.p(2)), 'nicht_gefunden');
  perform pg_temp.sag('Mitglied bestätigt nicht', 2, format('public.save_archive(''r'', %s, array[%s]::uuid[])', e2, pg_temp.p(2)), 'kein_admin');
  perform pg_temp.sag('noch nicht vorbei: nicht bestätigen', 1, format('public.save_archive(''r'', %s, array[%s]::uuid[])', e3, pg_temp.p(2)), 'ref_weg');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('Präsenz: einer offen, noch niemand gezählt', (s ->> 'ref_open') || ' ' || (select sum((x ->> 'refs')::int) from json_array_elements(s -> 'people') x), '1 0');
  perform pg_temp.sag('Coach bestätigt: Mitglied und Sechs', 1, format('public.save_archive(''r'', %s, array[%s, %s]::uuid[])', e2, pg_temp.p(2), pg_temp.p(6)), 'ok');
  perform pg_temp.gleich('gespeichert', (select string_agg(right(user_id::text, 1), ',' order by user_id) from private.ref_da where einsatz_id = e2) || ' ' || (select (checked_at is not null)::text from private.ref_einsaetze where id = e2), '2,6 true');
  perform pg_temp.gleich('danach: wie bestätigt', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''r'', %s)::text', e2))::json) x), 'Coach:false,Global:false,Mitglied:true,Sechs:true,Sieben:false');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('Präsenz: Ref-Einsätze pro Person', (s ->> 'ref_open') || ' ' || (select string_agg((x ->> 'name') || ':' || (x ->> 'refs'), ',' order by x ->> 'name') from json_array_elements(s -> 'people') x),
    '0 Coach:0,Global:0,Mitglied:1,Sechs:1,Sieben:0');
  perform pg_temp.gleich('älter als der Zeitraum: zählt nicht', (select string_agg(x ->> 'refs', ',') from json_array_elements(pg_temp.als(1, 'select public.team_stats(''black'', current_date - 1)::text')::json -> 'people') x where x ->> 'name' = 'Mitglied'), '0');
  perform pg_temp.gleich('Admin bestätigt auch', pg_temp.als(4, format('select public.save_archive(''r'', %s, array[%s]::uuid[])', e2, pg_temp.p(2))), 'ok');
  perform pg_temp.gleich('nochmals bestätigt: nur noch Mitglied', (select string_agg(right(user_id::text, 1), ',') from private.ref_da where einsatz_id = e2), '2');
  perform pg_temp.sag('fremde Person zählt nicht', 1, format('public.save_archive(''r'', %s, array[%s, %s]::uuid[])', e2, pg_temp.p(2), pg_temp.p(3)), 'ok');
  perform pg_temp.gleich('nur wer im Team ist oder eingeteilt war', (select string_agg(right(user_id::text, 1), ',') from private.ref_da where einsatz_id = e2), '2');
  update public.profiles set teams = '{refx}', team = 'refx' where id = pg_temp.u(7)::uuid;
  perform pg_temp.sag('eingeteilt, inzwischen in einem anderen Team: zählt', 1, format('public.save_archive(''r'', %s, array[%s, %s]::uuid[])', e2, pg_temp.p(2), pg_temp.p(7)), 'ok');
  perform pg_temp.gleich('beide gespeichert', (select string_agg(right(user_id::text, 1), ',' order by user_id) from private.ref_da where einsatz_id = e2), '2,7');
  update public.profiles set teams = '{black}', team = 'black' where id = pg_temp.u(7)::uuid;
  -- löschen im Archiv
  perform pg_temp.sag('Mitglied löscht nicht', 2, format('public.remove_past(''r'', %s)', e2), 'kein_admin');
  perform pg_temp.sag('anderer Coach löscht nicht', 3, format('public.remove_past(''r'', %s)', e2), 'event_weg');
  perform pg_temp.sag('heute noch nicht vorbei: bleibt', 1, format('public.remove_past(''r'', %s)', e3), 'event_weg');
  perform pg_temp.sag('Coach löscht', 1, format('public.remove_past(''r'', %s)', e2), 'ok');
  perform pg_temp.gleich('weg, mit Bestätigung', (select count(*)::text from private.ref_einsaetze where id = e2) || (select count(*)::text from private.ref_da where einsatz_id = e2), '00');
  -- aufräumen: nach zwei Jahren weg, vorher nicht
  insert into private.ref_einsaetze (team, day, title) values ('black', private.today() - 800, 'Uralt'), ('black', private.today() - 100, 'Letzte Saison');
  perform pg_temp.gleich('speichern', pg_temp.save(1, null, 'black', 5, '', '', '[' || pg_temp.sp('09:00', '', 0, 0, 0, 0) || ']'), 'ok');
  perform pg_temp.gleich('räumt auf: nach zwei Jahren weg', (select string_agg(title, ',' order by title) from private.ref_einsaetze where day < private.today()), 'Letzte Saison');
  delete from private.ref_einsaetze; delete from private.push_queue; delete from private.push_subs;
  update public.profiles set blocked_at = null, teams = '{black}', team = 'black', role = 'mitglied', roles = '{}' where number in (3, 8, 9);
  update public.profiles set blocked_at = null where number = 5;
end $x$;
-- Schritt 20: Gamedays im Archiv der Coaches, bestätigen wie Trainings, Präsenz mit Gamedays. 1 Coach Black, 2 / 6 / 7 Mitglieder Black, 3 Coach von Refx, 4 Globaladmin
do $x$
declare g1 bigint; g2 bigint; g3 bigint; g4 bigint; ev bigint; j json; s json;
begin
  delete from public.events where kind <> 'ref';
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{black}', team = 'black', name = 'Coach', blocked_at = null where number = 1;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', name = 'Mitglied', blocked_at = null where number = 2;
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{refx}', team = 'refx', name = 'Andere', blocked_at = null where number = 3;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', blocked_at = null where number in (6, 7);
  update public.profiles set blocked_at = now() where number in (5, 8, 9);
  -- seit einem Jahr dabei, damit alle Gamedays zählen
  update public.profiles set created_at = now() - interval '1 year' where number in (2, 6, 7);
  perform pg_temp.gleich('Stand 20 und später', ((pg_temp.als(2, 'select public.overview()::text')::json -> 'me' ->> 'db')::int >= 20)::text, 'true');
  perform pg_temp.sag('intern: wen ein Coach sieht', 2, '(select private.archiv_person(p) from public.profiles p limit 1)::text', 'verboten');
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', '{black}', 'GD Black', 'Bern', (private.today() - 3 + time '10:00') at time zone 'Europe/Zurich') returning id into g1;
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', null, 'GD Verein', 'Zürich', (private.today() - 5 + time '10:00') at time zone 'Europe/Zurich') returning id into g2;
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', '{refx}', 'GD Refx', 'Basel', (private.today() - 4 + time '10:00') at time zone 'Europe/Zurich') returning id into g3;
  insert into public.events (kind, teams, title, place, starts_at, cancelled) values ('gameday', '{black}', 'GD Abgesagt', 'Thun', (private.today() - 6 + time '10:00') at time zone 'Europe/Zurich', true) returning id into g4;
  insert into public.events (kind, teams, title, place, starts_at) values ('event', '{black}', 'Grillabend', 'Bern', (private.today() - 2 + time '18:00') at time zone 'Europe/Zurich') returning id into ev;
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', '{black}', 'GD Morgen', 'Bern', (private.today() + 1 + time '10:00') at time zone 'Europe/Zurich');
  insert into public.event_votes (event_id, user_id, coming) values (g1, pg_temp.u(2)::uuid, true), (g1, pg_temp.u(6)::uuid, true), (g2, pg_temp.u(2)::uuid, true);
  -- ---- Archiv des Teams ----
  j := pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json;
  perform pg_temp.gleich('im Archiv: Gamedays des Teams und des Vereins, auch abgesagte, keine anderen Events, nichts Künftiges',
    (select string_agg((x ->> 'title') || ':' || (x ->> 'kind') || ':' || (x ->> 'checked') || ':' || (x ->> 'cancelled') || ':' || (x ->> 'yes') || ':' || (x ->> 'rm'), ', ' order by x ->> 'starts_at' desc) from json_array_elements(j -> 'items') x where x ->> 'type' = 'e'),
    'GD Black:gameday:false:false:2:true, GD Verein:gameday:false:false:1:false, GD Abgesagt:gameday:false:true:0:true');
  perform pg_temp.gleich('Trainings im Archiv: löschen erlaubt', (select coalesce(bool_and((x ->> 'rm')::boolean)::text, 'leer') from json_array_elements(j -> 'items') x where x ->> 'type' <> 'e'), (select case when count(*) = 0 then 'leer' else 'true' end from json_array_elements(j -> 'items') x where x ->> 'type' <> 'e'));
  perform pg_temp.gleich('Mitglied sieht das Archiv nicht', coalesce(pg_temp.als(2, 'select public.archive_team(''black'', 50)::text'), 'nichts'), 'nichts');
  perform pg_temp.gleich('wer dabei war: Vorschlag aus den Anmeldungen', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''e'', %s)::text', g1))::json) x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben', 'Andere')), 'Mitglied:true,Sechs:true,Sieben:false');
  perform pg_temp.sag('Mitglied: keine Liste', 2, format('coalesce(public.archive_people(''e'', %s)::text, ''nichts'')', g1), 'nichts');
  perform pg_temp.sag('anderer Coach: keine Liste', 3, format('coalesce(public.archive_people(''e'', %s)::text, ''nichts'')', g1), 'nichts');
  perform pg_temp.sag('Coach: andere Events nicht', 1, format('coalesce(public.archive_people(''e'', %s)::text, ''nichts'')', ev), 'nichts');
  perform pg_temp.sag('Coach: Gamedays anderer Teams nicht', 1, format('coalesce(public.archive_people(''e'', %s)::text, ''nichts'')', g3), 'nichts');
  perform pg_temp.sag('Mitglied bestätigt nicht', 2, format('public.save_archive(''e'', %s, array[%s]::uuid[])', g1, pg_temp.p(2)), 'kein_admin');
  perform pg_temp.sag('anderer Coach bestätigt nicht', 3, format('public.save_archive(''e'', %s, array[%s]::uuid[])', g1, pg_temp.p(2)), 'nicht_gefunden');
  perform pg_temp.sag('Coach: anderes Event nicht', 1, format('public.save_archive(''e'', %s, array[%s]::uuid[])', ev, pg_temp.p(2)), 'nicht_gefunden');
  perform pg_temp.sag('abgesagt: nicht bestätigen', 1, format('public.save_archive(''e'', %s, array[%s]::uuid[])', g4, pg_temp.p(2)), 'event_weg');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('Präsenz vorher: zwei offen, nichts gezählt', (s ->> 'game_open') || ' ' || (s ->> 'game_checked') || ' ' || (select string_agg((x ->> 'name') || ':' || (x ->> 'games') || '/' || (x ->> 'games_total'), ',' order by x ->> 'name') from json_array_elements(s -> 'people') x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben')),
    '2 0 Mitglied:0/0,Sechs:0/0,Sieben:0/0');
  -- ---- bestätigen ----
  perform pg_temp.sag('Coach bestätigt: Mitglied und Sieben', 1, format('public.save_archive(''e'', %s, array[%s, %s]::uuid[])', g1, pg_temp.p(2), pg_temp.p(7)), 'ok');
  perform pg_temp.gleich('gespeichert, mit Bestätigung', (select string_agg(right(user_id::text, 1) || ':' || coming, ',' order by user_id) from public.event_votes where event_id = g1) || ' ' ||
    (select (checked_at is not null)::text || ' ' || (checked_by = pg_temp.u(1)::uuid)::text from public.events where id = g1), '2:true,6:false,7:true true true');
  perform pg_temp.gleich('danach: wie bestätigt', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''e'', %s)::text', g1))::json) x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben')), 'Mitglied:true,Sechs:false,Sieben:true');
  j := pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json;
  perform pg_temp.gleich('im Archiv bestätigt', (select (x ->> 'checked') || ':' || (x ->> 'yes') from json_array_elements(j -> 'items') x where x ->> 'type' = 'e' and (x ->> 'id')::bigint = g1), 'true:2');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('Präsenz: Gamedays pro Person', (s ->> 'game_open') || ' ' || (s ->> 'game_checked') || ' ' || (select string_agg((x ->> 'name') || ':' || (x ->> 'games') || '/' || (x ->> 'games_total'), ',' order by x ->> 'name') from json_array_elements(s -> 'people') x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben')),
    '1 1 Mitglied:1/1,Sechs:0/1,Sieben:1/1');
  -- Gameday des ganzen Vereins: jeder Coach sieht und bestätigt nur die Leute seiner Teams
  perform pg_temp.gleich('Verein: Coach von Black sieht nur Black', (select string_agg(x ->> 'name', ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''e'', %s)::text', g2))::json) x), 'Coach,Global,Mitglied,Sechs,Sieben');
  perform pg_temp.gleich('Verein: Coach von Refx sieht nur Refx', (select string_agg(x ->> 'name', ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(3, format('select public.archive_people(''e'', %s)::text', g2))::json) x), 'Andere');
  perform pg_temp.sag('Verein: Coach von Refx bestätigt', 3, format('public.save_archive(''e'', %s, array[%s, %s]::uuid[])', g2, pg_temp.p(3), pg_temp.p(6)), 'ok');
  perform pg_temp.gleich('nur sein Team geändert, Black bleibt wie es war', (select string_agg(right(user_id::text, 1) || ':' || coming, ',' order by user_id) from public.event_votes where event_id = g2), '2:true,3:true');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('Präsenz mit dem Vereins-Gameday', (s ->> 'game_open') || ' ' || (s ->> 'game_checked') || ' ' || (select string_agg((x ->> 'name') || ':' || (x ->> 'games') || '/' || (x ->> 'games_total'), ',' order by x ->> 'name') from json_array_elements(s -> 'people') x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben')),
    '0 2 Mitglied:2/2,Sechs:0/2,Sieben:1/2');
  perform pg_temp.sag('Coach von Black trägt Sechs nach, ohne Refx zu ändern', 1, format('public.save_archive(''e'', %s, array[%s, %s]::uuid[])', g2, pg_temp.p(2), pg_temp.p(6)), 'ok');
  perform pg_temp.gleich('beide Teams richtig', (select string_agg(right(user_id::text, 1) || ':' || coming, ',' order by user_id) from public.event_votes where event_id = g2), '2:true,3:true,6:true');
  perform pg_temp.gleich('Archiv zählt nur, wen man sieht: Coach 2, Admin 3', (select x ->> 'yes' from json_array_elements(pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json -> 'items') x where x ->> 'type' = 'e' and (x ->> 'id')::bigint = g2)
    || ' ' || (select x ->> 'yes' from json_array_elements(pg_temp.als(4, 'select public.archive_team(''black'', 50)::text')::json -> 'items') x where x ->> 'type' = 'e' and (x ->> 'id')::bigint = g2), '2 3');
  perform pg_temp.gleich('Zeitraum: ältere zählen nicht', (select string_agg((x ->> 'games') || '/' || (x ->> 'games_total'), ',' order by x ->> 'name') from json_array_elements(pg_temp.als(1, 'select public.team_stats(''black'', current_date - 4)::text')::json -> 'people') x where x ->> 'name' in ('Mitglied', 'Sechs', 'Sieben')),
    '1/1,0/1,1/1');
  update public.profiles set created_at = now() where number in (6, 7);
  perform pg_temp.gleich('erst seit heute dabei: zählt ab dem ersten Mal dabei', (select string_agg((x ->> 'name') || ':' || (x ->> 'games') || '/' || (x ->> 'games_total'), ',' order by x ->> 'name') from json_array_elements(pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json -> 'people') x where x ->> 'name' in ('Sechs', 'Sieben')), 'Sechs:1/2,Sieben:1/1');
  update public.profiles set created_at = now() - interval '1 year' where number in (6, 7);
  -- gemeinsames Training von Black und Refx: auch hier sieht und ändert der Coach nur sein Team
  insert into public.trainings (team, teams, starts_at, ends_at, place) values ('black', '{black,refx}', (private.today() - 2 + time '19:00') at time zone 'Europe/Zurich', (private.today() - 2 + time '20:30') at time zone 'Europe/Zurich', 'Gemeinsam') returning id into g4;
  insert into public.votes (training_id, user_id, coming) values (g4, pg_temp.u(2)::uuid, true), (g4, pg_temp.u(3)::uuid, true);
  perform pg_temp.gleich('gemeinsames Training: Coach von Black sieht nur Black', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',' order by x ->> 'name')
    from json_array_elements(pg_temp.als(1, format('select public.archive_people(''t'', %s)::text', g4))::json) x), 'Coach:false,Global:false,Mitglied:true,Sechs:false,Sieben:false');
  perform pg_temp.sag('Coach von Black bestätigt nur Sechs', 1, format('public.save_archive(''t'', %s, array[%s]::uuid[])', g4, pg_temp.p(6)), 'ok');
  perform pg_temp.gleich('Refx bleibt dabei, Black wie bestätigt', (select string_agg(right(user_id::text, 1) || ':' || coming, ',' order by user_id) from public.votes where training_id = g4), '2:false,3:true,6:true');
  update public.votes set coming = false where training_id = g4 and user_id = pg_temp.u(3)::uuid;
  perform pg_temp.sag('Coach von Black setzt jemanden von Refx dazu', 1, format('public.save_archive(''t'', %s, array[%s, %s]::uuid[])', g4, pg_temp.p(6), pg_temp.p(3)), 'ok');
  perform pg_temp.gleich('zählt nicht: Refx bleibt, wie es war', (select string_agg(right(user_id::text, 1) || ':' || coming, ',' order by user_id) from public.votes where training_id = g4), '2:false,3:false,6:true');
  perform pg_temp.gleich('Admin sieht alle', (select count(*)::text from json_array_elements(pg_temp.als(4, format('select public.archive_people(''t'', %s)::text', g4))::json) x where x ->> 'name' in ('Andere', 'Mitglied', 'Sechs')), '3');
  update public.votes set coming = true where training_id = g4 and user_id = pg_temp.u(3)::uuid;
  perform pg_temp.gleich('Archiv: Training zählt nur Black, Admin alle', (select x ->> 'yes' from json_array_elements(pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json -> 'items') x where x ->> 'type' = 't' and (x ->> 'id')::bigint = g4)
    || ' ' || (select x ->> 'yes' from json_array_elements(pg_temp.als(4, 'select public.archive_team(''black'', 50)::text')::json -> 'items') x where x ->> 'type' = 't' and (x ->> 'id')::bigint = g4), '1 2');
  delete from public.trainings where id = g4;
  -- ---- Admins: Archiv mit Art und Bestätigung ----
  j := pg_temp.als(4, 'select public.archive(50)::text')::json;
  perform pg_temp.gleich('Admin-Archiv: Gamedays mit Bestätigung, andere Events ohne', (select string_agg((x ->> 'title') || ':' || coalesce(x ->> 'kind', '-') || ':' || coalesce(x ->> 'checked', '-'), ', ' order by x ->> 'starts_at' desc) from json_array_elements(j -> 'items') x where x ->> 'type' = 'e'),
    'Grillabend:event:-, GD Black:gameday:true, GD Refx:gameday:false, GD Verein:gameday:true, GD Abgesagt:gameday:false');
  perform pg_temp.gleich('Admin bestätigt auch', pg_temp.als(4, format('select public.save_archive(''e'', %s, array[%s]::uuid[])', g3, pg_temp.p(3))), 'ok');
  perform pg_temp.gleich('Admin: auch andere Events, ohne Bestätigung für die Präsenz', pg_temp.als(4, format('select public.save_archive(''e'', %s, array[%s]::uuid[])', ev, pg_temp.p(2))), 'ok');
  -- ---- löschen ----
  perform pg_temp.sag('Verein: Coach löscht nicht, das macht ein Admin', 1, format('public.remove_past(''e'', %s)', g2), 'kein_admin');
  perform pg_temp.sag('anderes Team: Coach löscht nicht', 3, format('public.remove_past(''e'', %s)', g1), 'event_weg');
  perform pg_temp.sag('Mitglied löscht nicht', 2, format('public.remove_past(''e'', %s)', g1), 'kein_admin');
  perform pg_temp.sag('Coach löscht den Gameday seines Teams', 1, format('public.remove_past(''e'', %s)', g1), 'ok');
  perform pg_temp.gleich('weg, samt Anmeldungen', (select count(*)::text from public.events where id = g1) || (select count(*)::text from public.event_votes where event_id = g1), '00');
  perform pg_temp.gleich('Admin löscht den Vereins-Gameday', pg_temp.als(4, format('select public.remove_past(''e'', %s)', g2)), 'ok');
  delete from public.events where kind <> 'ref';
  update public.profiles set blocked_at = null, teams = '{black}', team = 'black', role = 'mitglied', roles = '{}' where number in (3, 8, 9);
  update public.profiles set blocked_at = null where number = 5;
end $x$;
-- Schritt 21: Gamedays stehen ab der Startzeit im Archiv. 1 Coach Black, 2 Mitglied Black, 4 Globaladmin
do $x$
declare g1 bigint; g2 bigint; g3 bigint; j json; s json;
begin
  delete from public.events where kind <> 'ref';
  update public.profiles set role = 'coach', roles = '{coach}', teams = '{black}', team = 'black', name = 'Coach', blocked_at = null where number = 1;
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', name = 'Mitglied', blocked_at = null, created_at = now() - interval '1 year' where number = 2;
  perform pg_temp.gleich('Stand 21 und später', ((pg_temp.als(2, 'select public.overview()::text')::json -> 'me' ->> 'db')::int >= 21)::text, 'true');
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', '{black}', 'GD läuft', 'Bern', now() - interval '1 hour') returning id into g1;
  insert into public.events (kind, teams, title, place, starts_at) values ('gameday', '{black}', 'GD später', 'Bern', now() + interval '1 hour') returning id into g2;
  insert into public.events (kind, teams, title, place, starts_at) values ('event', '{black}', 'Grill heute', 'Bern', now() - interval '1 minute') returning id into g3;
  insert into public.event_votes (event_id, user_id, coming) values (g1, pg_temp.u(2)::uuid, true);
  perform pg_temp.sag('intern: ab wann im Archiv', 2, '(select private.im_archiv(e) from public.events e limit 1)::text', 'verboten');
  j := pg_temp.als(1, 'select public.archive_team(''black'', 50)::text')::json;
  perform pg_temp.gleich('Archiv des Teams: der laufende Gameday, der spätere noch nicht', (select string_agg(x ->> 'title', ',' order by x ->> 'title') from json_array_elements(j -> 'items') x where x ->> 'type' = 'e'), 'GD läuft');
  j := pg_temp.als(4, 'select public.archive(50)::text')::json;
  perform pg_temp.gleich('Admin-Archiv: auch hier, andere Events erst am Tag danach', (select string_agg(x ->> 'title', ',' order by x ->> 'title') from json_array_elements(j -> 'items') x where x ->> 'type' = 'e'), 'GD läuft');
  perform pg_temp.gleich('wer da ist: schon jetzt', (select string_agg((x ->> 'name') || ':' || (x ->> 'there'), ',') from json_array_elements(pg_temp.als(1, format('select public.archive_people(''e'', %s)::text', g1))::json) x where x ->> 'name' = 'Mitglied'), 'Mitglied:true');
  perform pg_temp.gleich('später: noch niemand', pg_temp.als(1, format('select public.archive_people(''e'', %s)::text', g2)), '[]');
  perform pg_temp.sag('später: noch nicht bestätigen', 1, format('public.save_archive(''e'', %s, array[%s]::uuid[])', g2, pg_temp.p(2)), 'event_weg');
  perform pg_temp.sag('laufend: vor Ort bestätigen', 1, format('public.save_archive(''e'', %s, array[%s]::uuid[])', g1, pg_temp.p(2)), 'ok');
  s := pg_temp.als(1, 'select public.team_stats(''black'', current_date - 30)::text')::json;
  perform pg_temp.gleich('zählt sofort in der Präsenz', (s ->> 'game_checked') || ' ' || (select (x ->> 'games') || '/' || (x ->> 'games_total') from json_array_elements(s -> 'people') x where x ->> 'name' = 'Mitglied'), '1 1/1');
  perform pg_temp.sag('später: nicht aus dem Archiv löschen', 1, format('public.remove_past(''e'', %s)', g2), 'event_weg');
  perform pg_temp.sag('anderes Event von heute: noch nicht im Archiv', 4, format('public.remove_past(''e'', %s)', g3), 'event_weg');
  perform pg_temp.sag('laufend: löschen geht', 1, format('public.remove_past(''e'', %s)', g1), 'ok');
  delete from public.events where kind <> 'ref';
end $x$;
-- Schritt 22: das Kalender-Abo direkt aus der Datenbank. 0 ohne Anmeldung (so ruft der Kalender), 2 Mitglied Black
do $x$
declare tok text; r text;
begin
  update public.profiles set role = 'mitglied', roles = '{}', teams = '{black}', team = 'black', blocked_at = null where number = 2;
  perform pg_temp.gleich('Stand 34', (pg_temp.als(2, 'select public.overview()::text')::json -> 'me' ->> 'db'), '34');
  tok := pg_temp.als(2, 'select public.abo_link(false)');
  perform pg_temp.gleich('Kalender ohne Anmeldung, mit gültigem Link: die Datei', pg_temp.als(0, format('select left(convert_from(public.kalender(%L), ''UTF8''), 17)', tok)), E'BEGIN:VCALENDAR\r\n');
  perform pg_temp.gleich('der öffentliche Schlüssel im Link stört nicht', pg_temp.als(0, format('select left(convert_from(public.kalender(apikey => ''sb_publishable_x'', t => %L), ''UTF8''), 15)', tok)), 'BEGIN:VCALENDAR');
  perform pg_temp.gleich('auch angemeldet', pg_temp.als(2, format('select left(convert_from(public.kalender(%L), ''UTF8''), 15)', tok)), 'BEGIN:VCALENDAR');
  foreach r in array array[repeat('0', 64), upper(tok), tok || 'a', '', 'x'' or ''1''=''1'] loop
    begin perform pg_temp.als(0, format('select public.kalender(%L)::text', r)); r := 'kam durch'; exception when sqlstate 'PT404' then r := 'PT404'; end;
    perform pg_temp.gleich('falscher Link: 404', r, 'PT404');
  end loop;
  begin perform pg_temp.als(0, 'select public.kalender(null)::text'); r := 'kam durch'; exception when sqlstate 'PT404' then r := 'PT404'; end;
  perform pg_temp.gleich('ohne Link: 404', r, 'PT404');
  update public.profiles set blocked_at = now() where number = 2;
  begin perform pg_temp.als(0, format('select public.kalender(%L)::text', tok)); r := 'kam durch'; exception when sqlstate 'PT404' then r := 'PT404'; end;
  perform pg_temp.gleich('gesperrt: 404', r, 'PT404');
  update public.profiles set blocked_at = null where number = 2;
  perform pg_temp.gleich('neuer Link: der alte geht nicht mehr', pg_temp.als(2, 'select (public.abo_link(true) <> ' || quote_literal(tok) || ')::text'), 'true');
  begin perform pg_temp.als(0, format('select public.kalender(%L)::text', tok)); r := 'kam durch'; exception when sqlstate 'PT404' then r := 'PT404'; end;
  perform pg_temp.gleich('alter Link: 404', r, 'PT404');
  perform pg_temp.sag('intern: Kalender-Datei aus Daten', 0, 'private.abo_ics(''{}''::json)', 'verboten');
  perform pg_temp.sag('intern: Kalender-Datei, angemeldet', 2, 'private.abo_ics(''{}''::json)', 'verboten');
  perform pg_temp.sag('intern: Text schützen', 0, 'private.ics_txt(''x'')', 'verboten');
  perform pg_temp.sag('intern: Zeilen umbrechen', 2, 'private.ics_fold(''x'')', 'verboten');
  perform pg_temp.sag('intern: Termine zu einem Link', 0, 'private.abo_feed(''x'')::text', 'verboten');
  perform pg_temp.sag('intern: Termine zu einem Link, angemeldet', 2, 'private.abo_feed(''x'')::text', 'verboten');
end $x$;
-- Schritt 23: Freigabe für neue Mitglieder, Gesperrte, Bremse, Kleinigkeiten. 1 Coach Black, 2 Mitglied, 4 Globaladmin, 5 Admin, 6 und 7 neu, 8 gesperrt. Wer was darf, prüft test/rechte.py in jeder Rolle.
create or replace function pg_temp.code_alt(wer int, amr text, q text) returns text language plpgsql as $$ declare r text; begin
  perform set_config('request.jwt.claim.sub', pg_temp.u(wer), true); perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(wer), 'role', 'authenticated', 'aal', 'aal2', 'amr', amr::json)::text, true);
  set local role authenticated; execute 'select ' || q into r; reset role; return r; end $$;
do $x$
declare r text; j json; t0 bigint := extract(epoch from now())::bigint; form text;
begin
  delete from private.antraege; delete from private.tries; delete from private.push_queue; delete from private.push_subs; delete from auth.users where id::text in (pg_temp.u(6), pg_temp.u(7)) or email like '%neu23%';
  insert into auth.users (id, email) values (pg_temp.u(6)::uuid, 'Sechs@neu23'), (pg_temp.u(7)::uuid, 'sieben@neu23');
  insert into auth.users (id, email) values (pg_temp.u(8)::uuid, 'acht@neu23b') on conflict (id) do nothing; insert into public.profiles (id, name, number, team, teams) values (pg_temp.u(8)::uuid, 'Zu Gesperrt', 8, 'black', '{black}') on conflict (id) do nothing;
  update public.profiles set name = 'Zu Gesperrt', blocked_at = now(), teams = '{black}', team = 'black' where id::text = pg_temp.u(8);
  update public.profiles set role = 'globaladmin', roles = '{admin}', blocked_at = null where id::text = pg_temp.u(4); update public.profiles set role = 'admin', roles = '{admin}', blocked_at = null where id::text = pg_temp.u(5);
  update public.profiles set role = 'coach', roles = '{coach}', blocked_at = null, teams = '{black}', team = 'black' where id::text = pg_temp.u(1);
  insert into private.push_subs (user_id, endpoint, p256dh, auth) select pg_temp.u(i)::uuid, 'https://fcm.googleapis.com/fcm/send/f' || i, 'B' || repeat('A', 86), repeat('a', 22) from unnest(array[1, 2, 4]) i;
  perform pg_temp.sag('Passwort setzen', 4, 'public.set_club_code(''Freigabe-Test-23'')', 'ok');
  -- Beitreten: Angaben prüfen, dann warten
  perform pg_temp.sag('Name zu kurz', 6, 'public.join_club(''Freigabe-Test-23'', '' S '', 6, ''black'')', 'name'), pg_temp.sag('Nummer', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 100, ''black'')', 'number'), pg_temp.sag('Team', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''gold'')', 'team_weg');
  perform pg_temp.gleich('noch kein Antrag', (select count(*)::text from private.antraege), '0');
  perform pg_temp.sag('vorher kein Antrag in der Übersicht', 6, 'public.overview()->>''antrag''', null), pg_temp.sag('wartet', 6, 'public.join_club('' Freigabe-Test-23 '', ''  zu   gesperrt '', null, ''black'')', 'wartet'), pg_temp.sag('nochmals: wartet weiter', 6, 'public.join_club(''falsch'', ''Anders'', 9, ''white'')', 'wartet');
  perform pg_temp.sag('eigene Angaben', 6, '(public.overview()->''antrag''->>''name'') || coalesce(public.overview()->''antrag''->>''number'', ''-'') || (public.overview()->''antrag''->>''team'')', 'zu gesperrt-black');
  perform pg_temp.sag('Mitglieder sehen keinen Antrag', 2, 'coalesce(public.overview()->>''antrag'', ''-'') || coalesce(public.overview()->''me''->>''antraege'', ''-'')', '--');
  -- Push: nur Admins mit eingeschalteten Nachrichten. Jede neue Person löst eine aus, ohne Pause dazwischen (Schritt 24).
  perform pg_temp.gleich('Push nur an den Globaladmin', (select string_agg(right(user_id::text, 1) || ':' || title, ',') from private.push_queue), '4:Neue Anmeldung');
  perform pg_temp.gleich('eine wartet, einen Tag gültig', pg_temp.anm(), '4:Jemand möchte dem Verein beitreten. Schau in der App unter Admin nach.:86400'), pg_temp.gleich('nur einmal', pg_temp.anm(), null);
  perform pg_temp.sag('nochmals beitreten ist keine neue Person', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'wartet'), pg_temp.gleich('darum keine Push', pg_temp.anm(), null);
  perform pg_temp.sag('zweite Anmeldung gleich danach', 7, 'public.join_club(''Freigabe-Test-23'', ''Mitglied'', 7, ''black'')', 'wartet'), pg_temp.gleich('auch die löst eine aus', pg_temp.anm(), '4:2 Personen warten auf deine Freigabe. Schau in der App unter Admin nach.:86400');
  -- mehrere in derselben Minute: eine Nachricht mit der richtigen Zahl
  delete from auth.users where id::text = pg_temp.u(9); insert into auth.users (id, email) values (pg_temp.u(9)::uuid, 'neun@neu23'); delete from private.antraege where user_id::text = pg_temp.u(7); delete from private.push_queue;
  perform pg_temp.sag('gleiche Minute, erste', 7, 'public.join_club(''Freigabe-Test-23'', ''Mitglied'', 7, ''black'')', 'wartet'), pg_temp.sag('gleiche Minute, zweite', 9, 'public.join_club(''Freigabe-Test-23'', ''Neun'', 9, ''black'')', 'wartet');
  perform pg_temp.gleich('zusammen in einer', (select count(*)::text from private.push_queue), '1'), pg_temp.gleich('mit allen, die warten', pg_temp.anm(), '4:3 Personen warten auf deine Freigabe. Schau in der App unter Admin nach.:86400');
  -- 23 Stunden alt geht noch hinaus, 25 Stunden alt nicht mehr. Eine alte hält neue nicht auf.
  update private.push_queue set sent_at = null, created_at = now() - interval '23 hours'; perform pg_temp.gleich('fällig', private.push_due()::text, 'true'), pg_temp.gleich('23 Stunden', left(pg_temp.anm(), 4), '4:3 ');
  update private.push_queue set sent_at = null, created_at = now() - interval '25 hours'; delete from private.antraege where user_id::text = pg_temp.u(9);
  perform pg_temp.sag('neue Person neben einer alten Nachricht', 9, 'public.join_club(''Freigabe-Test-23'', ''Neun'', 9, ''black'')', 'wartet'), pg_temp.gleich('genau eine', pg_temp.anm(), '4:3 Personen warten auf deine Freigabe. Schau in der App unter Admin nach.:86400');
  -- gesperrte Admins bekommen nichts, andere Nachrichten gelten weiter eine Stunde
  delete from private.antraege where user_id::text = pg_temp.u(9); update public.profiles set blocked_at = now() where id::text = pg_temp.u(4); delete from private.push_queue;
  perform pg_temp.sag('Admin gesperrt', 9, 'public.join_club(''Freigabe-Test-23'', ''Neun'', 9, ''black'')', 'wartet'); perform pg_temp.gleich('keine Push', (select count(*)::text from private.push_queue), '0');
  update public.profiles set blocked_at = null where id::text = pg_temp.u(4); delete from auth.users where id::text = pg_temp.u(9);
  insert into private.push_queue (user_id, title, body, created_at) values (pg_temp.u(2)::uuid, 'Ref-Einsatz', 'neu', now()), (pg_temp.u(2)::uuid, 'Ref-Einsatz', 'alt', now() - interval '61 minutes');
  perform pg_temp.gleich('andere Nachrichten wie bisher', (select string_agg((m ->> 'body') || ':' || (m ->> 'ttl'), ',') from json_array_elements(pg_temp.claim() -> 'messages') m where m ->> 'title' = 'Ref-Einsatz'), 'neu:3600'); delete from private.push_queue;
  -- Admins: Liste mit Warnung, freigeben, ablehnen
  update public.profiles set name = 'Mitglied' where id::text = pg_temp.u(2); j := pg_temp.als(5, 'select public.join_requests()::text')::json;
  perform pg_temp.gleich('Liste mit E-Mail und Warnung', (select string_agg((x ->> 'name') || ':' || (x ->> 'email') || ':' || (x ->> 'wie') || ':' || (x ->> 'team'), ',' order by x ->> 'email') from json_array_elements(j) x), 'zu gesperrt:Sechs@neu23:gesperrt:black,Mitglied:sieben@neu23:mitglied:black');
  perform pg_temp.sag('Zahl für die Startseite', 5, 'public.overview()->''me''->>''antraege''', '2'), pg_temp.gleich('ohne Code keine Zahl', pg_temp.ohne_code(5, 'coalesce(public.overview()->''me''->>''antraege'', ''-'')'), '-');
  update private.antraege set team = 'weg' where user_id::text = pg_temp.u(7);
  perform pg_temp.sag('freigeben, das Team gibt es nicht mehr', 5, 'public.join_accept(' || pg_temp.p(7) || ')', 'ok'); perform pg_temp.gleich('dann ohne Team', (select name || number || coalesce(team, '-') || teams::text || role || roles::text from public.profiles where id::text = pg_temp.u(7)), 'Mitglied7-{}mitglied{}'), pg_temp.sag('und in der App', 7, 'public.overview()->''me''->>''fresh''', 'true');
  perform pg_temp.sag('schon erledigt', 4, 'public.join_accept(' || pg_temp.p(7) || ')', 'antrag_weg'), pg_temp.sag('ablehnen geht dann auch nicht mehr', 4, 'public.join_reject(' || pg_temp.p(7) || ')', 'antrag_weg'); perform pg_temp.gleich('das Mitglied bleibt', (select count(*)::text from auth.users where id::text = pg_temp.u(7)), '1');
  perform pg_temp.sag('ablehnen', 5, 'public.join_reject(' || pg_temp.p(6) || ')', 'ok'); perform pg_temp.gleich('Konto und Angaben weg', (select (select count(*) from auth.users where id::text = pg_temp.u(6)) + (select count(*) from private.antraege))::text, '0');
  -- Alle erledigt, bevor die Nachricht hinausging: dann geht nichts hinaus, auch später nicht
  insert into private.push_queue (user_id, title, body) values (pg_temp.u(4)::uuid, 'Neue Anmeldung', 'x'); perform pg_temp.gleich('niemand wartet mehr', pg_temp.anm(), null); perform pg_temp.gleich('und erledigt', (select count(*)::text from private.push_queue where sent_at is null), '0'); delete from private.push_queue;
  perform pg_temp.sag('die App merkt es', 6, 'public.overview()->''antrag''->>''weg''', 'true'), pg_temp.sag('mit dem alten Ausweis beitreten', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'konto_weg');
  -- zu viele Wartende
  insert into auth.users (id, email) select gen_random_uuid(), i || '@neu23' from generate_series(1, 200) i; insert into private.antraege (user_id, name, team) select id, 'Viele', 'black' from auth.users where email ~ '^[0-9]+@neu23$';
  insert into auth.users (id, email) values (pg_temp.u(6)::uuid, 'sechs@neu23'); perform pg_temp.sag('200 warten schon', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'voll'); delete from auth.users where email ~ '^[0-9]+@neu23$';
  -- Selbst zurückziehen
  perform pg_temp.sag('beitreten', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'wartet'), pg_temp.sag('zurückziehen', 6, 'public.delete_me()', 'ok'); perform pg_temp.gleich('alles weg', (select (select count(*) from auth.users where id::text = pg_temp.u(6)) + (select count(*) from private.antraege))::text, '0');
  -- Bremse: pro Konto und E-Mail 5 in der Stunde, auch nach dem Löschen. Alle zusammen 200.
  delete from private.tries; insert into auth.users (id, email) values (pg_temp.u(6)::uuid, 'sechs@neu23');
  for i in 1..5 loop perform pg_temp.sag('falsch ' || i, 6, 'public.join_club(''falsch'', ''Sechs'', 6, ''black'')', 'falsch'); end loop;
  perform pg_temp.sag('jetzt ist Pause, auch mit dem richtigen', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'zu_viele'), pg_temp.sag('Konto löschen', 6, 'public.delete_me()', 'ok'); perform pg_temp.gleich('bleibt gezählt', (select count(*)::text from private.tries), '5');
  insert into auth.users (id, email) values (pg_temp.u(6)::uuid, 'SECHS+2@neu23'); update private.tries set user_id = gen_random_uuid(); perform pg_temp.sag('neues Konto, gleiche E-Mail', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'zu_viele');
  update private.tries set at = now() - interval '61 minutes'; perform pg_temp.sag('nach einer Stunde wieder', 6, 'public.join_club(''falsch'', ''Sechs'', 6, ''black'')', 'falsch');
  delete from private.tries; insert into private.tries (user_id) select gen_random_uuid() from generate_series(1, 199); perform pg_temp.sag('199 andere stören nicht', 6, 'public.join_club(''falsch'', ''Sechs'', 6, ''black'')', 'falsch'), pg_temp.sag('ab 200 Pause für alle', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'zu_viele');
  update private.tries set at = now() - interval '25 hours'; perform pg_temp.sag('beitreten räumt auf', 6, 'public.join_club(''Freigabe-Test-23'', ''Sechs'', 6, ''black'')', 'wartet'); perform pg_temp.gleich('nach einem Tag weg', (select count(*)::text from private.tries), '0');
  perform pg_temp.gleich('für den SQL Editor: ohne Admin freigeben', (select string_agg(private.aufnehmen(user_id), ',') from private.antraege), 'ok');
  -- Gesperrte: Konto löschen geht nicht, am Profil ändert sich nichts
  perform pg_temp.sag('gesperrt: Konto löschen', 8, 'public.delete_me()', 'gesperrt'), pg_temp.sag('gesperrt: beitreten', 8, 'public.join_club(''Freigabe-Test-23'', ''Neu'', 8, ''black'')', 'ok'); perform pg_temp.gleich('bleibt gesperrt', (select (blocked_at is not null)::text from public.profiles where id::text = pg_temp.u(8)), 'true');
  -- Code der Authenticator-App: 12 Stunden. Eine unbekannte Angabe sperrt niemanden aus.
  form := '[{"method":"totp","timestamp":%s},{"method":"password","timestamp":1}]';
  perform pg_temp.gleich('Code vor 11 Stunden', pg_temp.code_alt(4, format(form, t0 - 39600), '(public.block_list() is not null)::text || (public.overview()->''me''->>''aal'') || (public.people() is not null)::text || (public.overview()->>''manages'' is not null)::text'), 'trueaal2truetrue');
  perform pg_temp.gleich('Code vor 13 Stunden', pg_temp.code_alt(4, format(form, t0 - 46800), '(public.block_list() is not null)::text || (public.overview()->''me''->>''aal'') || (public.people() is not null)::text || (public.overview()->>''manages'' is not null)::text'), 'falseaal1falsefalse');
  foreach r in array array['[]', '["totp","pwd"]', '"x"', '[{"method":"totp"}]', '[{"method":"totp","timestamp":"abc"}]', '[{"method":"password","timestamp":1}]', 'null'] loop perform pg_temp.gleich('Angabe ' || r, pg_temp.code_alt(4, r, '(public.block_list() is not null)::text'), 'true'); end loop;
  perform pg_temp.gleich('neuer Code neben einem alten', pg_temp.code_alt(4, format('[{"method":"totp","timestamp":%s},{"method":"totp","timestamp":%s}]', t0 - 90000, t0 - 60), '(public.block_list() is not null)::text'), 'true');
  -- Videos: zusammen höchstens 900 MB
  delete from storage.objects where bucket_id = 'ordner'; insert into storage.objects (bucket_id, name, metadata) select 'ordner', 'v' || i || '.mp4', '{"size": 52428800}' from generate_series(1, 17) i;
  perform pg_temp.gleich('850 MB: geht noch', pg_temp.als(1, 'insert into storage.objects (bucket_id, name, metadata) values (''ordner'', ''x1.mp4'', ''{"size": 52428800}'') returning name'), 'x1.mp4');
  begin r := pg_temp.als(1, 'insert into storage.objects (bucket_id, name, metadata) values (''ordner'', ''x2.mp4'', ''{"size": 1}'') returning name'); exception when others then r := sqlstate; end; perform pg_temp.gleich('900 MB: voll', r, 'verboten');
  delete from storage.objects where name = 'v1.mp4'; perform pg_temp.gleich('mit Platz wieder', pg_temp.als(1, 'insert into storage.objects (bucket_id, name) values (''ordner'', ''x3.mp4'') returning name'), 'x3.mp4'); delete from storage.objects where bucket_id = 'ordner';
  -- Kalender: jedes Zeilenzeichen wird geschützt
  perform pg_temp.gleich('Zeilenzeichen', private.ics_txt(E'a\rb\r\nc\nd\\,;'), 'a\nb\nc\nd\\\,\;');
  delete from auth.users where email like '%neu23%'; delete from private.push_subs; delete from private.push_queue; delete from private.tries;
end $x$;
-- ---- Schritt 25: Resultate und Stats für Gamedays, eigene Seite ----
create or replace function pg_temp.spiele(wer int, ev bigint, team text, liste text, weg text default '{}') returns text language sql as $$ select pg_temp.als(wer, format('select public.save_games(%s, %L, %L::jsonb, %L::uuid[])', coalesce(ev::text, 'null'), team, liste, weg)) $$;
create or replace function pg_temp.g(n int) returns text language sql as $$ select '10000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0') $$;
create or replace function pg_temp.sj(n int, vs text, us text, them text) returns text language sql as $$ select format('{"id":"%s","vs":%s,"us":%s,"them":%s}', pg_temp.g(n), to_json(vs), us, them) $$;
create or replace function pg_temp.stat(wer int, n int, liste text, w text default 'null', s text default 'null') returns text language sql as $$ select pg_temp.als(wer, format('select public.save_game_stats(%L, %L::jsonb, %s, %s)', pg_temp.g(n), liste, w, s)) $$;
create or replace function pg_temp.ich(wer int, was text) returns text language sql as $$ select pg_temp.als(wer, 'select (public.my_season())::jsonb #>> ' || quote_literal('{' || was || '}')) $$;
create or replace function pg_temp.eg(wer int, ev bigint, was text) returns text language sql as $$ select pg_temp.als(wer, format('select (public.event_games(%s))::jsonb #>> %L', ev, '{' || was || '}')) $$;
do $x$
declare e1 bigint; e2 bigint; e3 bigint; e4 bigint; e5 bigint; e6 bigint; e7 bigint; e8 bigint; j int := extract(year from now() at time zone 'Europe/Zurich'); r text; wen int; rf bigint;
  l text; -- eine Liste mit einer Person
begin
  delete from public.events; delete from private.ref_einsaetze; delete from auth.users;
  insert into public.teams (key, name, look) values ('black', 'Team Black', 'black'), ('white', 'Team White', 'white') on conflict (key) do nothing;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt25' from generate_series(1, 9) i on conflict (id) do nothing;
  insert into public.profiles (id, name, first_name, number, team, teams, role) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.nr, v.teams[1], v.teams, v.rolle from (values
    (1, 'Ben Coach', 1, array['black'], 'coach'), (2, 'Lea Muster', 12, array['black'], 'mitglied'), (3, 'Nico Beispiel', 7, array['black'], 'mitglied'), (4, 'Dave Test', 29, array['black'], 'globaladmin'),
    (5, 'Wanda Coach', 5, array['white'], 'coach'), (6, 'Ole Probe', 7, array['white'], 'mitglied'), (7, 'Mia Weiss', 3, array['black', 'white'], 'mitglied'), (8, 'Gesperrt Probe', 8, array['black'], 'coach')) v(n, name, nr, teams, rolle)
    on conflict (id) do update set name = excluded.name, number = excluded.number, team = excluded.team, teams = excluded.teams, role = excluded.role, blocked_at = null, roles = '{}';
  update public.profiles set blocked_at = now() where id::text = pg_temp.u(8); delete from auth.users where id::text = pg_temp.u(9);
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'black', '{black}', 'E1', 'Bern', now() - interval '1 minute') returning id into e1;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'black', '{black,white}', 'E2', 'Bern', now() - interval '2 minutes') returning id into e2;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', null, null, 'E3', 'Bern', now() - interval '3 minutes') returning id into e3;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'black', '{black}', 'E4', 'Bern', make_timestamptz(j - 1, 6, 1, 12, 0, 0, 'Europe/Zurich'), now()) returning id into e4;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'black', '{black}', 'E5', 'Bern', now() + interval '1 hour') returning id into e5;
  insert into public.events (kind, team, teams, title, place, starts_at, cancelled) values ('gameday', 'black', '{black}', 'E6', 'Bern', now() - interval '1 hour', true) returning id into e6;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('event', 'black', '{black}', 'E7', 'Bern', now() - interval '3 days') returning id into e7;

  -- Wer sieht die Seite zum Eintragen, und für welche Teams?
  perform pg_temp.gleich('Coach, eigenes Team', pg_temp.eg(1, e1, 'teams'), '["black"]'), pg_temp.gleich('Coach, Gameday von zwei Teams: nur das eigene', pg_temp.eg(1, e2, 'teams'), '["black"]'), pg_temp.gleich('Admin: beide', pg_temp.eg(4, e2, 'teams'), '["black", "white"]');
  perform pg_temp.gleich('Coach, ganzer Verein: nur das eigene', pg_temp.eg(5, e3, 'teams'), '["white"]');
  foreach wen in array array[2, 5, 7, 8] loop perform pg_temp.gleich('darf nicht: ' || wen, pg_temp.eg(wen, e1, 'teams'), null); end loop;
  perform pg_temp.gleich('ohne Anmeldung', pg_temp.eg(0, e1, 'teams'), 'verboten'), pg_temp.gleich('Admin ohne Code', pg_temp.ohne_code(4, format('public.event_games(%s)::text', e1)), null);
  perform pg_temp.gleich('vor dem Start', pg_temp.eg(1, e5, 'teams'), null), pg_temp.gleich('abgesagt', pg_temp.eg(4, e6, 'teams'), null), pg_temp.gleich('kein Gameday', pg_temp.eg(4, e7, 'teams'), null), pg_temp.gleich('gibt es nicht', pg_temp.eg(4, 0, 'teams'), null);
  -- Leute zur Auswahl: Coaches nur ihr Team, ohne Gesperrte
  perform pg_temp.gleich('Leute für den Coach', (select string_agg(x ->> 'number', ',' order by x ->> 'name') from jsonb_array_elements(pg_temp.eg(1, e3, 'people')::jsonb) x), '1,29,12,3,7');
  perform pg_temp.gleich('Leute für den Admin', (select string_agg(x ->> 'number', ',' order by x ->> 'name') from jsonb_array_elements(pg_temp.eg(4, e3, 'people')::jsonb) x), '1,29,12,3,7,7,5');

  -- Resultate speichern: wer darf, und was stimmt nicht?
  perform pg_temp.gleich('Mitglied', pg_temp.spiele(2, e1, 'black', '[' || pg_temp.sj(1, 'Lions', '20', '12') || ']'), 'kein_coach'), pg_temp.gleich('Gesperrt', pg_temp.spiele(8, e1, 'black', '[]'), 'kein_coach');
  perform pg_temp.gleich('Coach anderes Team', pg_temp.spiele(5, e1, 'black', '[' || pg_temp.sj(1, 'Lions', '20', '12') || ']'), 'event_weg'), pg_temp.gleich('fremdes Team am gemeinsamen Gameday', pg_temp.spiele(1, e2, 'white', '[' || pg_temp.sj(1, 'Lions', '20', '12') || ']'), 'event_weg');
  perform pg_temp.gleich('Team gehört nicht dazu', pg_temp.spiele(4, e1, 'white', '[]'), 'event_weg'), pg_temp.gleich('kein Team', pg_temp.spiele(4, e1, null, '[]'), 'event_weg'), pg_temp.gleich('vor dem Start speichern', pg_temp.spiele(1, e5, 'black', '[]'), 'event_weg'), pg_temp.gleich('abgesagt speichern', pg_temp.spiele(1, e6, 'black', '[]'), 'event_weg');
  perform pg_temp.gleich('Admin ohne Code speichert', pg_temp.ohne_code(4, format('public.save_games(%s, ''black'', ''[]'', null)', e1)), 'kein_coach');
  foreach r in array array['null', '{}', '"x"', '5'] loop perform pg_temp.gleich('Unsinn ' || r, pg_temp.spiele(1, e1, 'black', r), 'spiel_weg'); end loop;
  foreach r in array array['[5]', '[null]', '[{}]', '[{"id":"x","vs":"A"}]', '[{"id":"10000000-0000-4000-8000-00000000000Z","vs":"A"}]'] loop perform pg_temp.gleich('Unsinn ' || r, pg_temp.spiele(1, e1, 'black', r), 'spiel_weg'); end loop;
  perform pg_temp.gleich('ohne Gegner', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, '  ', '1', '2') || ']'), 'gegner'), pg_temp.gleich('Gegner 41 Zeichen', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, repeat('x', 41), '1', '2') || ']'), 'gegner');
  foreach r in array array['null', '-1', '200', '1.5', '"a"', '""', '1000', 'true', '[]'] loop
    perform pg_temp.gleich('Punkte wir ' || r, pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, 'Lions', r, '12') || ']'), 'punkte'), pg_temp.gleich('Punkte sie ' || r, pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, 'Lions', '12', r) || ']'), 'punkte'); end loop;
  perform pg_temp.gleich('ein Fehler, nichts gespeichert', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, 'Lions', '20', '12') || ',' || pg_temp.sj(2, '', '1', '2') || ']'), 'gegner'), pg_temp.gleich('zweimal dasselbe', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, 'Lions', '20', '12') || ',' || pg_temp.sj(1, 'Hawks', '1', '2') || ']'), 'spiel_weg');
  perform pg_temp.gleich('13 Spiele', pg_temp.spiele(1, e1, 'black', '[' || (select string_agg(pg_temp.sj(k, 'G', '1', '2'), ',') from generate_series(1, 13) k) || ']'), 'spiele_viele'); perform pg_temp.gleich('noch leer', (select count(*)::text from private.spiele), '0');
  -- speichern, nochmals schicken, ändern, löschen
  perform pg_temp.gleich('drei Spiele', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, ' Bern   Lions ', '20', '12') || ',' || pg_temp.sj(2, 'Seagulls', '14', '14') || ',' || pg_temp.sj(3, 'Hawks', 'null', 'null') || ']'), 'ok');
  perform pg_temp.gleich('Leerzeichen aufgeräumt', (select gegner from private.spiele where id::text = pg_temp.g(1)), 'Bern Lions');
  perform pg_temp.gleich('nochmals dasselbe: kein zweites Spiel', pg_temp.spiele(1, e1, 'black', '[' || pg_temp.sj(1, 'Bern Lions', '20', '12') || ',' || pg_temp.sj(2, 'Seagulls', '14', '14') || ',' || pg_temp.sj(3, 'Hawks', 'null', 'null') || ']'), 'ok');
  perform pg_temp.gleich('gespeichert', (select string_agg(gegner || ' ' || coalesce(wir::text, '-') || ':' || coalesce(sie::text, '-'), ', ' order by nr) from private.spiele), 'Bern Lions 20:12, Seagulls 14:14, Hawks -:-');
  perform pg_temp.gleich('Text statt Zahl geht auch', pg_temp.spiele(4, e1, 'black', '[' || pg_temp.sj(1, 'Bern Lions', '20', '12') || ',' || pg_temp.sj(3, 'Hawks', '"6"', '"13"') || ']'), 'ok'); perform pg_temp.gleich('nur dieses geändert, vom Admin', (select string_agg(gegner || coalesce(wir::text, '-') || right(edited_by::text, 1), ', ' order by nr) from private.spiele), 'Bern Lions201, Seagulls141, Hawks64');
  perform pg_temp.gleich('Bilanz', private.bilanz(e1, 'black')::text, '{1,1,1,0}'), pg_temp.gleich('Bilanz leer', private.bilanz(e2, null)::text, null);
  perform pg_temp.gleich('zweiter Coach kennt nur sein neues Spiel', pg_temp.spiele(4, e1, 'black', '[' || pg_temp.sj(4, 'Bears', '7', '6') || ']', '{' || pg_temp.g(2) || '}'), 'ok'); perform pg_temp.gleich('die anderen bleiben', (select string_agg(gegner, ', ' order by nr) from private.spiele), 'Bern Lions, Hawks, Bears');
  perform pg_temp.gleich('Spiel eines anderen Gamedays', pg_temp.spiele(1, e2, 'black', '[' || pg_temp.sj(1, 'Geklaut', '1', '0') || ']'), 'spiel_weg'), pg_temp.gleich('löschen über einen anderen Gameday', pg_temp.spiele(1, e2, 'black', '[]', '{' || pg_temp.g(1) || '}'), 'ok'); perform pg_temp.gleich('geht nicht', (select count(*)::text from private.spiele where event_id = e1), '3');
  perform pg_temp.gleich('zusammen mehr als 12', pg_temp.spiele(1, e1, 'black', '[' || (select string_agg(pg_temp.sj(k, 'G', '1', '2'), ',') from generate_series(20, 29) k) || ']'), 'spiele_viele'); perform pg_temp.gleich('mit Löschen zusammen genau 12', pg_temp.spiele(1, e1, 'black', '[' || (select string_agg(pg_temp.sj(k, 'G', '1', '2'), ',') from generate_series(20, 29) k) || ']', '{' || pg_temp.g(4) || '}'), 'ok');
  delete from private.spiele where gegner = 'G';

  -- Stats: wer darf, und was stimmt nicht?
  l := format('[{"id":"%s","td":2,"flag":4}]', pg_temp.u(2));
  perform pg_temp.gleich('Mitglied Stats', pg_temp.stat(2, 1, l), 'kein_coach'), pg_temp.gleich('anderer Coach Stats', pg_temp.stat(5, 1, l), 'spiel_weg'), pg_temp.gleich('gibt es nicht Stats', pg_temp.stat(1, 99, l), 'spiel_weg'), pg_temp.gleich('ohne Anmeldung Stats', pg_temp.stat(0, 1, l), 'verboten');
  foreach r in array array['null', '{}', '[5]', '[{}]', '[{"id":"x"}]', format('[{"id":"%s","td":-1}]', pg_temp.u(2)), format('[{"id":"%s","td":100}]', pg_temp.u(2)), format('[{"id":"%s","sack":"a"}]', pg_temp.u(2)), format('[{"id":"%s","int":1.5}]', pg_temp.u(2)), format('[{"id":"%1$s","td":1},{"id":"%1$s","td":1}]', pg_temp.u(2))] loop
    perform pg_temp.gleich('Stats Unsinn ' || r, pg_temp.stat(1, 1, r), 'stats_falsch'); end loop;
  perform pg_temp.gleich('halbes Resultat', pg_temp.stat(1, 1, l, '5'), 'stats_falsch'), pg_temp.gleich('Resultat zu gross', pg_temp.stat(1, 1, l, '200', '3'), 'stats_falsch'), pg_temp.gleich('Resultat negativ', pg_temp.stat(1, 1, l, '3', '-1'), 'stats_falsch');
  perform pg_temp.gleich('Person aus White', pg_temp.stat(1, 1, format('[{"id":"%s","td":1}]', pg_temp.u(6))), 'stats_person'), pg_temp.gleich('auch nicht vom Admin, wenn sie nicht da war', pg_temp.stat(4, 1, format('[{"id":"%s","td":1}]', pg_temp.u(6))), 'stats_person'), pg_temp.gleich('unbekannte Person', pg_temp.stat(1, 1, format('[{"id":"%s","td":1}]', pg_temp.g(1))), 'stats_person'), pg_temp.gleich('gesperrte Person', pg_temp.stat(1, 1, format('[{"id":"%s","td":1}]', pg_temp.u(8))), 'stats_person');
  perform pg_temp.gleich('noch keine Stats', (select count(*)::text from private.spiel_stats), '0');
  -- speichern. Wer Stats hat, gilt als dabei. Leere Zeilen fallen weg.
  insert into public.event_votes (event_id, user_id, coming) values (e1, pg_temp.u(2)::uuid, false), (e1, pg_temp.u(4)::uuid, true);
  perform pg_temp.gleich('Stats speichern', pg_temp.stat(1, 1, format('[{"id":"%s","td":2,"flag":4},{"id":"%s","td":"1","int":1,"xp2":1,"xp1":3,"sack":2,"saf":1},{"id":"%s"}]', pg_temp.u(2), pg_temp.u(3), pg_temp.u(7))), 'ok');
  perform pg_temp.gleich('gespeichert Stats', (select string_agg(format('%s:%s/%s/%s/%s/%s/%s/%s', right(user_id::text, 1), td, xp1, xp2, ints, flag, sack, saf), ' ' order by user_id) from private.spiel_stats), '2:2/0/0/0/4/0/0 3:1/3/1/1/0/2/1');
  perform pg_temp.gleich('dabei', (select string_agg(right(user_id::text, 1), ',' order by user_id) from public.event_votes where event_id = e1 and coming), '2,3,4'), pg_temp.gleich('nicht von selbst bestätigt', (select checked_at::text from public.events where id = e1), null);
  perform pg_temp.gleich('zurück zum Coach', pg_temp.eg(1, e1, 'games,0,stats,0')::jsonb::text, format('{"id": "%s", "td": 1, "int": 1, "saf": 1, "xp1": 3, "xp2": 1, "flag": 0, "sack": 2}', pg_temp.u(3)));
  perform pg_temp.gleich('neue Stats ersetzen alte, mit Resultat', pg_temp.stat(4, 1, l, '21', '13'), 'ok'); perform pg_temp.gleich('ersetzt', (select string_agg(right(user_id::text, 1), ',') from private.spiel_stats), '2'), pg_temp.gleich('Resultat übernommen', (select wir || ':' || sie from private.spiele where id::text = pg_temp.g(1)), '21:13');
  -- Wer das Team wechselt, behält seine Stats, auch wenn der Coach ihn nicht mehr sieht
  update public.profiles set team = 'white', teams = '{white}' where id::text = pg_temp.u(2); perform pg_temp.gleich('Coach sieht ihn nicht mehr', pg_temp.eg(1, e1, 'games,0,stats'), '[]');
  perform pg_temp.gleich('Coach speichert andere', pg_temp.stat(1, 1, format('[{"id":"%s","td":1}]', pg_temp.u(3))), 'ok'); perform pg_temp.gleich('beide da', (select string_agg(right(user_id::text, 1), ',' order by user_id) from private.spiel_stats), '2,3');
  update public.profiles set team = 'black', teams = '{black}' where id::text = pg_temp.u(2);

  -- Eigene Seite. Lea (2) hat Stats bei e1, darum zählt der Gameday, auch ohne Bestätigung. Mia (7) erst danach.
  insert into public.event_votes (event_id, user_id, coming) values (e1, pg_temp.u(7)::uuid, true) on conflict do nothing;
  perform pg_temp.gleich('Lea Jahr', pg_temp.ich(2, 'year'), j::text), pg_temp.gleich('Lea Record', pg_temp.ich(2, 'me,rec'), '[1, 1, 0]'), pg_temp.gleich('Lea Gamedays', pg_temp.ich(2, 'me,days') || '/' || pg_temp.ich(2, 'me,days_all'), '1/1'), pg_temp.gleich('Lea Stats', pg_temp.ich(2, 'me,stats')::jsonb::text, '{"td": 2, "int": 0, "saf": 0, "xp1": 0, "xp2": 0, "flag": 4, "sack": 0}');
  perform pg_temp.gleich('Mia noch nichts', pg_temp.ich(7, 'me,rec') || pg_temp.ich(7, 'me,days'), '[0, 0, 0]0'); update public.events set checked_at = now() where id = e1; perform pg_temp.gleich('Mia nach der Bestätigung', pg_temp.ich(7, 'me,rec') || pg_temp.ich(7, 'me,days') || pg_temp.ich(7, 'me,stats,td'), '[1, 1, 0]10');
  perform pg_temp.gleich('Coach selbst war nicht da', pg_temp.ich(1, 'me,rec'), '[0, 0, 0]'), pg_temp.gleich('gesperrt sieht nichts', pg_temp.ich(8, 'year'), null), pg_temp.gleich('ohne Anmeldung eigene Seite', pg_temp.ich(0, 'year'), 'verboten');
  perform pg_temp.gleich('eigene Spiele', pg_temp.ich(2, 'me,games,0')::jsonb::text, jsonb_build_object('s', j::text, 'us', 21, 'vs', 'Bern Lions', 'day', ((now() - interval '1 hour') at time zone 'Europe/Zurich')::date, 'team', 'black', 'them', 13)::text);
  perform pg_temp.gleich('eigene Spiele der Reihe nach', (select string_agg(x ->> 'vs', ',') from jsonb_array_elements(pg_temp.ich(2, 'me,games')::jsonb) x), 'Bern Lions,Hawks'), pg_temp.gleich('nirgends fremde Stats', (position(pg_temp.u(3) in pg_temp.als(2, 'select public.my_season()::text')) + position('Nico' in pg_temp.als(2, 'select public.my_season()::text')))::text, '0');
  -- Gameday von zwei Teams: es zählen nur die Spiele des eigenen Teams. Wer in beiden ist, bekommt alle. Wer aushilft, das Spiel mit Stats.
  perform pg_temp.gleich('Black', pg_temp.spiele(1, e2, 'black', '[' || pg_temp.sj(11, 'Bears', '0', '30') || ']'), 'ok'), pg_temp.gleich('White', pg_temp.spiele(5, e2, 'white', '[' || pg_temp.sj(12, 'Bulls', '12', '6') || ',' || pg_temp.sj(13, 'Eagles', '6', '6') || ']'), 'ok');
  insert into public.event_votes (event_id, user_id, coming) select e2, pg_temp.u(k)::uuid, true from unnest(array[2, 6, 7]) k; insert into public.event_votes (event_id, user_id, coming) values (e2, pg_temp.u(3)::uuid, false); update public.events set checked_at = now() where id = e2;
  perform pg_temp.gleich('wer nicht kam, zählt nicht', pg_temp.ich(3, 'me,days'), '1'), pg_temp.gleich('Leute aus White sieht der Coach von Black auch dann nicht, wenn sie dabei sind', (select string_agg(x ->> 'number', ',' order by x ->> 'name') from jsonb_array_elements(pg_temp.eg(1, e2, 'people')::jsonb) x), '1,29,12,3,7');
  perform pg_temp.gleich('Lea nur Black', pg_temp.ich(2, 'me,rec'), '[1, 2, 0]'), pg_temp.gleich('Ole nur White', pg_temp.ich(6, 'me,rec'), '[1, 0, 1]'), pg_temp.gleich('Mia beide', pg_temp.ich(7, 'me,rec'), '[2, 2, 1]');
  perform pg_temp.gleich('Ole hilft Black aus, vom Admin eingetragen', pg_temp.stat(4, 11, format('[{"id":"%s","sack":1}]', pg_temp.u(6))), 'ok'); perform pg_temp.gleich('zählt bei Ole', pg_temp.ich(6, 'me,rec'), '[1, 1, 1]');
  insert into public.event_votes (event_id, user_id, coming) values (e1, pg_temp.u(6)::uuid, true); perform pg_temp.gleich('Aushilfe an einem Gameday, der nur Black gehört: alle Spiele', pg_temp.ich(6, 'me,rec') || pg_temp.ich(6, 'me,days'), '[2, 2, 1]2'); delete from public.event_votes where event_id = e1 and user_id::text = pg_temp.u(6);
  perform pg_temp.gleich('Coach von White sieht die Spiele von Black nicht', (select string_agg(x ->> 'team', ',') from jsonb_array_elements(pg_temp.eg(5, e2, 'games')::jsonb) x), 'white,white');
  -- alle Teams: Record und letzte fünf, das neuste rechts
  perform pg_temp.gleich('Teams', (select string_agg((x ->> 'key') || (x ->> 'rec') || (x ->> 'form'), ' ') from jsonb_array_elements(pg_temp.ich(6, 'teams')::jsonb) x where x ->> 'key' in ('black', 'white')), 'black[1, 2, 0]NSN white[1, 0, 1]SU');
  perform pg_temp.gleich('letzte Spiele, neuster Gameday zuerst', (select string_agg(x ->> 'vs', ',') from jsonb_array_elements(pg_temp.ich(6, 'games')::jsonb) x), 'Bern Lions,Hawks,Bears,Bulls,Eagles');
  -- letzte Saison zählt nur bei «Alle Saisons», abgesagte gar nicht
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(41)::uuid, e4, 'black', 'Alt', 40, 0), (pg_temp.g(42)::uuid, e6, 'black', 'Abgesagt', 40, 0), (pg_temp.g(43)::uuid, e1, 'black', 'Offen', null, null); insert into public.event_votes (event_id, user_id, coming) values (e4, pg_temp.u(2)::uuid, true), (e6, pg_temp.u(2)::uuid, true), (e4, pg_temp.u(3)::uuid, false);
  insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(41)::uuid, pg_temp.u(2)::uuid, 9), (pg_temp.g(43)::uuid, pg_temp.u(2)::uuid, 1);
  perform pg_temp.gleich('ein offenes Spiel zählt nirgends', (select (x ->> 'rec') || (x ->> 'form') from jsonb_array_elements(pg_temp.ich(6, 'teams')::jsonb) x where x ->> 'key' = 'black'), '[1, 2, 0]NSN');
  perform pg_temp.gleich('neue Saison', pg_temp.ich(2, 'me,rec') || pg_temp.ich(2, 'me,days') || '/' || pg_temp.ich(2, 'me,days_all') || ' TD ' || pg_temp.ich(2, 'me,stats,td'), '[1, 2, 0]2/3 TD 3'), pg_temp.gleich('alte Spiele stehen noch da', (select string_agg(x ->> 'vs', ',') from jsonb_array_elements(pg_temp.ich(2, 'me,games')::jsonb) x), 'Bern Lions,Hawks,Bears,Alt');
  -- Ref-Einsätze: nur bestätigte
  insert into private.ref_einsaetze (team, day, checked_at) values ('black', private.today() - 1, now()) returning id into rf; insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(2)::uuid);
  insert into private.ref_einsaetze (team, day) values ('black', private.today() - 1) returning id into rf; insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(2)::uuid);
  insert into private.ref_einsaetze (team, day, checked_at) values ('black', make_date(j - 1, 6, 1), now()) returning id into rf; insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(2)::uuid);
  if extract(doy from private.today()) > 1 then perform pg_temp.gleich('Ref-Einsätze', pg_temp.ich(2, 'me,refs') || '/' || pg_temp.ich(2, 'me,refs_all'), '1/2'); end if;

  -- Was die App beim Öffnen bekommt: Resultate für alle, «res» nur für Coaches, die eintragen dürfen
  perform pg_temp.gleich('Mitglied sieht Resultate', (select string_agg(y ->> 'vs', ',') from json_array_elements(pg_temp.als(2, 'select public.overview()->''events''')::json) x, json_array_elements(case when json_typeof(x -> 'games') = 'array' then x -> 'games' else '[]' end) y where (x ->> 'id')::bigint = e1), 'Bern Lions,Hawks,Offen');
  perform pg_temp.gleich('eintragen: ' || w, (select string_agg(x ->> 'title', ',' order by x ->> 'title') from json_array_elements(pg_temp.als(w, 'select public.overview()->''events''')::json) x where x ->> 'res' = 'true'), soll) from (values (2, null), (1, 'E1,E2,E3'), (5, 'E2,E3'), (4, 'E1,E2,E3')) v(w, soll);
  -- Archiv: Bilanz des Teams, beim Admin von allen zusammen
  perform pg_temp.gleich('Archiv Black', (select string_agg((x ->> 'title') || (x ->> 'res'), ' ' order by x ->> 'title') from json_array_elements(pg_temp.als(1, 'select public.archive_team(''black'', 50)->''items''')::json) x where json_typeof(x -> 'res') = 'array'), 'E1[1,1,0,1] E2[0,1,0,0] E4[1,0,0,0] E6[1,0,0,0]');
  perform pg_temp.gleich('Archiv Admin', (select x ->> 'res' from json_array_elements(pg_temp.als(4, 'select public.archive(50)->''items''')::json) x where x ->> 'title' = 'E2'), '[1,1,1,0]');

  -- Nach zwei Jahren verschwindet der Gameday, die Anzahl bleibt. Was ein Coach vorher löscht, zählt nicht mehr.
  update public.events set starts_at = now() - interval '2 years 1 day' where id = e4; update private.ref_einsaetze set day = (now() - interval '2 years 5 days')::date where id = rf;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'black', '{black}', 'E8', 'Bern', now() + interval '9 days') returning id into e8;
  perform pg_temp.gleich('gemerkt nur, wer da war', (select string_agg(right(user_id::text, 1) || gamedays, ',') from private.frueher), '21');
  perform pg_temp.gleich('alter Gameday ist weg', (select count(*)::text from public.events where id = e4), '0'), pg_temp.gleich('zählt weiter', pg_temp.ich(2, 'me,days') || '/' || pg_temp.ich(2, 'me,days_all'), '2/3'), pg_temp.gleich('Spiele sind weg', (select count(*)::text from private.spiele where event_id = e4), '0');
  delete from private.ref_einsaetze where day < (now() - interval '2 years')::date; perform pg_temp.gleich('Ref-Einsätze zählen weiter', pg_temp.ich(2, 'me,refs_all'), '2'); delete from private.ref_einsaetze; perform pg_temp.gleich('neue gelöschte nicht', pg_temp.ich(2, 'me,refs_all'), '1');
  perform pg_temp.gleich('Coach löscht einen Gameday', pg_temp.als(1, format('select public.remove_past(''e'', %s)', e1)), 'ok'); perform pg_temp.gleich('zählt nicht mehr', pg_temp.ich(2, 'me,days') || '/' || pg_temp.ich(2, 'me,days_all') || pg_temp.ich(2, 'me,stats,td'), '1/20'), pg_temp.gleich('Spiele und Stats weg', (select count(*)::text from private.spiele where event_id = e1) || (select count(*) from private.spiel_stats x where not exists (select 1 from private.spiele s where s.id = x.spiel_id)), '00');

  -- Direkt an die Tabellen kommt niemand, auch kein Admin
  foreach r in array array['private.spiele', 'private.spiel_stats', 'private.frueher'] loop perform pg_temp.gleich('direkt ' || r, pg_temp.als(4, 'select count(*)::text from ' || r), 'verboten'); end loop;
  foreach r in array array['private.bilanz(1, null)::text', 'private.spiel_teams(1)::text', 'private.stand()::text'] loop perform pg_temp.gleich('intern ' || r, pg_temp.als(4, 'select ' || r), 'verboten'); end loop;
  -- Konto löschen nimmt Stats und Anzahl mit
  perform pg_temp.gleich('hat noch Angaben', (select count(*)::text from private.frueher where user_id::text = pg_temp.u(2)), '1'); delete from auth.users where id::text in (pg_temp.u(2), pg_temp.u(6)); perform pg_temp.gleich('nach dem Löschen nichts', (select (select count(*) from private.frueher) + (select count(*) from private.spiel_stats))::text, '0');
  delete from public.events; delete from auth.users where email like '%@schritt25'; delete from private.spiele;
end $x$;
-- ---- Schritt 26: Globaladmin übergeben, und pro Team bis zu 40 Spiele auf der eigenen Seite ----
create or replace function pg_temp.gib(wer int, an text, sek int default 60) returns text language sql as $$
  select pg_temp.code_alt(wer, format('[{"method":"password","timestamp":1},{"method":"totp","timestamp":%s}]', extract(epoch from now())::bigint - sek), format('public.hand_over(%s)', coalesce(quote_literal(an) || '::uuid', 'null'))) $$;
create or replace function pg_temp.rollen() returns text language sql as $$ select string_agg(split_part(name, ' ', 1) || ' ' || role || ' ' || array_to_string(roles, '+') || ' ' || array_to_string(done, '+'), ', ' order by id) from public.profiles $$;
do $x$
declare vorher text; e bigint; w bigint;
begin
  delete from public.events; delete from auth.users; delete from private.push_queue;
  insert into public.teams (key, name, look) values ('black', 'Team Black', 'black'), ('white', 'Team White', 'white') on conflict (key) do nothing;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt26' from generate_series(1, 7) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles, done, blocked_at) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, 'black', '{black}', v.rolle, v.rollen, v.done, v.zu from (values
    (1, 'Dave Test', 'globaladmin', array['coach'], array['tutadmin'], null), (2, 'Lea Muster', 'admin', array['admin', 'coach'], array['tutadmin', 'tutcoach', 'ausref'], null), (3, 'Nico Beispiel', 'admin', array['admin'], '{}', null),
    (4, 'Mia Weiss', 'mitglied', '{}', '{}', null), (5, 'Zu Probe', 'admin', array['admin'], '{}', now()), (6, 'Ole Probe', 'globaladmin', '{}', '{}', null), (7, 'Ben Halb', 'admin', array['admin'], '{}', null)) v(n, name, rolle, rollen, done, zu);
  insert into auth.mfa_factors (id, user_id, friendly_name, status, secret) select gen_random_uuid(), pg_temp.u(i)::uuid, 'x', case when i = 7 then 'unverified' else 'verified' end, 'x' from unnest(array[1, 2, 4, 5, 6, 7]) i;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) select pg_temp.u(i)::uuid, 'https://fcm.googleapis.com/fcm/send/s26-' || i, 'B' || repeat('A', 86), repeat('A', 22) from unnest(array[2, 3]) i;
  vorher := pg_temp.rollen();
  -- Wer darf überhaupt? Nur der Globaladmin, mit einem Code, der höchstens 10 Minuten alt ist
  perform pg_temp.gleich('Admin übergibt nicht', pg_temp.gib(2, pg_temp.u(3)), 'kein_globaladmin'), pg_temp.gleich('Admin macht sich nicht selbst dazu', pg_temp.gib(2, pg_temp.u(2)), 'kein_globaladmin'), pg_temp.gleich('Mitglied', pg_temp.gib(4, pg_temp.u(2)), 'kein_globaladmin'), pg_temp.gleich('gesperrter Admin', pg_temp.gib(5, pg_temp.u(2)), 'kein_globaladmin');
  perform pg_temp.gleich('ohne Anmeldung', pg_temp.als(0, format('select public.hand_over(%L)', pg_temp.u(2))), 'verboten'); perform set_config('test.aal', 'aal1', true); perform pg_temp.gleich('ohne Code', pg_temp.als(1, format('select public.hand_over(%L)', pg_temp.u(2))), 'kein_globaladmin'); perform set_config('test.aal', '', true);
  perform pg_temp.gleich('Code von vor 11 Minuten', pg_temp.gib(1, pg_temp.u(2), 660), 'code_neu'), pg_temp.gleich('Code von vor 13 Stunden', pg_temp.gib(1, pg_temp.u(2), 46800), 'kein_globaladmin'), pg_temp.gleich('Code von vor 9 Minuten geht, aber nicht an sich selbst', pg_temp.gib(1, pg_temp.u(1), 540), 'selbst');
  -- An wen? Nur an einen Admin mit eingerichteter Authenticator-App
  perform pg_temp.gleich('niemand', pg_temp.gib(1, null), 'person_weg'), pg_temp.gleich('unbekannt', pg_temp.gib(1, '99999999-0000-4000-8000-000000000001'), 'person_weg'), pg_temp.gleich('Mitglied, auch mit App', pg_temp.gib(1, pg_temp.u(4)), 'kein_ziel'), pg_temp.gleich('gesperrt', pg_temp.gib(1, pg_temp.u(5)), 'gesperrt');
  perform pg_temp.gleich('ist es schon', pg_temp.gib(1, pg_temp.u(6)), 'schon_global'), pg_temp.gleich('Admin ohne App', pg_temp.gib(1, pg_temp.u(3)), 'kein_2fa'), pg_temp.gleich('Admin, App angefangen, nie bestätigt', pg_temp.gib(1, pg_temp.u(7)), 'kein_2fa');
  perform pg_temp.gleich('bis hier nichts geändert', pg_temp.rollen(), vorher), pg_temp.gleich('und keine Nachricht', (select count(*)::text from private.push_queue), '0');
  -- Übergeben
  perform pg_temp.gleich('übergeben', pg_temp.gib(1, pg_temp.u(2)), 'ok');
  perform pg_temp.gleich('Rollen danach', pg_temp.rollen(), 'Dave admin admin+coach tutadmin, Lea globaladmin admin+coach tutcoach+ausref, Nico admin admin , Mia mitglied  , Zu admin admin , Ole globaladmin  , Ben admin admin ');
  perform pg_temp.gleich('Nachricht nur an Lea', (select string_agg(user_id::text || ' ' || title, ',') from private.push_queue), pg_temp.u(2) || ' Du bist jetzt Globaladmin');
  perform pg_temp.gleich('Dave darf es nicht mehr', pg_temp.gib(1, pg_temp.u(2)), 'kein_globaladmin'), pg_temp.gleich('Dave sieht den Bereich nicht mehr', pg_temp.als(1, 'select (public.block_list() is null)::text'), 'true'), pg_temp.gleich('Dave ist noch Admin', pg_temp.als(1, 'select (public.people() is not null)::text'), 'true');
  perform pg_temp.gleich('Lea hat den Bereich', pg_temp.als(2, 'select (public.block_list() is not null)::text'), 'true'), pg_temp.gleich('Lea nimmt Dave den Admin nicht aus Versehen: speichern geht wie immer', pg_temp.als(2, format('select public.save_person(%L, ''{black}'', ''{admin,coach}'', false)', pg_temp.u(1))), 'ok'); perform pg_temp.gleich('Dave immer noch Admin', (select role from public.profiles where id::text = pg_temp.u(1)), 'admin');
  -- und zurück: Dave hat keine Push-Nachrichten eingeschaltet, also steht keine an. Die Rolle Admin steht bei Lea nur einmal.
  perform pg_temp.gleich('zurückgeben', pg_temp.gib(2, pg_temp.u(1)), 'ok'); perform pg_temp.gleich('wieder wie am Anfang', (select string_agg(role || ' ' || array_to_string(roles, '+'), ', ' order by id) from public.profiles where id::text in (pg_temp.u(1), pg_temp.u(2))), 'globaladmin admin+coach, admin admin+coach'), pg_temp.gleich('keine zweite Nachricht', (select count(*)::text from private.push_queue), '1');
  -- Eigene Seite: Spielt ein Team viel öfter, verschwinden die Spiele der anderen nicht
  insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'black', '{black}', 'Viele', 'Bern', now() - interval '1 hour') returning id into e; insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'white', '{white}', 'Wenige', 'Bern', now() - interval '20 days') returning id into w;
  insert into private.spiele (id, event_id, team, gegner, wir, sie) select gen_random_uuid(), e, 'black', 'Gegner ' || i, i, 0 from generate_series(1, 70) i; insert into private.spiele (id, event_id, team, gegner, wir, sie) select gen_random_uuid(), w, 'white', 'Hawks ' || i, 7, i from generate_series(1, 3) i;
  perform pg_temp.gleich('pro Team höchstens 40', (select string_agg(t || ' ' || n, ', ' order by t) from (select g ->> 'team' as t, count(*) as n from jsonb_array_elements(pg_temp.ich(4, 'games')::jsonb) g group by 1) x), 'black 40, white 3');
  perform pg_temp.gleich('die neusten zuerst, am gleichen Tag der Reihe nach', (select string_agg(g.value ->> 'vs', ',') from jsonb_array_elements(pg_temp.ich(4, 'games')::jsonb) with ordinality g(value, n) where g.n in (1, 2, 40, 41, 43)), 'Gegner 1,Gegner 2,Gegner 40,Hawks 1,Hawks 3');
  delete from public.events; delete from auth.users where email like '%@schritt26'; delete from private.push_queue;
end $x$;
-- ---- Schritt 27: neue Saison, Leader, Ref-Einsätze bei jedem Team, Vorstand, höchstens zwei Admins und zwei Globaladmins ----
create or replace function pg_temp.ts(wer int, team text, person text, was text, tage int default 60) returns text language sql as $$
  select (select x ->> was from json_array_elements(pg_temp.als(wer, format('select public.team_stats(%L, (now() at time zone ''Europe/Zurich'')::date - %s)::text', team, tage))::json -> 'people') x where x ->> 'name' like person || '%') $$;
create or replace function pg_temp.top(wer int) returns text language sql as $$ select (select coalesce(string_agg(k || ':' || (select string_agg(t, '+') from jsonb_array_elements_text(v) t), ' ' order by k), '-') from jsonb_each(pg_temp.ich(wer, 'me,top')::jsonb) e (k, v)) $$;
create or replace function pg_temp.menge() returns text language sql as $$ select concat_ws(',', (select count(*) from public.trainings), (select count(*) from public.votes), (select count(*) from public.events), (select count(*) from public.event_votes), (select count(*) from private.spiele),
  (select count(*) from private.spiel_stats), (select count(*) from private.ref_einsaetze), (select count(*) from private.ref_da), (select count(*) from public.profiles)) $$;
create or replace function pg_temp.sai(wer int, was text) returns text language sql as $$ select pg_temp.als(wer, 'select public.overview()::text')::jsonb -> 'me' -> 'saison' ->> was $$;
create or replace function pg_temp.tacho(wer int) returns text language sql as $$ select pg_temp.als(wer, 'select public.overview()::text')::jsonb ->> 'stats' $$;
do $x$
declare j text := extract(year from now() at time zone 'Europe/Zurich')::int::text; vorher text; alles text; tacho text; praes text; e1 bigint; e2 bigint; e3 bigint; rf bigint; t1 bigint; w int; r text;
begin
  delete from public.events; delete from public.trainings; delete from private.ref_einsaetze; delete from auth.users; delete from private.push_queue; delete from private.frueher;
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set created_at = excluded.created_at;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt27' from generate_series(1, 9) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  update public.profiles set created_at = now() - interval '1 year';
  -- Die erste Saison ist das laufende Kalenderjahr, wie bisher
  perform pg_temp.gleich('eine Saison', (select string_agg(name || ' ' || to_char(ab at time zone 'Europe/Zurich', 'YYYY-MM-DD HH24:MI'), ',') from private.saisons), j || ' ' || j || '-01-01 00:00');
  perform pg_temp.gleich('Mitglied: Name und Beginn', pg_temp.sai(3, 'name') || (pg_temp.sai(3, 'ab')::timestamptz = private.saison_ab()), j || 'true');
  -- ab hier zählen die letzten 200 Tage, damit die Tests auch im Januar stimmen
  update private.saisons set ab = now() - interval '200 days';

  -- Wer eine Saison einträgt, ändert und löscht, prüft der Block zu Schritt 28. Hier geht es darum, dass alles ab dem Beginn zählt.

  -- Eine Saison mit allem. Lea spielt bei Grey und Gold, Nico und Mia bei Grey, Ole bei Gold. Ole hilft bei Grey aus.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Eins', 'Bern', now() - interval '10 days', now()) returning id into e1;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'gold', '{gold}', 'Zwei', 'Bern', now() - interval '8 days', now()) returning id into e2;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Alt', 'Bern', now() - interval '300 days', now()) returning id into e3;
  insert into public.event_votes (event_id, user_id, coming) select e1, pg_temp.u(k)::uuid, true from unnest(array[3, 4, 5, 7]) k; insert into public.event_votes (event_id, user_id, coming) select e2, pg_temp.u(k)::uuid, true from unnest(array[3, 5]) k; insert into public.event_votes (event_id, user_id, coming) values (e3, pg_temp.u(4)::uuid, true);
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e2, 'gold', 'Hawks', 8, 8), (pg_temp.g(3)::uuid, e3, 'grau', 'Früher', 50, 0);
  insert into private.spiel_stats (spiel_id, user_id, td, xp1, xp2, ints, flag, sack, saf) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1, 0, 0, 3, 0, 0), (pg_temp.g(1)::uuid, pg_temp.u(4)::uuid, 1, 0, 2, 1, 0, 0, 0), (pg_temp.g(1)::uuid, pg_temp.u(5)::uuid, 0, 0, 0, 0, 7, 0, 0), (pg_temp.g(1)::uuid, pg_temp.u(7)::uuid, 9, 0, 0, 0, 0, 0, 0),
    (pg_temp.g(2)::uuid, pg_temp.u(3)::uuid, 0, 0, 0, 0, 1, 1, 0), (pg_temp.g(2)::uuid, pg_temp.u(5)::uuid, 1, 0, 0, 0, 0, 1, 1), (pg_temp.g(3)::uuid, pg_temp.u(4)::uuid, 30, 30, 0, 0, 30, 0, 0);
  -- Leader: der höchste Wert im Team, bei jedem Team einzeln (Lea hat bei Gold nur einen Flag Pull, aber die anderen keinen). Null zählt nie, Gleichstand bei beiden. Verglichen wird mit allen, die für das Team gespielt haben, auch mit Aushilfen. Alte Saisons zählen nicht mit.
  perform pg_temp.gleich('Lea: Mia hat mehr TD', pg_temp.top(3), 'flag:gold sack:gold xp1:grau'), pg_temp.gleich('Nico', pg_temp.top(4), 'int:grau xp2:grau'), pg_temp.gleich('Mia', pg_temp.top(7), 'td:grau'), pg_temp.gleich('Ole: Gleichstand beim Sack, Leader ist man nur im eigenen Team', pg_temp.top(5), 'sack:gold saf:gold td:gold'), pg_temp.gleich('ohne Stats', pg_temp.top(6) || pg_temp.top(8) || pg_temp.top(2), '---');
  update public.profiles set blocked_at = now() where number = 7; perform pg_temp.gleich('Gesperrte zählen nicht mit', pg_temp.top(3), 'flag:gold sack:gold td:grau xp1:grau'); update public.profiles set blocked_at = null where number = 7;
  update public.profiles set teams = '{white}', team = 'white' where number = 7; perform pg_temp.gleich('wer das Team verlassen hat, zählt weiter', pg_temp.top(3), 'flag:gold sack:gold xp1:grau'), pg_temp.gleich('Mia ist bei Grey nicht mehr Leader', pg_temp.top(7), '-');
  update private.spiel_stats set td = 2, xp1 = 1 where spiel_id::text = pg_temp.g(2) and user_id::text = pg_temp.u(3); perform pg_temp.gleich('Leader in beiden Teams', pg_temp.top(3), 'flag:gold sack:gold td:gold xp1:grau+gold'), pg_temp.gleich('Ole nicht mehr', pg_temp.top(5), 'sack:gold saf:gold'), pg_temp.gleich('die Summe ist beides zusammen', pg_temp.ich(3, 'me,stats,td'), '4');
  perform pg_temp.gleich('verrät keine Zahlen und Namen', (position('Nico' in pg_temp.als(3, 'select public.my_season()::text')) + position(pg_temp.u(5) in pg_temp.als(3, 'select public.my_season()::text')) + position('30' in pg_temp.ich(3, 'me')))::text, '0');

  -- Ref-Einsätze zählen bei der Person in jedem ihrer Teams, egal für welches sie gepfiffen hat
  insert into private.ref_einsaetze (team, day, checked_at) values ('grau', private.today() - 5, now()) returning id into rf; insert into private.ref_da (einsatz_id, user_id) select rf, pg_temp.u(k)::uuid from unnest(array[3, 4]) k;
  insert into private.ref_einsaetze (team, day, checked_at) values ('gold', private.today() - 4, now()) returning id into rf; insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(3)::uuid);
  insert into private.ref_einsaetze (team, day) values ('gold', private.today() - 3) returning id into rf; insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(3)::uuid);
  perform pg_temp.gleich('bei Grey: Lea 2, Nico 1', pg_temp.ts(2, 'grau', 'Lea', 'refs') || pg_temp.ts(2, 'grau', 'Nico', 'refs'), '21'), pg_temp.gleich('bei Gold: Lea 2, Ole 0', pg_temp.ts(2, 'gold', 'Lea', 'refs') || pg_temp.ts(2, 'gold', 'Ole', 'refs'), '20'), pg_temp.gleich('Zeitraum gilt weiter', pg_temp.ts(2, 'gold', 'Lea', 'refs', 4), '1');
  perform pg_temp.gleich('offen ist er nur bei seinem Team', pg_temp.als(2, 'select (public.team_stats(''grau'', current_date - 60) ->> ''ref_open'') || (public.team_stats(''gold'', current_date - 60) ->> ''ref_open'')'), '01');
  update public.profiles set teams = '{grau,gold,black}' where number = 3; perform pg_temp.gleich('neues Team: die Einsätze sind schon da', pg_temp.ts(1, 'black', 'Lea', 'refs'), '2'); update public.profiles set teams = '{grau,gold}' where number = 3;
  perform pg_temp.gleich('auf der eigenen Seite', pg_temp.ich(3, 'me,refs'), '2');

  -- Trainings und der Tacho
  insert into public.trainings (team, teams, starts_at, ends_at, place, checked_at) values ('grau', '{grau}', now() - interval '6 days', now() - interval '6 days' + interval '1 hour', 'A', now()) returning id into t1; insert into public.votes (training_id, user_id, coming) values (t1, pg_temp.u(3)::uuid, true);
  insert into public.trainings (team, teams, starts_at, ends_at, place, checked_at) values ('grau', '{grau}', now() - interval '2 days', now() - interval '2 days' + interval '1 hour', 'B', now()), ('grau', '{grau}', now() - interval '250 days', now() - interval '250 days' + interval '1 hour', 'Alt', now());
  tacho := pg_temp.tacho(3); perform pg_temp.gleich('Tacho: nur diese Saison', tacho, '{"mine": 1, "total": 2}');
  perform pg_temp.gleich('Präsenz: nie weiter zurück als die Saison', pg_temp.ts(2, 'grau', 'Lea', 'there', 700) || '/' || pg_temp.ts(2, 'grau', 'Lea', 'total', 700) || ' ' || pg_temp.ts(2, 'grau', 'Nico', 'games', 700) || '/' || pg_temp.ts(2, 'grau', 'Nico', 'games_total', 700), '1/2 1/1');
  perform pg_temp.gleich('vor der Saison', pg_temp.ich(3, 'year') || pg_temp.ich(3, 'me,rec') || pg_temp.ich(3, 'me,days') || '/' || pg_temp.ich(3, 'me,days_all') || ' ' || pg_temp.ich(4, 'me,days') || '/' || pg_temp.ich(4, 'me,days_all'), j || '[1, 0, 1]2/2 1/2');

  -- Neue Saison: alles auf null, gelöscht ist nichts
  vorher := pg_temp.als(3, 'select public.my_season()::text'); praes := pg_temp.als(2, 'select public.team_stats(''grau'', current_date - 60)::text'); alles := pg_temp.menge();
  insert into private.saisons (name, ab) values ('Neue Zeit', now());
  perform pg_temp.gleich('nichts gelöscht', pg_temp.menge(), alles), pg_temp.gleich('Lea', pg_temp.ich(3, 'year') || pg_temp.ich(3, 'me,rec') || pg_temp.ich(3, 'me,days') || '/' || pg_temp.ich(3, 'me,days_all') || ' ' || pg_temp.ich(3, 'me,refs') || '/' || pg_temp.ich(3, 'me,refs_all'), 'Neue Zeit[0, 0, 0]0/2 0/2');
  perform pg_temp.gleich('Stats leer, niemand Leader', pg_temp.ich(3, 'me,stats')::jsonb::text || pg_temp.top(3), '{"td": 0, "int": 0, "saf": 0, "xp1": 0, "xp2": 0, "flag": 0, "sack": 0}-'), pg_temp.gleich('Teams auf null', (select string_agg((x ->> 'key') || (x ->> 'rec') || (x ->> 'form'), ' ') from jsonb_array_elements(pg_temp.ich(3, 'teams')::jsonb) x where x ->> 'key' in ('grau', 'gold')), 'grau[0, 0, 0] gold[0, 0, 0]');
  perform pg_temp.gleich('die alten Spiele stehen noch da, mit ihrer Saison', (select string_agg((x ->> 'vs') || ' ' || (x ->> 's'), ',') from jsonb_array_elements(pg_temp.ich(3, 'games')::jsonb) x), 'Hawks ' || j || ',Lions ' || j || ',Früher ' || extract(year from (now() - interval '300 days') at time zone 'Europe/Zurich')::int);
  perform pg_temp.gleich('Tacho leer', pg_temp.tacho(3), '{"mine": 0, "total": 0}'), pg_temp.gleich('Präsenz leer', pg_temp.ts(2, 'grau', 'Lea', 'total') || pg_temp.ts(2, 'grau', 'Lea', 'games_total') || pg_temp.ts(2, 'grau', 'Lea', 'refs'), '000');
  -- Was jetzt kommt, zählt für die neue
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'gold', '{gold}', 'Drei', 'Bern', now(), now()) returning id into e3; insert into public.event_votes (event_id, user_id, coming) values (e3, pg_temp.u(3)::uuid, true); insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(4)::uuid, e3, 'gold', 'Neu', 6, 0);
  insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(4)::uuid, pg_temp.u(3)::uuid, 1); perform pg_temp.gleich('erstes Spiel der neuen Saison', pg_temp.ich(3, 'me,rec') || pg_temp.ich(3, 'me,days') || '/' || pg_temp.ich(3, 'me,days_all') || ' ' || pg_temp.ich(3, 'me,stats,td') || ' ' || pg_temp.top(3) || ' ' || pg_temp.ich(3, 'me,games,0,s'), '[1, 0, 0]1/3 1 td:gold Neue Zeit');
  delete from public.events where id = e3;
  -- Zurück: genau wie vorher
  delete from private.saisons where name = 'Neue Zeit'; perform pg_temp.gleich('wie vorher', pg_temp.als(3, 'select public.my_season()::text'), vorher), pg_temp.gleich('auch die Präsenz', pg_temp.als(2, 'select public.team_stats(''grau'', current_date - 60)::text'), praes), pg_temp.gleich('und der Tacho', pg_temp.tacho(3), tacho);
  insert into private.saisons (name, ab) values ('Neue Zeit', now() - interval '7 days');
  perform pg_temp.gleich('die Saison teilt die Zahlen', pg_temp.ich(3, 'me,days') || pg_temp.ich(3, 'me,refs') || pg_temp.tacho(3), '02{"mine": 1, "total": 2}'); insert into private.saisons (name, ab) values ('2099/00', now());
  perform pg_temp.gleich('welche Saison?', private.saison_von(now()) || '|' || private.saison_von(now() - interval '1 day') || '|' || private.saison_von(now() - interval '8 days') || '|' || private.saison_von('2020-05-05 12:00+02') || '|' || private.saison_von('2020-12-31 23:30+00'), '2099/00|Neue Zeit|' || j || '|2020|2021');
  -- Ein Ref-Einsatz am Tag des Wechsels gehört zur Saison, in der sein erstes Spiel beginnt
  delete from private.ref_einsaetze; insert into private.ref_einsaetze (team, day, checked_at) values ('grau', private.today() - 1, now()) returning id into rf; perform pg_temp.gleich('ohne Spiele: ab Mitternacht', (private.ref_zeit(rf) at time zone 'Europe/Zurich')::text, (private.today() - 1)::text || ' 00:00:00');
  insert into private.ref_spiele (einsatz_id, at) values (rf, '14:00'), (rf, '10:00'); insert into private.ref_da (einsatz_id, user_id) values (rf, pg_temp.u(3)::uuid); perform pg_temp.gleich('ab dem ersten Spiel', (private.ref_zeit(rf) at time zone 'Europe/Zurich')::text, (private.today() - 1)::text || ' 10:00:00');
  update private.saisons set ab = (private.today() - 1 + time '10:00') at time zone 'Europe/Zurich' where name = '2099/00'; perform pg_temp.gleich('beginnt gleichzeitig: neue Saison', pg_temp.ich(3, 'me,refs') || pg_temp.ts(2, 'gold', 'Lea', 'refs'), '11');
  update private.saisons set ab = (private.today() - 1 + time '10:01') at time zone 'Europe/Zurich' where name = '2099/00'; perform pg_temp.gleich('eine Minute früher: alte Saison', pg_temp.ich(3, 'me,refs') || '/' || pg_temp.ich(3, 'me,refs_all') || pg_temp.ts(2, 'gold', 'Lea', 'refs'), '0/10');
  delete from private.saisons where name <> j; update private.saisons set ab = now() - interval '200 days'; delete from private.ref_einsaetze; delete from public.trainings; delete from public.events;
end $x$;

-- Der Vorstand: Mitteilungen, Events für alle, Inhalte und Zahlen. Sonst nichts, was ein Mitglied nicht auch darf.
create or replace function pg_temp.vev(wer int, id text, teams text, titel text, tage int default 9) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_event_for(%s, %L, %L, %L, %L, %s, %L, null, %s, %L, null) ->> %L', id, 'gameday', teams, titel, 'Bern', pg_temp.tag(tage), '10:00', pg_temp.tag(tage), '', 'r')) $$;
create or replace function pg_temp.evs(wer int) returns jsonb language sql as $$ select pg_temp.als(wer, 'select public.overview()::text')::jsonb -> 'events' $$;
do $x$
declare a bigint; b bigint; c bigint; alt bigint; kurs bigint; r text; n text; j jsonb;
begin
  insert into public.events (kind, team, teams, title, place, starts_at, signup_until) values ('gameday', 'black', '{black}', 'Black', 'Bern', now() + interval '9 days', private.today() + 8) returning id into a; insert into public.events (kind, team, teams, title, place, starts_at, signup_until) values ('gameday', 'white', '{white}', 'White', 'Bern', now() + interval '10 days', private.today() + 8) returning id into b;
  insert into public.events (kind, team, teams, title, place, starts_at) values ('hv', null, null, 'HV', 'Bern', now() + interval '11 days') returning id into c; insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'white', '{white}', 'Vorbei', 'Bern', now() - interval '2 hours', now()) returning id into alt;
  -- sehen
  perform pg_temp.gleich('Vera sieht alle Events und darf sie ändern', (select string_agg((x ->> 'title') || (x ->> 'can') || (x ->> 'member'), ' ' order by x ->> 'starts_at') from jsonb_array_elements(pg_temp.evs(6)) x where x ->> 'title' <> 'Vorbei'), 'Blacktruetrue Whitetruefalse HVtruetrue');
  perform pg_temp.gleich('Admin wie bisher', (select string_agg((x ->> 'title') || (x ->> 'can'), ' ' order by x ->> 'starts_at') from jsonb_array_elements(pg_temp.evs(9)) x where x ->> 'title' <> 'Vorbei'), 'Blacktrue Whitetrue HVtrue'), pg_temp.gleich('ein Mitglied nur, was es angeht', (select string_agg((x ->> 'title') || (x ->> 'can'), ' ') from jsonb_array_elements(pg_temp.evs(3)) x), 'HVfalse');
  perform pg_temp.gleich('wer kommt bei White', pg_temp.als(6, format('select json_array_length(public.event_people(%s))::text', b)) || pg_temp.als(3, format('select json_array_length(public.event_people(%s))::text', b)), '10');
  -- planen
  perform pg_temp.gleich('für ein fremdes Team', pg_temp.vev(6, 'null', '{white}', 'Neu Weiss'), 'ok'), pg_temp.gleich('für den Verein', pg_temp.vev(6, 'null', '{}', 'Neu Verein'), 'ok'), pg_temp.gleich('für mehrere', pg_temp.vev(6, 'null', '{white,grau}', 'Neu Zwei'), 'ok'), pg_temp.gleich('unbekanntes Team', pg_temp.vev(6, 'null', '{nix}', 'Neu Nix'), 'team_weg');
  perform pg_temp.gleich('gespeichert', (select string_agg(title || coalesce(teams::text, '-') || right(created_by::text, 1), ' ' order by title) from public.events where title like 'Neu %'), 'Neu Verein-6 Neu Weiss{white}6 Neu Zwei{white,grau}6');
  perform pg_temp.gleich('ändern', pg_temp.vev(6, b::text, '{white,black}', 'Whites'), 'ok'), pg_temp.gleich('Vorbei nicht ändern', pg_temp.vev(6, alt::text, '{white}', 'Anders'), 'event_weg'), pg_temp.gleich('Mitglied', pg_temp.vev(3, 'null', '{grau}', 'Neu Mit'), 'kein_coach'), pg_temp.gleich('Coach nur für seine Teams', pg_temp.vev(2, 'null', '{white}', 'Neu Co') || pg_temp.vev(2, 'null', '{}', 'Neu Co') || pg_temp.vev(2, b::text, '{gold}', 'Neu Co'), 'event_rechtevent_rechtevent_weg');
  perform pg_temp.sag('mit Bild', 6, format('public.save_event_pic(%s, ''hv'', null, ''HV 27'', ''Bern'', %s, ''19:00'', null, null, '''', null, null) ->> ''r''', c, pg_temp.tag(12)), 'ok');
  perform pg_temp.sag('Push planen', 6, format('public.save_event_push(%s, true, now() + interval ''2 days'', ''Bis bald'')', b), 'ok'), pg_temp.sag('Push bei Vergangenem nicht', 6, format('public.save_event_push(%s, true, now() + interval ''2 hours'', ''Bis bald'')', alt), 'event_weg'), pg_temp.sag('Mitglied nicht', 3, format('public.save_event_push(%s, true, now() + interval ''2 days'', ''Bis bald'')', c), 'kein_coach');
  perform pg_temp.gleich('sieht seine Nachricht wieder', (select x -> 'push' ->> 'text' from jsonb_array_elements(pg_temp.evs(6)) x where x ->> 'title' = 'Whites'), 'Bis bald');
  perform pg_temp.sag('absagen', 6, format('public.cancel_event(%s, true)', b), 'ok'), pg_temp.sag('Vorbei nicht absagen', 6, format('public.cancel_event(%s, true)', alt), 'event_weg'), pg_temp.sag('Mitglied sagt nicht ab', 3, format('public.cancel_event(%s, true)', c), 'event_weg'); perform pg_temp.gleich('ist abgesagt', (select string_agg(cancelled::text, ',' order by id) from public.events where id in (b, alt)), 'true,false');
  perform pg_temp.sag('löschen', 6, format('public.remove_event(%s)', b), 'ok'), pg_temp.sag('Vorbei nicht löschen', 6, format('public.remove_event(%s)', alt), 'event_weg'), pg_temp.sag('Mitglied löscht nicht', 3, format('public.remove_event(%s)', c), 'event_weg'); perform pg_temp.gleich('was noch da ist', (select string_agg(title, ',' order by title) from public.events where id in (a, b, c, alt)), 'Black,HV 27,Vorbei');
  -- Kurse, Seiten, Mitteilungen
  perform pg_temp.sag('Refkurs', 6, format('public.save_course(null, ''Kurs'', ''Bern'', %s, ''09:00'', ''https://x.ch/a'')', pg_temp.tag(30)), 'ok'); select id into kurs from public.events where kind = 'ref'; perform pg_temp.sag('Refkurs ändern', 6, format('public.save_course(%s, ''Kurs 2'', ''Bern'', %s, ''09:00'', ''https://x.ch/a'')', kurs, pg_temp.tag(31)), 'ok'), pg_temp.sag('Refkurs löschen', 6, format('public.remove_event(%s)', kurs), 'ok');
  perform pg_temp.sag('Seite', 6, 'public.save_page(''info'', ''{"x":1}'')', 'ok'), pg_temp.sag('Bild dazu', 6, 'public.add_page_photo(''info'', ''/9j/' || repeat('A', 40) || ''')->>''r''', 'ok');
  perform pg_temp.sag('Mitteilung', 6, 'public.save_notice(''Hallo alle'', ''Text'', null)->>''r''', 'ok'); select id::text into n from private.notices; perform pg_temp.sag('sieht, wer sie gelesen hat', 6, '(public.notices_admin()->''items''->0->>''by'') || (public.notices_admin()->''items''->0->>''seen'')', 'Vera Vorstand0'), pg_temp.sag('alle bekommen sie', 3, 'public.overview()->''notices''->0->>''title''', 'Hallo alle'), pg_temp.sag('wegnehmen', 6, 'public.remove_notice(' || n || ')', 'ok');
  foreach r in array array['public.save_notice(''Hallo'', '''', null)->>''r''', 'public.remove_notice(1)', 'public.save_page(''info'', ''{}'')', 'public.add_page_photo(''info'', ''/9j/AAAA'')->>''r''', format('public.save_course(null, ''Kurs'', ''Bern'', %s, ''09:00'', ''https://x.ch/a'')', pg_temp.tag(30))] loop perform pg_temp.sag('Mitglied: ' || r, 3, r, 'kein_admin'), pg_temp.sag('Coach: ' || r, 2, r, 'kein_admin'); end loop;
  -- Mitglieder, Teams, Trainings, Archiv und Resultate gehen ihn nichts an
  perform pg_temp.sag('keine Liste', 6, 'coalesce(public.people()::text, ''-'')', '-'), pg_temp.sag('keine Rollen', 6, format('public.save_person(%L, ''{black}'', ''{coach}'', false)', pg_temp.u(6)), 'kein_admin'), pg_temp.sag('kein Team', 6, 'public.save_team(null, ''Team Rot'', ''black'')', 'kein_admin'), pg_temp.sag('keine Anmeldungen', 6, 'coalesce(public.join_requests()::text, ''-'')', '-');
  perform pg_temp.sag('kein Training', 6, 'public.add_trainings_for(''black'', ' || pg_temp.tag(5) || ', ''20:00'', ''21:00'', ''Halle'')->>''r''', 'kein_coach'), pg_temp.sag('keine Präsenz', 6, 'coalesce(public.team_stats(''black'', current_date - 30)::text, ''-'')', '-'), pg_temp.sag('keine Resultate', 6, format('public.save_games(%s, ''white'', ''[]'', null)', alt), 'kein_coach'), pg_temp.sag('nichts vom Globaladmin', 6, 'coalesce(public.block_list()::text, ''-'')', '-');
  -- Zahlen
  j := pg_temp.als(6, 'select public.club_numbers()::text')::jsonb; perform pg_temp.gleich('Zahlen', (j - 'teams')::text, '{"people": 9, "coaches": 1, "gamedays": 1, "trainings": 0, "gamedays_next": 4, "trainings_next": 0}');
  perform pg_temp.gleich('pro Team, wer in zwei ist, zählt zweimal', (select string_agg((x ->> 'key') || (x ->> 'n'), ' ') from jsonb_array_elements(j -> 'teams') x where x ->> 'key' in ('black', 'white', 'grau', 'gold')), 'black3 white1 grau3 gold3'), pg_temp.gleich('ohne Namen', (position('Vera' in j::text) + position('Lea' in j::text))::text, '0');
  insert into public.trainings (team, teams, starts_at, ends_at, place, decision) select 'black', '{black}', now() + make_interval(days => d), now() + make_interval(days => d) + interval '1 hour', 'Tag ' || d, case when d in (-3, 5) then 'abgesagt' end from unnest(array[-250, -4, -3, -2, 3, 4, 5]) d; update public.profiles set blocked_at = now() where number = 7;
  j := pg_temp.als(9, 'select public.club_numbers()::text')::jsonb; perform pg_temp.gleich('Trainings dieser Saison, ohne abgesagte, ohne Gesperrte', (j - 'teams')::text || (select x ->> 'n' from jsonb_array_elements(j -> 'teams') x where x ->> 'key' = 'white'), '{"people": 8, "coaches": 1, "gamedays": 1, "trainings": 2, "gamedays_next": 4, "trainings_next": 2}0'); update public.profiles set blocked_at = null where number = 7;
  perform pg_temp.gleich('Mitglied und Coach sehen keine Zahlen', coalesce(pg_temp.als(3, 'select public.club_numbers()::text'), '-') || coalesce(pg_temp.als(2, 'select public.club_numbers()::text'), '-') || pg_temp.als(0, 'select public.club_numbers()::text'), '--verboten');
  -- Rolle weg oder gesperrt: sofort nichts mehr. Admin ohne Code, der auch im Vorstand ist: nur was der Vorstand darf.
  update public.profiles set blocked_at = now() where number = 6; perform pg_temp.sag('gesperrt', 6, 'public.save_notice(''Hallo'', '''', null)->>''r''', 'kein_admin'), pg_temp.gleich('gesperrt, Event', pg_temp.vev(6, 'null', '{black}', 'Neu Zu'), 'kein_coach'); update public.profiles set blocked_at = null, roles = '{finanzen}' where number = 6;
  perform pg_temp.sag('ohne die Rolle', 6, 'public.save_notice(''Hallo'', '''', null)->>''r''', 'kein_admin'), pg_temp.gleich('ohne die Rolle, Event', pg_temp.vev(6, 'null', '{black}', 'Neu Weg'), 'kein_coach'); update public.profiles set roles = '{vorstand}' where number = 6;
  perform pg_temp.gleich('Admin ohne Code', pg_temp.ohne_code(9, 'public.save_notice(''Hallo'', '''', null)->>''r'''), 'kein_admin'); update public.profiles set roles = '{admin,vorstand}' where number = 9; perform pg_temp.gleich('und im Vorstand', pg_temp.ohne_code(9, 'public.save_notice(''Hallo'', '''', null)->>''r''') || coalesce(pg_temp.ohne_code(9, 'public.people()::text'), '-'), 'ok-');
  update public.profiles set roles = '{admin}' where number = 9; delete from private.notices; delete from public.events; delete from public.trainings; delete from public.pages where key = 'info' and data = '{"x":1}';
end $x$;

-- Höchstens zwei Admins und zwei Globaladmins
create or replace function pg_temp.global(wer int, was text, wen text, sek int default 60) returns text language sql as $$
  select pg_temp.code_alt(wer, format('[{"method":"password","timestamp":1},{"method":"totp","timestamp":%s}]', extract(epoch from now())::bigint - sek), format('public.%s(%s)', was, coalesce(quote_literal(wen) || '::uuid', 'null'))) $$;
create or replace function pg_temp.st() returns text language sql as $$ select string_agg(split_part(name, ' ', 1) || ':' || role || case when roles = '{}' then '' else '(' || array_to_string(roles, '+') || ')' end || case when blocked_at is null then '' else ' zu' end, ' ' order by id) from public.profiles where number in (1, 2, 3, 4, 9) $$;
do $x$
declare r text; f text;
begin
  delete from private.push_queue; insert into auth.mfa_factors (id, user_id, friendly_name, status, secret) select gen_random_uuid(), pg_temp.u(i)::uuid, 'x', case when i = 4 then 'unverified' else 'verified' end, 'x' from unnest(array[1, 3, 4, 9]) i;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) values (pg_temp.u(9)::uuid, 'https://fcm.googleapis.com/fcm/send/s27-9', 'B' || repeat('A', 86), repeat('A', 22));
  perform pg_temp.gleich('Anfang', pg_temp.st(), 'Dave:globaladmin Ben:coach(coach) Lea:mitglied Nico:mitglied Ada:admin(admin)');
  -- zwei Admins
  perform pg_temp.gleich('der zweite', pg_temp.setze(1, 3, '{grau,gold}', '{admin}'), 'ok'); perform pg_temp.gleich('der dritte nicht, auch nicht vom Admin', pg_temp.setze(1, 4, '{grau}', '{admin}') || pg_temp.setze(9, 2, '{grau,gold}', '{coach,admin}'), 'admins_volladmins_voll');
  perform pg_temp.gleich('die beiden lassen sich weiter ändern', pg_temp.setze(9, 3, '{grau}', '{admin,coach}') || pg_temp.setze(9, 9, '{black}', '{admin,finanzen}'), 'okok'), pg_temp.gleich('andere Rollen gehen immer', pg_temp.setze(9, 4, '{grau}', '{coach,vorstand}'), 'ok'), pg_temp.gleich('beim Globaladmin zählt es nicht', pg_temp.setze(1, 1, '{black}', '{admin}'), 'ok');
  perform pg_temp.gleich('Stand', pg_temp.st(), 'Dave:globaladmin(admin) Ben:coach(coach) Lea:admin(admin+coach) Nico:coach(coach+vorstand) Ada:admin(admin+finanzen)');
  perform pg_temp.gleich('wegnehmen, dann geht es', pg_temp.setze(9, 3, '{grau}', '{coach}'), 'ok'); perform pg_temp.gleich('jetzt Nico', pg_temp.setze(9, 4, '{grau}', '{admin}'), 'ok');
  -- Gesperrte zählen nicht. Kommt ein gesperrter Admin zurück und beide Plätze sind besetzt, ist er es nicht mehr.
  perform pg_temp.sag('Nico sperren', 1, format('public.block_person(%L, true)', pg_temp.u(4)), 'ok'); perform pg_temp.gleich('Platz frei für Ben', pg_temp.setze(1, 2, '{gold}', '{coach,admin}'), 'ok'); perform pg_temp.sag('Nico zurück', 1, format('public.block_person(%L, false)', pg_temp.u(4)), 'ok_ohne_admin');
  perform pg_temp.gleich('Nico ist nicht mehr Admin', pg_temp.st(), 'Dave:globaladmin(admin) Ben:admin(admin+coach) Lea:coach(coach) Nico:mitglied Ada:admin(admin+finanzen)');
  perform pg_temp.sag('Ben sperren', 1, format('public.block_person(%L, true)', pg_temp.u(2)), 'ok'); perform pg_temp.sag('und zurück, der Platz ist noch frei', 1, format('public.block_person(%L, false)', pg_temp.u(2)), 'ok'); perform pg_temp.gleich('Ben ist noch Admin', (select role from public.profiles where number = 2), 'admin');
  perform pg_temp.sag('Ben nochmals sperren', 1, format('public.block_person(%L, true)', pg_temp.u(2)), 'ok'); update public.profiles set role = 'admin', roles = '{admin}' where number = 3; perform pg_temp.sag('Ben zurück, Coach bleibt er', 1, format('public.block_person(%L, false)', pg_temp.u(2)), 'ok_ohne_admin'); perform pg_temp.gleich('Coach', (select role || roles::text from public.profiles where number = 2), 'coach{coach}');
  -- Sind es schon mehr, bleibt alles, wie es ist, es kommt nur niemand dazu
  update public.profiles set role = 'admin', roles = '{admin}' where number = 4; perform pg_temp.gleich('drei Admins von früher: ändern geht', pg_temp.setze(9, 4, '{grau}', '{admin,finanzen}'), 'ok'), pg_temp.gleich('ein vierter nicht', pg_temp.setze(9, 2, '{gold}', '{coach,admin}'), 'admins_voll'); perform pg_temp.gleich('einer weg', pg_temp.setze(9, 4, '{grau}', '{}'), 'ok'); perform pg_temp.gleich('immer noch zwei, also voll', pg_temp.setze(9, 4, '{grau}', '{admin}'), 'admins_voll');

  -- zwei Globaladmins: Wer darf, und an wen?
  foreach f in array array['make_global', 'drop_global'] loop
    perform pg_temp.gleich(f || ': Admin nicht', pg_temp.global(9, f, pg_temp.u(9)) || pg_temp.global(2, f, pg_temp.u(9)), 'kein_globaladminkein_globaladmin'), pg_temp.gleich(f || ': ohne Anmeldung', pg_temp.als(0, format('select public.%s(%L)', f, pg_temp.u(9))), 'verboten'), pg_temp.gleich(f || ': alter Code', pg_temp.global(1, f, pg_temp.u(9), 660), 'code_neu'), pg_temp.gleich(f || ': niemand', pg_temp.global(1, f, null) || pg_temp.global(1, f, '99999999-0000-4000-8000-000000000001'), 'person_wegperson_weg');
    perform set_config('test.aal', 'aal1', true); perform pg_temp.gleich(f || ': ohne Code', pg_temp.als(1, format('select public.%s(%L)', f, pg_temp.u(9))), 'kein_globaladmin'); perform set_config('test.aal', '', true); end loop;
  update public.profiles set role = 'admin', roles = '{admin}' where number = 4; r := pg_temp.st();
  perform pg_temp.gleich('Mitglied oder Coach', pg_temp.global(1, 'make_global', pg_temp.u(2)), 'kein_ziel'), pg_temp.gleich('App nie bestätigt', pg_temp.global(1, 'make_global', pg_temp.u(4)), 'kein_2fa'), pg_temp.gleich('sich selbst', pg_temp.global(1, 'make_global', pg_temp.u(1)) || pg_temp.global(1, 'drop_global', pg_temp.u(1)), 'schon_globalselbst'), pg_temp.gleich('wegnehmen, wo nichts ist', pg_temp.global(1, 'drop_global', pg_temp.u(9)), 'nicht_global');
  update public.profiles set blocked_at = now() where number = 9; perform pg_temp.gleich('gesperrt', pg_temp.global(1, 'make_global', pg_temp.u(9)), 'gesperrt'); update public.profiles set blocked_at = null where number = 9; perform pg_temp.gleich('nichts geändert, keine Nachricht', pg_temp.st() || (select count(*) from private.push_queue), r || '0');
  update public.profiles set role = 'mitglied', roles = '{}' where number = 4; update public.profiles set done = '{tutadmin,ausref}' where number = 9;
  perform pg_temp.gleich('Ada dazu', pg_temp.global(1, 'make_global', pg_temp.u(9)), 'ok'); perform pg_temp.gleich('zu zweit', pg_temp.st(), 'Dave:globaladmin(admin) Ben:coach(coach) Lea:admin(admin) Nico:mitglied Ada:globaladmin(admin+finanzen)');
  perform pg_temp.gleich('Nachricht, und das Tutorial kommt nochmals', (select string_agg(right(user_id::text, 1) || ' ' || title || ': ' || body, '|') from private.push_queue) || (select done::text from public.profiles where number = 9), '9 Du bist jetzt Globaladmin: Ihr seid jetzt zu zweit. Unten im Reiter Admin steht ein neuer Bereich für dich.{ausref}');
  perform pg_temp.gleich('Ada darf jetzt alles wie Dave', pg_temp.als(9, 'select (public.block_list() is not null)::text'), 'true'), pg_temp.gleich('ein dritter geht nicht', pg_temp.global(1, 'make_global', pg_temp.u(3)) || pg_temp.global(9, 'make_global', pg_temp.u(3)), 'globals_vollglobals_voll'), pg_temp.gleich('der Platz als Admin ist frei', pg_temp.setze(9, 4, '{grau}', '{admin}'), 'ok');
  perform pg_temp.sag('gegenseitig sperren geht nicht', 9, format('public.block_person(%L, true)', pg_temp.u(1)), 'globaladmin'), pg_temp.gleich('auch die Rollen nicht ändern', pg_temp.setze(9, 1, '{black}', '{}'), 'globaladmin');
  -- Auch zu zweit kann einer übergeben: Lea übernimmt von Ada, Dave bleibt
  perform pg_temp.gleich('Ada übergibt an Lea', pg_temp.global(9, 'hand_over', pg_temp.u(3)), 'ok'); perform pg_temp.gleich('wieder zu zweit', pg_temp.st(), 'Dave:globaladmin(admin) Ben:coach(coach) Lea:globaladmin(admin) Nico:admin(admin) Ada:admin(admin+finanzen)');
  -- Wegnehmen: Beide Plätze als Admin sind besetzt, also ist Dave danach keiner mehr. Lea ist ihm gleichgestellt und darf es.
  delete from private.push_queue; insert into private.push_subs (user_id, endpoint, p256dh, auth) values (pg_temp.u(1)::uuid, 'https://fcm.googleapis.com/fcm/send/s27-1', 'B' || repeat('A', 86), repeat('A', 22)); update public.profiles set roles = '{admin,coach}' where number = 1;
  perform pg_temp.gleich('Lea nimmt Dave die Rolle weg', pg_temp.global(3, 'drop_global', pg_temp.u(1)), 'ok_ohne_admin'); perform pg_temp.gleich('Dave ist noch Coach', pg_temp.st(), 'Dave:coach(coach) Ben:coach(coach) Lea:globaladmin(admin) Nico:admin(admin) Ada:admin(admin+finanzen)');
  perform pg_temp.gleich('er erfährt es', (select string_agg(right(user_id::text, 1) || ' ' || title || ': ' || body, '|') from private.push_queue), '1 Du bist nicht mehr Globaladmin: Auch die Rolle Admin hast du nicht mehr, beide Plätze sind besetzt.'), pg_temp.gleich('und darf nichts mehr', pg_temp.global(1, 'drop_global', pg_temp.u(3)) || coalesce(pg_temp.als(1, 'select public.people()::text'), '-'), 'kein_globaladmin-'), pg_temp.gleich('die letzte Globaladmin bleibt', pg_temp.global(3, 'drop_global', pg_temp.u(3)), 'selbst');
  update public.profiles set role = 'mitglied', roles = '{}' where number = 4; delete from private.push_queue; perform pg_temp.gleich('Ada nochmals dazu', pg_temp.global(3, 'make_global', pg_temp.u(9)), 'ok'); perform pg_temp.gleich('mit freiem Platz bleibt sie Admin', pg_temp.global(3, 'drop_global', pg_temp.u(9)), 'ok'); perform pg_temp.gleich('Ada Admin', (select role || roles::text from public.profiles where number = 9), 'admin{admin,finanzen}'), pg_temp.gleich('Nachricht dazu', (select string_agg(body, '|' order by id) from private.push_queue where title like 'Du bist nicht%'), 'Du bist weiterhin Admin.');
  delete from auth.users where email like '%@schritt27'; delete from private.push_queue; delete from public.teams where key in ('grau', 'gold'); update private.saisons set ab = make_timestamptz(extract(year from private.today())::int, 1, 1, 0, 0, 0, 'Europe/Zurich');
end $x$;
-- ---- Schritt 28: Saison mit Abschnitten, Übersicht pro Jahr, MVP und die geheime Wahl ----
create or replace function pg_temp.jahr(d date) returns text language sql as $$ select (extract(year from d)::int + (extract(month from d) >= 6)::int)::text $$;
create or replace function pg_temp.heute(n int default 0) returns date language sql as $$ select (now() at time zone 'Europe/Zurich')::date + n $$;
create or replace function pg_temp.sai28(wer int, id bigint, name text, ab date, pre date default null, sa date default null, pa date default null, we date default null, pl date default null) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_season(%s, %L, %L, %L, %L, %L, %L, %L)', coalesce(id::text, 'null'), name, ab, pre, sa, pa, we, pl)) $$;
create or replace function pg_temp.sn(wer int, id bigint, was text) returns text language sql as $$ select pg_temp.als(wer, format('select (public.season(%s))::jsonb #>> %L', coalesce(id::text, 'null'), '{' || was || '}')) $$;
create or replace function pg_temp.liste(wer int) returns text language sql as $$ select string_agg((x ->> 'name') || case when (x ->> 'jetzt')::boolean then '*' else '' end || case when (x ->> 'weg')::boolean then '-' else '' end, ' ') from jsonb_array_elements(pg_temp.als(wer, 'select public.seasons()::text')::jsonb) x $$;
create or replace function pg_temp.wahl(wer int, team text, wen int) returns text language sql as $$ select pg_temp.als(wer, format('select public.vote_mvp(%L, %L)', team, pg_temp.u(wen))) $$;
create or replace function pg_temp.zettel(wer int) returns text language sql as $$ select coalesce((select string_agg((t ->> 'key') || ':' || (select coalesce(string_agg(split_part(l ->> 'name', ' ', 1), '+'), '') from jsonb_array_elements(t -> 'leute') l), ' ') from jsonb_array_elements(pg_temp.als(wer, 'select public.mvp_ballot()::text')::jsonb -> 'teams') t), '-') $$;
create or replace function pg_temp.hv(wer int) returns text language sql as $$ select coalesce((select (x -> 'wahl' ->> 's') || ' ' || coalesce((select string_agg((t ->> 'key') || case when (t ->> 'done')::boolean then '!' else '?' end, ' ') from jsonb_array_elements(x -> 'wahl' -> 'teams') t), '')
  from jsonb_array_elements(pg_temp.als(wer, 'select public.overview()::text')::jsonb -> 'events') x where x ->> 'title' like 'HV%'), '-') $$;
create or replace function pg_temp.ehre(wer int, id bigint, team text, liste text) returns text language sql as $$ select pg_temp.als(wer, format('select public.save_awards(%s, %L, %L::jsonb)', coalesce(id::text, 'null'), team, liste)) $$;
create or replace function pg_temp.mvp(wer int, id bigint, t text) returns text language sql as $$ select coalesce((select string_agg((m ->> 'name') || '/' || (m ->> 'art'), '+') from jsonb_array_elements(pg_temp.als(wer, format('select public.season(%s)::text', id))::jsonb -> 'teams') x, jsonb_array_elements(x -> 'mvp') m where x ->> 'key' = t), '-') $$;
do $x$
declare h date := pg_temp.heute(); j text; a bigint; b bigint; c bigint; e1 bigint; e2 bigint; e3 bigint; ev bigint; w int; r text; alles text; k bigint; t1 bigint;
begin
  delete from public.events; delete from public.trainings; delete from private.ref_einsaetze; delete from auth.users; delete from private.push_queue; delete from private.frueher; delete from private.saisons;
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set created_at = excluded.created_at;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt28' from generate_series(1, 9) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  update public.profiles set created_at = now() - interval '3 years';
  insert into private.saisons (name, ab, created_at) values ('2019', '2019-01-01 00:00+01', now() - interval '1 year') returning id into a;

  -- Wer darf? Nur Admins mit Code. Die Tabellen und die inneren Funktionen sind zu.
  foreach w in array array[2, 3, 6, 8] loop perform pg_temp.gleich('trägt keine ein: ' || w, pg_temp.sai28(w, null, '2020', '2019-12-07'), 'kein_admin'), pg_temp.sag('löscht keine: ' || w, w, 'public.remove_season(' || a || ')', 'kein_admin'), pg_temp.gleich('ehrt niemanden: ' || w, pg_temp.ehre(w, a, 'grau', '[]'), 'kein_globaladmin'); end loop;
  perform pg_temp.gleich('ohne Anmeldung: ' || q, pg_temp.als(0, 'select ' || q), 'verboten') from unnest(array['public.save_season(null, ''2020'', ''2019-12-07'', null, null, null, null, null)', 'public.remove_season(1)', 'public.seasons()::text', 'public.season(1)::text', 'public.save_awards(1, ''grau'', ''[]'')', 'public.mvp_ballot()::text', 'public.vote_mvp(''grau'', ' || pg_temp.p(4) || ')', 'public.my_season()::text']) q;
  perform pg_temp.gleich('Admin ohne Code: ' || q, pg_temp.ohne_code(9, q), case when q like '%save_awards%' then 'kein_globaladmin' else 'kein_admin' end) from unnest(array['public.save_season(null, ''2020'', ''2019-12-07'', null, null, null, null, null)', 'public.remove_season(' || a || ')', 'public.save_awards(' || a || ', ''grau'', ''[]'')']) q;
  perform pg_temp.gleich('Tabelle zu: ' || q, pg_temp.als(9, 'select count(*)::text from private.' || q), 'verboten') from unnest(array['saisons', 'ehrungen', 'mvp_da', 'mvp_stimmen', 'saison_alt', 'saison_alt_stats']) q;
  perform pg_temp.gleich('innen zu: ' || q, pg_temp.als(9, 'select ' || q), 'verboten') from unnest(array['private.saison_id()::text', '(select count(*) from private.saison_werte(1))::text', '(select count(*) from private.wahl())::text', '(select count(*) from private.mvp_stand(1, ' || pg_temp.p(4) || '))::text', '(select count(*) from private.mvp_leute(1, ''grau''))::text', 'private.mvp_schluss()::text', 'private.mvp_auf()::text']) q;
  perform pg_temp.gleich('es gibt nur noch einen Weg', (select count(*)::text from pg_proc where proname in ('start_season', 'undo_season')), '0');

  -- Was beim Eintragen nicht geht
  foreach r in array array[null, '', '  ', 'Neue Zeit', '1999', '20270', '2027a', '27', '2026/27'] loop perform pg_temp.gleich('Jahr ' || coalesce(r, 'leer'), pg_temp.sai28(1, null, r, '2019-12-07'), 'saison_jahr'); end loop;
  perform pg_temp.gleich('ohne Start', pg_temp.sai28(1, null, '2020', null, '2020-02-01'), 'saison_start');
  perform pg_temp.gleich('Reihenfolge ' || q.n, pg_temp.sai28(1, null, '2020', '2019-12-07', q.d1, q.d2, q.d3, q.d4, q.d5), q.soll) from (values (1, '2019-12-07'::date, null::date, null::date, null::date, null::date, 'saison_folge'), (2, '2019-12-06', null, null, null, null, 'saison_folge'), (3, null, '2020-04-01', null, '2020-03-01', null, 'saison_folge'),
    (4, '2020-02-01', '2020-04-01', '2020-06-27', '2020-08-09', '2020-08-09', 'saison_folge'), (5, null, null, null, null, '2019-12-01', 'saison_folge'), (6, '2020-02-01', '2020-04-01', '2020-06-27', '2020-08-09', '2021-01-01', 'saison_passt')) q(n, d1, d2, d3, d4, d5, soll);
  perform pg_temp.gleich('zu früh für das Jahr', pg_temp.sai28(1, null, '2020', '2019-05-31'), 'saison_passt'), pg_temp.gleich('zu spät für das Jahr', pg_temp.sai28(1, null, '2020', '2020-07-01'), 'saison_passt'), pg_temp.gleich('viel zu weit weg', pg_temp.sai28(1, null, '2095', '2094-12-01'), 'saison_passt');
  perform pg_temp.gleich('gibt es schon, auch mit Leerzeichen', pg_temp.sai28(1, null, ' 2019 ', '2018-12-01'), 'saison_gibt_es'), pg_temp.gleich('unbekannte ändern', pg_temp.sai28(1, 0, '2020', '2019-12-07'), 'saison_gibts_nicht'), pg_temp.sag('unbekannte löschen', 1, 'public.remove_season(0)', 'saison_gibts_nicht'), pg_temp.sag('keine löschen', 1, 'public.remove_season(null)', 'saison_gibts_nicht');
  perform pg_temp.gleich('2020 vor 2019', pg_temp.sai28(1, null, '2018', '2018-06-01'), 'ok'); perform pg_temp.gleich('ändern', pg_temp.sai28(1, (select id from private.saisons where name = '2018'), '2018', '2018-06-30'), 'ok');
  update private.saisons set ab = '2019-06-15 00:00+02' where id = a; perform pg_temp.gleich('beginnt vor der Saison davor', pg_temp.sai28(1, null, '2020', '2019-06-10'), 'saison_reihe'), pg_temp.gleich('beginnt am gleichen Tag', pg_temp.sai28(1, null, '2020', '2019-06-15'), 'saison_reihe'); update private.saisons set ab = '2019-01-01 00:00+01' where id = a;
  perform pg_temp.sag('eine alte bleibt', 1, 'public.remove_season(' || a || ')', 'saison_fest'); perform pg_temp.sag('die eben eingetragene geht wieder', 1, 'public.remove_season(' || (select id from private.saisons where name = '2018') || ')', 'ok'); perform pg_temp.sag('die letzte nie', 1, 'public.remove_season(' || a || ')', 'saison_fest');
  perform pg_temp.gleich('nichts übrig', (select string_agg(name, ',') from private.saisons), '2019');

  -- Eine Saison, die läuft: Alles zählt ab der Offseason. Eine geplante beginnt von selbst.
  j := pg_temp.jahr(h - 40);
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Eins', 'Bern', now() - interval '10 days', now()) returning id into e1;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'gold', '{gold}', 'Zwei', 'Bern', now() - interval '60 days', now()) returning id into e2;
  insert into public.event_votes (event_id, user_id, coming) select e1, pg_temp.u(x)::uuid, true from unnest(array[3, 4, 7]) x; insert into public.event_votes (event_id, user_id, coming) select e2, pg_temp.u(x)::uuid, true from unnest(array[3, 5]) x;
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e1, 'grau', 'Hawks', 6, 8), (pg_temp.g(3)::uuid, e2, 'gold', 'Seagulls', 7, 7), (pg_temp.g(4)::uuid, e2, 'gold', 'Offen', null, null);
  insert into private.spiel_stats (spiel_id, user_id, td, xp1, xp2, ints, flag, sack, saf) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1, 0, 0, 3, 0, 0), (pg_temp.g(1)::uuid, pg_temp.u(4)::uuid, 1, 0, 2, 1, 0, 0, 0), (pg_temp.g(2)::uuid, pg_temp.u(3)::uuid, 1, 0, 0, 0, 1, 0, 0), (pg_temp.g(2)::uuid, pg_temp.u(7)::uuid, 0, 0, 0, 0, 5, 1, 1),
    (pg_temp.g(3)::uuid, pg_temp.u(5)::uuid, 1, 1, 0, 0, 0, 0, 0), (pg_temp.g(3)::uuid, pg_temp.u(3)::uuid, 0, 0, 0, 2, 0, 0, 0);
  insert into public.trainings (team, teams, starts_at, ends_at, place, checked_at) values ('grau', '{grau}', now() - interval '6 days', now() - interval '6 days' + interval '1 hour', 'A', now()) returning id into t1; insert into public.votes (training_id, user_id, coming) values (t1, pg_temp.u(3)::uuid, true);
  insert into public.trainings (team, teams, starts_at, ends_at, place, checked_at) values ('grau', '{grau}', now() - interval '50 days', now() - interval '50 days' + interval '1 hour', 'B', now());
  perform pg_temp.gleich('vorher zählt alles', pg_temp.tacho(3) || pg_temp.ich(3, 'year') || pg_temp.ich(3, 'me,rec'), '{"mine": 1, "total": 2}2019[1, 1, 1]'); alles := pg_temp.menge();
  perform pg_temp.gleich('ohne Abschnitte: nur der Name', pg_temp.sai(3, 'name') || coalesce(pg_temp.sai(3, 'phase'), '-') || (pg_temp.sai(3, 'id')::bigint = a), '2019-true');
  perform pg_temp.gleich('eintragen, mit Datum in der Vergangenheit', pg_temp.sai28(1, null, ' ' || j || ' ', h - 40), 'ok'); select id into b from private.saisons where name = j;
  perform pg_temp.gleich('beginnt um Mitternacht in der Schweiz', (select to_char(ab at time zone 'Europe/Zurich', 'YYYY-MM-DD HH24:MI') from private.saisons where id = b), (h - 40)::text || ' 00:00');
  perform pg_temp.gleich('gelöscht ist nichts', pg_temp.menge(), alles), pg_temp.gleich('zählt ab dann', pg_temp.tacho(3) || pg_temp.ich(3, 'year') || pg_temp.ich(3, 'me,rec') || pg_temp.ich(3, 'me,days') || '/' || pg_temp.ich(3, 'me,days_all'), '{"mine": 1, "total": 1}' || j || '[1, 1, 0]1/2');
  perform pg_temp.gleich('Abschnitt', pg_temp.sai(3, 'phase'), 'off');
  -- geplant: Mitglieder sehen sie noch nicht, und nichts ändert sich. An ihrem Tag läuft sie von selbst.
  insert into private.saisons (name, ab, phasen) values ((j::int + 1)::text, ((h + 1)::timestamp) at time zone 'Europe/Zurich', true) returning id into c;
  perform pg_temp.gleich('Mitglied', pg_temp.liste(3), j || '* 2019'), pg_temp.gleich('Vorstand', pg_temp.liste(6), (j::int + 1) || ' ' || j || '* 2019'), pg_temp.gleich('Admin, mit dem was sich löschen lässt', pg_temp.liste(1), (j::int + 1) || '- ' || j || '*- 2019'), pg_temp.gleich('Admin ohne Code wie ein Mitglied', (select string_agg(x ->> 'name', ' ') from jsonb_array_elements(pg_temp.ohne_code(9, 'public.seasons()::text')::jsonb) x), j || ' 2019');
  perform pg_temp.gleich('läuft noch nicht', pg_temp.sai(3, 'name') || coalesce(pg_temp.sn(3, c, 'name'), '-') || coalesce(pg_temp.sn(9, c, 'name'), '-') || private.saison_von(now()), j || '--' || j);
  update private.saisons set ab = now() where id = c; perform pg_temp.gleich('jetzt schon', pg_temp.sai(3, 'name') || pg_temp.tacho(3) || pg_temp.sn(3, c, 'jetzt') || pg_temp.sn(3, b, 'jetzt'), (j::int + 1) || '{"mine": 0, "total": 0}truefalse');
  perform pg_temp.sag('wieder löschen', 1, 'public.remove_season(' || c || ')', 'ok'); perform pg_temp.gleich('wie vorher', pg_temp.sai(3, 'name') || pg_temp.tacho(3), j || '{"mine": 1, "total": 1}');
  -- in die Zukunft verschieben geht nur, wenn eine andere läuft
  update private.saisons set ab = now() + interval '90 days', name = (j::int + 1)::text where id = a; perform pg_temp.gleich('sonst liefe keine', pg_temp.sai28(1, b, j, h + 1), case when h + 1 <= make_date(j::int, 6, 30) then 'saison_luecke' else 'saison_passt' end); perform pg_temp.sag('auch nicht löschen', 1, 'public.remove_season(' || b || ')', 'saison_luecke'); update private.saisons set ab = '2019-01-01 00:00+01', name = '2019' where id = a;
  -- nach 7 Tagen lässt sie sich nicht mehr löschen, ändern aber schon
  update private.saisons set created_at = now() - interval '7 days' where id = b; perform pg_temp.sag('fest', 1, 'public.remove_season(' || b || ')', 'saison_fest'), pg_temp.gleich('nicht mehr zum Löschen', pg_temp.liste(1), j || '* 2019'), pg_temp.gleich('ändern geht', pg_temp.sai28(1, b, j, h - 41), 'ok'); perform pg_temp.gleich('geändert', pg_temp.sai(3, 'ab')::timestamptz::text, (((h - 41)::timestamp) at time zone 'Europe/Zurich')::text);
  perform pg_temp.gleich('die alte Saison mit eigenem Namen behält ihn', (select pg_temp.sai28(1, a, '2019', '2019-01-01')), 'ok'); update private.saisons set name = 'Früher' where id = a; perform pg_temp.gleich('auch so', pg_temp.sai28(1, a, 'Früher', '2019-01-02') || pg_temp.sai28(1, a, 'Anders', '2019-01-02') || pg_temp.sai28(1, a, '2019', '2019-01-01'), 'oksaison_jahrok');

  -- Die sechs Abschnitte. Was kein Datum hat, wird übersprungen.
  perform pg_temp.gleich('Abschnitt ' || q.soll || q.n, (select private.saison_phase((s.id, s.name, s.ab, s.created_at, q.d1, q.d2, q.d3, q.d4, q.d5, true, null)::private.saisons) from private.saisons s where s.id = b), q.soll) from (values
    (1, h + 1, h + 2, h + 3, h + 4, h + 5, 'off'), (2, h, h + 2, h + 3, h + 4, h + 5, 'pre'), (3, h - 1, h, h + 3, h + 4, h + 5, 'saison'), (4, h - 2, h - 1, h, h + 4, h + 5, 'pause'), (5, h - 3, h - 2, h - 1, h, h + 5, 'weiter'), (6, h - 4, h - 3, h - 2, h - 1, h, 'playoffs'), (7, h - 90, h - 80, h - 70, h - 60, h - 50, 'playoffs'),
    (8, null, null, null, null, null, 'off'), (9, null, h - 5, null, null, h + 9, 'saison'), (10, h - 9, null, null, null, h + 9, 'pre'), (11, null, null, h, null, null, 'pause')) q(n, d1, d2, d3, d4, d5, soll);

  -- Die Übersicht: alle sehen alles, ausser den Kennungen
  perform pg_temp.gleich('Teams', (select string_agg((x ->> 'key') || (x ->> 'rec') || jsonb_array_length(x -> 'games') || jsonb_array_length(x -> 'leute'), ' ') from jsonb_array_elements(pg_temp.sn(5, b, 'teams')::jsonb) x where x ->> 'key' in ('black', 'grau', 'gold')), 'black[0, 0, 0]00 grau[1, 1, 0]23 gold[0, 0, 0]00');
  perform pg_temp.gleich('Leute von Grey', (select string_agg(concat_ws(' ', x ->> 'name', x ->> 'number', x ->> 'td', x ->> 'xp1', x ->> 'xp2', x ->> 'int', x ->> 'flag', x ->> 'sack', x ->> 'saf'), ', ' order by x ->> 'i') from jsonb_array_elements(pg_temp.sn(8, b, 'teams')::jsonb) t, jsonb_array_elements(t -> 'leute') x where t ->> 'key' = 'grau'), 'Lea Muster 3 3 1 0 0 4 0 0, Mia Weiss 7 0 0 0 0 5 1 1, Nico Beispiel 4 1 0 2 1 0 0 0');
  perform pg_temp.gleich('Spiele, die neusten zuerst, in der Reihenfolge des Tages', (select string_agg((x ->> 'vs') || (x ->> 'us') || (x ->> 'them') || (x ->> 'day'), ',') from jsonb_array_elements(pg_temp.sn(3, b, 'teams')::jsonb) t, jsonb_array_elements(t -> 'games') x where t ->> 'key' = 'grau'), 'Lions2012' || (h - 10) || ',Hawks68' || (h - 10));
  perform pg_temp.gleich('die Saison davor', (select string_agg((x ->> 'key') || (x ->> 'rec') || jsonb_array_length(x -> 'leute'), ' ') from jsonb_array_elements(pg_temp.sn(3, a, 'teams')::jsonb) x where x ->> 'key' in ('grau', 'gold')), 'grau[0, 0, 0]0 gold[0, 0, 1]2');
  perform pg_temp.gleich('keine Kennungen', (position('00000000-0000' in pg_temp.als(3, 'select public.season(' || b || ')::text')) + position('00000000-0000' in pg_temp.als(2, 'select public.season(' || b || ')::text')) + position('00000000-0000' in pg_temp.als(6, 'select public.season(' || b || ')::text')))::text, '0');
  update public.profiles set blocked_at = now() where number = 7; perform pg_temp.gleich('Gesperrte fehlen', (position('Mia' in pg_temp.als(3, 'select public.season(' || b || ')::text')))::text, '0'), pg_temp.gleich('und sehen nichts', coalesce(pg_temp.als(7, 'select public.season(' || b || ')::text'), '-') || coalesce(pg_temp.als(7, 'select public.seasons()::text'), '-') || coalesce(pg_temp.als(7, 'select public.mvp_ballot()::text'), '-'), '---'); update public.profiles set blocked_at = null where number = 7;
  update public.profiles set teams = '{white}', team = 'white' where number = 7; perform pg_temp.gleich('wer das Team wechselt, bleibt in seiner Saison stehen', (position('Mia' in pg_temp.als(3, 'select public.season(' || b || ')::text')) > 0)::text, 'true'), pg_temp.gleich('auch als Bestwert: Lea ist beim Flag Pull nicht vorne', pg_temp.top(3), 'td:grau xp1:grau'); update public.profiles set teams = '{grau}', team = 'grau' where number = 7;
  update public.events set cancelled = true where id = e1; perform pg_temp.gleich('abgesagter Gameday zählt nicht', (select x ->> 'rec' from jsonb_array_elements(pg_temp.sn(3, b, 'teams')::jsonb) x where x ->> 'key' = 'grau'), '[0, 0, 0]'); update public.events set cancelled = false where id = e1;
  perform pg_temp.gleich('unbekannt', coalesce(pg_temp.sn(3, 0, 'name'), '-') || coalesce(pg_temp.sn(3, null, 'name'), '-'), '--');

  -- Von Hand eintragen: nur bei Saisons, die vorbei sind
  perform pg_temp.gleich('läuft noch', pg_temp.ehre(1, b, 'grau', '[]'), 'saison_laeuft'), pg_temp.gleich('unbekannte Saison', pg_temp.ehre(1, 0, 'grau', '[]'), 'saison_gibts_nicht'), pg_temp.gleich('unbekanntes Team', pg_temp.ehre(1, a, 'nix', '[]'), 'team_weg');
  perform pg_temp.gleich('Liste ' || q, pg_temp.ehre(1, a, 'grau', q), s) from (values ('{}', 'ehrung_falsch'), ('null', 'ehrung_falsch'), ('[1]', 'ehrung_falsch'), ('[{"platz":4,"name":"Zoë Köhler"}]', 'ehrung_falsch'), ('[{"name":"Zoë Köhler"}]', 'ehrung_falsch'), ('[{"platz":1,"name":"Zoë Köhler"},{"platz":1,"name":"Tim Kurz"}]', 'ehrung_falsch'), ('[{"platz":0,"name":" x "}]', 'name'), ('[{"platz":0}]', 'name'),
    ('[{"platz":0,"name":"' || repeat('x', 41) || '"}]', 'name'), ('[{"platz":0,"id":"kein"}]', 'person_weg'), ('[{"platz":0,"id":"99999999-0000-4000-8000-000000000009"}]', 'person_weg'), ('[{"platz":1,"name":"Tim Kurz"},{"platz":2,"name":" tim  kurz "}]', 'ehrung_doppelt'), ('[{"platz":1,"id":"' || pg_temp.u(3) || '"},{"platz":3,"id":"' || pg_temp.u(3) || '"}]', 'ehrung_doppelt')) v(q, s);
  perform pg_temp.gleich('nichts gespeichert', (select count(*)::text from private.ehrungen), '0');
  perform pg_temp.gleich('MVP und beste drei', pg_temp.ehre(1, a, 'gold', '[{"platz":0,"id":"' || pg_temp.u(3) || '"},{"platz":2,"id":"' || pg_temp.u(3) || '"},{"platz":1,"name":"  Zoë   Köhler "},{"platz":3,"id":"' || pg_temp.u(5) || '"}]'), 'ok');
  perform pg_temp.gleich('alle sehen es', (select (x ->> 'mvp') || (select string_agg((q ->> 'platz') || (q ->> 'name') || coalesce(q ->> 'i', '-') || coalesce(q ->> 'number', '-'), ',') from jsonb_array_elements(x -> 'best') q) from jsonb_array_elements(pg_temp.sn(4, a, 'teams')::jsonb) x where x ->> 'key' = 'gold'), '[{"i": 1, "id": null, "art": "hand", "name": "Lea Muster", "photo": null, "number": 3}]1Zoë Köhler--,2Lea Muster13,3Ole Probe25');
  perform pg_temp.gleich('Globaladmins bekommen die Kennung, zum Ändern', (select x #>> '{mvp,0,id}' from jsonb_array_elements(pg_temp.sn(1, a, 'teams')::jsonb) x where x ->> 'key' = 'gold'), pg_temp.u(3)), pg_temp.gleich('ohne Code nicht, und Admins auch nicht', (position(pg_temp.u(3) in pg_temp.ohne_code(1, 'public.season(' || a || ')::text')) + position(pg_temp.u(3) in pg_temp.als(9, 'select public.season(' || a || ')::text')))::text, '0');
  perform pg_temp.gleich('auf der eigenen Seite', pg_temp.ich(3, 'me,mvp') || pg_temp.ich(5, 'me,mvp'), '[{"s": "2019", "name": "Team Gold", "team": "gold"}][]');
  perform pg_temp.gleich('die neue Liste ersetzt die alte', pg_temp.ehre(1, a, 'gold', '[{"platz":0,"name":"Tim Kurz"}]') || pg_temp.mvp(3, a, 'gold'), 'okTim Kurz/hand'); perform pg_temp.gleich('nur noch eine', (select count(*)::text from private.ehrungen), '1'); perform pg_temp.gleich('leer geht auch', pg_temp.ehre(1, a, 'gold', '[]') || pg_temp.mvp(3, a, 'gold'), 'ok-'); perform pg_temp.gleich('keine mehr', (select count(*)::text from private.ehrungen), '0');
end $x$;

-- Die geheime Wahl. b ist zu Ende, c läuft seit 40 Tagen, die HV ist in 5 Tagen.
do $x$
declare h date := pg_temp.heute(); j text; a bigint; b bigint; c bigint; ev bigint; e1 bigint; r text; k bigint; w int; vorher text;
begin
  delete from public.events; delete from public.trainings; delete from private.saisons; delete from private.frueher; j := pg_temp.jahr(h - 40);
  insert into private.saisons (name, ab, phasen, created_at) values ((j::int - 2)::text, now() - interval '3 years', false, now() - interval '1 year') returning id into a; insert into private.saisons (name, ab, phasen, created_at) values ((j::int - 1)::text, now() - interval '405 days', true, now() - interval '1 year') returning id into b; insert into private.saisons (name, ab, phasen, created_at) values (j, now() - interval '40 days', true, now() - interval '1 year') returning id into c;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Final', 'Bern', now() - interval '60 days', now()) returning id into e1; insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12);
  insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(1)::uuid, pg_temp.u(5)::uuid, 3); -- Ole spielt bei Gold, hat aber für Grey Stats
  perform pg_temp.gleich('ohne HV keine Wahl', pg_temp.zettel(4) || pg_temp.wahl(4, 'grau', 3), '-mvp_zu');
  insert into public.events (kind, title, place, starts_at) values ('hv', 'Vorstandssitzung', 'Bern', now() + interval '3 days'), ('hv', 'HV abgesagt', 'Bern', now() + interval '2 days'), ('event', 'HV Vorbereitung', 'Bern', now() + interval '1 day'); update public.events set cancelled = true where title = 'HV abgesagt';
  perform pg_temp.gleich('eine Sitzung, eine abgesagte HV und ein anderes Event zählen nicht', pg_temp.zettel(4), '-'); delete from public.events where kind <> 'gameday';
  insert into public.events (kind, title, place, starts_at, signup_until) values ('hv', 'HV Blackbucks', 'Bern', now() + interval '144 days', h + 100) returning id into ev;
  perform pg_temp.gleich('mehr als ein halbes Jahr nach dem Saisonende: nicht für diese HV', pg_temp.zettel(4) || pg_temp.hv(4), '--'); update public.events set starts_at = now() + interval '142 days' where id = ev; perform pg_temp.gleich('knapp davor: schon', pg_temp.zettel(4), 'grau:Ben+Lea+Mia+Ole');
  update public.events set starts_at = now() + interval '5 days', signup_until = h + 3 where id = ev;
  foreach r in array array['Hauptversammlung', 'hv 2027', 'HV27', 'GV Blackbucks', 'Mitgliederversammlung'] loop update public.events set title = r where id = ev; perform pg_temp.gleich('gilt als HV: ' || r, pg_temp.zettel(4), 'grau:Ben+Lea+Mia+Ole'); end loop;
  foreach r in array array['Vorstandssitzung', 'Coachversammlung', 'Fest'] loop update public.events set title = r where id = ev; perform pg_temp.gleich('gilt nicht als HV: ' || r, pg_temp.zettel(4), '-'); end loop; update public.events set title = 'HV Blackbucks' where id = ev;

  -- Auf der Karte der HV: für welche Teams. Der Wahlzettel: das eigene Team, ohne sich selbst, mit allen, die für das Team gespielt haben.
  perform pg_temp.gleich('Karte', pg_temp.hv(4) || '|' || pg_temp.hv(3) || '|' || pg_temp.hv(8), (j::int - 1) || ' grau?|' || (j::int - 1) || ' grau? gold?|' || (j::int - 1) || ' '), pg_temp.gleich('Lea wählt in beiden Teams', pg_temp.zettel(3), 'grau:Ben+Mia+Nico+Ole gold:Ben+Ole'), pg_temp.gleich('ohne Team kein Zettel', pg_temp.zettel(8), '-');
  perform pg_temp.gleich('nur bei der HV', (select count(*)::text from jsonb_array_elements(pg_temp.evs(4)) x where x ->> 'wahl' is not null), '1');
  -- Was nicht geht
  perform pg_temp.gleich('zuerst für die HV anmelden', pg_temp.wahl(4, 'grau', 3), 'mvp_hv'); insert into public.event_votes (event_id, user_id, coming) values (ev, pg_temp.u(4)::uuid, false); perform pg_temp.gleich('wer absagt, wählt auch nicht', pg_temp.wahl(4, 'grau', 3), 'mvp_hv');
  insert into public.event_votes (event_id, user_id, coming) select ev, pg_temp.u(n)::uuid, true from unnest(array[1, 2, 3, 4, 5, 7, 8, 9]) n on conflict (event_id, user_id) do update set coming = true;
  perform pg_temp.gleich('fremdes Team', pg_temp.wahl(4, 'gold', 5), 'mvp_team'), pg_temp.gleich('gar kein Team', pg_temp.wahl(4, null, 5) || pg_temp.wahl(8, 'grau', 3) || pg_temp.wahl(4, 'nix', 3), 'mvp_teammvp_teammvp_team'), pg_temp.gleich('sich selbst', pg_temp.wahl(4, 'grau', 4), 'mvp_selbst');
  perform pg_temp.gleich('jemand aus einem anderen Team', pg_temp.wahl(4, 'grau', 1), 'mvp_person'), pg_temp.sag('niemanden', 4, 'public.vote_mvp(''grau'', null)', 'mvp_person'), pg_temp.gleich('nichts gezählt', (select count(*)::text from private.mvp_da) || (select count(*) from private.mvp_stimmen), '00');
  update public.profiles set blocked_at = now() where number = 7; perform pg_temp.gleich('Gesperrte stehen nicht zur Wahl', pg_temp.zettel(4) || pg_temp.wahl(4, 'grau', 7), 'grau:Ben+Lea+Olemvp_person'), pg_temp.gleich('und wählen nicht', pg_temp.wahl(7, 'grau', 4), 'mvp_zu'); update public.profiles set blocked_at = null where number = 7;

  -- Wählen: einmal pro Team
  perform pg_temp.gleich('Nico wählt Lea', pg_temp.wahl(4, 'grau', 3), 'ok'); perform pg_temp.gleich('zweimal geht nicht', pg_temp.wahl(4, 'grau', 3) || pg_temp.wahl(4, 'grau', 7), 'mvp_schonmvp_schon'), pg_temp.gleich('auf der Karte steht: erledigt', pg_temp.hv(4) || pg_temp.zettel(4), (j::int - 1) || ' grau!-');
  update public.profiles set teams = '{gold}', team = 'gold' where number = 4; perform pg_temp.gleich('das Team wechseln gibt keine zweite Stimme', pg_temp.wahl(4, 'gold', 5) || pg_temp.hv(4), 'mvp_schon' || (j::int - 1) || ' gold!'); update public.profiles set teams = '{grau}', team = 'grau' where number = 4;
  perform pg_temp.gleich('Lea bei Grey', pg_temp.wahl(3, 'grau', 7), 'ok'); perform pg_temp.gleich('Gold ist noch offen', pg_temp.zettel(3) || pg_temp.hv(3), 'gold:Ben+Ole' || (j::int - 1) || ' grau! gold?'), pg_temp.gleich('Lea bei Gold', pg_temp.wahl(3, 'gold', 2), 'ok'); perform pg_temp.gleich('beide erledigt', pg_temp.zettel(3), '-');
  perform pg_temp.gleich('Mia wählt Lea, Ben wählt Lea', pg_temp.wahl(7, 'grau', 3) || pg_temp.wahl(2, 'grau', 3), 'okok');

  -- Geheim: Niemand sieht, wer wen gewählt hat, und auch keine Zwischenstände. In der Datenbank steht nur, wer gewählt hat, und wie viele Stimmen es sind.
  perform pg_temp.gleich('zwei Listen ohne Verbindung', (select string_agg(column_name, ',' order by table_name, ordinal_position) from information_schema.columns where table_schema = 'private' and table_name in ('mvp_da', 'mvp_stimmen')), 'saison_id,team,user_id,saison_id,team,kandidat,n');
  perform pg_temp.gleich('gezählt', (select string_agg(team || right(kandidat::text, 1) || ':' || n, ' ' order by team, kandidat) from private.mvp_stimmen), 'gold2:1 gold3:0 gold5:0 grau2:0 grau3:3 grau4:0 grau5:0 grau7:1');
  perform pg_temp.gleich('auch der Speicher verrät nichts: alle Zeilen gleich alt', (select count(distinct xmin::text)::text from private.mvp_da) || (select count(distinct xmin::text) from private.mvp_stimmen), '11');
  foreach w in array array[1, 2, 3, 4, 6, 9] loop
    r := concat(pg_temp.als(w, 'select public.season(' || b || ')::text'), pg_temp.als(w, 'select public.overview()::text'), pg_temp.als(w, 'select public.mvp_ballot()::text'), pg_temp.als(w, 'select public.my_season()::text'));
    perform pg_temp.gleich('kein Zwischenstand für ' || w, (r like '%stimme%' or r like '%kandidat%')::text || (select string_agg(x ->> 'mvp', '') from jsonb_array_elements(pg_temp.sn(w, b, 'teams')::jsonb) x where x ->> 'key' in ('grau', 'gold')), 'false[][]');
  end loop;
  perform pg_temp.gleich('wie viele gewählt haben, sehen nur Admins und Vorstand', (select string_agg((x ->> 'key') || (x ->> 'da'), ' ') from jsonb_array_elements(pg_temp.sn(9, b, 'teams')::jsonb) x where x ->> 'key' in ('grau', 'gold')) || (select string_agg((x ->> 'key') || (x ->> 'da'), ' ') from jsonb_array_elements(pg_temp.sn(6, b, 'teams')::jsonb) x where x ->> 'key' = 'grau')
    || (select string_agg(coalesce(x ->> 'da', '-'), '') from jsonb_array_elements(pg_temp.sn(2, b, 'teams')::jsonb) x where x ->> 'key' in ('grau', 'gold')), 'grau[4, 4] gold[1, 3]grau[4, 4]--'), pg_temp.gleich('dass sie läuft, sehen alle', (pg_temp.sn(4, b, 'wahl') is not null)::text || (pg_temp.sn(4, c, 'wahl') is null), 'truetrue');
  perform pg_temp.gleich('von Hand geht der MVP jetzt nicht', pg_temp.ehre(1, b, 'grau', '[{"platz":0,"id":"' || pg_temp.u(2) || '"}]') || pg_temp.ehre(1, b, 'gold', '[{"platz":0,"name":"Tim Kurz"}]'), 'mvp_laeuftmvp_laeuft'), pg_temp.gleich('die besten drei schon', pg_temp.ehre(1, b, 'grau', '[{"platz":1,"id":"' || pg_temp.u(4) || '"}]'), 'ok');
  -- Absagen, verschieben und wieder zusagen ändert an der Stimme nichts
  update public.event_votes set coming = false where event_id = ev and user_id = pg_temp.u(4)::uuid; update public.event_votes set coming = true where event_id = ev and user_id = pg_temp.u(4)::uuid; perform pg_temp.gleich('immer noch nur eine', pg_temp.wahl(4, 'grau', 7), 'mvp_schon');
  delete from public.events where id = ev; perform private.mvp_schluss(); perform pg_temp.gleich('HV gelöscht: Die Stimmen bleiben', (select sum(n)::text from private.mvp_stimmen) || pg_temp.wahl(5, 'gold', 3), '5mvp_zu');
  insert into public.events (kind, title, place, starts_at) values ('hv', 'HV Blackbucks', 'Bern', now() + interval '6 days') returning id into ev; perform pg_temp.gleich('ohne Anmeldung für die HV können alle wählen', pg_temp.wahl(5, 'gold', 3), 'ok'); perform pg_temp.gleich('wer schon hat, weiterhin nicht', pg_temp.wahl(4, 'grau', 7) || pg_temp.wahl(3, 'gold', 5), 'mvp_schonmvp_schon');

  -- Die HV beginnt: Der MVP steht fest, alles andere ist weg
  perform private.mvp_schluss(); perform pg_temp.gleich('vorher nicht', (select count(*)::text from private.ehrungen where platz = 0), '0'); update public.events set starts_at = now() - interval '1 minute' where id = ev;
  perform pg_temp.gleich('sofort zu', pg_temp.wahl(1, 'black', 9) || pg_temp.zettel(1), 'mvp_zu-'); perform pg_temp.als(4, 'select public.seasons()::text');
  perform pg_temp.gleich('Lea ist MVP von Grey, vom Team gewählt', pg_temp.mvp(4, b, 'grau'), 'Lea Muster/wahl'), pg_temp.gleich('bei Gold nur 2 Stimmen: niemand', pg_temp.mvp(4, b, 'gold'), '-'), pg_temp.gleich('Stimmen und Wählende gelöscht', (select count(*)::text from private.mvp_da) || (select count(*) from private.mvp_stimmen), '00');
  perform pg_temp.gleich('auf Leas Seite', pg_temp.ich(3, 'me,mvp'), '[{"s": "' || (j::int - 1) || '", "name": "Team Grey", "team": "grau"}]'), pg_temp.gleich('die besten drei von Hand bleiben', (select x #>> '{best,0,name}' from jsonb_array_elements(pg_temp.sn(4, b, 'teams')::jsonb) x where x ->> 'key' = 'grau'), 'Nico Beispiel');
  perform pg_temp.gleich('einen gewählten MVP ändert niemand', pg_temp.ehre(1, b, 'grau', '[{"platz":0,"id":"' || pg_temp.u(2) || '"}]') || pg_temp.ehre(1, b, 'grau', '[]') || pg_temp.mvp(4, b, 'grau'), 'mvp_gewaehltokLea Muster/wahl'), pg_temp.gleich('wo keiner gewählt ist, geht es von Hand', pg_temp.ehre(1, b, 'gold', '[{"platz":0,"id":"' || pg_temp.u(5) || '"}]') || pg_temp.mvp(4, b, 'gold'), 'okOle Probe/hand');
  update public.events set starts_at = now() + interval '5 days' where id = ev; perform pg_temp.gleich('auch wenn die HV danach verschoben wird, geht sie nicht wieder auf', pg_temp.zettel(1) || pg_temp.wahl(1, 'black', 9), '-mvp_zu');

  -- Gleichstand: zwei sind es beide, drei niemand. Von Hand eingetragen: Das Team wählt nicht mehr.
  delete from private.ehrungen; update private.saisons set mvp_zu = null where id = b; insert into private.mvp_stimmen values (b, 'grau', pg_temp.u(3)::uuid, 2), (b, 'grau', pg_temp.u(4)::uuid, 2), (b, 'grau', pg_temp.u(7)::uuid, 1), (b, 'gold', pg_temp.u(2)::uuid, 1), (b, 'gold', pg_temp.u(3)::uuid, 1), (b, 'gold', pg_temp.u(5)::uuid, 1), (b, 'black', pg_temp.u(9)::uuid, 0);
  update public.events set starts_at = now() where id = ev; delete from private.push_queue; r := (select vapid_public from private.push_config where id = 1); update private.push_config set vapid_public = 'x' where id = 1; perform private.push_tick(); update private.push_config set vapid_public = r where id = 1; perform pg_temp.gleich('Gleichstand', pg_temp.mvp(4, b, 'grau') || ' ' || pg_temp.mvp(4, b, 'gold') || ' ' || pg_temp.mvp(4, b, 'black'), 'Lea Muster/wahl+Nico Beispiel/wahl - -');
  delete from private.ehrungen; update private.saisons set mvp_zu = null where id = b; update public.events set starts_at = now() + interval '5 days' where id = ev; insert into private.ehrungen (saison_id, team, platz, name, art) values (b, 'grau', 0, 'Tim Kurz', 'hand');
  perform pg_temp.gleich('schon eingetragen', pg_temp.zettel(3) || pg_temp.hv(4) || '|' || pg_temp.wahl(4, 'grau', 3), 'gold:Ben+Ole' || (j::int - 1) || ' |mvp_zu');
  -- Gibt es keine HV, ist nach einem halben Jahr Schluss
  delete from public.events where id = ev; insert into private.mvp_stimmen values (b, 'gold', pg_temp.u(2)::uuid, 3); insert into private.mvp_da values (b, 'gold', pg_temp.u(5)::uuid); update private.saisons set ab = now() - interval '182 days' where id = c; perform private.mvp_schluss(); perform pg_temp.gleich('noch nicht', (select count(*)::text from private.mvp_da), '1');
  update private.saisons set ab = now() - interval '183 days' where id = c; perform private.mvp_schluss(); perform pg_temp.gleich('dann schon', (select count(*)::text from private.mvp_da) || pg_temp.mvp(4, b, 'gold'), '0Ben Coach/wahl'); update private.saisons set ab = now() - interval '40 days' where id = c;
  -- Wird die laufende Saison gelöscht, ist die davor wieder offen, ausser jemand ist gewählt
  update private.saisons set created_at = now(), mvp_zu = null where id = c; perform pg_temp.sag('löschen', 1, 'public.remove_season(' || c || ')', 'ok'); perform pg_temp.gleich('gewählt bleibt gewählt', (select (mvp_zu is not null)::text from private.saisons where id = b), 'true'); delete from private.ehrungen; perform private.mvp_auf(); perform pg_temp.gleich('sonst wieder offen', (select (mvp_zu is null)::text from private.saisons where id = b) || (select mvp_zu is not null from private.saisons where id = a), 'truetrue');

  -- Der Hinweis für Admins: Damit die Wahl aufgeht, braucht es zuerst die neue Saison
  update private.saisons set ab = now() - interval '300 days' where id = b; insert into public.events (kind, title, place, starts_at) values ('hv', 'HV Blackbucks', 'Bern', now() + interval '50 days') returning id into ev;
  perform pg_temp.gleich('Hinweis nur für Admins', concat_ws(',', (pg_temp.evs(9) -> 0 ->> 'neu'), (pg_temp.evs(1) -> 0 ->> 'neu'), coalesce(pg_temp.evs(6) -> 0 ->> 'neu', '-'), coalesce(pg_temp.evs(4) -> 0 ->> 'neu', '-')), 'true,true,-,-');
  insert into private.saisons (name, ab, phasen) values (j, now() + interval '20 days', true) returning id into c; perform pg_temp.gleich('ist sie geplant, braucht es ihn nicht', coalesce(pg_temp.evs(9) -> 0 ->> 'neu', '-'), '-'); delete from private.saisons where id = c; update public.events set starts_at = now() + interval '101 days' where id = ev; perform pg_temp.gleich('und nicht zu früh', coalesce(pg_temp.evs(9) -> 0 ->> 'neu', '-'), '-');
  delete from public.events;
end $x$;

-- Nach zwei Jahren verschwinden die Gamedays, Bilanz und Stats der Saison bleiben. Konten und Teams lassen sich weiter löschen.
do $x$
declare a bigint; b bigint; c bigint; e1 bigint; e2 bigint; vorher text; q text;
begin
  delete from public.events; delete from private.saisons; delete from private.frueher;
  insert into private.saisons (name, ab, created_at) values ('2001', now() - interval '1500 days', now() - interval '9 days') returning id into a; insert into private.saisons (name, ab, created_at) values ('2002', now() - interval '900 days', now() - interval '1 day') returning id into b; insert into private.saisons (name, ab, created_at) values ('2003', now() - interval '400 days', now() - interval '9 days') returning id into c;
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau,gold}', 'Alt', 'Bern', now() - interval '80 days', now()) returning id into e1; insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'white', '{white}', 'Auch alt', 'Bern', now() - interval '79 days', now()) returning id into e2; update public.events set starts_at = starts_at - interval '720 days'; -- beim Einfügen räumt die Datenbank auf, darum erst jetzt
  insert into public.event_votes (event_id, user_id, coming) values (e1, pg_temp.u(3)::uuid, true), (e1, pg_temp.u(4)::uuid, true);
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e1, 'grau', 'Hawks', 6, 8), (pg_temp.g(3)::uuid, e1, 'gold', 'Lions', 7, 7), (pg_temp.g(4)::uuid, e1, 'gold', 'Offen', null, null), (pg_temp.g(5)::uuid, e2, 'white', 'Lions', 1, 0);
  insert into private.spiel_stats (spiel_id, user_id, td, flag) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1), (pg_temp.g(2)::uuid, pg_temp.u(3)::uuid, 1, 0), (pg_temp.g(2)::uuid, pg_temp.u(4)::uuid, 0, 5), (pg_temp.g(3)::uuid, pg_temp.u(3)::uuid, 4, 0), (pg_temp.g(5)::uuid, pg_temp.u(7)::uuid, 9, 9);
  q := 'select string_agg((t ->> ''key'') || (t ->> ''rec'') || (select coalesce(string_agg(concat_ws('' '', l ->> ''name'', l ->> ''td'', l ->> ''flag''), '',''), ''-'') from jsonb_array_elements(t -> ''leute'') l), ''; '') from jsonb_array_elements((public.season(' || b || '))::jsonb -> ''teams'') t where t ->> ''key'' in (''white'', ''grau'', ''gold'')';
  vorher := pg_temp.als(3, q); perform pg_temp.gleich('solange es die Gamedays gibt', vorher, 'white[1, 0, 0]Mia Weiss 9 9; grau[1, 1, 0]Lea Muster 3 1,Nico Beispiel 0 5; gold[0, 0, 1]Lea Muster 4 0');
  insert into public.events (kind, title, place, starts_at) values ('event', 'Neu', 'Bern', now() + interval '1 day'); -- räumt auf
  perform pg_temp.gleich('Gamedays weg', (select count(*)::text from public.events where kind = 'gameday') || (select count(*) from private.spiele), '00'), pg_temp.gleich('die Übersicht bleibt genau gleich', pg_temp.als(3, q), vorher), pg_temp.gleich('nur die Spiele fehlen', pg_temp.sn(3, b, 'teams,0,games'), '[]'), pg_temp.gleich('Alle Saisons: 1 Gameday', pg_temp.ich(3, 'me,days_all'), '1');
  -- Ein zweiter alter Gameday kommt dazu, er zählt mit. Ein abgesagter nicht.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Alt 2', 'Bern', now() - interval '78 days', now()) returning id into e1; insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(6)::uuid, e1, 'grau', 'X', 9, 0); insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(6)::uuid, pg_temp.u(4)::uuid, 1);
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at, cancelled) values ('gameday', 'grau', '{grau}', 'Alt 3', 'Bern', now() - interval '77 days', now(), true) returning id into e2; insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(7)::uuid, e2, 'grau', 'Y', 9, 0);
  update public.events set starts_at = starts_at - interval '710 days' where id in (e1, e2); delete from public.events where id in (e1, e2); perform pg_temp.gleich('dazugezählt', pg_temp.als(3, q), 'white[1, 0, 0]Mia Weiss 9 9; grau[2, 1, 0]Lea Muster 3 1,Nico Beispiel 1 5; gold[0, 0, 1]Lea Muster 4 0');
  -- Wird die Saison gelöscht, geht es an die davor
  perform pg_temp.sag('2002 löschen', 1, 'public.remove_season(' || b || ')', 'ok'); b := a; q := replace(q, 'public.season(' || b, 'public.season(' || a);
  perform pg_temp.gleich('zählt bei 2001', pg_temp.als(3, regexp_replace(q, 'public\.season\(\d+\)', 'public.season(' || a || ')')), 'white[1, 0, 0]Mia Weiss 9 9; grau[2, 1, 0]Lea Muster 3 1,Nico Beispiel 1 5; gold[0, 0, 1]Lea Muster 4 0');
  -- Ein Team löschen geht, auch mit alten Gamedays. Ein Konto löschen nimmt seine Stats und Ehrungen mit.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'white', '{white}', 'Alt 4', 'Bern', now() - interval '80 days', now()) returning id into e1; update public.events set starts_at = starts_at - interval '720 days' where id = e1; insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(8)::uuid, e1, 'white', 'Z', 9, 0); insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(8)::uuid, pg_temp.u(4)::uuid, 1);
  insert into private.ehrungen (saison_id, team, platz, user_id, art) values (a, 'grau', 0, pg_temp.u(3)::uuid, 'hand'), (a, 'white', 1, pg_temp.u(4)::uuid, 'hand');
  -- In der alten Saison bleibt White stehen, mit Name, Record, Stats und den besten Spielern. Der gelöschte Gameday zählt genau einmal dazu.
  perform pg_temp.sag('Team löschen', 9, 'public.remove_team(''white'')', 'ok'); perform pg_temp.gleich('White gibt es nicht mehr, auch keine Gamedays', (select count(*)::text from public.teams where key = 'white') || (select count(*) from public.events where kind = 'gameday') || (select count(*) from private.spiele), '000');
  perform pg_temp.gleich('in der alten Saison schon', (select (x ->> 'name') || (x ->> 'look') || (x ->> 'eigen') || (x ->> 'rec') || (select string_agg((l ->> 'name') || (l ->> 'td'), ',') from jsonb_array_elements(x -> 'leute') l) || (x #>> '{best,0,name}') from jsonb_array_elements(pg_temp.sn(4, a, 'teams')::jsonb) x where x ->> 'key' = 'white'), 'Team Whitewhitetrue[2, 0, 0]Mia Weiss9,Nico Beispiel1Nico Beispiel');
  delete from auth.users where id = pg_temp.u(3)::uuid; perform pg_temp.gleich('Lea ist weg', (position('Lea' in pg_temp.als(4, 'select public.season(' || a || ')::text')))::text || (select count(*) from private.ehrungen), '01');
  delete from public.events; delete from private.saisons; insert into private.saisons (name, ab) values (extract(year from now())::int::text, now() - interval '200 days');
end $x$;

-- Was einzeln schiefgehen könnte: geplante Saisons, gleiche Starts, Spiele genau am Wechsel, zwei HVs, fremde Teams, Gesperrte, von Hand trotz Wahl
create or replace function pg_temp.stimmen(s bigint, t text, wen int, n int) returns void language sql as $$ insert into private.mvp_stimmen (saison_id, team, kandidat, n) values (s, t, pg_temp.u(wen)::uuid, n) $$;
create or replace function pg_temp.zu(s bigint) returns text language sql as $$ select case when mvp_zu is null then 'offen' else 'zu' end from private.saisons where id = s $$;
do $x$
declare h date := pg_temp.heute(); j int := pg_temp.jahr(h - 40)::int; a bigint; b bigint; c bigint; ev bigint; ev2 bigint; e1 bigint; e2 bigint; ab0 timestamptz;
begin
  delete from public.events; delete from public.trainings; delete from auth.users; delete from private.saisons; delete from private.frueher;
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set created_at = excluded.created_at;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt28' from generate_series(1, 9) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  -- die einzige Saison lässt sich nicht löschen, auch wenn sie neu ist
  insert into private.saisons (name, ab) values ((j - 1)::text, (h - 405)::timestamp at time zone 'Europe/Zurich') returning id into a; perform pg_temp.gleich('die einzige', pg_temp.liste(1), (j - 1) || '*'), pg_temp.sag('auch direkt nicht', 1, 'public.remove_season(' || a || ')', 'saison_fest');
  -- Abschnitte nachtragen: Jedes Datum landet am richtigen Ort, und ab dann hat die Saison Abschnitte
  perform pg_temp.gleich('nachtragen', pg_temp.sai28(1, a, (j - 1)::text, h - 405, h - 400, h - 390, h - 380, h - 370, h - 360), 'ok'); perform pg_temp.gleich('alle fünf', (select concat_ws(' ', pre, saison, pause, weiter, playoffs, phasen) from private.saisons where id = a), concat_ws(' ', h - 400, h - 390, h - 380, h - 370, h - 360, true));
  perform pg_temp.gleich('ändern', pg_temp.sai28(1, a, (j - 1)::text, h - 405, h - 399, null, h - 379, h - 369, null), 'ok'); perform pg_temp.gleich('ersetzt alle', (select concat_ws(' ', pre, coalesce(saison::text, '-'), pause, weiter, coalesce(playoffs::text, '-')) from private.saisons where id = a), concat_ws(' ', h - 399, '-', h - 379, h - 369, '-'));
  -- am gleichen Tag wie eine Saison mit eigenem Namen, und viel zu weit voraus
  update private.saisons set name = 'Früher' where id = a; perform pg_temp.gleich('gleicher Start', pg_temp.sai28(1, null, (j - 1)::text, h - 405), 'saison_reihe'); update private.saisons set name = (j - 1)::text where id = a; perform pg_temp.gleich('mehr als zwei Jahre voraus', pg_temp.sai28(1, null, (j + 3)::text, make_date(j + 3, 6, 30)), 'saison_passt');
  -- neu eintragen mit allen Daten
  perform pg_temp.gleich('neu', pg_temp.sai28(1, null, j::text, h - 40, h - 30, h - 20, h - 10, h - 5, h - 2), 'ok'); select id, ab into b, ab0 from private.saisons where name = j::text; perform pg_temp.gleich('auch hier am richtigen Ort', (select concat_ws(' ', pre, saison, pause, weiter, playoffs, phasen) from private.saisons where id = b), concat_ws(' ', h - 30, h - 20, h - 10, h - 5, h - 2, true)), pg_temp.gleich('Playoffs', pg_temp.sai(4, 'phase'), 'playoffs');
  -- eine geplante ändert nirgends etwas, und sie lässt sich löschen, auch wenn sie schon lange geplant ist
  insert into private.saisons (name, ab, phasen, created_at) values ((j + 1)::text, now() + interval '100 days', true, now() - interval '30 days') returning id into c; update private.saisons set created_at = now() - interval '30 days' where id in (a, b);
  perform pg_temp.gleich('es zählt ab der laufenden', (private.saison_ab() = ab0)::text || (private.saison_id() = b)::text, 'truetrue'), pg_temp.gleich('auch auf der eigenen Seite', pg_temp.ich(4, 'year'), j::text), pg_temp.gleich('die erste endet, wo die zweite beginnt', (private.saison_bis((select ab from private.saisons where id = a)) = ab0)::text, 'true'), pg_temp.gleich('geplant: löschbar', pg_temp.liste(1), (j + 1) || '- ' || j || '* ' || (j - 1));

  -- Ein Spiel genau beim Wechsel gehört nur zur neuen. Eines in der Zukunft zählt noch nicht.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Wechsel', 'Bern', ab0, now()) returning id into e1; insert into public.events (kind, team, teams, title, place, starts_at) values ('gameday', 'grau', '{grau}', 'Bald', 'Bern', now() + interval '2 hours') returning id into e2;
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e2, 'grau', 'Hawks', 9, 0); insert into private.spiel_stats (spiel_id, user_id, td) values (pg_temp.g(1)::uuid, pg_temp.u(4)::uuid, 3), (pg_temp.g(2)::uuid, pg_temp.u(4)::uuid, 9);
  perform pg_temp.gleich('nur bei der neuen, nur was vorbei ist', (select string_agg((select (x ->> 'rec') || coalesce(x #>> '{leute,0,td}', '-') from jsonb_array_elements(pg_temp.sn(4, q, 'teams')::jsonb) x where x ->> 'key' = 'grau'), ' ') from unnest(array[a, b]) q), '[0, 0, 0]- [1, 0, 0]3'); delete from public.events;
  -- Löschen: Haben beide Saisons gemerkte Zahlen, zählt die App sie zusammen
  insert into private.saison_alt (saison_id, team, s, n, u) values (a, 'grau', 1, 2, 3), (b, 'grau', 10, 20, 30); insert into private.saison_alt_stats (saison_id, team, user_id, td, xp1, xp2, ints, flag, sack, saf) values (a, 'grau', pg_temp.u(4)::uuid, 1, 2, 3, 4, 5, 6, 7), (b, 'grau', pg_temp.u(4)::uuid, 10, 20, 30, 40, 50, 60, 70);
  update private.saisons set created_at = now() where id = b; perform pg_temp.sag('neue löschen', 1, 'public.remove_season(' || b || ')', 'ok'); perform pg_temp.gleich('zusammengezählt', (select concat_ws(' ', s, n, u) from private.saison_alt) || '|' || (select concat_ws(' ', td, xp1, xp2, ints, flag, sack, saf) from private.saison_alt_stats), '11 22 33|11 22 33 44 55 66 77');
  delete from private.saison_alt; delete from private.saison_alt_stats; insert into private.saisons (name, ab, phasen, created_at) values (j::text, ab0, true, now() - interval '30 days') returning id into b;

  -- Zwei HVs: Gewählt wird bis zur ersten. Ist die neue Saison schon eingetragen, brauchen Admins den Hinweis nicht.
  insert into public.events (kind, title, place, starts_at) values ('hv', 'HV zwei', 'Bern', now() + interval '20 days') returning id into ev2; insert into public.events (kind, title, place, starts_at) values ('hv', 'HV eins', 'Bern', now() + interval '5 days') returning id into ev;
  perform pg_temp.gleich('die erste', pg_temp.als(4, 'select public.mvp_ballot() ->> ''event'''), ev::text), pg_temp.gleich('kein Hinweis', (select string_agg(coalesce(x ->> 'neu', '-'), '') from jsonb_array_elements(pg_temp.als(9, 'select public.overview()::text')::jsonb -> 'events') x where x ->> 'title' like 'HV%'), '--'); delete from public.events where id = ev2;
  -- Gesperrte: kein Zettel, keine Stimme
  update public.profiles set blocked_at = now() where number = 7; perform pg_temp.gleich('gesperrt', coalesce(pg_temp.als(7, 'select public.mvp_ballot()::text'), '-') || pg_temp.wahl(7, 'grau', 4) || (select count(*) from private.mvp_stand(a, pg_temp.u(7)::uuid)), '-mvp_zu0');
  perform pg_temp.gleich('und zu keiner Ehrung', pg_temp.ehre(1, a, 'white', '[{"platz":1,"id":"' || pg_temp.u(7) || '"}]'), 'person_weg'); update public.profiles set blocked_at = null where number = 7;
  -- eine HV nur für Gold: Die anderen wählen nicht, auch wer sie als Admin im Kalender sieht
  update public.events set team = 'gold', teams = '{gold}' where id = ev; perform pg_temp.gleich('nicht eingeladen', pg_temp.wahl(4, 'grau', 3) || pg_temp.hv(9) || coalesce(pg_temp.als(4, 'select public.mvp_ballot()::text'), '-'), 'mvp_zu--'), pg_temp.gleich('Gold schon', pg_temp.hv(5) || pg_temp.wahl(5, 'gold', 3), (j - 1) || ' gold?ok'); delete from private.mvp_da; delete from private.mvp_stimmen; update public.events set team = null, teams = null where id = ev;

  -- Was die Wahl nicht schliesst: eine HV vor dem Saisonende, eine abgesagte, eine, die noch kommt
  insert into public.events (kind, title, place, starts_at) values ('hv', 'HV früher', 'Bern', ab0 - interval '1 day') returning id into ev2; perform pg_temp.stimmen(a, 'grau', 4, 3); perform private.mvp_schluss(); perform pg_temp.gleich('HV vor dem Ende der Saison', pg_temp.zu(a), 'offen');
  update public.events set starts_at = now() - interval '1 hour', cancelled = true where id = ev2; perform private.mvp_schluss(); perform pg_temp.gleich('abgesagte HV', pg_temp.zu(a) || (select count(*) from private.mvp_stimmen), 'offen1'); delete from public.events where id = ev2;
  -- Jedes Team für sich: Bei Grey reichen 3 Stimmen, auch wenn bei Gold jemand 4 hat. Einen MVP von Hand ersetzt die Wahl nicht.
  perform pg_temp.stimmen(a, 'grau', 3, 1), pg_temp.stimmen(a, 'gold', 2, 4), pg_temp.stimmen(a, 'black', 9, 5); insert into private.ehrungen (saison_id, team, platz, user_id, art) values (a, 'black', 0, pg_temp.u(6)::uuid, 'hand'), (a, 'white', 0, pg_temp.u(8)::uuid, 'hand'); insert into private.mvp_da (saison_id, team, user_id) values (a, 'grau', pg_temp.u(4)::uuid);
  -- Die HV beginnt, und der Admin ist mit dem Eintragen der Erste: Auch dann zählt zuerst die Wahl
  update public.events set starts_at = now() - interval '1 second' where id = ev; perform pg_temp.gleich('zu spät von Hand', pg_temp.ehre(1, a, 'grau', '[{"platz":0,"id":"' || pg_temp.u(7) || '"}]'), 'mvp_gewaehlt'); perform private.mvp_schluss();
  perform pg_temp.gleich('die MVPs', pg_temp.mvp(4, a, 'grau') || ' ' || pg_temp.mvp(4, a, 'gold') || ' ' || pg_temp.mvp(4, a, 'black') || ' ' || pg_temp.mvp(4, a, 'white'), 'Nico Beispiel/wahl Ben Coach/wahl Vera Vorstand/hand Kim Ohne/hand'), pg_temp.gleich('geschlossen und leer', pg_temp.zu(a) || (select count(*) from private.mvp_da) || (select count(*) from private.mvp_stimmen), 'zu00');
  perform pg_temp.gleich('kein Wahlstand mehr', (select count(*)::text from jsonb_array_elements(pg_temp.sn(9, a, 'teams')::jsonb) x where jsonb_typeof(x -> 'da') = 'array'), '0');
  -- Die besten drei von White ändern lässt die anderen Teams in Ruhe
  perform pg_temp.gleich('White', pg_temp.ehre(1, a, 'white', '[{"platz":1,"name":"Tim Kurz"}]'), 'ok'); perform pg_temp.gleich('nur White', (select string_agg(team || platz, ' ' order by team, platz) from private.ehrungen), 'black0 gold0 grau0 white1');
  update public.profiles set blocked_at = now() where number = 4; perform pg_temp.gleich('ein gesperrter MVP steht nicht mehr da', pg_temp.mvp(3, a, 'grau'), pg_temp.mvp(3, a, 'nix')); update public.profiles set blocked_at = null where number = 4;
  -- Verschiebt ein Admin den Beginn der neuen in die Zukunft, läuft die alte wieder. Ihre Wahl ist dann nicht vorbei, ausser es gibt schon einen gewählten MVP.
  if h + 1 <= make_date(j, 6, 30) then
    perform pg_temp.gleich('verschieben', pg_temp.sai28(1, b, j::text, h + 1), 'ok'); perform pg_temp.gleich('gewählt bleibt gewählt', pg_temp.zu(a), 'zu'); delete from private.ehrungen where art = 'wahl';
    perform pg_temp.gleich('nochmals', pg_temp.sai28(1, b, j::text, h + 1), 'ok'); perform pg_temp.gleich('wieder offen', pg_temp.zu(a), 'offen');
  end if;
  delete from public.events; delete from private.saisons; insert into private.saisons (name, ab) values (extract(year from now())::int::text, now() - interval '200 days');
end $x$;

-- ---- Schritt 29: alte Saisons bearbeiten ----
create or replace function pg_temp.tm(wer int, sai bigint, team text, name text, look text, s int default null, n int default null, u int default null) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_season_team(%s, %L, %L, %L, %L, %L, %L)', coalesce(sai::text, 'null'), team, name, look, s, n, u)) $$;
create or replace function pg_temp.dr(wer int, sai bigint, team text, weg boolean default true) returns text language sql as $$ select pg_temp.als(wer, format('select public.drop_season_team(%s, %L, %L)', coalesce(sai::text, 'null'), team, weg)) $$;
-- «grau Team Grey/grau 1-0-0» für jedes Team der Saison, mit * wenn der Record von Hand ist, + wenn es alle sehen, auch leer, und ! wenn es das Team heute nicht gibt
create or replace function pg_temp.jt(wer int, sai bigint) returns text language sql as $$
  select coalesce(string_agg(case when (x ->> 'eigen')::boolean then 'eigen' else x ->> 'key' end || ' ' || (x ->> 'name') || '/' || (x ->> 'look') || ' ' || concat_ws('-', x #>> '{rec,0}', x #>> '{rec,1}', x #>> '{rec,2}') || case when (x ->> 'fest')::boolean then '*' else '' end || case when (x ->> 'zeigen')::boolean then '+' else '' end || case when (x ->> 'eigen')::boolean then '!' else '' end, ', ' order by o), '')
  from jsonb_array_elements(pg_temp.sn(wer, sai, 'teams')::jsonb) with ordinality q(x, o) $$;
create or replace function pg_temp.eins(wer int, sai bigint, k text) returns text language sql as $$ select x from regexp_split_to_table(pg_temp.jt(wer, sai), ', ') x where split_part(x, ' ', 1) = k $$;
do $x$
declare h date := pg_temp.heute(); j int := pg_temp.jahr(h - 40)::int; z bigint; a bigint; b bigint; c bigint; e1 bigint; e2 bigint; ev bigint; r text; w int; k text; vorher text; q text;
begin
  delete from public.events; delete from public.trainings; delete from auth.users; delete from private.saisons; delete from private.frueher; delete from public.teams where key not in ('black', 'white', 'grau', 'gold');
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set name = excluded.name, look = excluded.look, created_at = excluded.created_at;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt29' from generate_series(1, 9) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  insert into private.saisons (name, ab, phasen, created_at) values ((j - 2)::text, (h - 770)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into z; insert into private.saisons (name, ab, phasen, created_at) values ((j - 1)::text, (h - 405)::timestamp at time zone 'Europe/Zurich', true, now() - interval '1 year') returning id into a;
  insert into private.saisons (name, ab, phasen, created_at) values (j::text, (h - 40)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into b;
  -- Letzte Saison: Grey und Gold am gleichen Gameday, Grey nochmals allein. Diese Saison: Grey einmal.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{gold,grau}', 'Zusammen', 'Bern', now() - interval '100 days', now()) returning id into e1; insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Allein', 'Bern', now() - interval '90 days', now()) returning id into e2; insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Jetzt', 'Bern', now() - interval '9 days', now()) returning id into ev;
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e1, 'gold', 'Hawks', 6, 8), (pg_temp.g(3)::uuid, e2, 'grau', 'Bears', 7, 7), (pg_temp.g(4)::uuid, ev, 'grau', 'Foxes', 1, 0);
  insert into private.spiel_stats (spiel_id, user_id, td, flag) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1), (pg_temp.g(1)::uuid, pg_temp.u(4)::uuid, 1, 0), (pg_temp.g(3)::uuid, pg_temp.u(3)::uuid, 1, 4), (pg_temp.g(2)::uuid, pg_temp.u(5)::uuid, 1, 0), (pg_temp.g(4)::uuid, pg_temp.u(4)::uuid, 1, 0);
  perform pg_temp.gleich('Anfang', pg_temp.jt(3, a), 'black Team Black/black 0-0-0, white Team White/white 0-0-0, grau Team Grey/grau 1-0-1, gold Team Gold/verein 0-1-0');

  -- Wer darf? Nur Globaladmins mit Code. Admins und Vorstand sehen alles, ändern aber nichts.
  vorher := pg_temp.menge() || (select count(*) from private.saison_teams);
  foreach w in array array[2, 3, 6, 8, 9] loop perform pg_temp.gleich('ändert nichts: ' || w, pg_temp.tm(w, a, 'grau', 'Neu', 'grau', 1) || pg_temp.tm(w, a, null, 'Neu', 'grau') || pg_temp.dr(w, a, 'grau') || pg_temp.ehre(w, a, 'grau', '[{"platz":1,"name":"Tim Kurz"}]'), repeat('kein_globaladmin', 4)); end loop;
  perform pg_temp.gleich('ohne Code', pg_temp.ohne_code(1, format('public.save_season_team(%s, ''grau'', ''Neu'', ''grau'', 1, 0, 0)', a)) || pg_temp.ohne_code(1, format('public.drop_season_team(%s, ''grau'', true)', a)), 'kein_globaladminkein_globaladmin');
  perform pg_temp.gleich('ohne Anmeldung: ' || f, pg_temp.als(0, 'select ' || f), 'verboten') from unnest(array[format('public.save_season_team(%s, ''grau'', ''Neu'', ''grau'', 1, 0, 0)', a), format('public.drop_season_team(%s, ''grau'', true)', a)]) f;
  perform pg_temp.gleich('innen zu: ' || f, pg_temp.als(1, 'select ' || f), 'verboten') from unnest(array['(select count(*) from private.saison_liste(' || a || '))::text', 'private.saison_vorbei(' || a || ')::text', 'private.team_bewahren(''grau'')::text', 'private.saison_team_ganz_weg(' || a || ', ''grau'')::text', '(select count(*) from private.saison_teams)::text']) f;
  perform pg_temp.gleich('nichts geändert', pg_temp.menge() || (select count(*) from private.saison_teams), vorher);
  -- Saisons: Die laufende und geplante gehören weiter allen Admins, was davor war, nur noch Globaladmins
  perform pg_temp.gleich('Admin ändert die laufende', pg_temp.sai28(9, b, j::text, h - 40, h - 20), 'ok'), pg_temp.gleich('nicht die davor', pg_temp.sai28(9, a, (j - 1)::text, h - 404), 'kein_globaladmin'), pg_temp.gleich('trägt keine frühere ein', pg_temp.sai28(9, null, (j - 3)::text, make_date(j - 4, 12, 1)), 'kein_globaladmin'), pg_temp.sag('löscht keine frühere', 9, 'public.remove_season(' || z || ')', 'kein_globaladmin');
  perform pg_temp.gleich('zum Löschen: Admin nur die laufende, Globaladmin auch die eben nachgetragene', pg_temp.liste(9) || '|' || pg_temp.liste(1), j || '*- ' || (j - 1) || ' ' || (j - 2) || '|' || j || '*- ' || (j - 1) || ' ' || (j - 2) || '-');
  perform pg_temp.gleich('Globaladmin ändert die davor', pg_temp.sai28(1, a, (j - 1)::text, h - 404), 'ok'); perform pg_temp.gleich('und zurück', pg_temp.sai28(1, a, (j - 1)::text, h - 405), 'ok');
  if h + 1 <= make_date(j + 1, 6, 30) and h + 60 >= make_date(j, 6, 1) then perform pg_temp.gleich('Admin plant die nächste', pg_temp.sai28(9, null, (j + 1)::text, h + 60), 'ok'); select id into c from private.saisons where name = (j + 1)::text; perform pg_temp.gleich('geplant: dort noch nichts', pg_temp.tm(1, c, 'grau', 'Neu', 'grau') || pg_temp.dr(1, c, 'grau'), 'saison_gibts_nichtsaison_gibts_nicht'), pg_temp.sag('und löscht sie wieder', 9, 'public.remove_season(' || c || ')', 'ok'); end if;

  -- Was nicht geht
  perform pg_temp.gleich('laufende Saison', pg_temp.tm(1, b, 'grau', 'Neu', 'grau') || pg_temp.dr(1, b, 'grau') || pg_temp.dr(1, b, 'grau', false), repeat('saison_laeuft', 3)), pg_temp.gleich('unbekannte Saison', pg_temp.tm(1, 0, 'grau', 'Neu', 'grau') || pg_temp.dr(1, null, 'grau'), 'saison_gibts_nichtsaison_gibts_nicht');
  foreach r in array array[null, '', ' ', 'A', ' A ', repeat('x', 31)] loop perform pg_temp.gleich('Name ' || coalesce(r, 'leer'), pg_temp.tm(1, a, 'grau', r, 'grau') || pg_temp.tm(1, a, null, r, 'grau'), 'teamnameteamname'); end loop;
  perform pg_temp.gleich('Farbe', pg_temp.tm(1, a, 'grau', 'Neu', null) || pg_temp.tm(1, a, 'grau', 'Neu', 'rot') || pg_temp.tm(1, a, 'grau', 'Neu', ''), 'farbefarbefarbe'), pg_temp.gleich('Zahlen', pg_temp.tm(1, a, 'grau', 'Neu', 'grau', -1) || pg_temp.tm(1, a, 'grau', 'Neu', 'grau', 1, 100) || pg_temp.tm(1, a, 'grau', 'Neu', 'grau', null, null, 100), repeat('record_falsch', 3));
  perform pg_temp.gleich('unbekanntes Team', pg_temp.tm(1, a, 'nix', 'Neu', 'grau') || pg_temp.dr(1, a, 'nix') || pg_temp.dr(1, a, null) || pg_temp.dr(1, a, 'nix', false) || pg_temp.dr(1, a, 'grau', null), repeat('team_weg', 5)), pg_temp.gleich('Name schon vergeben', pg_temp.tm(1, a, 'grau', '  team   GOLD ', 'grau') || pg_temp.tm(1, a, null, 'Team Black', 'grau'), 'team_gibt_esteam_gibt_es');
  perform pg_temp.gleich('nichts gespeichert', (select count(*)::text from private.saison_teams), '0');

  -- Record, Name und Farbe gelten nur in diesem Jahr
  perform pg_temp.gleich('Grey von damals', pg_temp.tm(1, a, 'grau', ' Team   Silber ', 'gruen', 9, 3), 'ok');
  foreach w in array array[1, 3, 6, 9] loop perform pg_temp.gleich('alle sehen es: ' || w, pg_temp.eins(w, a, 'grau'), 'grau Team Silber/gruen 9-3-0*+'); end loop;
  perform pg_temp.gleich('die anderen Jahre nicht', pg_temp.eins(3, b, 'grau') || '|' || pg_temp.eins(3, z, 'grau') || '|' || (select name || look from public.teams where key = 'grau'), 'grau Team Grey/grau 1-0-0|grau Team Grey/grau 0-0-0|Team Greygrau');
  perform pg_temp.gleich('der gerechnete Record steht nur beim Globaladmin', (select string_agg(coalesce((select x ->> 'auto' from jsonb_array_elements(pg_temp.sn(q2, a, 'teams')::jsonb) x where x ->> 'key' = 'grau'), '-'), ' ') from unnest(array[1, 9, 6, 3]) q2), '[1, 0, 1] - - -'), pg_temp.gleich('die Spiele bleiben', (select jsonb_array_length(x -> 'games')::text from jsonb_array_elements(pg_temp.sn(3, a, 'teams')::jsonb) x where x ->> 'key' = 'grau'), '2');
  perform pg_temp.gleich('nur eine Zahl', pg_temp.tm(1, a, 'grau', 'Team Silber', 'gruen', null, null, 4), 'ok'); perform pg_temp.gleich('die anderen sind 0', pg_temp.eins(3, a, 'grau'), 'grau Team Silber/gruen 0-0-4*+'); perform pg_temp.gleich('dreimal 0 ist auch ein Record', pg_temp.tm(1, a, 'black', 'Team Black', 'black', 0, 0, 0), 'ok'); perform pg_temp.gleich('steht da', pg_temp.eins(3, a, 'black'), 'black Team Black/black 0-0-0*+');
  perform pg_temp.gleich('leer: Die App rechnet wieder', pg_temp.tm(1, a, 'grau', 'Team Silber', 'gruen'), 'ok'); perform pg_temp.gleich('wie die Resultate', pg_temp.eins(3, a, 'grau'), 'grau Team Silber/gruen 1-0-1+');
  -- MVP: auf der eigenen Seite heisst das Team wie damals
  perform pg_temp.gleich('MVP von Hand', pg_temp.ehre(1, a, 'grau', '[{"platz":0,"id":"' || pg_temp.u(3) || '"},{"platz":1,"id":"' || pg_temp.u(4) || '"}]') || pg_temp.ehre(1, a, 'gold', '[{"platz":0,"id":"' || pg_temp.u(3) || '"}]'), 'okok'); perform pg_temp.gleich('auf Leas Seite', (select string_agg((x ->> 's') || (x ->> 'name'), ',') from jsonb_array_elements(pg_temp.ich(3, 'me,mvp')::jsonb) x), (j - 1) || 'Team Silber,' || (j - 1) || 'Team Gold');

  -- Ein Team aus dem Jahr löschen: Für alle ist es weg, auch auf der Seite des MVP. Zurückholen bringt alles wieder.
  vorher := pg_temp.als(3, 'select public.season(' || a || ')::text'); perform pg_temp.gleich('löschen', pg_temp.dr(1, a, 'gold') || pg_temp.dr(1, a, 'gold'), 'okok');
  perform pg_temp.gleich('weg', pg_temp.jt(3, a) || '|' || (select count(*) from jsonb_array_elements(pg_temp.ich(3, 'me,mvp')::jsonb)), 'black Team Black/black 0-0-0*+, white Team White/white 0-0-0, grau Team Silber/gruen 1-0-1+|1'), pg_temp.gleich('nur in diesem Jahr', pg_temp.eins(3, z, 'gold') || pg_temp.eins(3, b, 'gold'), 'gold Team Gold/verein 0-0-0gold Team Gold/verein 0-0-0');
  perform pg_temp.gleich('zum Zurückholen, nur beim Globaladmin', pg_temp.sn(1, a, 'weg,0,name') || coalesce(pg_temp.sn(9, a, 'weg'), '-') || coalesce(pg_temp.sn(3, a, 'weg'), '-'), 'Team Gold--'), pg_temp.gleich('dort trägt niemand etwas ein', pg_temp.ehre(1, a, 'gold', '[]'), 'team_weg');
  perform pg_temp.gleich('ein anderes darf so heissen', pg_temp.tm(1, a, 'white', 'Team Gold', 'white'), 'ok'); perform pg_temp.gleich('dann kommt es nicht zurück', pg_temp.dr(1, a, 'gold', false), 'team_gibt_es'); perform pg_temp.gleich('White wieder wie vorher', pg_temp.tm(1, a, 'white', 'Team White', 'white'), 'ok'); update private.saison_teams set hand = false where team = 'white';
  perform pg_temp.gleich('zurückholen', pg_temp.dr(1, a, 'gold', false) || pg_temp.dr(1, a, 'gold', false), 'okok'); perform pg_temp.gleich('alles wie vorher', pg_temp.als(3, 'select public.season(' || a || ')::text'), vorher);
  perform pg_temp.gleich('auch Bearbeiten holt es zurück', pg_temp.dr(1, a, 'gold') || pg_temp.tm(1, a, 'gold', 'Team Gold', 'verein'), 'okok'); perform pg_temp.gleich('ist da', pg_temp.eins(3, a, 'gold'), 'gold Team Gold/verein 0-1-0+');

  -- Ein Team, das es heute nicht gibt
  perform pg_temp.gleich('dazunehmen', pg_temp.tm(1, a, null, 'Blackbucks Zwei', 'verein', 2, 1), 'ok'); perform pg_temp.gleich('steht am Schluss, für alle', (select x from regexp_split_to_table(pg_temp.jt(3, a), ', ') with ordinality q(x, o) order by o desc limit 1), 'eigen Blackbucks Zwei/verein 2-1-0*+!'), pg_temp.gleich('sonst nirgends', (position('Zwei' in pg_temp.jt(3, z)) + position('Zwei' in pg_temp.jt(3, b)) + (select count(*) from public.teams where name like '%Zwei'))::text, '0');
  select team into k from private.saison_teams where name = 'Blackbucks Zwei'; perform pg_temp.gleich('mit MVP', pg_temp.ehre(1, a, k, '[{"platz":0,"id":"' || pg_temp.u(5) || '"},{"platz":1,"name":"Tim Kurz"}]'), 'ok'); perform pg_temp.gleich('auf Oles Seite', pg_temp.ich(5, 'me,mvp,0,name'), 'Blackbucks Zwei'); perform pg_temp.gleich('ändern', pg_temp.tm(1, a, k, 'Blackbucks 2', 'grau', 3), 'ok'); perform pg_temp.gleich('geändert', pg_temp.eins(3, a, 'eigen'), 'eigen Blackbucks 2/grau 3-0-0*+!');
  perform pg_temp.gleich('gleicher Name nochmals', pg_temp.tm(1, a, null, 'blackbucks 2', 'grau'), 'team_gibt_es'); perform pg_temp.gleich('löschen', pg_temp.dr(1, a, k), 'ok'); perform pg_temp.gleich('ganz weg, auch der MVP', coalesce(pg_temp.eins(3, a, 'eigen'), '-') || (select count(*) from private.ehrungen where team = k) || (select count(*) from private.saison_teams where team = k) || pg_temp.dr(1, a, k, false) || pg_temp.sn(1, a, 'weg'), '-00team_weg[]');
  for w in 1..8 loop perform pg_temp.gleich('Team ' || (w + 4), pg_temp.tm(1, z, null, 'Früher ' || w, 'grau'), 'ok'); end loop; perform pg_temp.gleich('mehr als 12 nicht', pg_temp.tm(1, z, null, 'Früher 9', 'grau'), 'genug_teams'), pg_temp.gleich('ändern geht', pg_temp.tm(1, z, 'grau', 'Team Grey', 'grau'), 'ok'); perform pg_temp.gleich('eines weg, eines dazu', pg_temp.dr(1, z, 'white') || pg_temp.tm(1, z, null, 'Früher 9', 'grau') || pg_temp.dr(1, z, 'white', false), 'okokgenug_teams');
  delete from private.saison_teams where saison_id = z;

  -- Ein Team bekommt heute einen neuen Namen und eine neue Farbe: In den alten Jahren heisst es weiter wie damals. Von Hand Eingetragenes bleibt.
  perform pg_temp.gleich('speichern ohne Änderung', pg_temp.als(9, 'select public.save_team(''gold'', ''Team Gold'', ''verein'')'), 'ok'); perform pg_temp.gleich('merkt sich nichts', (select count(*)::text from private.saison_teams where saison_id = z), '0');
  perform pg_temp.gleich('umbenennen', pg_temp.als(9, 'select public.save_team(''grau'', ''Team Neu'', ''black'')') || pg_temp.als(9, 'select public.save_team(''white'', ''Team White'', ''verein'')'), 'okok');
  perform pg_temp.gleich('heute', pg_temp.eins(3, b, 'grau') || '|' || pg_temp.eins(3, b, 'white'), 'grau Team Neu/black 1-0-0|white Team White/verein 0-0-0'), pg_temp.gleich('damals', pg_temp.eins(3, z, 'grau') || '|' || pg_temp.eins(3, z, 'white') || '|' || pg_temp.eins(3, a, 'grau') || '|' || pg_temp.eins(3, a, 'white'), 'grau Team Grey/grau 0-0-0|white Team White/white 0-0-0|grau Team Silber/gruen 1-0-1+|white Team White/white 0-0-0');
  perform pg_temp.gleich('nochmals umbenennen', pg_temp.als(9, 'select public.save_team(''grau'', ''Team Ganz Neu'', ''white'')'), 'ok'); perform pg_temp.gleich('es bleibt der erste', pg_temp.eins(3, z, 'grau') || pg_temp.eins(3, b, 'grau'), 'grau Team Grey/grau 0-0-0grau Team Ganz Neu/white 1-0-0');

  -- Ein Team löschen: Im alten Jahr steht es weiter da, mit den gleichen Zahlen. Wo nichts war, verschwindet es, und wo es schon gelöscht war, ganz.
  vorher := (select jsonb_build_object('n', x -> 'name', 'f', x -> 'look', 'r', x -> 'rec', 'l', (select jsonb_agg(l - 'i' order by l ->> 'name') from jsonb_array_elements(x -> 'leute') l), 'm', x #>> '{mvp,0,name}', 'b', x #>> '{best,0,name}')::text from jsonb_array_elements(pg_temp.sn(3, a, 'teams')::jsonb) x where x ->> 'key' = 'grau');
  perform pg_temp.dr(1, a, 'white'); insert into private.ehrungen (saison_id, team, platz, name, art) values (a, 'white', 0, 'Tim Kurz', 'hand'); insert into private.saison_alt (saison_id, team, s) values (b, 'grau', 1);
  perform pg_temp.gleich('zwei Teams löschen', pg_temp.als(9, 'select public.remove_team(''grau'')') || pg_temp.als(9, 'select public.remove_team(''white'')'), 'okok');
  perform pg_temp.gleich('Grey im alten Jahr', (select jsonb_build_object('n', x -> 'name', 'f', x -> 'look', 'r', x -> 'rec', 'l', (select jsonb_agg(l - 'i' order by l ->> 'name') from jsonb_array_elements(x -> 'leute') l), 'm', x #>> '{mvp,0,name}', 'b', x #>> '{best,0,name}')::text from jsonb_array_elements(pg_temp.sn(3, a, 'teams')::jsonb) x where x ->> 'key' = 'grau'), vorher);
  perform pg_temp.gleich('an seinem Platz', pg_temp.jt(3, a), 'black Team Black/black 0-0-0*+, eigen Team Silber/gruen 1-0-1+!, gold Team Gold/verein 0-1-0+'), pg_temp.gleich('sonst nirgends mehr', pg_temp.jt(3, b) || '|' || pg_temp.jt(3, z), 'black Team Black/black 0-0-0, gold Team Gold/verein 0-0-0|black Team Black/black 0-0-0, gold Team Gold/verein 0-0-0');
  perform pg_temp.gleich('White ist überall ganz weg', (select count(*)::text from private.saison_teams where team = 'white') || (select count(*) from private.ehrungen where team = 'white') || (select count(*) from private.saison_alt where team = 'white'), '000'), pg_temp.gleich('Gold hat seinen Gameday noch', (select string_agg(title || teams::text, ',') from public.events) || (select count(*) from private.spiele), 'Zusammen{gold}1'), pg_temp.gleich('laufende Saison sauber', (select count(*)::text from private.saison_alt where saison_id = b), '0');
  perform pg_temp.gleich('Lea sieht ihren MVP noch', pg_temp.ich(3, 'me,mvp,0,name'), 'Team Silber'), pg_temp.gleich('auch dieses lässt sich bearbeiten', pg_temp.tm(1, a, 'grau', 'Team Silber', 'grau', 8, 1, 1), 'ok'); perform pg_temp.gleich('geändert', pg_temp.eins(3, a, 'eigen'), 'eigen Team Silber/grau 8-1-1*+!');

  -- Solange die Wahl des MVP läuft: Ein Team, das es nur im alten Jahr gibt, wählt nicht, dort geht es von Hand. Ein gelöschtes Team steht nicht zur Wahl.
  insert into public.events (kind, title, place, starts_at) values ('hv', 'HV Blackbucks', 'Bern', now() + interval '5 days'); delete from private.ehrungen;
  perform pg_temp.gleich('Gold wählt', pg_temp.zettel(5) || pg_temp.ehre(1, a, 'gold', '[{"platz":0,"name":"Tim Kurz"}]'), 'gold:Ben+Leamvp_laeuft'), pg_temp.gleich('Silber von Hand', pg_temp.ehre(1, a, 'grau', '[{"platz":0,"name":"Tim Kurz"}]'), 'ok'); perform pg_temp.dr(1, a, 'gold'); perform pg_temp.gleich('gelöscht: keine Wahl', pg_temp.zettel(5) || '|' || pg_temp.hv(5) || '|' || pg_temp.wahl(5, 'gold', 3), '-|' || (j - 1) || ' |mvp_zu'); perform pg_temp.dr(1, a, 'gold', false);

  -- Löscht der Admin die neue Saison, läuft die alte wieder: Dann gilt, was heute ist. Beginnt die nächste, steht wieder da, was eingetragen war.
  q := pg_temp.jt(3, a); perform pg_temp.sag('neue löschen', 9, 'public.remove_season(' || b || ')', 'ok'); perform pg_temp.gleich('läuft wieder', pg_temp.jt(3, a), 'black Team Black/black 0-0-0, gold Team Gold/verein 0-1-0'), pg_temp.gleich('nicht zum Bearbeiten', pg_temp.tm(1, a, 'black', 'Neu', 'grau'), 'saison_laeuft');
  insert into private.saisons (name, ab) values (j::text, now()) returning id into b; perform pg_temp.gleich('wieder vorbei', pg_temp.jt(3, a), q);
  -- Mit der Saison verschwindet auch, was bei ihren Teams stand
  perform pg_temp.tm(1, z, 'black', 'Alt', 'grau', 1); perform pg_temp.sag('frühere löschen', 1, 'public.remove_season(' || z || ')', 'ok'); perform pg_temp.gleich('nichts übrig', (select count(*)::text from private.saison_teams where saison_id = z), '0');
  delete from public.events; delete from private.saisons; insert into private.saisons (name, ab) values (extract(year from now())::int::text, now() - interval '200 days');
end $x$;

-- Stats und beste Spieler pro Team ein- und ausschalten
create or replace function pg_temp.sch(wer int, sai bigint, team text, was text, an boolean) returns text language sql as $$ select pg_temp.als(wer, format('select public.show_season_team(%s, %L, %L, %L)', coalesce(sai::text, 'null'), team, was, an)) $$;
-- «grau s+b- 2 Leute, Podest 1»: Schalter, wie viele mit Stats und wie viele von Hand auf dem Podest diese Person bekommt
create or replace function pg_temp.sj(wer int, sai bigint, k text) returns text language sql as $$
  select (x ->> 'key') || ' s' || case when (x ->> 'stats')::boolean then '+' else '-' end || 'b' || case when (x ->> 'beste')::boolean then '+' else '-' end || ' ' || jsonb_array_length(x -> 'leute') || '/' || jsonb_array_length(x -> 'best') from jsonb_array_elements(pg_temp.sn(wer, sai, 'teams')::jsonb) x where x ->> 'key' = k $$;
do $x$
declare h date := pg_temp.heute(); j int := pg_temp.jahr(h - 40)::int; a bigint; b bigint; c bigint; e1 bigint; e2 bigint; e3 bigint; f text; w int; vorher text; seite text; r text;
begin
  delete from public.events; delete from public.trainings; delete from auth.users; delete from private.saisons; delete from private.frueher; delete from public.teams where key not in ('black', 'white', 'grau', 'gold');
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set name = excluded.name, look = excluded.look, created_at = excluded.created_at;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt29' from generate_series(1, 9) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  insert into private.saisons (name, ab, phasen, created_at) values ((j - 1)::text, (h - 405)::timestamp at time zone 'Europe/Zurich', true, now() - interval '1 year') returning id into a; insert into private.saisons (name, ab, phasen, created_at) values (j::text, (h - 40)::timestamp at time zone 'Europe/Zurich', true, now() - interval '30 days') returning id into b;
  -- Diese und letzte Saison je ein Gameday mit Grey und Gold. Nico hilft diese Saison bei Gold aus.
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau,gold}', 'Jetzt', 'Bern', now() - interval '10 days', now()) returning id into e1; insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau,gold}', 'Damals', 'Bern', now() - interval '100 days', now()) returning id into e2;
  insert into public.event_votes (event_id, user_id, coming) select e, pg_temp.u(k)::uuid, true from unnest(array[e1, e2]) e, unnest(array[2, 3, 4, 5, 7]) k;
  insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12), (pg_temp.g(2)::uuid, e1, 'gold', 'Hawks', 6, 8), (pg_temp.g(3)::uuid, e2, 'grau', 'Owls', 7, 6), (pg_temp.g(4)::uuid, e2, 'gold', 'Bears', 12, 0);
  insert into private.spiel_stats (spiel_id, user_id, td, flag) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1), (pg_temp.g(1)::uuid, pg_temp.u(4)::uuid, 1, 5), (pg_temp.g(2)::uuid, pg_temp.u(3)::uuid, 1, 0), (pg_temp.g(2)::uuid, pg_temp.u(4)::uuid, 0, 3), (pg_temp.g(3)::uuid, pg_temp.u(4)::uuid, 1, 0), (pg_temp.g(4)::uuid, pg_temp.u(5)::uuid, 2, 0);
  perform pg_temp.gleich('beste von Hand', pg_temp.ehre(1, a, 'grau', '[{"platz":0,"id":"' || pg_temp.u(3) || '"},{"platz":1,"id":"' || pg_temp.u(4) || '"},{"platz":2,"name":"Tim Kurz"}]'), 'ok');
  perform pg_temp.gleich('am Anfang ist alles an', pg_temp.sj(3, b, 'grau') || '|' || pg_temp.sj(3, b, 'gold') || '|' || pg_temp.sj(3, a, 'grau') || '|' || pg_temp.sj(3, a, 'gold'), 'grau s+b+ 2/0|gold s+b+ 2/0|grau s+b+ 1/2|gold s+b+ 1/0'), pg_temp.gleich('und nichts gemerkt', (select count(*)::text from private.saison_teams), '0');

  -- Wer darf?
  vorher := pg_temp.menge() || (select string_agg(key || stats || beste, ',' order by key) from public.teams);
  foreach w in array array[2, 3, 6, 8, 9] loop perform pg_temp.gleich('schaltet nichts: ' || w, pg_temp.sch(w, b, 'grau', 'stats', false) || pg_temp.sch(w, a, 'grau', 'beste', false), 'kein_globaladminkein_globaladmin'); end loop;
  perform pg_temp.gleich('ohne Code', pg_temp.ohne_code(1, format('public.show_season_team(%s, ''grau'', ''stats'', false)', b)), 'kein_globaladmin'), pg_temp.gleich('ohne Anmeldung', pg_temp.als(0, format('select public.show_season_team(%s, ''grau'', ''stats'', false)', b)), 'verboten'), pg_temp.gleich('innen zu', pg_temp.als(1, 'select private.stats_an(''grau'', now())::text'), 'verboten');
  insert into private.saisons (name, ab, phasen) values ((j + 1)::text, now() + interval '200 days', true) returning id into c;
  perform pg_temp.gleich('was nicht geht', pg_temp.sch(1, 0, 'grau', 'stats', false) || ' ' || pg_temp.sch(1, null, 'grau', 'stats', false) || ' ' || pg_temp.sch(1, c, 'grau', 'stats', false) || ' ' || pg_temp.sch(1, b, 'nix', 'stats', false) || ' ' || pg_temp.sch(1, b, null, 'stats', false) || ' ' || pg_temp.sch(1, b, 'grau', 'name', false) || ' ' || pg_temp.sch(1, b, 'grau', null, false) || ' ' || pg_temp.sch(1, a, 'grau', 'stats', null),
    'saison_gibts_nicht saison_gibts_nicht saison_gibts_nicht team_weg team_weg team_weg team_weg team_weg'); delete from private.saisons where id = c;
  perform pg_temp.gleich('nichts geändert', pg_temp.menge() || (select string_agg(key || stats || beste, ',' order by key) from public.teams), vorher), pg_temp.gleich('auch nicht in alten Jahren', (select count(*)::text from private.saison_teams), '0');

  -- Laufende Saison: Stats von Grey aus. Record und Spiele bleiben, die Stats verlassen die Datenbank nicht mehr, auch nicht für Admins.
  vorher := pg_temp.als(3, 'select public.season(' || b || ')::text'); seite := pg_temp.als(3, 'select public.my_season()::text');
  perform pg_temp.gleich('Leas Seite vorher', pg_temp.ich(3, 'me,stats,td') || pg_temp.ich(3, 'me,stats_aus') || pg_temp.top(3) || '|' || pg_temp.top(4), '3falsetd:grau+gold|flag:grau'); perform pg_temp.gleich('ausschalten', pg_temp.sch(1, b, 'grau', 'stats', false), 'ok');
  foreach w in array array[1, 3, 6, 9] loop perform pg_temp.gleich('Stats weg: ' || w, pg_temp.sj(w, b, 'grau') || '|' || pg_temp.sj(w, b, 'gold') || '|' || pg_temp.sj(w, a, 'grau'), 'grau s-b+ 0/0|gold s+b+ 2/0|grau s+b+ 1/2'); end loop;
  perform pg_temp.gleich('Record und Spiele bleiben', pg_temp.eins(3, b, 'grau') || (select jsonb_array_length(x -> 'games')::text from jsonb_array_elements(pg_temp.sn(3, b, 'teams')::jsonb) x where x ->> 'key' = 'grau'), 'grau Team Grey/grau 1-0-01');
  perform pg_temp.gleich('Lea: es zählt nur noch Gold', pg_temp.ich(3, 'me,stats,td') || pg_temp.ich(3, 'me,stats_aus') || pg_temp.top(3), '1falsetd:gold'), pg_temp.gleich('Mia spielt nur bei Grey: keine Kacheln', pg_temp.ich(7, 'me,stats_aus') || pg_temp.ich(7, 'me,stats,td') || pg_temp.top(7), 'true0-'), pg_temp.gleich('Nico hat noch welche von Gold', pg_temp.ich(4, 'me,stats_aus') || pg_temp.ich(4, 'me,stats,flag') || pg_temp.top(4), 'false3-'), pg_temp.gleich('ohne Team wie bisher', pg_temp.ich(8, 'me,stats_aus'), 'false');
  perform pg_temp.gleich('Coach: bei diesem Gameday keine Stats für Grey', pg_temp.als(2, format('select (public.event_games(%s) -> ''ohne'')::text', e1)) || pg_temp.als(2, format('select (public.event_games(%s) -> ''ohne'')::text', e2)), '["grau"][]'), pg_temp.gleich('was schon da ist, bleibt gespeichert', (select count(*)::text from private.spiel_stats), '6');
  perform pg_temp.gleich('beste auch aus', pg_temp.sch(1, b, 'grau', 'beste', false) || pg_temp.sj(3, b, 'grau'), 'okgrau s-b- 0/0'), pg_temp.gleich('im alten Jahr bleibt es, wie es war', pg_temp.sj(3, a, 'grau'), 'grau s+b+ 1/2');
  perform pg_temp.gleich('wieder an', pg_temp.sch(1, b, 'grau', 'stats', true) || pg_temp.sch(1, b, 'grau', 'beste', true), 'okok'); perform pg_temp.gleich('alles wieder da', pg_temp.als(3, 'select public.season(' || b || ')::text'), vorher), pg_temp.gleich('auch auf Leas Seite', pg_temp.als(3, 'select public.my_season()::text'), seite);

  -- Altes Jahr: gilt nur dort. Die besten Spieler von Hand bekommt ausgeschaltet nur noch der Globaladmin, der MVP bleibt für alle.
  delete from private.saison_teams; vorher := pg_temp.als(3, 'select public.season(' || a || ')::text'); perform pg_temp.gleich('beste aus', pg_temp.sch(1, a, 'grau', 'beste', false), 'ok');
  perform pg_temp.gleich('nur in diesem Jahr', pg_temp.sj(3, a, 'grau') || '|' || pg_temp.sj(9, a, 'grau') || '|' || pg_temp.sj(1, a, 'grau') || '|' || pg_temp.sj(3, b, 'grau') || '|' || pg_temp.mvp(3, a, 'grau'), 'grau s+b- 1/0|grau s+b- 1/0|grau s+b- 1/2|grau s+b+ 2/0|Lea Muster/hand');
  perform pg_temp.gleich('Stats aus', pg_temp.sch(1, a, 'grau', 'stats', false), 'ok'); perform pg_temp.gleich('beides aus, der Name ist noch der von heute', pg_temp.sj(3, a, 'grau') || (select coalesce(name, '-') from private.saison_teams where team = 'grau'), 'grau s-b- 0/0-'), pg_temp.gleich('Coach beim alten Gameday', pg_temp.als(2, format('select (public.event_games(%s) -> ''ohne'')::text', e1)) || pg_temp.als(2, format('select (public.event_games(%s) -> ''ohne'')::text', e2)), '[]["grau"]');
  perform pg_temp.gleich('Bearbeiten ändert die Schalter nicht', pg_temp.tm(1, a, 'grau', 'Team Silber', 'grau', 5) || pg_temp.sj(3, a, 'grau'), 'okgrau s-b- 0/0'); update private.saison_teams set name = null, look = null, s = null, n = null, u = null, hand = false;
  perform pg_temp.gleich('wieder an', pg_temp.sch(1, a, 'grau', 'beste', true) || pg_temp.sch(1, a, 'grau', 'stats', true), 'okok'); perform pg_temp.gleich('wie vorher', pg_temp.als(3, 'select public.season(' || a || ')::text'), vorher);
  perform pg_temp.gleich('aus dem Jahr gelöscht: kein Schalter', pg_temp.dr(1, a, 'gold') || pg_temp.sch(1, a, 'gold', 'stats', false), 'okteam_weg'); perform pg_temp.dr(1, a, 'gold', false);

  -- Beginnt die nächste Saison, gelten die Schalter weiter, und die alte behält ihre, auch wenn danach jemand umschaltet
  delete from private.saison_teams; perform pg_temp.sch(1, b, 'grau', 'stats', false), pg_temp.sch(1, b, 'gold', 'beste', false); delete from private.saison_teams; update private.saisons set ab = now() - interval '20 days' where id = b; insert into private.saisons (name, ab, phasen) values ((j + 1)::text, now(), true) returning id into c;
  perform pg_temp.gleich('die neue', (select string_agg(x.key || case when x.stats then '+' else '-' end || case when x.beste then '+' else '-' end, ' ' order by x.key) from private.saison_liste(c) x), 'black++ gold+- grau-+ white++'), pg_temp.gleich('die alte', (select string_agg(x.key || case when x.stats then '+' else '-' end || case when x.beste then '+' else '-' end, ' ' order by x.key) from private.saison_liste(b) x), 'black++ gold+- grau-+ white++');
  perform pg_temp.gleich('in der neuen umschalten', pg_temp.sch(1, c, 'grau', 'stats', true) || pg_temp.sch(1, c, 'gold', 'beste', true) || pg_temp.sch(1, c, 'black', 'stats', false), 'okokok'); perform pg_temp.gleich('die alte bleibt', (select string_agg(x.key || case when x.stats then '+' else '-' end || case when x.beste then '+' else '-' end, ' ' order by x.key) from private.saison_liste(b) x), 'black++ gold+- grau-+ white++');
  perform pg_temp.gleich('auch wenn es das Team nicht mehr gibt', pg_temp.als(9, 'select public.remove_team(''grau'')'), 'ok'); perform pg_temp.gleich('Grey bleibt ohne Stats', pg_temp.sj(3, b, 'grau'), 'grau s-b+ 0/0'), pg_temp.gleich('und lässt sich einschalten', pg_temp.sch(1, b, 'grau', 'stats', true) || pg_temp.sj(3, b, 'grau'), 'okgrau s+b+ 2/0');
  update public.teams set stats = true, beste = true; delete from public.events; delete from private.saisons; insert into private.saisons (name, ab) values (extract(year from now())::int::text, now() - interval '200 days');
end $x$;

-- Feinheiten: was in den alten Saisons stehen bleibt, wenn ein Team heute umbenannt, umgeschaltet oder gelöscht wird
do $x$
declare h date := pg_temp.heute(); j int := pg_temp.jahr(h - 40)::int; y bigint; z bigint; a bigint; b bigint; e1 bigint; r text;
begin
  delete from public.events; delete from public.trainings; delete from auth.users; delete from private.saisons; delete from private.frueher; delete from public.teams where key not in ('black', 'white', 'grau', 'gold');
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('white', 'Team White', 'white', '2026-01-02'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set name = excluded.name, look = excluded.look, created_at = excluded.created_at, stats = true, beste = true;
  insert into auth.users (id, email) select pg_temp.u(i)::uuid, i || '@schritt29' from generate_series(1, 4) i;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['gold'], 'globaladmin', '{}'::text[]), (2, 'Ada Lang', array['gold'], 'admin', array['admin']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau', 'gold'], 'mitglied', '{}')) v(n, name, teams, rolle, rollen);
  insert into private.saisons (name, ab, phasen, created_at) values ((j - 3)::text, (h - 1140)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into y; insert into private.saisons (name, ab, phasen, created_at) values ((j - 2)::text, (h - 770)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into z;
  insert into private.saisons (name, ab, phasen, created_at) values ((j - 1)::text, (h - 405)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into a; insert into private.saisons (name, ab, phasen, created_at) values (j::text, (h - 40)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into b;
  -- Ein halber Record lässt sich gar nicht speichern, und neue Teams haben Stats und beste Spieler eingeschaltet
  begin insert into private.saison_teams (saison_id, team, s) values (a, 'grau', 3); raise exception 'halber Record ging'; exception when check_violation then null; end;
  perform pg_temp.gleich('neues Team', pg_temp.als(2, 'select public.save_team(null, ''Team Ganz Frisch'', ''grau'')'), 'ok'); perform pg_temp.gleich('alles an', (select stats || ' ' || beste from public.teams where name = 'Team Ganz Frisch'), 'true true'); delete from public.teams where name = 'Team Ganz Frisch';

  -- Letzte Saison: Grey hat ein Spiel, dazu Summen von Gamedays, die nach zwei Jahren schon gelöscht sind
  insert into public.events (kind, team, teams, title, place, starts_at, checked_at) values ('gameday', 'grau', '{grau}', 'Damals', 'Bern', now() - interval '100 days', now()) returning id into e1; insert into private.spiele (id, event_id, team, gegner, wir, sie) values (pg_temp.g(1)::uuid, e1, 'grau', 'Lions', 20, 12);
  insert into private.spiel_stats (spiel_id, user_id, td, xp1, xp2, ints, flag, sack, saf) values (pg_temp.g(1)::uuid, pg_temp.u(3)::uuid, 2, 1, 1, 1, 1, 1, 1);
  insert into private.saison_alt (saison_id, team, s, n, u) values (a, 'grau', 3, 1, 2), (a, 'white', 2, 2, 2), (b, 'grau', 1, 1, 1); insert into private.saison_alt_stats (saison_id, team, user_id, td, xp1, xp2, ints, flag, sack, saf) values (a, 'grau', pg_temp.u(3)::uuid, 10, 20, 30, 40, 50, 60, 70), (a, 'white', pg_temp.u(4)::uuid, 1, 1, 1, 1, 1, 1, 1), (b, 'grau', pg_temp.u(3)::uuid, 1, 1, 1, 1, 1, 1, 1);

  -- Was von Hand geschaltet ist, bleibt, wenn sich heute etwas ändert. Was niemand geschaltet hat, bleibt so, wie es damals war.
  perform pg_temp.gleich('schalten', pg_temp.sch(1, a, 'grau', 'beste', false) || pg_temp.sch(1, z, 'grau', 'stats', false), 'okok'); perform pg_temp.gleich('heute anders', pg_temp.sch(1, b, 'grau', 'beste', false) || pg_temp.sch(1, b, 'grau', 'stats', false) || pg_temp.sch(1, b, 'grau', 'beste', true) || pg_temp.sch(1, b, 'grau', 'stats', true) || pg_temp.als(2, 'select public.save_team(''grau'', ''Team Neu'', ''black'')'), 'okokokokok');
  perform pg_temp.gleich('damals', pg_temp.sj(3, a, 'grau') || '|' || pg_temp.sj(3, z, 'grau') || '|' || pg_temp.sj(3, b, 'grau'), 'grau s+b- 1/0|grau s-b+ 0/0|grau s+b+ 1/0');

  -- Nico spielt bei Grey und Gold und hat noch keine Stats: Die Kacheln verschwinden erst, wenn sie bei beiden aus sind
  perform pg_temp.gleich('nur bei Grey aus', pg_temp.sch(1, b, 'grau', 'stats', false), 'ok'); perform pg_temp.gleich('Kacheln bleiben', pg_temp.ich(4, 'me,stats_aus'), 'false'); perform pg_temp.gleich('auch bei Gold aus', pg_temp.sch(1, b, 'gold', 'stats', false), 'ok'); perform pg_temp.gleich('keine Kacheln', pg_temp.ich(4, 'me,stats_aus'), 'true');
  perform pg_temp.gleich('wieder an', pg_temp.sch(1, b, 'grau', 'stats', true) || pg_temp.sch(1, b, 'gold', 'stats', true), 'okok');

  -- Zurückholen gilt nur für dieses Team und nur in diesem Jahr
  perform pg_temp.gleich('mehrere löschen', pg_temp.dr(1, a, 'white') || pg_temp.dr(1, a, 'gold') || pg_temp.dr(1, z, 'gold') || pg_temp.dr(1, a, 'gold', false), 'okokokok'); perform pg_temp.gleich('nur Gold, nur in diesem Jahr', (pg_temp.eins(3, a, 'gold') is not null) || ' ' || (pg_temp.eins(3, a, 'white') is null) || ' ' || (pg_temp.eins(3, z, 'gold') is null), 'true true true');

  -- Grey heute löschen: Summen und Spiel zählen zusammen. Vom Jahr davor, wo nur ein Schalter stand, und von der laufenden Saison bleibt nichts.
  perform pg_temp.gleich('Grey löschen', pg_temp.als(2, 'select public.remove_team(''grau'')'), 'ok'); perform pg_temp.gleich('Record', pg_temp.eins(3, a, 'eigen'), 'eigen Team Grey/grau 4-1-2+!');
  perform pg_temp.gleich('Stats', (select concat_ws(' ', td, xp1, xp2, ints, flag, sack, saf) from private.saison_alt_stats where team = 'grau'), '12 21 31 41 51 61 71'), pg_temp.gleich('nur dort', (select string_agg(saison_id::text, ',') from private.saison_teams where team = 'grau') || ' ' || (select string_agg(saison_id::text, ',') from private.saison_alt where team = 'grau') || ' ' || (select string_agg(saison_id::text, ',') from private.saison_alt_stats where team = 'grau'), a || ' ' || a || ' ' || a), pg_temp.gleich('der Schalter bleibt aus', pg_temp.sj(3, a, 'grau'), 'grau s+b- 1/0');
  -- White war aus der letzten Saison gelöscht: Dann kommt es auch jetzt nicht zurück, und nichts bleibt liegen
  perform pg_temp.gleich('White löschen', pg_temp.als(2, 'select public.remove_team(''white'')'), 'ok'); perform pg_temp.gleich('ganz weg', (select count(*)::text from private.saison_teams where team = 'white') || (select count(*) from private.saison_alt where team = 'white') || (select count(*) from private.saison_alt_stats where team = 'white'), '000');
  -- Black hatte in einem Jahr nur einen MVP, in einem nur einen anderen Namen und in einem gar nichts
  perform pg_temp.gleich('Black früher', pg_temp.ehre(1, z, 'black', '[{"platz":0,"name":"Tim Kurz"}]') || pg_temp.tm(1, y, 'black', 'Team Nacht', 'gruen') || pg_temp.sch(1, z, 'black', 'stats', false) || pg_temp.sch(1, z, 'black', 'beste', false) || pg_temp.sch(1, y, 'black', 'beste', false), 'okokokokok'); perform pg_temp.gleich('Black löschen', pg_temp.als(2, 'select public.remove_team(''black'')'), 'ok');
  perform pg_temp.gleich('der MVP bleibt, der Name auch', pg_temp.eins(3, z, 'eigen') || '|' || pg_temp.eins(3, y, 'eigen') || '|' || pg_temp.sn(3, z, 'teams,0,mvp,0,name'), 'eigen Team Black/black 0-0-0+!|eigen Team Nacht/gruen 0-0-0+!|Tim Kurz'), pg_temp.gleich('die Schalter auch', pg_temp.sj(3, z, 'black') || '|' || pg_temp.sj(3, y, 'black'), 'black s-b- 0/0|black s+b- 0/0'), pg_temp.gleich('sonst nirgends', (select count(*)::text from private.saison_teams where team = 'black'), '2');
  -- Ein Team, das es nur noch im alten Jahr gibt, dort löschen: Auch seine Summen verschwinden
  perform pg_temp.gleich('Grey im alten Jahr löschen', pg_temp.dr(1, a, 'grau'), 'ok'); perform pg_temp.gleich('nichts übrig', (select count(*)::text from private.saison_teams where team = 'grau') || (select count(*) from private.saison_alt where team = 'grau') || (select count(*) from private.saison_alt_stats where team = 'grau') || (select count(*) from private.ehrungen where team = 'grau'), '0000');
  delete from public.events; delete from private.saisons; insert into private.saisons (name, ab) values (extract(year from now())::int::text, now() - interval '200 days');
end $x$;

-- ---- Schritt 30: wer dabei ist, beitreten ohne Team, Sportverantwortliche, Spielervertretung, MVP über der Nummer, Hall of Fame ----
-- Wer steht bei diesem Training auf der Liste? «Lea+» dabei, «Nico-» nicht dabei, «Mia?» offen
create or replace function pg_temp.zeichen(l jsonb) returns text language sql as $$ select coalesce(string_agg(split_part(x ->> 'name', ' ', 1) || case x ->> 'coming' when 'true' then '+' when 'false' then '-' else '?' end, ' ' order by x ->> 'name'), '') from jsonb_array_elements(l) x $$;
create or replace function pg_temp.tl(wer int, t bigint, ohne boolean default false) returns text language plpgsql as $$ declare q text := '(select x -> ''people'' from json_array_elements(private.cards(array[''black'', ''grau'', ''gold''], 60)) x where (x ->> ''id'')::bigint = ' || t || ')::text'; begin
  return pg_temp.zeichen((case when ohne then pg_temp.ohne_code(wer, q) else pg_temp.als(wer, 'select ' || q) end)::jsonb); end $$;
create or replace function pg_temp.el(wer int, e bigint, ohne boolean default false) returns text language plpgsql as $$ declare q text := 'coalesce(public.event_people(' || e || ')::text, ''null'')'; z text := '(select concat_ws(''/'', x ->> ''yes'', coalesce(x ->> ''no'', ''.''), coalesce(x ->> ''wait'', ''.'')) from json_array_elements(public.overview() -> ''events'') x where (x ->> ''id'')::bigint = ' || e || ')'; begin
  return (case when ohne then pg_temp.ohne_code(wer, z) else pg_temp.als(wer, 'select ' || z) end) || ' ' || pg_temp.zeichen((case when ohne then pg_temp.ohne_code(wer, q) else pg_temp.als(wer, 'select ' || q) end)::jsonb); end $$;
create or replace function pg_temp.wer30() returns text language sql as $$ select string_agg(split_part(name, ' ', 1) || ':' || role || case when roles = '{}' then '' else '(' || array_to_string(roles, '+') || ')' end || case when blocked_at is null then '' else ' zu' end, ' ' order by id) from public.profiles where number in (1, 2, 4, 5, 9) $$;
create or replace function pg_temp.hl(wer int) returns text language sql as $$ select case when pg_temp.als(wer, 'select public.hall_list()::text') is null then null else coalesce((select string_agg((x ->> 'art') || ':' || (x ->> 'name') || coalesce('#' || (x ->> 'number'), '') || coalesce(' ' || (x ->> 'jahr'), '') || case when x ->> 'info' <> '' then ' «' || (x ->> 'info') || '»' else '' end || case when (x ->> 'eigen')::boolean then ' eigen' when x ->> 'photo' is not null then ' profil' else '' end || case when (x ->> 'konto')::boolean then '' else ' extern' end, ', ' order by o)
  from jsonb_array_elements(pg_temp.als(wer, 'select public.hall_list()::text')::jsonb) with ordinality q (x, o)), '') end $$;
create or replace function pg_temp.hs(wer int, id bigint, art text, person int, name text, jahr int default null, info text default '', foto text default null) returns text language sql as $$ select pg_temp.als(wer, format('select public.save_hall(%s, %L, %L, %L, %L, %L, %L)', coalesce(id::text, 'null'), art, case when person is not null then pg_temp.u(person) end, name, jahr, info, foto)) $$;
do $x$
declare h date := pg_temp.heute(); j int := pg_temp.jahr(h - 40)::int; z bigint; a bigint; b bigint; t1 bigint; t2 bigint; e bigint; g bigint; r text; i bigint; k bigint; f1 text := '/9j/' || repeat('A', 400); f2 text := '/9j/' || repeat('B', 400); q text; w int;
begin
  delete from public.events; delete from public.trainings; delete from auth.users; delete from private.saisons; delete from private.frueher; delete from private.push_queue; delete from public.teams where key not in ('black', 'grau', 'gold');
  insert into public.teams (key, name, look, created_at) values ('black', 'Team Black', 'black', '2026-01-01'), ('grau', 'Team Grey', 'grau', '2026-01-03'), ('gold', 'Team Gold', 'verein', '2026-01-04') on conflict (key) do update set name = excluded.name, look = excluded.look, created_at = excluded.created_at, stats = true, beste = true;
  insert into auth.users (id, email) select pg_temp.u(n)::uuid, n || '@schritt30' from generate_series(1, 9) n;
  insert into public.profiles (id, name, first_name, number, team, teams, role, roles) select pg_temp.u(v.n)::uuid, v.name, split_part(v.name, ' ', 1), v.n, v.teams[1], v.teams, v.rolle, v.rollen from (values
    (1, 'Dave Test', array['black'], 'globaladmin', '{}'::text[]), (2, 'Ben Coach', array['grau', 'gold'], 'coach', array['coach']), (3, 'Lea Muster', array['grau', 'gold'], 'mitglied', '{}'), (4, 'Nico Beispiel', array['grau'], 'mitglied', '{}'), (5, 'Ole Probe', array['gold'], 'mitglied', '{}'),
    (6, 'Vera Vorstand', array['black'], 'mitglied', array['vorstand']), (7, 'Mia Weiss', array['grau'], 'mitglied', '{}'), (8, 'Kim Ohne', '{}', 'mitglied', '{}'), (9, 'Ada Lang', array['black'], 'admin', array['admin'])) v(n, name, teams, rolle, rollen);
  insert into private.saisons (name, ab, phasen, created_at) values ((j - 2)::text, (h - 770)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into z; insert into private.saisons (name, ab, phasen, created_at) values ((j - 1)::text, (h - 405)::timestamp at time zone 'Europe/Zurich', true, now() - interval '1 year') returning id into a;
  insert into private.saisons (name, ab, phasen, created_at) values (j::text, (h - 40)::timestamp at time zone 'Europe/Zurich', true, now()) returning id into b;

  -- Trainings: Mitglieder sehen nur, wer dabei ist, auch der Vorstand. Coaches sehen alle Antworten, auch bei Teams, die sie nicht leiten.
  insert into public.trainings (team, teams, place, starts_at, ends_at) values ('grau', '{grau}', 'Halle', now() + interval '5 days', now() + interval '5 days 2 hours') returning id into t1; insert into public.trainings (team, teams, place, starts_at, ends_at) values ('black', '{black}', 'Halle', now() + interval '6 days', now() + interval '6 days 2 hours') returning id into t2;
  insert into public.votes (training_id, user_id, coming) values (t1, pg_temp.u(3)::uuid, true), (t1, pg_temp.u(4)::uuid, false), (t2, pg_temp.u(6)::uuid, false), (t2, pg_temp.u(1)::uuid, true);
  perform pg_temp.gleich('Training, sieht ' || n, pg_temp.tl(n, t1), soll) from (values (3, 'Lea+'), (4, 'Lea+'), (7, 'Lea+'), (5, ''), (6, ''), (2, 'Ben? Lea+ Mia? Nico-'), (9, 'Ben? Lea+ Mia? Nico-'), (1, 'Ben? Lea+ Mia? Nico-')) v(n, soll);
  perform pg_temp.gleich('Training von Black, sieht ' || n, pg_temp.tl(n, t2), soll) from (values (6, 'Dave+'), (2, 'Ada? Dave+ Vera-'), (9, 'Ada? Dave+ Vera-')) v(n, soll); perform pg_temp.gleich('Admin ohne Code wie ein Mitglied', pg_temp.tl(9, t2, true) || pg_temp.tl(9, t1, true), 'Dave+');
  perform pg_temp.gleich('die eigene Absage sieht Nico', pg_temp.als(4, 'select public.overview() -> ''next'' ->> ''mine'''), 'false'), pg_temp.gleich('sonst steht sein Name nirgends', (position('Nico' in pg_temp.als(3, 'select public.overview()::text')) + position('Mia' in pg_temp.als(3, 'select public.overview()::text')))::text, '0'), pg_temp.gleich('beim Coach schon', (position('Nico' in pg_temp.als(2, 'select public.overview()::text')) > 0)::text, 'true');
  -- Events: das Gleiche, hier sieht auch der Vorstand alles, und Coaches auch bei Events, die sie nicht ändern dürfen
  insert into public.events (kind, title, place, starts_at, signup_until) values ('event', 'Essen', 'Bern', now() + interval '9 days', h + 5) returning id into e; insert into public.events (kind, team, teams, title, place, starts_at, signup_until) values ('gameday', 'grau', '{grau}', 'Gameday', 'Bern', now() + interval '10 days', h + 5) returning id into g;
  insert into public.event_votes (event_id, user_id, coming) values (e, pg_temp.u(3)::uuid, true), (e, pg_temp.u(4)::uuid, false), (g, pg_temp.u(3)::uuid, true), (g, pg_temp.u(4)::uuid, false);
  perform pg_temp.gleich('Vereinsevent, sieht ' || n, pg_temp.el(n, e), soll) from (values (3, '1/./. Lea+'), (4, '1/./. Lea+'), (8, '1/./. Lea+')) v(n, soll); perform pg_temp.gleich('Vereinsevent, alles sieht ' || n, pg_temp.el(n, e), '1/1/7 Ada? Ben? Dave? Kim? Lea+ Mia? Nico- Ole? Vera?') from unnest(array[1, 2, 6, 9]) n;
  perform pg_temp.gleich('Teamevent, sieht ' || n, pg_temp.el(n, g), soll) from (values (7, '1/./. Lea+'), (2, '1/1/2 Ben? Lea+ Mia? Nico-'), (6, '1/1/2 Ben? Lea+ Mia? Nico-'), (9, '1/1/2 Ben? Lea+ Mia? Nico-')) v(n, soll); perform pg_temp.gleich('Admin ohne Code wie ein Mitglied', pg_temp.el(9, e, true), '1/./. Lea+');
  perform pg_temp.gleich('fremdes Team sieht nichts', pg_temp.als(5, format('select public.event_people(%s)::text', g)), '[]');
  update public.profiles set blocked_at = now() where number = 3; perform pg_temp.gleich('Gesperrte zählen nicht', pg_temp.el(7, g) || '|' || pg_temp.tl(7, t1), '0/./. |'); update public.profiles set blocked_at = null where number = 3;

  -- Beitreten ohne Team
  delete from private.tries; delete from private.antraege; update private.club set hash = encode(sha256(convert_to(salt || 'nur-fuer-den-test', 'UTF8')), 'hex');
  delete from public.profiles where number = 8; perform pg_temp.gleich('vor dem Beitritt weiss die App: ohne Team geht', pg_temp.als(8, 'select public.overview() ->> ''offen'''), 'true');
  perform pg_temp.sag('erfundenes Team', 8, 'public.join_club(''nur-fuer-den-test'', ''Kim Ohne'', null, ''nix'')', 'team_weg'), pg_temp.sag('leerer Text ist kein Team', 8, 'public.join_club(''nur-fuer-den-test'', ''Kim Ohne'', null, '''')', 'team_weg'), pg_temp.sag('falsches Passwort zählt auch ohne Team', 8, 'public.join_club(''falsch'', ''Kim Ohne'', null, null)', 'falsch');
  perform pg_temp.sag('noch offen', 8, 'public.join_club(''nur-fuer-den-test'', ''Kim Ohne'', null, null)', 'wartet'); perform pg_temp.gleich('wartet ohne Team', pg_temp.als(8, 'select public.overview() ->> ''antrag''')::jsonb::text, '{"name": "Kim Ohne", "team": null, "number": null}'), pg_temp.gleich('Admin sieht es', pg_temp.als(9, 'select public.join_requests() -> 0 ->> ''name'' || coalesce(public.join_requests() -> 0 ->> ''team'', '' offen'')'), 'Kim Ohne offen');
  perform pg_temp.sag('freigeben', 9, 'public.join_accept(' || pg_temp.p(8) || ')', 'ok'); perform pg_temp.gleich('dabei, ohne Team', pg_temp.als(8, 'select (public.overview() -> ''me'' ->> ''teams'') || coalesce(public.overview() -> ''me'' ->> ''team'', ''-'') || json_array_length(public.overview() -> ''trainings'')'), '[]-0'), pg_temp.gleich('Vereinsevent sieht Kim', pg_temp.el(8, e), '1/./. Lea+');
  update public.profiles set number = 8 where id = pg_temp.u(8)::uuid;

  -- Sportverantwortlich: Diese Rolle gibt nur ein Globaladmin. Danach gelten die Rechte eines Admins, mit Code, ohne einen der zwei Plätze.
  perform pg_temp.gleich('gibt ' || n, pg_temp.sp(n, 5, '{gold}', '{sport}'), soll) from (values (9, 'kein_globaladmin'), (2, 'kein_admin'), (6, 'kein_admin'), (5, 'kein_admin')) v(n, soll); perform pg_temp.gleich('Globaladmin ohne Code', pg_temp.ohne_q(1, 'select public.save_person(' || pg_temp.p(5) || ', ''{gold}'', ''{sport}'', false)'), 'kein_admin');
  perform pg_temp.gleich('noch nichts', pg_temp.als(5, 'select coalesce(public.people()::text, ''-'')'), '-'); perform pg_temp.gleich('Globaladmin gibt sie', pg_temp.sp(1, 5, '{gold}', '{sport}'), 'ok'); perform pg_temp.gleich('Stand', pg_temp.wer30() || ' ' || private.plaetze('admin'), 'Dave:globaladmin Ben:coach(coach) Nico:mitglied Ole:admin(sport) Ada:admin(admin) 1');
  perform pg_temp.gleich('mit Code alles vom Admin', pg_temp.als(5, 'select json_array_length(public.people()) || (public.overview() -> ''me'' ->> ''role'') || json_array_length(public.archive(3) -> ''items'') || coalesce(public.join_requests()::text, ''-'')'), '9admin0[]'), pg_temp.gleich('ohne Code nichts', pg_temp.ohne_code(5, 'coalesce(public.people()::text, ''-'') || coalesce(public.join_requests()::text, ''-'')'), '--');
  perform pg_temp.gleich('verwaltet Leute', pg_temp.sp(5, 7, '{grau,gold}', '{coach}'), 'ok'); perform pg_temp.gleich('und zurück', pg_temp.sp(5, 7, '{grau}', '{}'), 'ok'); perform pg_temp.gleich('sich selbst ändern, die Rolle bleibt', pg_temp.sp(5, 5, '{gold}', '{sport,material}') || pg_temp.sp(5, 5, '{gold}', '{sport}'), 'okok'); perform pg_temp.gleich('sich selbst die Rolle nehmen geht nicht', pg_temp.sp(5, 5, '{gold}', '{}'), 'kein_globaladmin'), pg_temp.gleich('anderen geben auch nicht', pg_temp.sp(5, 4, '{grau}', '{sport}'), 'kein_globaladmin'), pg_temp.gleich('Admin nimmt sie nicht', pg_temp.sp(9, 5, '{gold}', '{coach}'), 'kein_globaladmin');
  perform pg_temp.gleich('Admin ändert daneben anderes', pg_temp.sp(9, 5, '{gold,grau}', '{sport,material}'), 'ok'); perform pg_temp.gleich('die Rolle bleibt', (select role || roles::text || teams::text from public.profiles where number = 5), 'admin{material,sport}{grau,gold}'); perform pg_temp.gleich('zurück', pg_temp.sp(1, 5, '{gold}', '{sport}'), 'ok');
  -- was dem Globaladmin bleibt
  perform pg_temp.gleich('nicht für Sportverantwortliche: ' || s, pg_temp.als(5, 'select ' || s), soll) from (values ('public.set_club_code(''Ganz-neues-Passwort'')', 'kein_globaladmin'), ('public.block_person(' || pg_temp.p(4) || ', true)', 'kein_globaladmin'), ('public.save_role(null, ''Neu'', true)', 'kein_globaladmin'), ('public.admins_2fa()::text', null), ('public.make_global(' || pg_temp.p(9) || ')', 'kein_globaladmin'), ('public.hand_over(' || pg_temp.p(9) || ')', 'kein_globaladmin'), ('public.drop_global(' || pg_temp.p(1) || ')', 'kein_globaladmin'), ('public.block_list()::text', null)) v(s, soll);
  -- alte Saisons: Globaladmin und Sportverantwortliche, mit Code. Admins und Vorstand nicht.
  perform pg_temp.gleich('alte Saison als ' || n, concat_ws(' ', pg_temp.tm(n, a, 'black', 'Team Nacht', 'black', 3, 2, 1), pg_temp.sch(n, a, 'black', 'stats', false), pg_temp.ehre(n, a, 'black', '[{"platz":0,"name":"Max Früher"}]'), pg_temp.dr(n, a, 'black'), pg_temp.dr(n, a, 'black', false), pg_temp.sai28(n, z, (j - 2)::text, h - 771), pg_temp.sai28(n, null, (j - 3)::text, h - 1140)), soll)
    from (values (9, 'kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin'), (6, 'kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin kein_globaladmin kein_admin kein_admin'), (5, 'ok ok ok ok ok ok ok')) v(n, soll);
  perform pg_temp.gleich('ohne Code nicht', pg_temp.ohne_q(5, format('select public.save_season_team(%s, ''black'', ''X Y'', ''black'', 1, 1, 1)', a)), 'kein_globaladmin'); perform pg_temp.gleich('steht da', pg_temp.eins(9, a, 'black'), 'black Team Nacht/black 3-2-1*+');
  perform pg_temp.gleich('Liste der Saisons', pg_temp.liste(5) || '|' || pg_temp.liste(9), format('%s*- %s %s- %s-|%s*- %s %s %s', j, j - 1, j - 2, j - 3, j, j - 1, j - 2, j - 3)); perform pg_temp.gleich('bearbeiten sehen', (pg_temp.sn(5, a, 'weg') is not null)::text || (pg_temp.sn(9, a, 'weg') is not null) || (pg_temp.sn(5, a, 'teams,0,auto') is not null) || (pg_temp.sn(9, a, 'teams,0,auto') is not null), 'truefalsetruefalse');
  select id into i from private.saisons where name = (j - 3)::text; perform pg_temp.gleich('löschen: Admin nicht', pg_temp.als(9, format('select public.remove_season(%s)', i)), 'kein_globaladmin'); perform pg_temp.gleich('Sportverantwortliche schon', pg_temp.als(5, format('select public.remove_season(%s)', i)), 'ok');
  -- Plätze: zwei Admins und dazu Sportverantwortliche
  perform pg_temp.gleich('zweiter Admin', pg_temp.sp(5, 4, '{grau}', '{admin}'), 'ok'); perform pg_temp.gleich('dritter nicht', pg_temp.sp(1, 7, '{grau}', '{admin}'), 'admins_voll'), pg_temp.gleich('auch nicht dazu', pg_temp.sp(1, 5, '{gold}', '{sport,admin}'), 'admins_voll'); perform pg_temp.gleich('noch jemand Sportverantwortlich geht', pg_temp.sp(1, 7, '{grau}', '{sport}'), 'ok'); perform pg_temp.gleich('Plätze', private.plaetze('admin')::text, '2');
  perform pg_temp.gleich('wieder weg', pg_temp.sp(1, 7, '{grau}', '{}') || pg_temp.sp(1, 4, '{grau}', '{}'), 'okok'); perform pg_temp.gleich('ohne Rolle keine Rechte', (select string_agg(role, ',' order by number) from public.profiles where number in (4, 7)), 'mitglied,mitglied');
  perform pg_temp.gleich('beides zusammen', pg_temp.sp(1, 5, '{gold}', '{sport,admin}'), 'ok'); perform pg_temp.gleich('braucht einen Platz', private.plaetze('admin')::text, '2'); perform pg_temp.gleich('den Haken Admin nimmt er sich nicht selbst', pg_temp.sp(5, 5, '{gold}', '{sport}'), 'selbst'); perform pg_temp.gleich('ein anderer Admin schon', pg_temp.sp(9, 5, '{gold}', '{sport}'), 'ok'); perform pg_temp.gleich('und bleibt mit Rechten', pg_temp.wer30() || ' ' || private.plaetze('admin'), 'Dave:globaladmin Ben:coach(coach) Nico:mitglied Ole:admin(sport) Ada:admin(admin) 1');
  -- Sperren und freigeben
  perform pg_temp.sag('sperren', 1, 'public.block_person(' || pg_temp.p(5) || ', true)', 'ok'); perform pg_temp.gleich('gesperrt: nichts', pg_temp.als(5, 'select coalesce(public.people()::text, ''-'')'), '-'); perform pg_temp.gleich('zwei andere Admins', pg_temp.sp(1, 4, '{grau}', '{admin}'), 'ok'); perform pg_temp.sag('freigeben, obwohl beide Plätze besetzt sind', 1, 'public.block_person(' || pg_temp.p(5) || ', false)', 'ok'); perform pg_temp.gleich('wie vorher', (select role || roles::text from public.profiles where number = 5), 'admin{sport}');
  update public.profiles set roles = '{admin,sport,coach}', blocked_at = now() where number = 5; perform pg_temp.sag('mit beiden Rollen: ohne Admin zurück', 1, 'public.block_person(' || pg_temp.p(5) || ', false)', 'ok_ohne_admin'); perform pg_temp.gleich('die Rechte bleiben', (select role || roles::text from public.profiles where number = 5), 'admin{sport,coach}');
  update public.profiles set roles = '{admin,coach}', blocked_at = now() where number = 5; perform pg_temp.sag('nur Admin: wird Coach', 1, 'public.block_person(' || pg_temp.p(5) || ', false)', 'ok_ohne_admin'); perform pg_temp.gleich('Coach', (select role || roles::text from public.profiles where number = 5), 'coach{coach}');
  update public.profiles set roles = '{sport}', role = 'admin' where number = 5;
  -- Push bei neuen Anmeldungen
  insert into private.push_subs (user_id, endpoint, p256dh, auth) values (pg_temp.u(5)::uuid, 'https://fcm.googleapis.com/fcm/send/5', repeat('A', 87), repeat('B', 22)); delete from private.push_queue; perform private.antrag_push(); perform pg_temp.gleich('Push bei neuer Anmeldung', (select string_agg(right(user_id::text, 1) || title, ',') from private.push_queue), '5Neue Anmeldung'); delete from private.push_subs; delete from private.push_queue;

  -- Globaladmin weitergeben: 2 Admins (Nico und Ada) sind besetzt
  delete from auth.mfa_factors; insert into auth.mfa_factors (id, user_id, status) select gen_random_uuid(), id, 'verified' from auth.users where id in (pg_temp.u(5)::uuid, pg_temp.u(9)::uuid, pg_temp.u(1)::uuid);
  perform pg_temp.gleich('Liste', (select string_agg((x ->> 'name') || ':' || (x ->> 'role') || (x ->> 'spv') || (x ->> 'platz'), ', ') from jsonb_array_elements(pg_temp.als(1, 'select public.admins_2fa()::text')::jsonb) x), 'Dave Test:globaladminfalsefalse, Ada Lang:adminfalsetrue, Nico Beispiel:adminfalsetrue, Ole Probe:admintruefalse');
  perform pg_temp.gleich('an Ole: Dave bräuchte einen Platz als Admin', pg_temp.global(1, 'hand_over', pg_temp.u(5)), 'admins_voll'); perform pg_temp.gleich('Nico weg', pg_temp.sp(1, 4, '{grau}', '{}'), 'ok'); perform pg_temp.gleich('jetzt geht es', pg_temp.global(1, 'hand_over', pg_temp.u(5)), 'ok'); perform pg_temp.gleich('Stand', pg_temp.wer30(), 'Dave:admin(admin) Ben:coach(coach) Nico:mitglied Ole:globaladmin(sport) Ada:admin(admin)');
  perform pg_temp.gleich('Ole gibt sie zurück und braucht keinen Platz', pg_temp.global(5, 'hand_over', pg_temp.u(9)), 'ok'); perform pg_temp.gleich('Stand', pg_temp.wer30(), 'Dave:admin(admin) Ben:coach(coach) Nico:mitglied Ole:admin(sport) Ada:globaladmin(admin)');
  perform pg_temp.gleich('zweiter Globaladmin', pg_temp.global(9, 'make_global', pg_temp.u(5)), 'ok'); perform pg_temp.gleich('noch ein Admin', pg_temp.sp(9, 4, '{grau}', '{admin}'), 'ok'); perform pg_temp.gleich('beide Plätze besetzt, Ole wieder weg', pg_temp.global(9, 'drop_global', pg_temp.u(5)), 'ok'); perform pg_temp.gleich('behält die Rechte', pg_temp.wer30(), 'Dave:admin(admin) Ben:coach(coach) Nico:admin(admin) Ole:admin(sport) Ada:globaladmin(admin)');
  update public.profiles set role = 'globaladmin', roles = '{admin,sport}' where number = 5; perform pg_temp.gleich('auch wer beide Haken hatte', pg_temp.global(9, 'drop_global', pg_temp.u(5)), 'ok'); perform pg_temp.gleich('braucht danach keinen Platz', pg_temp.wer30() || private.plaetze('admin'), 'Dave:admin(admin) Ben:coach(coach) Nico:admin(admin) Ole:admin(sport) Ada:globaladmin(admin)2');
  -- Ein Globaladmin mit beiden Haken übergibt an einen Admin: Danach ist er nur noch Sportverantwortlich, und der Platz des anderen wird frei
  update public.profiles set role = 'mitglied', roles = '{}' where number = 4; update public.profiles set role = 'admin', roles = '{admin}' where number = 9; update public.profiles set role = 'globaladmin', roles = '{admin,sport}' where number = 5; perform pg_temp.gleich('übergeben mit beiden Haken', pg_temp.global(5, 'hand_over', pg_temp.u(1)), 'ok'); perform pg_temp.gleich('danach nur Sportverantwortlich', pg_temp.wer30(), 'Dave:globaladmin(admin) Ben:coach(coach) Nico:mitglied Ole:admin(sport) Ada:admin(admin)');
  -- Admins von früher haben den Haken nicht immer. Sie zählen trotzdem.
  update public.profiles set role = 'admin', roles = '{}' where number = 4; perform pg_temp.gleich('Admin ohne Haken zählt', private.plaetze('admin')::text, '2'); update public.profiles set role = 'mitglied' where number = 4;
  -- Ist ein Platz frei, bekommt ihn ein Sportverantwortlicher trotzdem nicht, wenn man ihm den Globaladmin wegnimmt
  update public.profiles set role = 'globaladmin', roles = '{sport}' where number = 5; perform pg_temp.gleich('wegnehmen mit freiem Platz', pg_temp.global(1, 'drop_global', pg_temp.u(5)), 'ok'); perform pg_temp.gleich('nur Sportverantwortlich', pg_temp.wer30() || private.plaetze('admin'), 'Dave:globaladmin(admin) Ben:coach(coach) Nico:mitglied Ole:admin(sport) Ada:admin(admin)1');
  -- Zwei Admins sind da, und ein Globaladmin gibt seine Rolle einem anderen Sportverantwortlichen: Beide brauchen keinen Platz
  update public.profiles set role = 'admin', roles = '{admin}' where number = 4; update public.profiles set role = 'admin', roles = '{sport}' where number = 1; update public.profiles set role = 'globaladmin' where number = 5; perform pg_temp.gleich('von Sportverantwortlich zu Sportverantwortlich', pg_temp.global(5, 'hand_over', pg_temp.u(1)), 'ok'); perform pg_temp.gleich('danach', pg_temp.wer30(), 'Dave:globaladmin(sport) Ben:coach(coach) Nico:admin(admin) Ole:admin(sport) Ada:admin(admin)');
  update public.profiles set role = 'mitglied', roles = '{}' where number = 4; update public.profiles set roles = '{admin}' where number = 1;

  -- Spielervertretung aller Teams: nur für sie selbst und Admins
  update public.profiles set roles = '{spielervertretung}' where number in (4, 8); update public.profiles set roles = '{spielervertretung,vorstand}' where number = 6;
  perform pg_temp.gleich('Spielervertretung, sieht ' || n, (select string_agg(split_part(x ->> 'name', ' ', 1), ' ') from jsonb_array_elements(nullif(pg_temp.als(n, 'select (public.overview() -> ''reps'')::text'), 'null')::jsonb) x), soll) from (values (4, 'Vera Nico Kim'), (6, 'Vera Nico Kim'), (8, 'Vera Nico Kim'), (1, 'Vera Nico Kim'), (9, 'Vera Nico Kim'), (5, 'Vera Nico Kim'), (3, null), (2, null), (7, null)) v(n, soll);
  perform pg_temp.gleich('Admin ohne Code nicht', pg_temp.ohne_code(9, 'public.overview() ->> ''reps'''), null); update public.profiles set blocked_at = now() where number = 6; perform pg_temp.gleich('Gesperrte weder darin noch davor', (select string_agg(split_part(x ->> 'name', ' ', 1), ' ') from jsonb_array_elements(pg_temp.als(4, 'select (public.overview() -> ''reps'')::text')::jsonb) x) || coalesce(pg_temp.als(6, 'select public.overview() ->> ''reps'''), '-'), 'Nico Kim-'); update public.profiles set blocked_at = null where number = 6;

  -- MVP der letzten Saison
  delete from private.ehrungen; delete from private.saison_teams; insert into private.ehrungen (saison_id, team, platz, user_id, art) values (a, 'grau', 0, pg_temp.u(3)::uuid, 'wahl'), (z, 'grau', 0, pg_temp.u(4)::uuid, 'hand'), (a, 'grau', 1, pg_temp.u(7)::uuid, 'hand');
  perform pg_temp.gleich('MVP, sieht ' || n, pg_temp.als(n, 'select public.overview() ->> ''mvp'''), soll) from (values (3, 'true'), (4, 'false'), (7, 'false'), (1, 'false')) v(n, soll);
  insert into private.saison_teams (saison_id, team, weg) values (a, 'grau', true); perform pg_temp.gleich('Team aus dem Jahr gelöscht', pg_temp.als(3, 'select public.overview() ->> ''mvp'''), 'false'); delete from private.saison_teams;
  update private.saisons set ab = now() + interval '30 days' where id = b; perform pg_temp.gleich('solange die nächste Saison noch nicht begonnen hat, ist es die davor', pg_temp.als(3, 'select public.overview() ->> ''mvp''') || pg_temp.als(4, 'select public.overview() ->> ''mvp'''), 'falsetrue'); update private.saisons set ab = (h - 40)::timestamp at time zone 'Europe/Zurich' where id = b;

  -- Hall of Fame und Ehrenmitglieder
  perform pg_temp.gleich('leer', pg_temp.hl(3), ''); perform pg_temp.gleich('eintragen als ' || n, pg_temp.hs(n, null, 'fame', 3, null), 'kein_globaladmin') from unnest(array[2, 3, 5, 6, 9]) n; perform pg_temp.gleich('Globaladmin ohne Code', pg_temp.ohne_q(1, 'select public.save_hall(null, ''fame'', null, ''Max Alt'', null, '''', null)'), 'kein_globaladmin');
  perform pg_temp.gleich(was, pg_temp.hs(1, null, art, person, name, jahr, info, foto), soll) from (values ('Art fehlt', null, 3, null, null::int, '', null, 'ehrung_falsch'), ('Art falsch', 'mvp', 3, null, null, '', null, 'ehrung_falsch'), ('weder Person noch Name', 'fame', null, null, null, '', null, 'name'), ('Name zu kurz', 'fame', null, ' x ', null, '', null, 'name'), ('Name zu lang', 'fame', null, repeat('x', 41), null, '', null, 'name'), ('Jahr zu früh', 'fame', null, 'Max Alt', 1949, '', null, 'hall_jahr'),
    ('Jahr zu spät', 'fame', null, 'Max Alt', extract(year from h)::int + 2, '', null, 'hall_jahr'), ('Text zu lang', 'fame', null, 'Max Alt', null, repeat('x', 201), null, 'text_lang'), ('kein Foto', 'fame', null, 'Max Alt', null, '', 'abc', 'foto')) v(was, art, person, name, jahr, info, foto, soll);
  perform pg_temp.gleich('nichts entstanden', (select count(*)::text from private.hall) || (select count(*) from private.photos), '00'); update public.profiles set blocked_at = now() where number = 7; perform pg_temp.gleich('Gesperrte gehen nicht', pg_temp.hs(1, null, 'fame', 7, null), 'person_weg'); update public.profiles set blocked_at = null where number = 7;
  perform pg_temp.gleich('Mitglied', pg_temp.hs(1, null, 'fame', 3, 'wird nicht genommen', 2020, '  Viele TD  '), 'ok'); perform pg_temp.gleich('ohne Konto, mit Foto', pg_temp.hs(1, null, 'fame', null, ' Max   Alt ', 1950, '', f1), 'ok'); perform pg_temp.gleich('Ehrenmitglied', pg_temp.hs(1, null, 'ehren', 3, null, null, ''), 'ok'); perform pg_temp.gleich('nächstes Jahr geht noch', pg_temp.hs(1, null, 'ehren', null, 'Zoë Köhler', extract(year from h)::int + 1, repeat('ü', 200)), 'ok');
  perform pg_temp.gleich('schon da', pg_temp.hs(1, null, 'fame', 3, null) || pg_temp.hs(1, null, 'fame', null, 'max alt'), 'hall_schonhall_schon'); perform pg_temp.gleich('Liste, sieht ' || n, replace(pg_temp.hl(n), repeat('ü', 200), '…'), format('ehren:Zoë Köhler %s «…» extern, fame:Lea Muster#3 2020 «Viele TD», fame:Max Alt 1950 eigen extern, ehren:Lea Muster#3', extract(year from h)::int + 1)) from unnest(array[3, 8, 1]) n;
  update public.profiles set blocked_at = now() where number = 6; perform pg_temp.gleich('Gesperrte sehen nichts', pg_temp.hl(6), null); update public.profiles set blocked_at = null where number = 6;
  perform pg_temp.gleich('die Kennung der Person nur für Globaladmins', (position(pg_temp.u(3) in pg_temp.als(1, 'select public.hall_list()::text')) > 0)::text || (position(pg_temp.u(3) in pg_temp.als(9, 'select public.hall_list()::text')) > 0) || (position(pg_temp.u(3) in pg_temp.als(3, 'select public.hall_list()::text')) > 0), 'truefalsefalse');
  -- Foto: bleiben, ersetzen, entfernen, mit dem Eintrag löschen
  select id into i from private.hall where name = 'Max Alt'; select id into k from private.hall where art = 'fame' and user_id = pg_temp.u(3)::uuid; perform pg_temp.gleich('Foto für Mitglieder', pg_temp.als(3, format('select public.photos(array[%L]::uuid[]) -> 0 ->> ''data''', (select photo from private.hall where id = i))), f1);
  perform pg_temp.gleich('ändern', pg_temp.hs(1, i, 'fame', 5, 'Max Alter', null, 'Neu'), 'ok'); perform pg_temp.gleich('Foto bleibt, die Person auch', (select concat_ws(' ', name, coalesce(user_id::text, '-'), coalesce(jahr::text, '-'), info, photo is not null) from private.hall where id = i), 'Max Alter - - Neu t'); perform pg_temp.gleich('neues Foto', pg_temp.hs(1, i, 'fame', null, 'Max Alter', null, 'Neu', f2), 'ok'); perform pg_temp.gleich('das alte ist weg', (select string_agg(left(data, 5), ',') from private.photos), '/9j/B');
  perform pg_temp.gleich('Foto entfernen', pg_temp.hs(1, i, 'fame', null, 'Max Alter', null, 'Neu', ''), 'ok'); perform pg_temp.gleich('weg', (select count(*)::text from private.photos) || (select (photo is null)::text from private.hall where id = i), '0true'); perform pg_temp.gleich('ein falsches Foto ändert nichts', pg_temp.hs(1, i, 'fame', null, 'Ganz Anders', null, 'Neu', 'x'), 'foto'); perform pg_temp.gleich('noch gleich', (select name from private.hall where id = i), 'Max Alter');
  perform pg_temp.gleich('bei Mitgliedern bleibt der Name aus dem Profil', pg_temp.hs(1, k, 'fame', null, 'Falscher Name', 2021, ''), 'ok'); perform pg_temp.gleich('Lea', (select (user_id = pg_temp.u(3)::uuid)::text || coalesce(name, '-') || jahr from private.hall where id = k), 'true-2021'); perform pg_temp.gleich('umziehen zu den Ehrenmitgliedern, wo Lea schon steht', pg_temp.hs(1, k, 'ehren', null, null), 'hall_schon'), pg_temp.gleich('gibt es nicht', pg_temp.hs(1, 99999, 'fame', null, 'Niemand Da'), 'hall_weg'), pg_temp.gleich('auf einen Namen, den es schon gibt', pg_temp.hs(1, i, 'ehren', null, 'zoë köhler'), 'hall_schon'); perform pg_temp.gleich('Gross und klein beim eigenen Eintrag geht', pg_temp.hs(1, i, 'ehren', null, 'MAX ALTER', 2000, '', f1), 'ok'); perform pg_temp.gleich('steht jetzt bei den Ehrenmitgliedern', (select art || ' ' || name from private.hall where id = i), 'ehren MAX ALTER');
  -- Profilfoto, gesperrt, gelöscht
  insert into private.photos (id, owner, data) values ('20000000-0000-4000-8000-000000000001', pg_temp.u(3)::uuid, f2); update public.profiles set photo = '20000000-0000-4000-8000-000000000001' where number = 3; perform pg_temp.gleich('ohne eigenes gilt das Profilfoto', (select string_agg(x, ',') from regexp_split_to_table(pg_temp.hl(8), ', ') x where x like '%Lea%'), 'fame:Lea Muster#3 2021 profil,ehren:Lea Muster#3 profil'); perform pg_temp.gleich('eigenes Foto geht vor', pg_temp.hs(1, k, 'fame', null, null, 2021, '', f1), 'ok'); perform pg_temp.gleich('eigen', (pg_temp.hl(8) like '%fame:Lea Muster#3 2021 eigen%')::text, 'true'); perform pg_temp.gleich('es ist auch dieses Foto', (select ((x ->> 'photo') = h.photo::text)::text || ((x ->> 'photo') <> '20000000-0000-4000-8000-000000000001') from jsonb_array_elements(pg_temp.als(8, 'select public.hall_list()::text')::jsonb) x, private.hall h where h.id = k and (x ->> 'id')::bigint = k), 'truetrue');
  update public.profiles set blocked_at = now() where number = 3; perform pg_temp.gleich('Gesperrte stehen nicht da', (pg_temp.hl(8) like '%Lea%')::text, 'false'); update public.profiles set blocked_at = null where number = 3; perform pg_temp.gleich('Konto löschen', pg_temp.als(3, 'select public.delete_me()'), 'ok'); perform pg_temp.gleich('auch hier weg, mit Foto', (select string_agg(coalesce(name, '-'), ',' order by name) from private.hall) || (select count(*) from private.photos), 'MAX ALTER,Zoë Köhler1');
  perform pg_temp.gleich('löschen als ' || n, pg_temp.als(n, format('select public.remove_hall(%s)', i)), 'kein_globaladmin') from unnest(array[2, 5, 9]) n; perform pg_temp.gleich('löschen', pg_temp.als(1, format('select public.remove_hall(%s)', i)) || pg_temp.als(1, format('select public.remove_hall(%s)', i)), 'okhall_weg'); perform pg_temp.gleich('das Foto auch', (select count(*)::text from private.photos), '0');
  insert into private.hall (art, name) select 'fame', 'Person ' || n from generate_series(1, 199) n; perform pg_temp.gleich('voll', pg_temp.hs(1, null, 'fame', null, 'Eine zu viel'), 'hall_voll'); perform pg_temp.gleich('ändern geht noch', pg_temp.hs(1, (select id from private.hall where name = 'Person 1'), 'fame', null, 'Person Eins'), 'ok'); delete from private.hall;
  perform pg_temp.sag('ohne Login: ' || s, 0, s, 'verboten') from unnest(array['public.hall_list()', 'public.save_hall(null, ''fame'', null, ''Max'', null, '''', null)', 'public.remove_hall(1)', '(select count(*) from private.hall)']) s; perform pg_temp.sag('nicht direkt: ' || s, 1, s, 'verboten') from unnest(array['(select count(*) from private.hall)', 'private.saison_chef()', 'private.alle_antworten()', 'private.admin_platz(null)', 'private.plaetze(''admin'')', 'private.hall_foto()']) s;
  delete from auth.users;
end $x$;

-- Schritt 31: Videos und Bilder im Grundkurs. 1 Coach, 2 Mitglied, 5 Admin, 7 gesperrter Coach, 8 Verwaltung des Ordners
create or replace function pg_temp.km(n int, punkt text, video text default null, bild text default '/9j/AAAA', dauer int default null, b int default 16, h int default 9) returns text language sql as $$
  select pg_temp.als(n, format('select public.save_kurs_medium(%L, %L, %L, %L, %L, %L) ->> ''r''', punkt, video, dauer, bild, b, h)) $$;
create or replace function pg_temp.lade(n int, name text, ordner text default 'kurs', mb int default 1) returns text language sql as $$
  select pg_temp.als(n, format('with x as (insert into storage.objects (bucket_id, name, metadata) values (%L, %L, %L) returning 1) select count(*)::text from x', ordner, name, json_build_object('size', mb * 1048576))) $$;
create or replace function pg_temp.loesch(n int, datei text) returns text language sql as $$
  select pg_temp.als(n, format('with x as (delete from storage.objects where bucket_id = ''kurs'' and name = %L returning 1) select count(*)::text from x', datei)) $$;
do $x$
declare v text := '11111111-1111-4111-8111-111111111111.mp4'; w text := '22222222-2222-4222-8222-222222222222.mov'; i bigint; f uuid; r text;
begin
  delete from storage.objects; delete from private.photos; delete from auth.users; perform set_config('test.aal', 'aal2', true);
  insert into auth.users (id, email) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, n || '@test31' from unnest(array[1, 2, 5, 7, 8]) n;
  insert into public.profiles (id, name, number, team, teams, role, roles, blocked_at) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'Person ' || n, n, t.key, array[t.key], ro, rn, ge
    from (select key from public.teams order by created_at limit 1) t, (values (1, 'coach', '{coach}'::text[], null::timestamptz), (2, 'mitglied', '{}', null), (5, 'admin', '{admin}', null), (7, 'coach', '{coach}', now()), (8, 'mitglied', '{ordner_verwaltung}', null)) x(n, ro, rn, ge);
  perform pg_temp.gleich('Speicher kurs: privat, nur Videos, 50 MB', (select public::text || ' ' || array_to_string(allowed_mime_types, ',') || ' ' || file_size_limit from storage.buckets where id = 'kurs'), 'false video/mp4,video/quicktime,video/x-m4v,video/webm 52428800');
  -- wer die Liste sieht, und wer hochladen darf
  perform pg_temp.gleich('leere Liste, sieht ' || n, pg_temp.als(n, 'select public.kurs_medien()::text'), soll) from (values (1, '{"edit" : true, "medien" : []}'), (2, '{"edit" : false, "medien" : []}'), (5, '{"edit" : true, "medien" : []}'), (7, null), (8, '{"edit" : true, "medien" : []}'), (0, 'verboten')) x(n, soll);
  perform pg_temp.gleich('Admin ohne Code darf nichts ändern', pg_temp.ohne_q(5, 'select public.kurs_medien() ->> ''edit''') || pg_temp.ohne_q(5, 'select public.save_kurs_medium(''material-weg'', null, null, ''/9j/AAAA'', 16, 9) ->> ''r''') || pg_temp.ohne_q(5, 'select public.remove_kurs_medium(1) ->> ''r'''), 'falsekein_coachkein_coach');
  perform pg_temp.gleich('speichern als ' || n, pg_temp.km(n, 'material-weg'), soll) from (values (2, 'kein_coach'), (7, 'kein_coach'), (0, 'verboten')) x(n, soll);
  perform pg_temp.gleich('direkt an die Tabelle', pg_temp.als(n, 'select count(*)::text from private.kurs_medien'), 'verboten') from unnest(array[1, 2, 5]) n;
  -- was nicht passt
  perform pg_temp.gleich('Oberpunkt ' || coalesce(p, '-'), pg_temp.km(1, p), 'punkt_weg') from unnest(array[null, '', 'technik-', 'offense-slants', 'technik-Flagge', 'technik-flagge2', 'x technik-flagge', 'technik-' || repeat('x', 21)]) p;
  perform pg_temp.gleich('Datei ' || p, pg_temp.km(1, 'technik-flagge', p), 'video') from unnest(array['', 'x.mp4', '../' || v, v || '.exe', 'https://example.com/x.mp4', upper(v)]) p; perform pg_temp.gleich('Länge', pg_temp.km(1, 'technik-flagge', v, dauer => 3601), 'video');
  perform pg_temp.gleich('kein Bild: ' || left(coalesce(p, '-'), 9), pg_temp.km(1, 'material-weg', bild => p), 'foto') from unnest(array[null, '', 'abc', 'iVBORw0KGgo=', '/9j/' || repeat('A', 400000)]) p; perform pg_temp.gleich('Masse', pg_temp.km(1, 'material-weg', b => 0) || pg_temp.km(1, 'material-weg', h => 10001) || pg_temp.km(1, 'material-weg', b => null), 'fotofotofoto');
  perform pg_temp.gleich('nichts entstanden', (select count(*) from private.kurs_medien) || '/' || (select count(*) from private.photos), '0/0');
  -- Video hochladen und ansehen
  perform pg_temp.gleich('hochladen als ' || n, pg_temp.lade(n, v), soll) from (values (2, 'verboten'), (7, 'verboten'), (0, 'verboten'), (1, '1')) x(n, soll); perform pg_temp.gleich('Admin ohne Code', pg_temp.ohne_q(5, 'with x as (insert into storage.objects (bucket_id, name) values (''kurs'', ''x.mp4'') returning 1) select count(*)::text from x'), 'verboten');
  perform pg_temp.gleich('Datei sieht ' || n, pg_temp.als(n, 'select count(*)::text from storage.objects where bucket_id = ''kurs'''), soll) from (values (1, '1'), (2, '1'), (5, '1'), (7, '0'), (8, '1'), (0, '0')) x(n, soll);
  perform pg_temp.gleich('speichern', pg_temp.km(1, 'technik-flagge', v, dauer => 12), 'ok'); perform pg_temp.gleich('die gleiche Datei nicht zweimal', pg_temp.km(1, 'technik-fangen', v) || pg_temp.km(1, 'technik-flagge', v), 'videovideo');
  select id, bild into i, f from private.kurs_medien; perform pg_temp.gleich('Mitglied sieht es', pg_temp.als(2, 'select public.kurs_medien() -> ''medien'' ->> 0')::jsonb::text, jsonb_build_object('id', i, 'punkt', 'technik-flagge', 'video', v, 'dauer', 12, 'bild', f, 'b', 16, 'h', 9)::text);
  perform pg_temp.gleich('Vorschaubild sieht ' || n, pg_temp.als(n, format('select public.photos(array[%L]::uuid[]) -> 0 ->> ''data''', f)), soll) from (values (2, '/9j/AAAA'), (7, null), (0, 'verboten')) x(n, soll);
  perform pg_temp.gleich('niemand löscht die Datei, solange sie im Kurs steht: ' || n, pg_temp.loesch(n, v), '0') from unnest(array[1, 2, 5, 8]) n;
  -- ersetzen: pro Oberpunkt ein Video, das alte kann danach weg
  perform pg_temp.gleich('zweites Video', pg_temp.lade(8, w), '1'); perform pg_temp.gleich('ersetzen gibt das alte zurück', pg_temp.als(8, format('select public.save_kurs_medium(''technik-flagge'', %L, 5, null, 9, 16) ->> ''weg''', w)), format('["%s"]', v)); perform pg_temp.gleich('nur noch das neue, ohne Vorschaubild', (select string_agg(video || b || h || coalesce(bild::text, '-'), ',') from private.kurs_medien) || (select count(*) from private.photos), w || '916-0');
  perform pg_temp.gleich('Mitglied löscht nichts', pg_temp.loesch(2, v), '0'); perform pg_temp.gleich('Coach löscht die alte Datei', pg_temp.loesch(1, v), '1');
  -- Bilder: höchstens sechs pro Oberpunkt, neben einem Video
  perform pg_temp.gleich('Bild ' || n, pg_temp.km(5, 'material-dabei', b => n), 'ok') from generate_series(1, 6) n; perform pg_temp.gleich('das siebte', pg_temp.km(1, 'material-dabei'), 'bilder_voll'); perform pg_temp.gleich('bei einem anderen Oberpunkt geht es', pg_temp.km(1, 'material-weg'), 'ok'); perform pg_temp.gleich('der Reihe nach', (select string_agg(b::text, ',' order by id) from private.kurs_medien where punkt = 'material-dabei'), '1,2,3,4,5,6');
  -- löschen
  select id into i from private.kurs_medien where punkt = 'material-dabei' and b = 3; perform pg_temp.gleich('löschen als ' || n, pg_temp.als(n, format('select public.remove_kurs_medium(%s) ->> ''r''', i)), soll) from (values (2, 'kein_coach'), (7, 'kein_coach'), (0, 'verboten'), (8, 'ok'), (1, 'medium_weg')) x(n, soll); perform pg_temp.gleich('das Bild ist auch weg', (select count(*)::text from private.photos), '6'); perform pg_temp.gleich('es hat wieder Platz', pg_temp.km(1, 'material-dabei'), 'ok');
  select id into i from private.kurs_medien where video = w; perform pg_temp.gleich('Video löschen gibt die Datei zurück', pg_temp.als(1, format('select public.remove_kurs_medium(%s) ->> ''weg''', i)), format('["%s"]', w)); perform pg_temp.gleich('dann geht sie weg', pg_temp.loesch(5, w), '1');
  insert into private.kurs_medien (punkt, video, b, h) select 'technik-' || repeat(chr(97 + n / 26), 3) || chr(97 + n % 26), md5(n::text)::uuid || '.mp4', 1, 1 from generate_series(1, 200 - (select count(*)::int from private.kurs_medien)) n; perform pg_temp.gleich('mehr als 200 gibt es nicht', pg_temp.km(1, 'material-training'), 'bilder_voll');
  -- der Platz zählt für den Ordner und den Kurs zusammen
  delete from storage.objects; insert into storage.objects (bucket_id, name, metadata) select 'ordner', 'v' || n || '.mp4', '{"size": 52428800}' from generate_series(1, 17) n; perform pg_temp.gleich('850 MB: geht noch', pg_temp.lade(1, 'a.mp4', mb => 50), '1'); perform pg_temp.gleich('900 MB: beide voll', pg_temp.lade(1, 'b.mp4') || pg_temp.lade(1, 'c.mp4', 'ordner'), 'verbotenverboten');
  perform pg_temp.sag('ohne Login: ' || s, 0, s, 'verboten') from unnest(array['public.kurs_medien()', 'public.save_kurs_medium(''material-weg'', null, null, ''/9j/AAAA'', 1, 1)', 'public.remove_kurs_medium(1)', 'private.kurs_ok()', 'private.kurs_free(''x'')']) s;
  delete from private.kurs_medien; delete from private.photos; delete from storage.objects; delete from auth.users;
end $x$;

-- Schritt 32: Aktionstage. 1 Coach, 2 Mitglied, 3 Vorstand, 5 Admin, 6 Sportverantwortlich, 7 gesperrter Admin, 9 Globaladmin
create or replace function pg_temp.at(wer int, id bigint default null, monat int default 6, tag int default 1, name text default 'Testtag', farbe text default '#112233', worum text default 'A', warum text default 'B', hilft text default 'C', link text default null, an boolean default true) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_aktionstag(%L, %L, %L, %L, %L, %L, %L, %L, %L, %L)', id, monat, tag, name, farbe, worum, warum, hilft, link, an)) $$;
-- was die App an einem bestimmten Tag bekommt: «ja:Weltkrebstag», «ja:-» an einem gewöhnlichen Tag, «nein:-» wenn der Verein die Aktionstage ausgeschaltet hat
create or replace function pg_temp.am(wer int, d date) returns text language plpgsql as $$ declare r jsonb; begin
  perform set_config('test.heute', d::text, true); r := pg_temp.als(wer, 'select public.overview()::text')::jsonb -> 'me' -> 'aktion'; perform set_config('test.heute', '', true);
  return case (r ->> 'an')::boolean when true then 'ja' when false then 'nein' else '?' end || ':' || coalesce(r -> 'heute' ->> 'name', '-'); end $$;
create or replace function pg_temp.atl(wer int) returns text language sql as $$ select (x ->> 'an') || ' ' || (select string_agg((t ->> 'tag') || '.' || (t ->> 'monat') || '.' || case when (t ->> 'an')::boolean then '' else '-' end, ' ' order by o) from jsonb_array_elements(x -> 'tage') with ordinality y(t, o)) from (select pg_temp.als(wer, 'select public.aktionstage()::text')::jsonb x) z $$;
-- der heutige Tag lässt sich hier einstellen, am Schluss gilt wieder die Uhr
create or replace function private.today() returns date language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.heute', true), '')::date, (now() at time zone 'Europe/Zurich')::date) $$;
do $x$
declare i bigint; k bigint; r jsonb;
begin
  delete from auth.users; perform set_config('test.aal', 'aal2', true);
  insert into auth.users (id, email) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, n || '@test32' from unnest(array[1, 2, 3, 5, 6, 7, 9]) n;
  insert into public.profiles (id, name, number, team, teams, role, roles, blocked_at) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'Person ' || n, n, t.key, array[t.key], ro, rn, ge
    from (select key from public.teams order by created_at limit 1) t, (values (1, 'coach', '{coach}'::text[], null::timestamptz), (2, 'mitglied', '{}', null), (3, 'mitglied', '{vorstand}', null), (5, 'admin', '{admin}', null), (6, 'admin', '{sport}', null), (7, 'admin', '{admin}', now()), (9, 'globaladmin', '{}', null)) x(n, ro, rn, ge);
  -- die fünf Tage, mit allen Texten und einem Link
  perform pg_temp.gleich('die ersten fünf', (select string_agg(tag || '.' || monat || '. ' || farbe, ', ' order by monat, tag) from private.aktionstage where an), '4.2. #7E57C2, 8.3. #8E24AA, 21.3. #FB8C00, 17.5. regenbogen, 10.10. #43A047');
  perform pg_temp.gleich('Texte überall', (select bool_and(least(char_length(worum), char_length(warum), char_length(hilft)) >= 60 and greatest(char_length(worum), char_length(warum), char_length(hilft)) <= 260 and link ~ '^https://')::text from private.aktionstage), 'true');
  -- nur an diesem einen Tag, jedes Jahr, für alle gleich
  perform pg_temp.gleich('am ' || d, pg_temp.am(n, d::date), 'ja:' || soll) from (values ('2027-02-03', '-'), ('2027-02-04', 'Weltkrebstag'), ('2027-02-05', '-'), ('2027-03-04', '-'), ('2027-04-02', '-'), ('2027-03-08', 'Internationaler Frauentag'), ('2027-03-21', 'Tag gegen Rassismus'), ('2027-05-17', 'Tag gegen Homo- und Transphobie'),
    ('2027-10-10', 'Tag der psychischen Gesundheit'), ('2031-02-04', 'Weltkrebstag'), ('2028-02-29', '-')) v(d, soll), unnest(array[1, 2, 3, 5, 9]) n;
  perform set_config('test.heute', '2027-02-04', true); r := pg_temp.als(2, 'select public.overview()::text')::jsonb -> 'me' -> 'aktion' -> 'heute'; perform set_config('test.heute', '', true);
  perform pg_temp.gleich('alles für die Seite ist dabei', (select string_agg(x, ',' order by x) from jsonb_object_keys(r) x) || (r ->> 'farbe') || (r ->> 'tag') || (r ->> 'monat') || left(r ->> 'worum', 7) || left(r ->> 'warum', 13) || left(r ->> 'hilft', 9) || (r ->> 'link'), 'farbe,hilft,id,link,monat,name,tag,warum,worum#7E57C242Der TagAm 4. FebruarNachfragehttps://www.krebsliga.ch/krebsinfo');
  -- die Liste und alles Weitere nur für Admins mit Code
  perform pg_temp.gleich('Liste als ' || n, pg_temp.atl(n), soll) from (values (1, null), (2, null), (3, null), (5, 'true 4.2. 8.3. 21.3. 17.5. 10.10.'), (6, 'true 4.2. 8.3. 21.3. 17.5. 10.10.'), (7, null), (9, 'true 4.2. 8.3. 21.3. 17.5. 10.10.')) v(n, soll);
  select id into i from private.aktionstage where monat = 2; perform pg_temp.gleich('nicht als ' || n, pg_temp.at(n) || pg_temp.at(n, i) || pg_temp.als(n, 'select public.set_aktionstage(false)') || pg_temp.als(n, format('select public.remove_aktionstag(%s)', i)), repeat('kein_admin', 4)) from unnest(array[1, 2, 3, 7]) n;
  perform pg_temp.gleich('Admin ohne Code', coalesce(pg_temp.ohne_q(5, 'select public.aktionstage()::text'), '-') || pg_temp.ohne_q(5, 'select public.set_aktionstage(false)') || pg_temp.ohne_q(5, format('select public.remove_aktionstag(%s)', i)) || pg_temp.ohne_q(5, 'select public.save_aktionstag(null, 6, 1, ''Tag'', ''#112233'', '''', '''', '''', null, true)'), '-kein_adminkein_adminkein_admin');
  perform pg_temp.sag('ohne Login: ' || s, 0, s, 'verboten') from unnest(array['public.aktionstage()', 'public.set_aktionstage(true)', 'public.save_aktionstag(null, 6, 1, ''Tag'', ''#112233'', '''', '''', '''', null, true)', 'public.remove_aktionstag(1)', '(select count(*) from private.aktionstage)']) s;
  perform pg_temp.sag('nicht direkt: ' || s, 9, s, 'verboten') from unnest(array['(select count(*) from private.aktionstage)', 'private.aktion_json()::text', '(select aktionstage from private.club)']) s;
  perform pg_temp.gleich('nichts hat sich geändert', pg_temp.atl(9), 'true 4.2. 8.3. 21.3. 17.5. 10.10.');
  -- was nicht passt
  perform pg_temp.gleich('Name ' || coalesce(x, '-'), pg_temp.at(5, name => x), 'tag_name') from unnest(array[null, '', ' x ', repeat('x', 41)]) x;
  perform pg_temp.gleich('Datum ' || coalesce(t::text, '-') || '.' || coalesce(m::text, '-'), pg_temp.at(5, monat => m, tag => t), 'tag_datum') from (values (1, null), (null, 1), (0, 1), (1, 0), (1, 13), (32, 1), (31, 4), (30, 2), (-1, 5)) v(t, m);
  perform pg_temp.gleich('Farbe ' || coalesce(x, '-'), pg_temp.at(5, farbe => x), 'farbe') from unnest(array[null, '', 'rot', '#12345', '#1234567', '112233', '#GG0000', 'Regenbogen', '#112233;x', 'url(x)']) x;
  perform pg_temp.gleich('zu langer Text', pg_temp.at(5, worum => repeat('x', 601)) || pg_temp.at(5, warum => repeat('x', 601)) || pg_temp.at(5, hilft => repeat('x', 601)), 'text_langtext_langtext_lang');
  perform pg_temp.gleich('Link ' || left(x, 20), pg_temp.at(5, link => x), 'link') from unnest(array['krebsliga.ch', 'javascript:alert(1)', 'https://', 'https://a b.ch', 'https://a.ch/"x', 'https://a.ch/' || repeat('x', 500)]) x;
  perform pg_temp.gleich('Datum schon vergeben', pg_temp.at(5, monat => 2, tag => 4) || pg_temp.at(5, i, monat => 3, tag => 8), 'tag_schontag_schon'); perform pg_temp.gleich('nichts entstanden', pg_temp.atl(9), 'true 4.2. 8.3. 21.3. 17.5. 10.10.');
  -- dazu, ändern, ausschalten, löschen
  perform pg_temp.gleich('neu, mit Leerzeichen und kleiner Farbe', pg_temp.at(6, monat => 12, tag => 3, name => '  Tag der   Inklusion ', farbe => '#1e88e5', worum => ' Text ', warum => null, hilft => '', link => ' https://www.example.com/a?b=1 '), 'ok');
  select id into k from private.aktionstage where monat = 12; perform pg_temp.gleich('aufgeräumt gespeichert', (select concat_ws('|', name, farbe, worum, warum, hilft, link, an) from private.aktionstage where id = k), 'Tag der Inklusion|#1E88E5|Text|||https://www.example.com/a?b=1|t');
  perform pg_temp.gleich('gilt gleich', pg_temp.am(2, '2026-12-03'), 'ja:Tag der Inklusion'); perform pg_temp.gleich('ändern, gleiches Datum', pg_temp.at(5, k, monat => 12, tag => 3, name => 'Inklusion', farbe => 'regenbogen', link => ''), 'ok');
  perform pg_temp.gleich('geändert', (select concat_ws('|', name, farbe, worum, coalesce(link, '-')) from private.aktionstage where id = k), 'Inklusion|regenbogen|A|-'); perform pg_temp.gleich('auf ein anderes Datum', pg_temp.at(5, k, monat => 2, tag => 29, name => 'Schalttag'), 'ok');
  perform pg_temp.gleich('nur in Schaltjahren', pg_temp.am(2, '2028-02-29') || pg_temp.am(2, '2027-02-28') || pg_temp.am(2, '2027-03-01') || pg_temp.am(2, '2026-12-03'), 'ja:Schalttagja:-ja:-ja:-');
  perform pg_temp.gleich('ein Tag aus', pg_temp.at(5, k, monat => 2, tag => 29, name => 'Schalttag', an => false), 'ok'); perform pg_temp.gleich('dann ist nichts', pg_temp.am(2, '2028-02-29') || ' ' || pg_temp.atl(5), 'ja:- true 4.2. 29.2.- 8.3. 21.3. 17.5. 10.10.');
  perform pg_temp.gleich('löschen', pg_temp.als(9, format('select public.remove_aktionstag(%s)', k)) || pg_temp.als(9, format('select public.remove_aktionstag(%s)', k)) || pg_temp.at(5, k), 'oktag_wegtag_weg');
  -- der Schalter für alle
  perform pg_temp.gleich('aus für alle', pg_temp.als(5, 'select public.set_aktionstage(false)') || pg_temp.am(2, '2027-02-04') || pg_temp.am(9, '2027-02-04'), 'oknein:-nein:-'); perform pg_temp.gleich('die Liste bleibt', pg_temp.atl(6), 'false 4.2. 8.3. 21.3. 17.5. 10.10.');
  perform pg_temp.gleich('wieder ein', pg_temp.als(6, 'select public.set_aktionstage(true)') || pg_temp.am(2, '2027-02-04'), 'okja:Weltkrebstag'); perform pg_temp.gleich('ohne Angabe: aus', pg_temp.als(6, 'select public.set_aktionstage(null)') || pg_temp.am(2, '2027-02-04') || pg_temp.als(6, 'select public.set_aktionstage(true)'), 'oknein:-ok');
  -- höchstens 60
  insert into private.aktionstage (monat, tag, name, farbe) select 7 + n / 28, 1 + n % 28, 'Tag ' || n, '#000000' from generate_series(0, 54) n; perform pg_temp.gleich('voll', pg_temp.at(5), 'tag_voll'); perform pg_temp.gleich('ändern geht noch', pg_temp.at(5, i, monat => 2, tag => 4, name => 'Weltkrebstag'), 'ok');
  delete from private.aktionstage where name like 'Tag %' and farbe = '#000000'; delete from auth.users;
end $x$;
create or replace function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Zurich')::date $$;

-- Schritt 33: Planen. 1 Coach von A, 2 und 3 Mitglieder von A, 4 Mitglied von B, 5 Admin, 6 Coach von B, 7 gesperrter Coach, 8 Vorstand, 9 Mitglied von A
create or replace function private.today() returns date language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.heute', true), '')::date, (now() at time zone 'Europe/Zurich')::date) $$;
create or replace function pg_temp.evt(wer int, teams text[], titel text default 'Turnier', id bigint default null, tag int default 10, art text default 'event', schluss int default 5) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_event_for(%L, %L, %L, %L, ''Allmend'', %L, ''10:00'', null, %L, '''', null) ->> ''r''', id, art, teams, titel, private.today() + tag, private.today() + schluss)) $$;
create or replace function pg_temp.abl(wer int, id bigint, plan jsonb default '[]', frage text default null, antworten text[] default null, bis date default null, namen boolean default false) returns text language sql as $$
  select pg_temp.als(wer, format('select public.save_ablauf(%L, %L, %L, %L, %L, %L)', id, plan, frage, antworten, bis, namen)) $$;
create or replace function pg_temp.stimmt(wer int, id bigint, a int) returns text language sql as $$ select pg_temp.als(wer, format('select public.vote_frage(%s, %L)', id, a)) $$;
create or replace function pg_temp.extra(wer int, eid bigint) returns json language sql as $$ select (select x -> 'extra' from json_array_elements(pg_temp.als(wer, 'select private.events_json()::text')::json) x where (x ->> 'id')::bigint = eid) $$;
grant execute on function private.events_json() to authenticated; -- nur für diese Prüfungen, unten wieder weg
-- liest nach den Aufrufen davor nach, was jetzt in den Tabellen steht
create or replace function pg_temp.w(q text) returns text language plpgsql volatile as $$ declare r text; begin execute q into r; return r; end $$;
create or replace function pg_temp.plan(wer int, titel text, tr bigint default null, teile jsonb default '[{"t":"Einlaufen","m":10}]', leute int[] default '{}', id bigint default null) returns json language sql as $$
  select pg_temp.als(wer, format('select public.save_plan(%L, %L, %L, %L, %L)', id, titel, tr, teile, array(select ('00000000-0000-4000-8000-00000000000' || n)::uuid from unnest(leute) n)))::json $$;
create or replace function pg_temp.dok(wer int, titel text, art text default 'text', datei text default null, link text default null, txt text default 'Text', gruppe text default 'dok', id bigint default null, info text default '') returns json language sql as $$
  select pg_temp.als(wer, format('select public.save_dokument(%L, %L, %L, %L, %L, %L, %L, %L)', id, gruppe, titel, info, art, datei, link, txt))::json $$;
do $x$
declare a text; b text; i bigint; k bigint; t bigint; t2 bigint; e1 bigint; e2 bigint; p bigint; q bigint; v bigint; f uuid; r json; s text; n int;
begin
  delete from storage.objects; delete from private.photos; delete from auth.users; delete from public.events; delete from public.trainings; delete from private.plaene; delete from private.themen; delete from private.dokumente; perform set_config('test.aal', 'aal2', true);
  select key into a from public.teams order by created_at limit 1; select key into b from public.teams order by created_at offset 1 limit 1;
  insert into auth.users (id, email) select ('00000000-0000-4000-8000-00000000000' || x)::uuid, x || '@test33' from generate_series(1, 9) x;
  insert into public.profiles (id, name, number, team, teams, role, roles, blocked_at) select ('00000000-0000-4000-8000-00000000000' || x)::uuid, 'Person ' || x, x, te, array[te], ro, rn, ge from (values
    (1, a, 'coach', '{coach}'::text[], null::timestamptz), (2, a, 'mitglied', '{}', null), (3, a, 'mitglied', '{}', null), (4, b, 'mitglied', '{}', null), (5, a, 'admin', '{admin}', null), (6, b, 'coach', '{coach}', null), (7, a, 'coach', '{coach}', now()), (8, a, 'mitglied', '{vorstand}', null), (9, a, 'mitglied', '{}', null)) y(x, te, ro, rn, ge);

  -- Coaches laden andere Teams ein. Das eigene ist immer dabei, und ändern kann es nur, wer eingeladen hat.
  perform pg_temp.gleich('Einladen: ' || s2, pg_temp.evt(w, te), soll) from (values ('eigenes', 1, array[a], 'ok'), ('eigenes und fremdes', 1, array[b, a], 'ok'), ('nur fremdes', 1, array[b], 'event_recht'), ('ganzer Verein', 1, null, 'event_recht'), ('Admin', 5, array[b], 'ok'), ('Vorstand', 8, array[b], 'ok'), ('Mitglied', 2, array[a], 'kein_coach'), ('gesperrt', 7, array[a], 'kein_coach')) y(s2, w, te, soll);
  select id into e1 from public.events where cardinality(teams) = 2; select id into e2 from public.events where teams = array[a];
  perform pg_temp.gleich('wer einlädt, steht dabei', (select string_agg(coalesce(array_to_string(host, ','), '-'), ' ' order by id) from public.events), '- ' || a || ' - -');
  perform pg_temp.gleich('der andere Coach ändert nichts', pg_temp.evt(6, array[a, b], 'Anders', e1) || pg_temp.abl(6, e1, '[{"z":"08:00","t":"x"}]') || pg_temp.als(6, format('select public.cancel_event(%s, true)', e1)), 'event_wegevent_wegevent_weg');
  perform pg_temp.gleich('wer einlädt, schon', pg_temp.evt(1, array[a, b], 'Turnier Bern', e1), 'ok'); perform pg_temp.gleich('aber nie ohne das eigene Team', pg_temp.evt(1, array[b], 'Turnier Bern', e1), 'event_recht');
  perform pg_temp.gleich('Event nur für A: bleibt für den Coach von B zu', pg_temp.evt(6, array[a, b], 'x', e2), 'event_weg');

  -- Ablauf: nach der Zeit sortiert und aufgeräumt
  perform pg_temp.gleich('Ablauf', pg_temp.abl(1, e1, '[{"z":"10:00","t":" Spiel   1 "},{"z":"07:45","t":"Treffpunkt"},{"z":"10:00","t":"Spiel 2"}]'), 'ok');
  perform pg_temp.gleich('sortiert', (pg_temp.extra(4, e1) ->> 'plan')::jsonb::text, '[{"t": "Treffpunkt", "z": "07:45"}, {"t": "Spiel 1", "z": "10:00"}, {"t": "Spiel 2", "z": "10:00"}]');
  perform pg_temp.gleich('Ablauf falsch: ' || left(x, 30), pg_temp.abl(1, e1, x::jsonb), 'ablauf') from unnest(array['{}', '"x"', '[1]', '[{"z":"24:00","t":"x"}]', '[{"z":"8:00","t":"x"}]', '[{"z":"08:00","t":" "}]', '[{"t":"x"}]', '[{"z":"08:00","t":"' || repeat('x', 81) || '"}]', (select json_agg(json_build_object('z', '08:00', 't', 'x'))::text from generate_series(1, 21))]) x;
  perform pg_temp.gleich('Ablauf: Mitglied, Vorstand', pg_temp.abl(2, e1, '[]') || pg_temp.abl(8, e1, '[{"z":"07:45","t":"Treffpunkt"}]'), 'kein_coachok');

  -- Abstimmung
  perform pg_temp.gleich('Frage: ' || s2, pg_temp.abl(1, e1, '[]', fr, an, bis), soll) from (values ('zu kurz', 'x', array['Ja', 'Nein'], null::date, 'frage'), ('zu lang', repeat('x', 121), array['Ja', 'Nein'], null, 'frage'), ('eine Antwort', 'Bus?', array['Ja', ' '], null, 'antworten'), ('doppelt', 'Bus?', array['Ja', 'ja'], null, 'antworten'),
    ('sieben', 'Bus?', array['1', '2', '3', '4', '5', '6', '7'], null, 'antworten'), ('lange Antwort', 'Bus?', array['Ja', repeat('x', 41)], null, 'antworten'), ('zu spät', 'Bus?', array['Ja', 'Nein'], private.today() + 11, 'schluss_spaet')) y(s2, fr, an, bis, soll);
  perform pg_temp.gleich('ohne Abstimmung', pg_temp.stimmt(2, e1, 1) || pg_temp.stimmt(2, e2, 1) || pg_temp.stimmt(4, e2, 1), 'frage_wegfrage_wegevent_weg');
  perform pg_temp.gleich('Abstimmung', pg_temp.abl(1, e1, '[]', ' Fährst du   mit? ', array[' Bus ', 'Zug', '', 'Velo'], private.today() + 3), 'ok');
  perform pg_temp.gleich('stimmen', pg_temp.stimmt(2, e1, 1) || pg_temp.stimmt(3, e1, 2) || pg_temp.stimmt(4, e1, 3) || pg_temp.stimmt(6, e1, 1) || pg_temp.stimmt(1, e1, 0) || pg_temp.stimmt(1, e1, 4) || pg_temp.stimmt(7, e1, 1), 'okokokokfrage_wegfrage_wegevent_weg');
  perform pg_temp.gleich('niemand zweimal', pg_temp.stimmt(2, e1, 1) || pg_temp.w('select count(*) from private.event_wahl'), 'ok4'); r := pg_temp.extra(2, e1);
  perform pg_temp.gleich('Zahlen und eigene Stimme', concat_ws('|', r ->> 'frage', (r ->> 'antworten')::text, (r ->> 'zahlen')::jsonb, r ->> 'meine', r ->> 'offen'), 'Fährst du mit?|["Bus","Zug","Velo"]|[2, 1, 1]|1|true');
  perform pg_temp.gleich('wer abgesagt hat, zählt nicht', pg_temp.als(4, format('select public.vote_event(%s, false)', e1)) || (pg_temp.extra(2, e1) ->> 'zahlen')::jsonb, 'ok[2, 1, 0]');
  perform pg_temp.gleich('Namen sieht: ' || w, coalesce((select (z ->> 'alle') || json_array_length(z -> 'leute') from (select pg_temp.als(w, format('select public.frage_leute(%s)', e1))::json z) y), '-'), soll) from (values (1, 'true7'), (6, 'true7'), (5, 'true7'), (8, 'true7'), (2, '-'), (4, '-'), (7, '-')) y(w, soll);
  perform pg_temp.gleich('Namen für alle', pg_temp.abl(1, e1, '[]', 'Fährst du mit?', array['Bus', 'Zug', 'Velo'], private.today() + 3, true) || (select (z ->> 'alle') || json_array_length(z -> 'leute') from (select pg_temp.als(2, format('select public.frage_leute(%s)', e1))::json z) y), 'okfalse3');
  perform pg_temp.als(4, format('select public.vote_event(%s, true)', e1));
  perform pg_temp.gleich('andere Reihenfolge und ein neues Wort: jede Stimme bleibt', pg_temp.abl(1, e1, '[]', 'Fährst du mit?', array['Zug', 'Bus', 'Fahrrad'], null) || (pg_temp.extra(2, e1) ->> 'zahlen')::jsonb || (pg_temp.extra(2, e1) ->> 'meine'), 'ok[1, 2, 1]2');
  perform pg_temp.gleich('eine Antwort weg', pg_temp.abl(1, e1, '[]', 'Fährst du mit?', array['Zug', 'Fahrrad'], null) || (pg_temp.extra(2, e1) ->> 'zahlen')::jsonb || coalesce(pg_temp.extra(2, e1) ->> 'meine', '-'), 'ok[1, 1]-');
  perform pg_temp.gleich('andere Frage: von vorn', pg_temp.abl(1, e1, '[]', 'Wer kocht?', array['Zug', 'Fahrrad'], private.today() - 1) || (pg_temp.extra(2, e1) ->> 'zahlen')::jsonb || (pg_temp.extra(2, e1) ->> 'offen'), 'ok[0, 0]false');
  perform pg_temp.gleich('nach dem Schluss', pg_temp.stimmt(2, e1, 1), 'frage_zu'); perform pg_temp.gleich('zurücknehmen', pg_temp.abl(1, e1, '[]', 'Wer kocht?', array['Zug', 'Fahrrad'], private.today()) || pg_temp.stimmt(2, e1, 1) || pg_temp.stimmt(2, e1, null) || pg_temp.w('select count(*) from private.event_wahl'), 'okokok0');
  update public.events set cancelled = true where id = e1; perform pg_temp.gleich('abgesagt: zu', pg_temp.stimmt(2, e1, 1), 'frage_zu'); update public.events set cancelled = false, starts_at = now() - interval '1 minute' where id = e1; perform pg_temp.gleich('hat begonnen: zu', pg_temp.stimmt(2, e1, 1), 'frage_zu');
  perform pg_temp.gleich('beides leer: weg', pg_temp.abl(5, e1) || pg_temp.w('select count(*) from private.event_plan'), 'ok0');

  -- Be a Fan: nur, was Gameday, Playoffs oder Bowl im Titel hat. Als Gameday erstellt zu sein, reicht nicht, und eine Filmstudy gehört nie dazu.
  delete from public.events; insert into public.events (kind, teams, team, title, place, starts_at, cancelled) select kd, array[te], te, ti, 'Ort', now() + make_interval(days => ta), ab from (values ('gameday', b, 'Turnier', 2, false), ('gameday', b, 'Gameday 1', 3, false), ('event', a, 'Game Day Basel', 5, false), ('event', b, 'Play-offs', 6, false), ('event', b, 'GAMEDAY', 7, true), ('event', a, 'Fondue', 8, false), ('event', a, 'Swiss Bowl', 10, false), ('event', a, 'Bowling-Abend', 11, false), ('gameday', a, 'Filmstudy', 12, false), ('gameday', b, 'Film vom Gameday 1', 13, false), ('weekend', b, 'Trainingsweekend', 14, false), ('gameday', a, 'Vorbei', -3, false), ('ref', null, 'Gameday-Refkurs', 9, false)) y(kd, te, ti, ta, ab);
  perform pg_temp.gleich('alle sehen die Gamedays aller Teams', (select string_agg((x ->> 'title') || case when (x ->> 'dabei')::boolean then '+' else '' end, ',' order by x ->> 'starts_at') from json_array_elements(pg_temp.als(2, 'select public.fan_seite()')::json -> 'naechste') x), 'Gameday 1,Game Day Basel+,Play-offs,Swiss Bowl+');
  select id into i from public.events where title = 'Gameday 1'; perform pg_temp.gleich('zuschauen', pg_temp.als(2, format('select public.fan(%s, true)', i)) || pg_temp.als(2, format('select public.fan(%s, true)', i)) || pg_temp.als(3, format('select public.fan(%s, true)', i)) || pg_temp.als(7, format('select public.fan(%s, true)', i)), 'okokokperson_weg');
  r := pg_temp.als(4, 'select public.fan_seite()')::json -> 'naechste' -> 0; perform pg_temp.gleich('nur als Zahl', (r ->> 'fans') || (r ->> 'fan') || (r::text like '%Person%')::text, '2falsefalse');
  perform pg_temp.gleich('nicht mehr zuschauen, und nicht bei anderem', pg_temp.als(2, format('select public.fan(%s, false)', i)) || pg_temp.w('select count(*) from private.fans') || (select string_agg(pg_temp.als(2, format('select public.fan(%s, true)', id)), '' order by id) from public.events where title in ('GAMEDAY', 'Fondue', 'Vorbei', 'Gameday-Refkurs', 'Turnier', 'Filmstudy', 'Film vom Gameday 1', 'Bowling-Abend')), 'ok1' || repeat('event_weg', 8));
  select id into k from public.events where title = 'Vorbei'; insert into private.spiele (id, event_id, team, gegner, wir, sie) select gen_random_uuid(), k, a, 'Gegner ' || x, x, 0 from generate_series(1, 6) x order by x; insert into private.spiele (id, event_id, team, gegner) values (gen_random_uuid(), k, a, 'offen');
  perform pg_temp.gleich('die letzten vier Resultate', (select string_agg(x ->> 'vs', ',') from json_array_elements(pg_temp.als(4, 'select public.fan_seite()')::json -> 'letzte') x), 'Gegner 6,Gegner 5,Gegner 4,Gegner 3');

  -- Trainings zusammenstellen
  insert into public.trainings (team, teams, starts_at, ends_at, place) values (a, array[a], now() + interval '2 days', now() + interval '2 days 90 minutes', 'Halle') returning id into t; insert into public.trainings (team, teams, starts_at, ends_at, place) values (b, array[b], now() + interval '3 days', now() + interval '3 days 90 minutes', 'Halle') returning id into t2;
  insert into private.themen (name, info, pos) values ('Thema', '', 1) returning id into k; insert into private.photos (ordner, data) values (true, '/9j/AAAA') returning id into f;
  insert into private.eintraege (thema, titel, pos, approved_at, bild, video) values (k, 'Übung', 1, now(), f, '11111111-1111-4111-8111-111111111111.mp4') returning id into i; insert into private.eintraege (thema, titel, pos, approved_at) values (k, 'Wartet', 2, null) returning id into v;
  r := pg_temp.plan(1, '  Erstes   Training ', t, format('[{"u":%s,"t":"Übung","m":15,"n":" Achtung "},{"u":%s,"t":"Wartet","m":20},{"t":"Pause","m":5}]', i, v)::jsonb, array[2, 7]); p := (r ->> 'id')::bigint;
  perform pg_temp.gleich('Plan', (r ->> 'r') || (select concat_ws('|', titel, vorlage, teams::text, start = (select starts_at from public.trainings where id = t)) from private.plaene where id = p) || (select string_agg(x ->> 'm', ',') || string_agg(coalesce(x -> 'u' ->> 'titel', '-'), ',') from json_array_elements(pg_temp.als(1, format('select public.plan(%s)', p))::json -> 'teile') x), 'okErstes Training|f|{' || a || '}|t15,20,5Übung,-,-');
  perform pg_temp.gleich('geteilt, aber nicht mit Gesperrten', (select string_agg(right(user_id::text, 1), ',') from private.plan_leute), '2');
  perform pg_temp.gleich('sehen: ' || w, (pg_temp.als(w, format('select public.plan(%s)', p)) is not null)::text || coalesce(json_array_length(pg_temp.als(w, 'select public.plaene(true)')::json -> 'plaene')::text, '-') || coalesce(pg_temp.als(w, 'select public.overview()')::json -> 'me' ->> 'plaene', '-'), soll) from (values (1, 'true10'), (2, 'true11'), (3, 'false00'), (4, 'false00'), (5, 'true10'), (6, 'true10'), (7, 'false--'), (8, 'false00')) y(w, soll);
  perform pg_temp.gleich('Bild und Video dazu: ' || w, json_array_length(pg_temp.als(w, format('select public.photos(array[%L]::uuid[])', f))::json) || pg_temp.als(w, 'select private.video_frei(''11111111-1111-4111-8111-111111111111.mp4'')'), soll) from (values (2, '1true'), (3, '0false'), (4, '0false'), (7, '0false')) y(w, soll);
  perform pg_temp.gleich('an der Karte des Trainings: ' || w, coalesce((select x -> 'plan' ->> 'titel' from json_array_elements(pg_temp.als(w, 'select public.overview()')::json -> 'trainings') x where (x ->> 'id')::bigint = t), '-'), soll) from (values (1, 'Erstes Training'), (2, 'Erstes Training'), (3, '-')) y(w, soll);
  perform pg_temp.gleich('ein Training, ein Plan', (pg_temp.plan(6, 'Zweiter', t) ->> 'r') || (pg_temp.plan(6, 'Zweiter', t2) ->> 'r') || (pg_temp.plan(1, 'Erstes Training', t2, id => p) ->> 'r'), 'plan_schonokplan_schon'); select id into q from private.plaene where titel = 'Zweiter';
  perform pg_temp.gleich('Plan falsch: ' || left(x, 40), pg_temp.plan(1, 'Titel', null, x::jsonb) ->> 'r', 'teile') from unnest(array['{}', '[1]', '[{"t":"","m":5}]', '[{"t":"x"}]', '[{"t":"x","m":0}]', '[{"t":"x","m":181}]', '[{"t":"x","m":"5a"}]', '[{"t":"x","m":5,"u":"a"}]', '[{"t":"x","m":5,"n":"' || repeat('x', 301) || '"}]', (select json_agg(json_build_object('t', 'x', 'm', 1))::text from generate_series(1, 26))]) x;
  perform pg_temp.gleich('Titel, Training und Rechte', (pg_temp.plan(1, 'x') ->> 'r') || (pg_temp.plan(1, 'Titel', 999999) ->> 'r') || (pg_temp.plan(2, 'Titel', id => p) ->> 'r') || (pg_temp.plan(8, 'Titel') ->> 'r') || (pg_temp.plan(7, 'Titel') ->> 'r') || pg_temp.als(2, format('select public.remove_plan(%s)', p)) || pg_temp.als(2, format('select public.rate_plan(%s, 5)', p)), 'titelnicht_gefundenkein_coachkein_coachkein_coachkein_coachkein_coach');
  update public.trainings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour', teams = array[a, b] where id = t; perform pg_temp.gleich('das Training ändert, der Plan auch', (select (p2.start = tr.starts_at)::text || (p2.ende = tr.ends_at) || cardinality(p2.teams) from private.plaene p2 join public.trainings tr on tr.id = p2.training_id where p2.id = p), 'truetrue2');
  perform pg_temp.gleich('Sterne erst nach dem Start', pg_temp.als(1, format('select public.rate_plan(%s, 4)', p)), 'plan_weg'); update public.trainings set starts_at = now() - interval '1 hour' where id = t;
  perform pg_temp.gleich('Sterne', (select string_agg(pg_temp.als(1, format('select public.rate_plan(%s, %L)', p, x)) || coalesce(pg_temp.w('select sterne from private.plaene where id = ' || p), '-'), ' ') from unnest(array[4, 0, 6, -1, null, 5]) x), 'ok4 ok0 sterne0 sterne0 ok- ok5');
  delete from public.trainings where id = t; perform pg_temp.gleich('Training gelöscht, der Plan behält sein Datum', (select concat_ws('|', training_id is null, start is not null, vorlage) from private.plaene where id = p) || (pg_temp.plan(1, 'Neuer Name', id => p, leute => array[2]) ->> 'r') || pg_temp.w('select concat_ws(''|'', titel, start is not null, vorlage) from private.plaene where id = ' || p), 't|t|fokNeuer Name|t|f');
  perform pg_temp.gleich('ohne Training: eine Vorlage, mit niemandem geteilt', (pg_temp.plan(1, 'Zweiter', id => q, leute => array[2]) ->> 'r') || pg_temp.w('select concat_ws(''|'', vorlage, start is null, teams::text) from private.plaene where id = ' || q) || pg_temp.w('select count(*) from private.plan_leute where plan_id = ' || q), 'okt|t|{}0');
  -- Ältere Saisons sehen nur Admins, und das nur, wenn sie danach fragen. Auch wer den Plan einmal geteilt bekam, sieht ihn dann nicht mehr.
  delete from private.saisons; insert into private.saisons (name, ab) values ('Alt', now() - interval '400 days'), ('Letzte', now() - interval '200 days'), ('Jetzt', now() - interval '20 days');
  perform pg_temp.gleich('Archiv ab der letzten Saison', (private.plan_ab() = now() - interval '200 days')::text, 'true');
  update private.plaene set start = private.plan_ab() - interval '10 days', ende = private.plan_ab() - interval '10 days' + interval '1 hour' where id = p;
  perform pg_temp.gleich('alte Saison: ' || w, (select string_agg(json_array_length(pg_temp.als(w, format('select public.plaene(%L)', x))::json -> 'plaene')::text, '') from unnest(array[false, true]) x) || (pg_temp.als(w, 'select public.plaene(false)')::json ->> 'mehr') || (pg_temp.als(w, format('select public.plan(%s)', p)) is not null), soll) from (values (1, '11falsefalse'), (2, '00falsefalse'), (5, '12truetrue')) y(w, soll);

  -- Lernen: freigegebene Übungen sehen alle, auch ohne Ordner
  perform pg_temp.gleich('freigeben', pg_temp.als(2, format('select public.set_lernen(%s, ''{alle}'')', i)) || pg_temp.als(1, format('select public.set_lernen(%s, ''{quatsch,defense,alle}'')', i)) || pg_temp.w('select lernen::text from private.eintraege where id = ' || i) || pg_temp.als(1, format('select public.set_lernen(%s, ''{alle}'')', v)), 'kein_coachok{alle,defense}eintrag_weg');
  perform pg_temp.gleich('für alle zu sehen', (select string_agg(json_array_length(pg_temp.als(w, 'select public.lernen()')::json -> 'uebungen') || pg_temp.als(w, 'select private.video_frei(''11111111-1111-4111-8111-111111111111.mp4'')') || json_array_length(pg_temp.als(w, format('select public.photos(array[%L]::uuid[])', f))::json), ' ') from unnest(array[3, 4]) w), '1true1 1true1');
  perform pg_temp.gleich('nicht mehr', pg_temp.als(5, format('select public.set_lernen(%s, null)', i)) || pg_temp.als(3, 'select private.video_frei(''11111111-1111-4111-8111-111111111111.mp4'')'), 'okfalse');

  -- Filmstudy
  delete from public.events; insert into public.events (kind, teams, team, title, place, starts_at, pic) values ('event', array[a], a, 'Abend', 'Ort', (date '2027-03-10' + time '19:00') at time zone 'Europe/Zurich', 'film') returning id into k;
  perform pg_temp.gleich('Reiter am ' || d, (select string_agg(coalesce(set_config('test.heute', d, true) || '', '') || (pg_temp.als(w, 'select public.overview()')::json -> 'me' ->> 'film'), ',') from unnest(array[2, 4]) w), d || soll || ',' || d || 'false') from (values ('2027-03-05', 'false'), ('2027-03-06', 'true'), ('2027-03-10', 'true'), ('2027-03-14', 'true'), ('2027-03-15', 'false')) y(d, soll); perform set_config('test.heute', '', true);
  update public.events set starts_at = now() + interval '2 days' where id = k;
  perform pg_temp.gleich('vorbereiten', pg_temp.als(1, format('select public.save_film(%s, '' https://www.hudl.com/v/1 '', ''{"o":[{"z":"2:14","t":" Mitte offen "},{"z":"","t":"Ohne Zeit"}],"d":[{"z":"1:02:03","t":"Spät"}],"x":[1]}'')', k)) || pg_temp.w('select link || notizen::text from private.filme'), 'okhttps://www.hudl.com/v/1{"a": [], "d": [{"t": "Spät", "z": "1:02:03"}], "o": [{"t": "Mitte offen", "z": "2:14"}, {"t": "Ohne Zeit", "z": ""}]}');
  perform pg_temp.gleich('Notiz falsch: ' || x, pg_temp.als(1, format('select public.save_film(%s, null, %L)', k, x)), 'notizen') from unnest(array['[]', '{"o":1}', '{"o":[1]}', '{"o":[{"z":"2:60","t":"x"}]}', '{"o":[{"z":"214","t":"x"}]}', '{"d":[{"z":"","t":" "}]}', '{"a":[{"z":""}]}']) x;
  perform pg_temp.gleich('Link falsch', (select string_agg(pg_temp.als(1, format('select public.save_film(%s, %L, null)', k, x)), '') from unnest(array['hudl.com', 'javascript:alert(1)', 'https://a b.ch', 'https://']) x), 'linklinklinklink');
  perform pg_temp.gleich('nicht vorbereiten: ' || w, pg_temp.als(w, format('select public.save_film(%s, null, null)', k)), soll) from (values (2, 'kein_coach'), (6, 'event_weg'), (7, 'kein_coach'), (8, 'kein_coach')) y(w, soll);
  perform pg_temp.gleich('angeschaut', (select string_agg(pg_temp.als(w, format('select public.film_gesehen(%s, true)', k)), ' ') from unnest(array[2, 2, 3, 4, 7]) w), 'ok ok ok event_weg event_weg');
  perform pg_temp.gleich('Zahl nur für Coaches: ' || w, coalesce((select (x ->> 'can') || (x ->> 'da') || coalesce((x ->> 'n') || '/' || (x ->> 'von'), '-') from json_array_elements(pg_temp.als(w, 'select public.lernen()')::json -> 'filme') x), 'nichts'), soll) from (values (1, 'truefalse2/6'), (2, 'falsetrue-'), (9, 'falsefalse-'), (4, 'nichts'), (5, 'truefalse2/6')) y(w, soll);
  perform pg_temp.gleich('doch nicht', pg_temp.als(2, format('select public.film_gesehen(%s, false)', k)) || pg_temp.w('select count(*) from private.film_da'), 'ok1');
  -- Hudl
  perform pg_temp.gleich('Link zum Team', pg_temp.als(1, format('select public.save_hudl(%L, ''https://www.hudl.com/t/1'')', a)) || pg_temp.als(1, format('select public.save_hudl(%L, ''https://www.hudl.com/t/1'')', b)) || pg_temp.als(5, format('select public.save_hudl(%L, ''https://www.hudl.com/t/2'')', b)) || pg_temp.als(1, format('select public.save_hudl(%L, ''x'')', a)) || pg_temp.als(5, 'select public.save_hudl(''gibtesnicht'', ''https://a.ch'')') || pg_temp.w('select count(*) from private.hudl'), 'okteam_wegoklinkteam_weg2');
  perform pg_temp.gleich('Link weg', pg_temp.als(1, format('select public.save_hudl(%L, '' '')', a)) || pg_temp.w('select count(*) from private.hudl'), 'ok1');
  perform pg_temp.gleich('Video: ' || s2, pg_temp.als(w, format('select public.save_hudl_video(null, %L, %L, %L, %L, %L, %L, 9) ->> ''r''', ar, ti, vi, 9, bi, br)), soll) from (values ('gut', 1, 'handy', 'Erstes', '22222222-2222-4222-8222-222222222222.mp4', '/9j/AAAA', 16, 'ok'), ('gleiches Video', 1, 'handy', 'Zweites', '22222222-2222-4222-8222-222222222222.mp4', '/9j/AAAA', 16, 'video'), ('Art', 1, 'x', 'Titel', '33333333-3333-4333-8333-333333333333.mp4', null, 16, 'video'), ('Titel', 1, 'handy', 'x', '33333333-3333-4333-8333-333333333333.mp4', null, 16, 'titel'), ('Datei', 1, 'handy', 'Titel', '../x.mp4', null, 16, 'video'), ('Bild', 1, 'handy', 'Titel', '33333333-3333-4333-8333-333333333333.mp4', 'x', 16, 'foto'), ('Masse', 1, 'handy', 'Titel', '33333333-3333-4333-8333-333333333333.mp4', null, 0, 'foto'), ('Mitglied', 2, 'handy', 'Titel', '33333333-3333-4333-8333-333333333333.mp4', null, 16, 'kein_coach')) y(s2, w, ar, ti, vi, bi, br, soll);
  select id into q from private.hudl_videos; perform pg_temp.gleich('Datei bleibt, solange es da ist', private.kurs_free('22222222-2222-4222-8222-222222222222.mp4')::text || pg_temp.als(1, format('select public.save_hudl_video(%s, null, '' Neuer  Titel '', null, null, null, null, null) ->> ''r''', q)) || pg_temp.w('select titel from private.hudl_videos') || pg_temp.als(1, format('select public.remove_hudl_video(%s)::text', q)) || pg_temp.w('select private.kurs_free(''22222222-2222-4222-8222-222222222222.mp4'')::text') || pg_temp.w('select count(*) from private.photos where kurs'), 'falseokNeuer Titel{"r" : "ok", "weg" : ["22222222-2222-4222-8222-222222222222.mp4"]}true0');

  -- Weiteres: Dokumente, Links, Texte
  perform pg_temp.gleich('Dokument: ' || s2, pg_temp.dok(w, ti, ar, da, li, tx) ->> 'r', soll) from (values ('Text', 5, 'Beitrag', 'text', null, null, 'Hallo', 'ok'), ('PDF', 8, 'Statuten', 'pdf', '44444444-4444-4444-8444-444444444444.pdf', null, null, 'ok'), ('leer', 5, 'Leer', 'pdf', null, null, null, 'ok'), ('Link', 5, 'Shop', 'link', null, ' https://a.ch ', null, 'ok'), ('Coach', 1, 'Titel', 'text', null, null, 'x', 'kein_admin'), ('gleiche Datei', 5, 'Titel', 'pdf', '44444444-4444-4444-8444-444444444444.pdf', null, null, 'pdf'),
    ('Dateiname', 5, 'Titel', 'pdf', '../x.pdf', null, null, 'pdf'), ('Art', 5, 'Titel', 'html', null, null, 'x', 'fehlt_event'), ('Titel', 5, 'x', 'text', null, null, 'x', 'titel'), ('Link falsch', 5, 'Titel', 'link', null, 'javascript:alert(1)', null, 'link'), ('langer Text', 5, 'Titel', 'text', null, null, repeat('x', 6001), 'text_lang')) y(s2, w, ti, ar, da, li, tx, soll);
  perform pg_temp.gleich('Liste: ' || w, (select string_agg(x ->> 'titel', ',') from json_array_elements(pg_temp.als(w, 'select public.weiteres()')::json -> 'liste') x), soll) from (values (2, 'Beitrag,Statuten,Shop'), (5, 'Beitrag,Statuten,Leer,Shop'), (8, 'Beitrag,Statuten,Leer,Shop'), (7, null)) y(w, soll);
  select id into q from private.dokumente where titel = 'Statuten'; perform pg_temp.gleich('nach oben', pg_temp.als(5, format('select public.move_dokument(%s)', q)) || pg_temp.als(5, format('select public.move_dokument(%s)', q)) || pg_temp.als(1, format('select public.move_dokument(%s)', q)) || pg_temp.w('select string_agg(titel, '','' order by pos, id) from private.dokumente'), 'okokkein_adminStatuten,Beitrag,Leer,Shop');
  perform pg_temp.gleich('neue Datei: die alte darf weg', (pg_temp.dok(5, 'Statuten', 'pdf', '55555555-5555-4555-8555-555555555555.pdf', id => q) ->> 'weg') || pg_temp.w('select private.dok_free(''44444444-4444-4444-8444-444444444444.pdf'')::text') || pg_temp.w('select private.dok_free(''55555555-5555-4555-8555-555555555555.pdf'')::text'), '["44444444-4444-4444-8444-444444444444.pdf"]truefalse');
  perform pg_temp.gleich('nur den Titel ändern: die Datei bleibt', (pg_temp.dok(5, 'Statuten 2027', 'pdf', id => q) ->> 'weg') || pg_temp.w('select datei from private.dokumente where id = ' || q), '[]55555555-5555-4555-8555-555555555555.pdf'); perform pg_temp.gleich('löschen', (pg_temp.als(5, format('select public.remove_dokument(%s)', q))::json ->> 'weg') || (pg_temp.als(5, format('select public.remove_dokument(%s)', q))::json ->> 'r'), '["55555555-5555-4555-8555-555555555555.pdf"]dokument_weg');

  -- Antworten und «Ich komme» verschwinden 30 Tage nach dem Event, «angeschaut» nach einem halben Jahr
  delete from public.events; insert into public.events (kind, teams, team, title, place, starts_at) select 'gameday', array[a], a, 'Gameday ' || x, 'Film', now() - make_interval(days => x) from unnest(array[29, 32, 180, 190]) x; insert into public.events (kind, teams, team, title, place, starts_at) values ('gameday', array[a], a, 'Neu', 'Ort', now() + interval '3 days') returning id into k;
  insert into private.event_plan (event_id, frage, antworten) select id, 'Bus?', '{Ja,Nein}' from public.events; insert into private.event_wahl select id, '00000000-0000-4000-8000-000000000003', 1 from public.events where id <> k; insert into private.fans select id, '00000000-0000-4000-8000-000000000003' from public.events where id <> k; insert into private.film_da select id, '00000000-0000-4000-8000-000000000003' from public.events where id <> k;
  perform pg_temp.gleich('aufgeräumt', pg_temp.stimmt(2, k, 1) || pg_temp.w('select count(*) from private.event_wahl') || pg_temp.w('select count(*) from private.fans') || pg_temp.w('select count(*) from private.film_da'), 'ok213');
  -- Konto gelöscht: alles Eigene ist weg, Pläne und Notizen bleiben ohne Namen
  insert into private.plan_leute select id, '00000000-0000-4000-8000-000000000002' from private.plaene on conflict do nothing; delete from auth.users where id::text like '%02' or id::text like '%01'; perform pg_temp.gleich('Konto weg', (select count(*) from private.event_wahl where user_id::text like '%02') || (select count(*)::text from private.plan_leute) || (select string_agg(coalesce(created_by::text, '-'), '') from private.plaene where created_by is null), '00-');
  delete from public.events; delete from private.plaene; delete from private.themen; delete from private.photos; delete from private.dokumente; delete from private.hudl; delete from auth.users;
end $x$;
revoke all on function private.events_json() from authenticated;
create or replace function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Zurich')::date $$;

\echo Regeln: alles ok

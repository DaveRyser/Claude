-- Blackbucks, Schritt 29: alte Saisons bearbeiten. Pro Jahr lassen sich bei einem Team Record, Name und Farbe eintragen, Teams aus dem Jahr löschen oder dazunehmen.
-- Dazu lassen sich Stats und beste Spieler bei jedem Team ein- und ausschalten. Das alles kann nur ein Globaladmin, alle anderen sehen es.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 28 ausführen, dann diesen.'; end if;
  if private.stand() < 28 then raise exception 'Zuerst den Text von Schritt 28 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 29 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 29 $$;

-- ---- Stats und beste Spieler pro Team ----
-- Füllt ein Team sie nicht aus, schaltet ein Globaladmin sie aus. Was hier steht, gilt für die laufende Saison und die nächsten. In den alten Saisons hat jedes Team eigene Schalter.
alter table public.teams add column if not exists stats boolean not null default true;
alter table public.teams add column if not exists beste boolean not null default true;

-- ---- Teams in einer Saison, die vorbei ist ----
-- Ohne Zeile ist alles wie heute: Name und Farbe des Teams, der Record aus den Resultaten. Eine Zeile sagt, was in diesem Jahr anders war.
-- Es gibt sie auch für Teams, die es heute nicht (mehr) gibt. Darum hängt «team» nicht an der Liste der heutigen Teams.
create table if not exists private.saison_teams (
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null,
  name text check (char_length(name) between 2 and 30),
  look text check (look in ('black', 'white', 'verein', 'grau', 'gruen')),
  -- der Record von Hand. Leer heisst: Die App rechnet ihn aus den Resultaten.
  s int check (s between 0 and 99), n int check (n between 0 and 99), u int check (u between 0 and 99),
  stats boolean, beste boolean, -- eigene Schalter für dieses Jahr
  hand boolean not null default false, -- ein Globaladmin hat das Team in diesem Jahr bearbeitet. Dann sehen es alle, auch ohne Spiele.
  weg boolean not null default false,  -- aus diesem Jahr gelöscht
  seit timestamptz not null default now(), -- für die Reihenfolge, wie bei den heutigen Teams
  primary key (saison_id, team),
  check ((s is null) = (n is null) and (n is null) = (u is null))
);
alter table private.saison_teams enable row level security;
revoke all on private.saison_teams from public, anon, authenticated;
-- MVP, beste Spieler und die Summen alter Saisons bleiben stehen, wenn es ein Team nicht mehr gibt
alter table private.ehrungen drop constraint if exists ehrungen_team_fkey;
alter table private.saison_alt drop constraint if exists saison_alt_team_fkey;
alter table private.saison_alt_stats drop constraint if exists saison_alt_stats_team_fkey;

create or replace function private.saison_vorbei(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.saisons where id = p_id and ab < private.saison_ab()) $$;
-- Alle Teams einer Saison, auch die gelöschten (weg). «heute»: Das Team gibt es noch. In der laufenden Saison sind es immer genau die heutigen Teams.
create or replace function private.saison_liste(p_id bigint) returns table (key text, name text, look text, s int, n int, u int, seit timestamptz, heute boolean, hand boolean, weg boolean, stats boolean, beste boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(t.key, x.team), coalesce(x.name, t.name), coalesce(x.look, t.look), x.s, x.n, x.u, coalesce(t.created_at, x.seit), t.key is not null, coalesce(x.hand, false), coalesce(x.weg, false), coalesce(x.stats, t.stats, true), coalesce(x.beste, t.beste, true)
  from public.teams t full join (select * from private.saison_teams where saison_id = p_id and private.saison_vorbei(p_id)) x on x.team = t.key
$$;

-- Sind die Stats eines Teams an diesem Tag eingeschaltet? Es gilt der Schalter der Saison, in die der Tag fällt.
create or replace function private.stats_an(p_team text, p_zeit timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select l.stats from (select id from private.saisons where ab <= p_zeit order by ab desc, id desc limit 1) x, lateral private.saison_liste(x.id) l where l.key = p_team), true)
$$;

-- Bekommt ein Team einen neuen Namen, eine neue Farbe oder andere Schalter, bleibt in den alten Saisons alles wie damals
create or replace function private.team_damals() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.saison_teams as x (saison_id, team, name, look, stats, beste, seit) select id, old.key, old.name, old.look, old.stats, old.beste, old.created_at from private.saisons where ab < private.saison_ab()
    on conflict (saison_id, team) do update set name = coalesce(x.name, excluded.name), look = coalesce(x.look, excluded.look), stats = coalesce(x.stats, excluded.stats), beste = coalesce(x.beste, excluded.beste);
  return null;
end $$;
drop trigger if exists damals on public.teams;
create trigger damals after update of name, look, stats, beste on public.teams for each row when ((old.name, old.look, old.stats, old.beste) is distinct from (new.name, new.look, new.stats, new.beste)) execute function private.team_damals();

-- Bevor ein Team verschwindet: In den alten Saisons bleibt es mit Name, Farbe, Record, MVP und Stats stehen, wenn dort etwas war. Seine Gamedays werden gelöscht, darum zählen sie vorher zur Summe.
create or replace function private.team_bewahren(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare x record; t public.teams; da boolean;
begin
  select * into t from public.teams where key = p_key;
  if t.key is null then return; end if;
  for x in select id, exists (select 1 from private.saison_teams z where z.saison_id = saisons.id and z.team = p_key and z.weg) as weg from private.saisons where ab < private.saison_ab() loop
    if not x.weg then
      insert into private.saison_alt as a (saison_id, team, s, n, u)
        select x.id, p_key, count(*) filter (where g.wir > g.sie), count(*) filter (where g.wir < g.sie), count(*) filter (where g.wir = g.sie) from private.saison_spiele(x.id) g where g.team = p_key and g.wir is not null having count(*) > 0
        on conflict (saison_id, team) do update set s = a.s + excluded.s, n = a.n + excluded.n, u = a.u + excluded.u;
      insert into private.saison_alt_stats as a (saison_id, team, user_id, td, xp1, xp2, ints, flag, sack, saf)
        select x.id, p_key, v.user_id, sum(v.td), sum(v.xp1), sum(v.xp2), sum(v.ints), sum(v.flag), sum(v.sack), sum(v.saf) from private.saison_spiele(x.id) g join private.spiel_stats v on v.spiel_id = g.id where g.team = p_key group by v.user_id
        on conflict (saison_id, team, user_id) do update set td = a.td + excluded.td, xp1 = a.xp1 + excluded.xp1, xp2 = a.xp2 + excluded.xp2, ints = a.ints + excluded.ints, flag = a.flag + excluded.flag, sack = a.sack + excluded.sack, saf = a.saf + excluded.saf;
      da := exists (select 1 from private.saison_alt a where a.saison_id = x.id and a.team = p_key) or exists (select 1 from private.saison_alt_stats a where a.saison_id = x.id and a.team = p_key)
        or exists (select 1 from private.ehrungen e where e.saison_id = x.id and e.team = p_key) or exists (select 1 from private.saison_teams z where z.saison_id = x.id and z.team = p_key and z.hand);
    end if;
    if not x.weg and da then
      insert into private.saison_teams as z (saison_id, team, name, look, stats, beste, seit) values (x.id, p_key, t.name, t.look, t.stats, t.beste, t.created_at)
        on conflict (saison_id, team) do update set name = coalesce(z.name, excluded.name), look = coalesce(z.look, excluded.look), stats = coalesce(z.stats, excluded.stats), beste = coalesce(z.beste, excluded.beste), seit = excluded.seit;
    else perform private.saison_team_ganz_weg(x.id, p_key); end if;
  end loop;
  -- in der laufenden Saison bleibt nichts
  delete from private.saison_alt where team = p_key and not private.saison_vorbei(saison_id);
  delete from private.saison_alt_stats where team = p_key and not private.saison_vorbei(saison_id);
end $$;
create or replace function private.saison_team_ganz_weg(p_saison bigint, p_team text) returns void
language sql security definer set search_path = '' as $$
  delete from private.ehrungen where saison_id = p_saison and team = p_team;
  delete from private.saison_alt where saison_id = p_saison and team = p_team;
  delete from private.saison_alt_stats where saison_id = p_saison and team = p_team;
  delete from private.saison_teams where saison_id = p_saison and team = p_team;
$$;
-- Ein Team löschen wie bisher (Schritt 12), nur bleibt es in den alten Saisons
create or replace function public.remove_team(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 2); -- bearbeitet gerade jemand dieses Team in einer alten Saison: einer nach dem anderen
  if not exists (select 1 from public.teams where key = p_key) then return 'team_weg'; end if;
  if (select count(*) from public.teams) < 2 then return 'letztes_team'; end if;
  perform private.team_bewahren(p_key);
  update public.profiles p set teams = array_remove(coalesce(p.teams, array[p.team]), p_key),
    team = case when p.team = p_key then (array_remove(coalesce(p.teams, array[p.team]), p_key))[1] else p.team end
  where p_key = any (coalesce(p.teams, array[p.team]));
  update public.events set teams = array_remove(teams, p_key) where p_key = any (teams) and cardinality(teams) > 1;
  update public.trainings set teams = array_remove(teams, p_key) where p_key = any (teams) and cardinality(teams) > 1;
  delete from public.teams where key = p_key;
  return 'ok';
end $$;

-- ---- Eine alte Saison bearbeiten: nur Globaladmins, mit dem Code ----
-- Record, Name und Farbe eines Teams in diesem Jahr. p_team leer: ein Team dazunehmen, das es heute nicht gibt. Sind alle drei Zahlen leer, rechnet die App den Record aus den Resultaten.
create or replace function public.save_season_team(p_saison bigint, p_team text, p_name text, p_look text, p_s int, p_n int, p_u int) returns text
language plpgsql security definer set search_path = '' as $$
declare na text := coalesce(private.tidy(p_name), ''); k text := p_team; offen boolean := p_s is null and p_n is null and p_u is null;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 2); -- wie beim Ändern einer Saison: zwei gleichzeitig kommen nacheinander dran
  if not exists (select 1 from private.saisons where id = p_saison and ab <= now()) then return 'saison_gibts_nicht'; end if;
  if not private.saison_vorbei(p_saison) then return 'saison_laeuft'; end if;
  if char_length(na) not between 2 and 30 then return 'teamname'; end if;
  if p_look is null or p_look not in ('black', 'white', 'verein', 'grau', 'gruen') then return 'farbe'; end if;
  if coalesce(p_s, 0) not between 0 and 99 or coalesce(p_n, 0) not between 0 and 99 or coalesce(p_u, 0) not between 0 and 99 then return 'record_falsch'; end if;
  if k is not null and not exists (select 1 from private.saison_liste(p_saison) l where l.key = k) then return 'team_weg'; end if;
  if exists (select 1 from private.saison_liste(p_saison) l where not l.weg and l.key is distinct from k and lower(l.name) = lower(na)) then return 'team_gibt_es'; end if;
  if (select count(*) from private.saison_liste(p_saison) l where not l.weg and l.key is distinct from k) >= 12 then return 'genug_teams'; end if;
  k := coalesce(k, 'a' || left(replace(gen_random_uuid()::text, '-', ''), 10));
  insert into private.saison_teams (saison_id, team, name, look, s, n, u, hand)
    values (p_saison, k, na, p_look, case when not offen then coalesce(p_s, 0) end, case when not offen then coalesce(p_n, 0) end, case when not offen then coalesce(p_u, 0) end, true)
    on conflict (saison_id, team) do update set name = excluded.name, look = excluded.look, s = excluded.s, n = excluded.n, u = excluded.u, hand = true, weg = false;
  return 'ok';
end $$;
-- Ein Team aus diesem Jahr löschen (p_weg) oder zurückholen. Ein Team von heute wird nur ausgeblendet, mit allem, was dort steht. Eines, das es nur in diesem Jahr gibt, wird mit MVP und Stats ganz gelöscht.
create or replace function public.drop_season_team(p_saison bigint, p_team text, p_weg boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  if not exists (select 1 from private.saisons where id = p_saison and ab <= now()) then return 'saison_gibts_nicht'; end if;
  if not private.saison_vorbei(p_saison) then return 'saison_laeuft'; end if;
  select * into l from private.saison_liste(p_saison) x where x.key = p_team;
  if l.key is null or p_weg is null then return 'team_weg'; end if;
  if p_weg then
    if l.heute then insert into private.saison_teams (saison_id, team, weg) values (p_saison, p_team, true) on conflict (saison_id, team) do update set weg = true;
    else perform private.saison_team_ganz_weg(p_saison, p_team); end if;
  elsif l.weg then
    if exists (select 1 from private.saison_liste(p_saison) x where not x.weg and lower(x.name) = lower(l.name)) then return 'team_gibt_es'; end if;
    if (select count(*) from private.saison_liste(p_saison) x where not x.weg) >= 12 then return 'genug_teams'; end if;
    update private.saison_teams set weg = false where saison_id = p_saison and team = p_team;
  end if;
  return 'ok';
end $$;

-- Stats ('stats') oder beste Spieler ('beste') eines Teams ein- oder ausschalten. Bei der laufenden Saison gilt es auch für die nächsten, bei einer alten nur für dieses Jahr.
-- Gelöscht wird dabei nichts. Ausgeschaltet sieht es niemand mehr, eingeschaltet steht alles wieder da.
create or replace function public.show_season_team(p_saison bigint, p_team text, p_was text, p_an boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  if not exists (select 1 from private.saisons where id = p_saison and ab <= now()) then return 'saison_gibts_nicht'; end if;
  if p_an is null or not coalesce(p_was in ('stats', 'beste'), false) or not exists (select 1 from private.saison_liste(p_saison) l where l.key = p_team and not l.weg) then return 'team_weg'; end if;
  if private.saison_vorbei(p_saison) then
    insert into private.saison_teams as x (saison_id, team, stats, beste) values (p_saison, p_team, case when p_was = 'stats' then p_an end, case when p_was = 'beste' then p_an end)
      on conflict (saison_id, team) do update set stats = coalesce(excluded.stats, x.stats), beste = coalesce(excluded.beste, x.beste);
  else
    update public.teams set stats = case when p_was = 'stats' then p_an else stats end, beste = case when p_was = 'beste' then p_an else beste end where key = p_team;
  end if;
  return 'ok';
end $$;

-- Eine Saison eintragen, ändern oder löschen wie in Schritt 28. Neu: Was vor der laufenden Saison liegt, gehört den Globaladmins.
create or replace function public.save_season(p_id bigint, p_name text, p_ab date, p_pre date, p_saison date, p_pause date, p_weiter date, p_playoffs date) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := private.tidy(p_name); s private.saisons; a timestamptz := p_ab::timestamp at time zone 'Europe/Zurich'; d date; letztes date := p_ab; jahr boolean := n ~ '^20[0-9]{2}$'; j int;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 2); -- zwei Admins gleichzeitig: einer nach dem anderen
  if p_id is not null then
    select * into s from private.saisons where id = p_id;
    if s.id is null then return 'saison_gibts_nicht'; end if;
  end if;
  if not private.is_global() and (private.saison_vorbei(p_id) or (p_id is null and a < private.saison_ab())) then return 'kein_globaladmin'; end if;
  if not jahr and n is distinct from s.name then return 'saison_jahr'; end if;
  if p_ab is null then return 'saison_start'; end if;
  foreach d in array array[p_pre, p_saison, p_pause, p_weiter, p_playoffs] loop
    continue when d is null;
    if d <= letztes then return 'saison_folge'; end if;
    letztes := d;
  end loop;
  -- Vertippt? Die Saison 2027 beginnt frühestens im Juni 2026 und endet spätestens im Dezember 2027.
  if jahr then
    j := n::int;
    if p_ab < make_date(j - 1, 6, 1) or p_ab > make_date(j, 6, 30) or letztes > make_date(j, 12, 31) or p_ab > private.today() + 800 then return 'saison_passt'; end if;
  end if;
  if exists (select 1 from private.saisons x where lower(x.name) = lower(n) and x.id is distinct from p_id) then return 'saison_gibt_es'; end if;
  if exists (select 1 from private.saisons x where x.id is distinct from p_id and (x.ab = a or (jahr and x.name ~ '^20[0-9]{2}$' and (x.name < n) <> (x.ab < a)))) then return 'saison_reihe'; end if;
  if a > now() and not exists (select 1 from private.saisons x where x.id is distinct from p_id and x.ab <= now()) then return 'saison_luecke'; end if;
  if p_id is null then
    insert into private.saisons (name, ab, pre, saison, pause, weiter, playoffs, phasen) values (n, a, p_pre, p_saison, p_pause, p_weiter, p_playoffs, true);
  else
    update private.saisons set name = n, ab = a, pre = p_pre, saison = p_saison, pause = p_pause, weiter = p_weiter, playoffs = p_playoffs, phasen = true where id = p_id;
  end if;
  perform private.mvp_auf();
  return 'ok';
end $$;
create or replace function public.remove_season(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.saisons; v bigint;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  select * into s from private.saisons where id = p_id;
  if s.id is null then return 'saison_gibts_nicht'; end if;
  if not private.is_global() and private.saison_vorbei(p_id) then return 'kein_globaladmin'; end if;
  if not private.saison_weg(s) then return 'saison_fest'; end if;
  if not exists (select 1 from private.saisons where id <> s.id and ab <= now()) then return 'saison_luecke'; end if;
  select id into v from private.saisons where ab < s.ab order by ab desc, id desc limit 1;
  if v is not null then
    insert into private.saison_alt as a (saison_id, team, s, n, u) select v, x.team, x.s, x.n, x.u from private.saison_alt x where x.saison_id = s.id
      on conflict (saison_id, team) do update set s = a.s + excluded.s, n = a.n + excluded.n, u = a.u + excluded.u;
    insert into private.saison_alt_stats as a (saison_id, team, user_id, td, xp1, xp2, ints, flag, sack, saf) select v, x.team, x.user_id, x.td, x.xp1, x.xp2, x.ints, x.flag, x.sack, x.saf from private.saison_alt_stats x where x.saison_id = s.id
      on conflict (saison_id, team, user_id) do update set td = a.td + excluded.td, xp1 = a.xp1 + excluded.xp1, xp2 = a.xp2 + excluded.xp2, ints = a.ints + excluded.ints, flag = a.flag + excluded.flag, sack = a.sack + excluded.sack, saf = a.saf + excluded.saf;
  end if;
  delete from private.saisons where id = s.id;
  perform private.mvp_auf();
  return 'ok';
end $$;

-- ---- MVP ----
-- Bei welchen eigenen Teams kann diese Person wählen? Wie in Schritt 28, ausser bei einem Team, das aus dieser Saison gelöscht ist.
create or replace function private.mvp_stand(p_saison bigint, p_user uuid) returns table (team text, fertig boolean)
language sql stable security definer set search_path = '' as $$
  select t.key, exists (select 1 from private.mvp_da d where d.saison_id = p_saison and d.team = t.key and d.user_id = p.id)
    or (select count(*) from private.mvp_da d where d.saison_id = p_saison and d.user_id = p.id) >= cardinality(coalesce(p.teams, array[p.team]))
  from public.profiles p join public.teams t on t.key = any (coalesce(p.teams, array[p.team]))
  where p.id = p_user and p.blocked_at is null and not exists (select 1 from private.ehrungen e where e.saison_id = p_saison and e.team = t.key and e.platz = 0)
    and not exists (select 1 from private.saison_teams z where z.saison_id = p_saison and z.team = t.key and z.weg)
  order by t.created_at, t.key
$$;
-- Von Hand eintragen, neu nur noch Globaladmins, dafür auch bei Teams, die es nur in diesem Jahr gab. Diese wählen nicht, also geht es dort auch, solange die Wahl läuft.
create or replace function public.save_awards(p_saison bigint, p_team text, p_liste jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.saisons; x jsonb; gewaehlt boolean;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  perform private.mvp_schluss();
  perform pg_advisory_xact_lock(28, 1);
  select * into s from private.saisons where id = p_saison and ab <= now();
  if s.id is null then return 'saison_gibts_nicht'; end if;
  if s.id = private.saison_id() then return 'saison_laeuft'; end if;
  if not exists (select 1 from private.saison_liste(s.id) l where l.key = p_team and not l.weg) then return 'team_weg'; end if;
  if jsonb_typeof(p_liste) is distinct from 'array' then return 'ehrung_falsch'; end if;
  gewaehlt := exists (select 1 from private.ehrungen where saison_id = s.id and team = p_team and platz = 0 and art = 'wahl');
  for x in select value from jsonb_array_elements(p_liste) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'platz', '') !~ '^[0-3]$' then return 'ehrung_falsch'; end if;
    if x ->> 'platz' = '0' then
      if gewaehlt then return 'mvp_gewaehlt'; end if;
      if exists (select 1 from private.wahl() w where w.saison_id = s.id) and exists (select 1 from public.teams where key = p_team) then return 'mvp_laeuft'; end if;
    end if;
    if x ->> 'id' is not null then
      if (x ->> 'id') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or not exists (select 1 from public.profiles where id = (x ->> 'id')::uuid and blocked_at is null) then return 'person_weg'; end if;
    elsif char_length(private.tidy(x ->> 'name')) not between 2 and 40 then return 'name'; end if;
  end loop;
  if (select count(*) <> count(distinct v ->> 'platz') from jsonb_array_elements(p_liste) v) then return 'ehrung_falsch'; end if;
  if (select count(*) <> count(distinct coalesce(v ->> 'id', lower(private.tidy(v ->> 'name')))) from jsonb_array_elements(p_liste) v where v ->> 'platz' <> '0') then return 'ehrung_doppelt'; end if;
  delete from private.ehrungen where saison_id = s.id and team = p_team and art = 'hand';
  insert into private.ehrungen (saison_id, team, platz, user_id, name, art)
    select s.id, p_team, (v ->> 'platz')::int, (v ->> 'id')::uuid, case when v ->> 'id' is null then private.tidy(v ->> 'name') end, 'hand' from jsonb_array_elements(p_liste) v;
  return 'ok';
end $$;

-- ---- Übersicht wie in Schritt 28, neu mit Name und Farbe pro Jahr. «weg»: Alte Saisons löschen nur Globaladmins. ----
create or replace function public.seasons() returns json
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return null; end if;
  perform private.mvp_schluss();
  return (select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'ab', s.ab, 'bis', private.saison_bis(s.ab), 'jetzt', s.id = private.saison_id(), 'phase', private.saison_phase(s), 'phasen', s.phasen,
      'pre', s.pre, 'saison', s.saison, 'pause', s.pause, 'weiter', s.weiter, 'playoffs', s.playoffs, 'weg', case when private.saison_vorbei(s.id) then private.is_global() else private.is_admin() end and private.saison_weg(s)) order by s.ab desc, s.id desc), '[]')
    from private.saisons s where s.ab <= now() or private.leitung());
end $$;

-- «eigen»: Das Team gibt es heute nicht. «zeigen»: alle sehen es, auch wenn sonst nichts eingetragen ist. «fest»: Der Record ist von Hand, «auto» ist der aus den Resultaten.
-- «stats» und «beste»: die Schalter. Ausgeschaltete Stats verlassen die Datenbank gar nicht erst. Die besten Spieler von Hand bekommen dann nur noch Globaladmins, damit sie beim Bearbeiten nicht verloren gehen.
-- Die Kennungen der Personen, «auto» und die gelöschten Teams bekommen nur Globaladmins, zum Bearbeiten.
create or replace function public.season(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  with s as (select x.id, x.name, x.ab from private.saisons x where x.id = p_id and x.ab <= now() and private.my_teams() is not null),
    t as materialized (select l.* from s, private.saison_liste(s.id) l),
    g as materialized (select x.*, (x.starts_at at time zone 'Europe/Zurich')::date as tag from s, private.saison_spiele(s.id) x where x.wir is not null),
    w as materialized (select row_number() over (order by v.team, lower(p.name), p.number, p.id) as i, v.*, p.name, p.number, p.photo from s, private.saison_werte(s.id) v join public.profiles p on p.id = v.user_id),
    h as (select e.team, e.platz, e.art, e.user_id, coalesce(p.name, e.name) as name, p.number, p.photo, w.i from s join private.ehrungen e on e.saison_id = s.id
      left join public.profiles p on p.id = e.user_id left join w on w.team = e.team and w.user_id = e.user_id where e.user_id is null or p.blocked_at is null),
    l as (select x.bis from s join private.wahl() x on x.saison_id = s.id),
    r as (select t.key, array[count(*) filter (where g.wir > g.sie) + coalesce(max(a.s), 0), count(*) filter (where g.wir < g.sie) + coalesce(max(a.n), 0), count(*) filter (where g.wir = g.sie) + coalesce(max(a.u), 0)] as rec
      from s cross join t left join private.saison_alt a on a.saison_id = s.id and a.team = t.key left join g on g.team = t.key group by t.key)
  select json_build_object('id', s.id, 'name', s.name, 'jetzt', s.id = private.saison_id(), 'wahl', (select bis from l),
    'weg', case when private.is_global() then (select coalesce(json_agg(json_build_object('key', t.key, 'name', t.name) order by t.seit, t.key), '[]') from t where t.weg) end,
    'teams', (select coalesce(json_agg(json_build_object('key', t.key, 'name', t.name, 'look', t.look, 'eigen', not t.heute, 'zeigen', t.hand or not t.heute, 'fest', t.s is not null, 'stats', t.stats, 'beste', t.beste,
        'rec', case when t.s is null then r.rec else array[t.s, t.n, t.u]::bigint[] end, 'auto', case when private.is_global() then r.rec end,
        'games', (select coalesce(json_agg(json_build_object('day', g.tag, 'team', g.team, 'vs', g.gegner, 'us', g.wir, 'them', g.sie) order by g.starts_at desc, g.event_id, g.nr), '[]') from g where g.team = t.key),
        'leute', (select coalesce(json_agg(json_build_object('i', w.i, 'name', w.name, 'number', w.number, 'photo', w.photo, 'td', w.td, 'xp1', w.xp1, 'xp2', w.xp2, 'int', w.ints, 'flag', w.flag, 'sack', w.sack, 'saf', w.saf) order by w.i), '[]') from w where w.team = t.key and t.stats),
        'mvp', (select coalesce(json_agg(json_build_object('i', h.i, 'name', h.name, 'number', h.number, 'photo', h.photo, 'art', h.art, 'id', case when private.is_global() then h.user_id end) order by lower(h.name)), '[]') from h where h.team = t.key and h.platz = 0),
        'best', (select coalesce(json_agg(json_build_object('platz', h.platz, 'i', h.i, 'name', h.name, 'number', h.number, 'photo', h.photo, 'id', case when private.is_global() then h.user_id end) order by h.platz), '[]') from h where h.team = t.key and h.platz > 0 and (t.beste or private.is_global())),
        'da', case when private.leitung() and exists (select 1 from l) then array[(select count(*) from private.mvp_da d where d.saison_id = s.id and d.team = t.key),
          (select count(*) from public.profiles p where p.blocked_at is null and t.key = any (coalesce(p.teams, array[p.team])))] end) order by t.seit, t.key), '[]') from t join r on r.key = t.key where not t.weg))
  from s
$$;

-- Die eigene Seite wie in Schritt 28. Neu heisst das Team beim MVP so wie in jenem Jahr, und ein gelöschtes Team steht nicht mehr da.
-- Bei den Stats zählen nur Teams, bei denen sie eingeschaltet sind. «stats_aus»: Das ist bei keinem der eigenen Teams so, die App zeigt dann keine Kacheln.
create or replace function public.my_season() returns json
language sql stable security definer set search_path = '' as $$
  with ich as (select id, coalesce(teams, array_remove(array[team], null)) as teams from public.profiles where id = auth.uid() and blocked_at is null),
    j as (select id, name as saison, ab from private.saisons where ab <= now() order by ab desc, id desc limit 1),
    e as (select v.id, v.teams, v.starts_at, v.starts_at >= j.ab as jetzt, (v.starts_at at time zone 'Europe/Zurich')::date as tag, private.war_da(v, ich.id) as da
      from ich, j, public.events v where v.kind = 'gameday' and not v.cancelled and private.im_archiv(v)),
    g as (select s.id, s.nr, s.team, s.gegner, s.wir, s.sie, e.id as event_id, e.teams, e.starts_at, e.jetzt, e.tag, e.da from private.spiele s join e on e.id = s.event_id),
    -- meine Spiele: bei einem Gameday mit mehreren Teams nur die meines Teams, oder wo ich Stats habe
    m as (select g.* from g, ich where g.wir is not null and g.da
      and (g.teams = array[g.team] or g.team = any (ich.teams) or exists (select 1 from private.spiel_stats x where x.spiel_id = g.id and x.user_id = ich.id))),
    r as (select private.ref_zeit(f.id) >= j.ab as jetzt from ich, j, private.ref_da a join private.ref_einsaetze f on f.id = a.einsatz_id
      where a.user_id = ich.id and f.checked_at is not null and private.ref_vorbei(f.id)),
    st as (select x.* from ich join private.spiel_stats x on x.user_id = ich.id join g on g.id = x.spiel_id join public.teams t on t.key = g.team and t.stats where g.jetzt),
    w as (select v.* from ich, j, private.saison_werte(j.id) v join public.teams t on t.key = v.team and t.stats where v.team = any (ich.teams)),
    b as (select w.team, w.user_id, k.art, k.wert, max(k.wert) over (partition by w.team, k.art) as best
      from w, lateral (values ('td', w.td), ('xp1', w.xp1), ('xp2', w.xp2), ('int', w.ints), ('flag', w.flag), ('sack', w.sack), ('saf', w.saf)) k (art, wert))
  select json_build_object('year', j.saison,
    'me', json_build_object(
      'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from m where m.jetzt),
      'days', (select count(*) from e where e.da and e.jetzt),
      'days_all', (select count(*) from e where e.da) + coalesce((select f.gamedays from private.frueher f where f.user_id = ich.id), 0),
      'refs', (select count(*) from r where r.jetzt),
      'refs_all', (select count(*) from r) + coalesce((select f.refs from private.frueher f where f.user_id = ich.id), 0),
      'stats', (select json_build_object('td', coalesce(sum(td), 0), 'xp1', coalesce(sum(xp1), 0), 'xp2', coalesce(sum(xp2), 0), 'int', coalesce(sum(ints), 0),
        'flag', coalesce(sum(flag), 0), 'sack', coalesce(sum(sack), 0), 'saf', coalesce(sum(saf), 0)) from st),
      'stats_aus', cardinality(ich.teams) > 0 and not exists (select 1 from public.teams t where t.key = any (ich.teams) and t.stats) and not exists (select 1 from st),
      'top', (select coalesce(json_object_agg(x.art, x.teams), '{}') from (select b.art, json_agg(b.team order by t.created_at, t.key) as teams
        from b join public.teams t on t.key = b.team where b.user_id = ich.id and b.wert > 0 and b.wert = b.best group by b.art) x),
      'mvp', (select coalesce(json_agg(json_build_object('s', x.name, 'team', h.team, 'name', l.name) order by x.ab desc, l.seit, l.key), '[]') from private.ehrungen h join private.saisons x on x.id = h.saison_id, lateral private.saison_liste(x.id) l where l.key = h.team and not l.weg and h.user_id = ich.id and h.platz = 0),
      'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie, 's', private.saison_von(x.starts_at)) order by x.starts_at desc, x.event_id, x.nr), '[]')
        from (select * from m order by m.starts_at desc, m.event_id, m.nr limit 60) x)),
    'teams', (select coalesce(json_agg(json_build_object('key', t.key,
        'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from g where g.team = t.key and g.jetzt),
        'form', (select coalesce(string_agg(case when x.wir > x.sie then 'S' when x.wir < x.sie then 'N' else 'U' end, '' order by x.starts_at, x.event_id, x.nr), '')
          from (select * from g where g.team = t.key and g.jetzt and g.wir is not null order by g.starts_at desc, g.event_id desc, g.nr desc limit 5) x)) order by t.created_at, t.key), '[]') from public.teams t),
    'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie, 's', private.saison_von(x.starts_at)) order by x.starts_at desc, x.event_id, x.nr), '[]')
      from (select g.*, row_number() over (partition by g.team order by g.starts_at desc, g.event_id, g.nr) as platz from g where g.wir is not null) x where x.platz <= 40))
  from ich, j
$$;

-- Resultate eintragen wie in Schritt 25. Neu: «ohne», bei welchen Teams die Stats ausgeschaltet sind. Dort fragt die App den Coach nicht danach.
create or replace function public.event_games(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('title', e.title, 'checked', e.checked_at is not null, 'teams', d.teams, 'ohne', array(select k from unnest(d.teams) k where not private.stats_an(k, e.starts_at)),
    'games', (select coalesce(json_agg(json_build_object('id', s.id, 'team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie,
        'stats', (select coalesce(json_agg(json_build_object('id', p.id, 'td', x.td, 'xp1', x.xp1, 'xp2', x.xp2, 'int', x.ints, 'flag', x.flag, 'sack', x.sack, 'saf', x.saf) order by p.number nulls last, lower(p.name)), '[]')
          from private.spiel_stats x join public.profiles p on p.id = x.user_id where x.spiel_id = s.id and private.archiv_person(p))) order by s.nr), '[]')
      from private.spiele s where s.event_id = e.id and s.team = any (d.teams)),
    'people', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'teams', coalesce(p.teams, array_remove(array[p.team], null)),
        'there', exists (select 1 from public.event_votes v where v.event_id = e.id and v.user_id = p.id and v.coming)) order by lower(p.name), p.number), '[]')
      from public.profiles p where private.spiel_person(e.id, d.teams, p)))
  from public.events e, lateral (select private.spiel_teams(e.id) as teams) d where e.id = p_event and cardinality(d.teams) > 0
$$;

-- ---- Wer was aufrufen darf ----
revoke all on function private.stand(), private.saison_vorbei(bigint), private.saison_liste(bigint), private.stats_an(text, timestamptz), private.team_damals(), private.team_bewahren(text), private.saison_team_ganz_weg(bigint, text), private.mvp_stand(bigint, uuid),
  public.save_season_team(bigint, text, text, text, int, int, int), public.drop_season_team(bigint, text, boolean), public.show_season_team(bigint, text, text, boolean), public.event_games(bigint), public.save_season(bigint, text, date, date, date, date, date, date), public.remove_season(bigint), public.seasons(), public.season(bigint), public.save_awards(bigint, text, jsonb), public.my_season(), public.remove_team(text) from public, anon, authenticated;
grant execute on function public.save_season_team(bigint, text, text, text, int, int, int), public.drop_season_team(bigint, text, boolean), public.show_season_team(bigint, text, text, boolean), public.event_games(bigint), public.save_season(bigint, text, date, date, date, date, date, date), public.remove_season(bigint), public.seasons(), public.season(bigint), public.save_awards(bigint, text, jsonb), public.my_season(), public.remove_team(text) to authenticated;

notify pgrst, 'reload schema';

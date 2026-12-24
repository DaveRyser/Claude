-- Blackbucks, Schritt 28: die Saison mit ihren Abschnitten, eine Übersicht pro Jahr und die geheime Wahl des MVP.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 27 ausführen, dann diesen.'; end if;
  if private.stand() < 27 then raise exception 'Zuerst den Text von Schritt 27 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 28 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 28 $$;

-- ---- Saison mit Abschnitten ----
-- «ab» ist der Start der Offseason: Ab dann zählt alles zu dieser Saison. Zu Ende ist sie erst, wenn die nächste beginnt.
-- Die anderen Daten sagen nur, was auf der Startseite steht. Was noch offen ist, bleibt leer.
alter table private.saisons add column if not exists pre date;
alter table private.saisons add column if not exists saison date;
alter table private.saisons add column if not exists pause date;
alter table private.saisons add column if not exists weiter date;
alter table private.saisons add column if not exists playoffs date;
-- «phasen»: jemand hat die Abschnitte eingetragen. Bei der ersten Saison aus Schritt 27 ist das nicht so, dort steht nur «Saison 2026».
alter table private.saisons add column if not exists phasen boolean not null default false;
-- «mvp_zu»: Die Wahl des MVP dieser Saison ist vorbei
alter table private.saisons add column if not exists mvp_zu timestamptz;

-- MVP und beste Spieler. platz 0 ist der MVP, 1 bis 3 sind die besten drei. «wahl»: vom Team gewählt, «hand»: von einem Admin eingetragen.
create table if not exists private.ehrungen (
  id bigint generated always as identity primary key,
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  platz int not null check (platz between 0 and 3),
  user_id uuid references public.profiles (id) on delete cascade,
  name text check (char_length(name) between 2 and 40),
  art text not null check (art in ('wahl', 'hand')),
  check ((user_id is null) <> (name is null)),
  unique (saison_id, team, platz, user_id)
);
-- Die geheime Wahl. Zwei Listen, die nichts voneinander wissen: wer schon gewählt hat, und wie viele Stimmen jemand hat.
-- Wer wen gewählt hat, steht nirgends, auch nicht für Admins. Nach der HV werden beide Listen gelöscht, übrig bleibt nur der MVP.
create table if not exists private.mvp_da (
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (saison_id, team, user_id)
);
create table if not exists private.mvp_stimmen (
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  kandidat uuid not null references public.profiles (id) on delete cascade,
  n int not null default 0 check (n >= 0),
  primary key (saison_id, team, kandidat)
);
-- Gamedays löscht die Datenbank nach zwei Jahren. Bilanz und Stats pro Saison bleiben als Summe, ohne Datum, Ort und Gegner.
create table if not exists private.saison_alt (
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  s int not null default 0, n int not null default 0, u int not null default 0,
  primary key (saison_id, team)
);
create table if not exists private.saison_alt_stats (
  saison_id bigint not null references private.saisons (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  td int not null default 0, xp1 int not null default 0, xp2 int not null default 0, ints int not null default 0, flag int not null default 0, sack int not null default 0, saf int not null default 0,
  primary key (saison_id, team, user_id)
);
alter table private.ehrungen enable row level security;
alter table private.mvp_da enable row level security;
alter table private.mvp_stimmen enable row level security;
alter table private.saison_alt enable row level security;
alter table private.saison_alt_stats enable row level security;
revoke all on private.ehrungen, private.mvp_da, private.mvp_stimmen, private.saison_alt, private.saison_alt_stats from public, anon, authenticated;

-- Es läuft immer die Saison, die zuletzt begonnen hat. Eine geplante beginnt an ihrem Tag von selbst.
create or replace function private.saison_ab() returns timestamptz
language sql stable security definer set search_path = '' as $$ select coalesce((select ab from private.saisons where ab <= now() order by ab desc, id desc limit 1), '-infinity'::timestamptz) $$;
create or replace function private.saison_id() returns bigint
language sql stable security definer set search_path = '' as $$ select id from private.saisons where ab <= now() order by ab desc, id desc limit 1 $$;
create or replace function private.saison_bis(p_ab timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$ select min(ab) from private.saisons where ab > p_ab $$;
-- Der Abschnitt von heute. Was kein Datum hat, wird übersprungen.
create or replace function private.saison_phase(s private.saisons) returns text
language sql stable security definer set search_path = '' as $$
  select case when not s.phasen then null when s.playoffs <= d then 'playoffs' when s.weiter <= d then 'weiter' when s.pause <= d then 'pause' when s.saison <= d then 'saison' when s.pre <= d then 'pre' else 'off' end
  from (select private.today() as d) x $$;
-- Löschen geht, solange eine Saison noch nicht begonnen hat, und danach 7 Tage lang, falls sich jemand vertan hat
create or replace function private.saison_weg(s private.saisons) returns boolean
language sql stable security definer set search_path = '' as $$ select (select count(*) from private.saisons) > 1 and (s.ab > now() or s.created_at > now() - interval '7 days') $$;

-- Eine Saison eintragen (p_id leer) oder ändern. Alle Daten sind Kalendertage in der Schweiz.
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

-- Eine Saison löschen, die noch nicht begonnen hat oder erst seit kurzem da ist. Was in ihr war, zählt danach zur Saison davor.
create or replace function public.remove_season(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.saisons; v bigint;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  select * into s from private.saisons where id = p_id;
  if s.id is null then return 'saison_gibts_nicht'; end if;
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
-- Was in Schritt 27 dafür da war, braucht es nicht mehr
drop function if exists public.start_season(text);
drop function if exists public.undo_season(text);

-- ---- Was zu einer Saison gehört ----
create or replace function private.saison_spiele(p_id bigint) returns table (id uuid, event_id bigint, nr bigint, team text, gegner text, wir int, sie int, starts_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.id, x.event_id, x.nr, x.team, x.gegner, x.wir, x.sie, e.starts_at
  from (select ab, private.saison_bis(ab) as bis from private.saisons where id = p_id) s
    join public.events e on e.starts_at >= s.ab and (s.bis is null or e.starts_at < s.bis) join private.spiele x on x.event_id = e.id
  where e.kind = 'gameday' and not e.cancelled and private.im_archiv(e)
$$;
-- Alle Stats pro Team und Person, auch von Gamedays, die es nicht mehr gibt. Wer gesperrt ist, kommt nicht vor.
create or replace function private.saison_werte(p_id bigint) returns table (team text, user_id uuid, td bigint, xp1 bigint, xp2 bigint, ints bigint, flag bigint, sack bigint, saf bigint)
language sql stable security definer set search_path = '' as $$
  select z.team, z.user_id, sum(z.td), sum(z.xp1), sum(z.xp2), sum(z.ints), sum(z.flag), sum(z.sack), sum(z.saf) from (
    select g.team, x.user_id, x.td, x.xp1, x.xp2, x.ints, x.flag, x.sack, x.saf from private.saison_spiele(p_id) g join private.spiel_stats x on x.spiel_id = g.id
    union all select a.team, a.user_id, a.td, a.xp1, a.xp2, a.ints, a.flag, a.sack, a.saf from private.saison_alt_stats a where a.saison_id = p_id) z
  join public.profiles p on p.id = z.user_id where p.blocked_at is null group by z.team, z.user_id
$$;

-- ---- Die Wahl des MVP ----
-- Offen ist sie für die Saison, die zuletzt zu Ende ging: vom Beginn der neuen Offseason bis zum Beginn der nächsten HV.
-- Liegt die HV mehr als ein halbes Jahr nach dem Saisonende, gehört sie nicht mehr dazu. So fragt die App nicht schon im Januar für die HV im Dezember.
-- Als HV zählt ein Event mit dem Bild «HV», dessen Titel auch so heisst. Eine Sitzung des Vorstands hat das gleiche Bild, ist aber keine HV.
create or replace function private.ist_hv(e public.events) returns boolean
language sql immutable set search_path = '' as $$ select e.kind = 'hv' and e.title ~* '(\m(hv|gv)(\M|[0-9])|(haupt|general|mitglieder|vereins|jahres)versammlung)' $$;
create or replace function private.wahl() returns table (saison_id bigint, event_id bigint, bis timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, h.id, h.starts_at
  from (select ab from private.saisons where ab <= now() order by ab desc, id desc limit 1) r,
    lateral (select s.id, s.mvp_zu from private.saisons s where s.ab < r.ab order by s.ab desc, s.id desc limit 1) p,
    lateral (select e.id, e.starts_at from public.events e where private.ist_hv(e) and not e.cancelled and e.starts_at > now() and e.starts_at < r.ab + interval '183 days' order by e.starts_at, e.id limit 1) h
  where p.mvp_zu is null
$$;
-- Bei welchen eigenen Teams kann diese Person wählen, und wo hat sie es schon? Ein Team, dessen MVP schon eingetragen ist, wählt nicht mehr.
-- Wer während der Wahl das Team wechselt, bekommt dadurch keine zweite Stimme.
create or replace function private.mvp_stand(p_saison bigint, p_user uuid) returns table (team text, fertig boolean)
language sql stable security definer set search_path = '' as $$
  select t.key, exists (select 1 from private.mvp_da d where d.saison_id = p_saison and d.team = t.key and d.user_id = p.id)
    or (select count(*) from private.mvp_da d where d.saison_id = p_saison and d.user_id = p.id) >= cardinality(coalesce(p.teams, array[p.team]))
  from public.profiles p join public.teams t on t.key = any (coalesce(p.teams, array[p.team]))
  where p.id = p_user and p.blocked_at is null and not exists (select 1 from private.ehrungen e where e.saison_id = p_saison and e.team = t.key and e.platz = 0)
  order by t.created_at, t.key
$$;
-- Wer zur Wahl steht: alle im Team, dazu wer in dieser Saison für das Team Stats hat, aber inzwischen woanders spielt
create or replace function private.mvp_leute(p_saison bigint, p_team text) returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p where p.blocked_at is null and p_team = any (coalesce(p.teams, array[p.team]))
  union select w.user_id from private.saison_werte(p_saison) w where w.team = p_team
$$;

-- Zum Wählen: die offene Wahl mit den Leuten des eigenen Teams, ohne sich selbst
create or replace function public.mvp_ballot() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('saison', s.name, 'event', w.event_id, 'bis', w.bis, 'teams', (select coalesce(json_agg(json_build_object('key', x.team, 'leute',
      (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo) order by lower(p.name), p.number, p.id), '[]')
        from private.mvp_leute(s.id, x.team) l join public.profiles p on p.id = l.user_id where p.id <> auth.uid()))), '[]') from private.mvp_stand(s.id, auth.uid()) x where not x.fertig))
  from private.wahl() w join private.saisons s on s.id = w.saison_id join public.events e on e.id = w.event_id
  where private.my_teams() is not null and (e.teams is null or e.teams && private.my_teams())
$$;

create or replace function public.vote_mvp(p_team text, p_person uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ich public.profiles; w record; e public.events; f boolean;
begin
  select * into ich from public.profiles where id = auth.uid() and blocked_at is null;
  if ich.id is null then return 'mvp_zu'; end if;
  perform pg_advisory_xact_lock(28, 1); -- eine Stimme nach der anderen: So zählt auch ein doppeltes Tippen nur einmal
  select * into w from private.wahl();
  if w.saison_id is null then return 'mvp_zu'; end if;
  select * into e from public.events where id = w.event_id;
  if not private.invited(e.teams, ich) then return 'mvp_zu'; end if;
  -- Wählen kann, wer sich für die HV angemeldet hat. Gibt es keine Anmeldung, können alle.
  if e.signup_until is not null and not exists (select 1 from public.event_votes v where v.event_id = e.id and v.user_id = ich.id and v.coming) then return 'mvp_hv'; end if;
  if p_team is null or not p_team = any (coalesce(ich.teams, array_remove(array[ich.team], null))) then return 'mvp_team'; end if;
  select x.fertig into f from private.mvp_stand(w.saison_id, ich.id) x where x.team = p_team;
  if f is null then return 'mvp_zu'; end if; -- für dieses Team ist der MVP schon eingetragen
  if f then return 'mvp_schon'; end if;
  if p_person = ich.id then return 'mvp_selbst'; end if;
  if p_person is null or not exists (select 1 from private.mvp_leute(w.saison_id, p_team) l where l.user_id = p_person) then return 'mvp_person'; end if;
  -- Bei jeder Stimme schreibt die Datenbank beide Listen ganz neu. So lässt sich auch aus der Reihenfolge im Speicher nicht ablesen, was zusammengehört.
  insert into private.mvp_stimmen (saison_id, team, kandidat) select w.saison_id, p_team, l.user_id from private.mvp_leute(w.saison_id, p_team) l on conflict do nothing;
  insert into private.mvp_da (saison_id, team, user_id) values (w.saison_id, p_team, ich.id);
  update private.mvp_stimmen set n = n + (kandidat = p_person and team = p_team)::int where saison_id = w.saison_id;
  update private.mvp_da set user_id = user_id where saison_id = w.saison_id;
  return 'ok';
end $$;

-- Ist die HV eröffnet, ist die Wahl vorbei: Der MVP steht fest, und alles andere wird gelöscht, auch wer gewählt hat.
-- Bei weniger als 3 Stimmen gibt es keinen MVP, sonst könnte man sich ausrechnen, wer wen gewählt hat. Liegen zwei gleichauf, sind es beide, bei drei und mehr niemand.
-- Das passiert von selbst: jede Minute, und wenn jemand die Übersicht öffnet. Gibt es keine HV, ist nach einem halben Jahr Schluss.
create or replace function private.mvp_schluss() returns void
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  for s in select x.id, x.bis from (select id, mvp_zu, private.saison_bis(ab) as bis from private.saisons) x where x.mvp_zu is null and x.bis <= now()
      and (now() >= x.bis + interval '183 days' or exists (select 1 from public.events e where private.ist_hv(e) and not e.cancelled and e.starts_at <= now() and e.starts_at >= x.bis and e.starts_at < x.bis + interval '183 days')) loop
    perform pg_advisory_xact_lock(28, 1);
    perform 1 from private.saisons where id = s.id and mvp_zu is null for update;
    continue when not found; -- war gerade jemand anderes schneller?
    insert into private.ehrungen (saison_id, team, platz, user_id, art)
      select s.id, y.team, 0, y.kandidat, 'wahl' from (
        select x.*, count(*) filter (where x.n = x.best) over (partition by x.team) as vorne from (
          select v.team, v.kandidat, v.n, sum(v.n) over (partition by v.team) as alle, max(v.n) over (partition by v.team) as best from private.mvp_stimmen v where v.saison_id = s.id) x) y
      where y.alle >= 3 and y.n = y.best and y.vorne <= 2 and not exists (select 1 from private.ehrungen e where e.saison_id = s.id and e.team = y.team and e.platz = 0);
    delete from private.mvp_stimmen where saison_id = s.id;
    delete from private.mvp_da where saison_id = s.id;
    update private.saisons set mvp_zu = now() where id = s.id;
  end loop;
end $$;
-- Hat ein Admin eine Saison gelöscht oder verschoben, läuft vielleicht wieder eine, deren Wahl schon als vorbei galt. Dann ist sie wieder offen, ausser es gibt schon einen gewählten MVP.
create or replace function private.mvp_auf() returns void
language sql security definer set search_path = '' as $$
  update private.saisons s set mvp_zu = null where s.mvp_zu is not null and coalesce(private.saison_bis(s.ab) > now(), true) and not exists (select 1 from private.ehrungen e where e.saison_id = s.id and e.art = 'wahl')
$$;

-- MVP und beste Spieler von Hand eintragen, zum Beispiel für Saisons vor der App. Die Liste ersetzt, was bisher von Hand eingetragen war.
-- p_liste: [{"platz": 0, "id": "…"}, {"platz": 1, "name": "…"}]. Wer in der App ist, kommt mit der Kennung, alle anderen mit dem Namen.
create or replace function public.save_awards(p_saison bigint, p_team text, p_liste jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.saisons; x jsonb; gewaehlt boolean;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform private.mvp_schluss();
  perform pg_advisory_xact_lock(28, 1);
  select * into s from private.saisons where id = p_saison and ab <= now();
  if s.id is null then return 'saison_gibts_nicht'; end if;
  if s.id = private.saison_id() then return 'saison_laeuft'; end if;
  if not exists (select 1 from public.teams where key = p_team) then return 'team_weg'; end if;
  if jsonb_typeof(p_liste) is distinct from 'array' then return 'ehrung_falsch'; end if;
  gewaehlt := exists (select 1 from private.ehrungen where saison_id = s.id and team = p_team and platz = 0 and art = 'wahl');
  for x in select value from jsonb_array_elements(p_liste) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'platz', '') !~ '^[0-3]$' then return 'ehrung_falsch'; end if;
    if x ->> 'platz' = '0' then
      if gewaehlt then return 'mvp_gewaehlt'; end if;
      if exists (select 1 from private.wahl() w where w.saison_id = s.id) then return 'mvp_laeuft'; end if;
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

-- ---- Übersicht: alle Saisons, und eine mit Teams, Bilanz, MVP und Stats. Das sehen alle Mitglieder. ----
-- Geplante Saisons sehen nur Admins und Vorstand. «weg»: dieser Admin kann sie löschen.
create or replace function public.seasons() returns json
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return null; end if;
  perform private.mvp_schluss();
  return (select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'ab', s.ab, 'bis', private.saison_bis(s.ab), 'jetzt', s.id = private.saison_id(), 'phase', private.saison_phase(s), 'phasen', s.phasen,
      'pre', s.pre, 'saison', s.saison, 'pause', s.pause, 'weiter', s.weiter, 'playoffs', s.playoffs, 'weg', private.is_admin() and private.saison_weg(s)) order by s.ab desc, s.id desc), '[]')
    from private.saisons s where s.ab <= now() or private.leitung());
end $$;

-- «i» verbindet den MVP und die besten drei mit den Stats, ohne die Kennung der Person zu verraten. Die bekommen nur Admins, zum Ändern.
-- «da»: wie viele im Team schon gewählt haben, für Admins und Vorstand. Zwischenstände gibt es für niemanden.
create or replace function public.season(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  with s as (select x.id, x.name, x.ab from private.saisons x where x.id = p_id and x.ab <= now() and private.my_teams() is not null),
    g as materialized (select x.*, (x.starts_at at time zone 'Europe/Zurich')::date as tag from s, private.saison_spiele(s.id) x where x.wir is not null),
    w as materialized (select row_number() over (order by v.team, lower(p.name), p.number, p.id) as i, v.*, p.name, p.number, p.photo from s, private.saison_werte(s.id) v join public.profiles p on p.id = v.user_id),
    h as (select e.team, e.platz, e.art, e.user_id, coalesce(p.name, e.name) as name, p.number, p.photo, w.i from s join private.ehrungen e on e.saison_id = s.id
      left join public.profiles p on p.id = e.user_id left join w on w.team = e.team and w.user_id = e.user_id where e.user_id is null or p.blocked_at is null),
    l as (select x.bis from s join private.wahl() x on x.saison_id = s.id)
  select json_build_object('id', s.id, 'name', s.name, 'jetzt', s.id = private.saison_id(), 'wahl', (select bis from l),
    'teams', (select coalesce(json_agg(json_build_object('key', t.key,
        'rec', (select array[count(*) filter (where g.wir > g.sie) + coalesce(max(a.s), 0), count(*) filter (where g.wir < g.sie) + coalesce(max(a.n), 0), count(*) filter (where g.wir = g.sie) + coalesce(max(a.u), 0)]
          from (select 1) eins left join private.saison_alt a on a.saison_id = s.id and a.team = t.key left join g on g.team = t.key),
        'games', (select coalesce(json_agg(json_build_object('day', g.tag, 'team', g.team, 'vs', g.gegner, 'us', g.wir, 'them', g.sie) order by g.starts_at desc, g.event_id, g.nr), '[]') from g where g.team = t.key),
        'leute', (select coalesce(json_agg(json_build_object('i', w.i, 'name', w.name, 'number', w.number, 'photo', w.photo, 'td', w.td, 'xp1', w.xp1, 'xp2', w.xp2, 'int', w.ints, 'flag', w.flag, 'sack', w.sack, 'saf', w.saf) order by w.i), '[]') from w where w.team = t.key),
        'mvp', (select coalesce(json_agg(json_build_object('i', h.i, 'name', h.name, 'number', h.number, 'photo', h.photo, 'art', h.art, 'id', case when private.is_admin() then h.user_id end) order by lower(h.name)), '[]') from h where h.team = t.key and h.platz = 0),
        'best', (select coalesce(json_agg(json_build_object('platz', h.platz, 'i', h.i, 'name', h.name, 'number', h.number, 'photo', h.photo, 'id', case when private.is_admin() then h.user_id end) order by h.platz), '[]') from h where h.team = t.key and h.platz > 0),
        'da', case when private.leitung() and exists (select 1 from l) then array[(select count(*) from private.mvp_da d where d.saison_id = s.id and d.team = t.key),
          (select count(*) from public.profiles p where p.blocked_at is null and t.key = any (coalesce(p.teams, array[p.team])))] end) order by t.created_at, t.key), '[]') from public.teams t))
  from s
$$;

-- ---- Die eigene Seite hinter dem Tacho, wie in Schritt 27 ----
-- Neu: «mvp», in welchen Saisons diese Person MVP war. Vorne liegt, wer für das Team in dieser Saison am meisten hat, auch wenn die Person inzwischen woanders spielt.
-- So stimmt es mit der Übersicht der Teams überein, die alle sehen.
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
    st as (select x.* from ich join private.spiel_stats x on x.user_id = ich.id join g on g.id = x.spiel_id where g.jetzt),
    w as (select v.* from ich, j, private.saison_werte(j.id) v where v.team = any (ich.teams)),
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
      'top', (select coalesce(json_object_agg(x.art, x.teams), '{}') from (select b.art, json_agg(b.team order by t.created_at, t.key) as teams
        from b join public.teams t on t.key = b.team where b.user_id = ich.id and b.wert > 0 and b.wert = b.best group by b.art) x),
      'mvp', (select coalesce(json_agg(json_build_object('s', x.name, 'team', h.team) order by x.ab desc, t.created_at, t.key), '[]') from private.ehrungen h join private.saisons x on x.id = h.saison_id join public.teams t on t.key = h.team where h.user_id = ich.id and h.platz = 0),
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

-- Bevor ein mehr als zwei Jahre alter Gameday oder Ref-Einsatz verschwindet: pro Person die Anzahl merken wie bisher, neu auch Bilanz und Stats seiner Saison.
-- Gibt es das Team gerade nicht mehr, weil es ein Admin löscht, bleibt auch keine Bilanz.
create or replace function private.merken() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if tg_table_name = 'events' then
    insert into private.frueher as f (user_id, gamedays) select x.user_id, 1 from public.event_votes x where x.event_id = old.id and private.war_da(old, x.user_id)
      on conflict (user_id) do update set gamedays = f.gamedays + 1;
    select id into v from private.saisons where ab <= old.starts_at order by ab desc, id desc limit 1;
    if v is not null and not old.cancelled then
      insert into private.saison_alt as a (saison_id, team, s, n, u)
        select v, g.team, count(*) filter (where g.wir > g.sie), count(*) filter (where g.wir < g.sie), count(*) filter (where g.wir = g.sie) from private.spiele g join public.teams t on t.key = g.team where g.event_id = old.id and g.wir is not null group by g.team
        on conflict (saison_id, team) do update set s = a.s + excluded.s, n = a.n + excluded.n, u = a.u + excluded.u;
      insert into private.saison_alt_stats as a (saison_id, team, user_id, td, xp1, xp2, ints, flag, sack, saf)
        select v, g.team, x.user_id, sum(x.td), sum(x.xp1), sum(x.xp2), sum(x.ints), sum(x.flag), sum(x.sack), sum(x.saf) from private.spiele g join public.teams t on t.key = g.team join private.spiel_stats x on x.spiel_id = g.id where g.event_id = old.id group by g.team, x.user_id
        on conflict (saison_id, team, user_id) do update set td = a.td + excluded.td, xp1 = a.xp1 + excluded.xp1, xp2 = a.xp2 + excluded.xp2, ints = a.ints + excluded.ints, flag = a.flag + excluded.flag, sack = a.sack + excluded.sack, saf = a.saf + excluded.saf;
    end if;
  else
    insert into private.frueher as f (user_id, refs) select d.user_id, 1 from private.ref_da d where d.einsatz_id = old.id
      on conflict (user_id) do update set refs = f.refs + 1;
  end if;
  return old;
end $$;

-- ---- Events wie in Schritt 27, bei der HV dazu die Wahl des MVP ----
-- «wahl»: für welche Teams diese Person wählen kann und wo sie es schon getan hat. «neu»: Damit die Wahl aufgeht, muss ein Admin zuerst die neue Saison eintragen.
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, private.can_plan(e) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait,
      case when private.can_plan(e) then json_build_object('at', e.push_at, 'text', e.push_text, 'sent', e.push_sent_at) end as push,
      -- Resultate sehen alle, die den Gameday sehen. «res»: diese Person darf sie jetzt eintragen.
      (select json_agg(json_build_object('team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie) order by s.nr) from private.spiele s where s.event_id = e.id) as games,
      coalesce(cardinality(private.spiel_teams(e.id)) > 0, false) as res,
      (select json_build_object('s', s.name, 'bis', w.bis, 'teams', (select coalesce(json_agg(json_build_object('key', x.team, 'done', x.fertig)), '[]') from private.mvp_stand(s.id, auth.uid()) x))
        from private.wahl() w join private.saisons s on s.id = w.saison_id where w.event_id = e.id and (e.teams is null or e.teams && private.my_teams())) as wahl,
      case when private.ist_hv(e) and not e.cancelled and private.is_admin() and e.starts_at > now() and e.starts_at < now() + interval '100 days' and private.saison_ab() < e.starts_at - interval '183 days'
        and not exists (select 1 from private.saisons s where s.ab > now() and s.ab < e.starts_at) then true end as neu
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

-- Die eigenen Angaben, dazu die laufende Saison mit dem Abschnitt von heute
create or replace function private.me_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', case when private.aal2() then 'aal2' else 'aal1' end,
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(),
    'antraege', case when private.is_admin() then (select count(*) from private.antraege) end,
    'saison', (select json_build_object('id', s.id, 'name', s.name, 'ab', s.ab, 'phase', private.saison_phase(s)) from private.saisons s where s.id = private.saison_id()), 'db', private.stand())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- Jede Minute: Ist die HV eröffnet, schliesst die Wahl. Geht dabei etwas schief, kommen die Push-Nachrichten trotzdem.
create or replace function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  begin perform private.mvp_schluss(); exception when others then raise warning 'MVP: %', sqlerrm; end;
  if not private.push_due() then return; end if;
  perform net.http_post(url := 'https://napwcefifbvnoolaubuy.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', (select cron_key from private.push_config where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
end $$;

-- ---- Wer was aufrufen darf ----
revoke all on function private.stand(), private.saison_ab(), private.saison_id(), private.saison_bis(timestamptz), private.saison_phase(private.saisons), private.saison_weg(private.saisons), private.saison_spiele(bigint), private.saison_werte(bigint),
  private.ist_hv(public.events), private.wahl(), private.mvp_stand(bigint, uuid), private.mvp_leute(bigint, text), private.mvp_schluss(), private.mvp_auf(),
  public.save_season(bigint, text, date, date, date, date, date, date), public.remove_season(bigint), public.seasons(), public.season(bigint), public.save_awards(bigint, text, jsonb), public.mvp_ballot(), public.vote_mvp(text, uuid), public.my_season() from public, anon, authenticated;
grant execute on function public.save_season(bigint, text, date, date, date, date, date, date), public.remove_season(bigint), public.seasons(), public.season(bigint), public.save_awards(bigint, text, jsonb), public.mvp_ballot(), public.vote_mvp(text, uuid), public.my_season() to authenticated;

notify pgrst, 'reload schema';

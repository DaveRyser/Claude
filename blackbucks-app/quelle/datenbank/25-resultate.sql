-- Blackbucks, Schritt 25: Resultate und Stats für Gamedays, und die eigene Seite mit Record.
-- Coaches tragen im Archiv ein, wie die Spiele ausgegangen sind, und wenn sie wollen, die Stats pro Person.
-- Resultate und Record sehen alle Mitglieder. Stats sehen nur die Person selbst und die Coaches ihres Teams.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 24 ausführen, dann diesen.'; end if;
  if private.stand() < 24 then raise exception 'Zuerst den Text von Schritt 24 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 25 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 25 $$;

-- ---- Spiele eines Gamedays. Die Kennung kommt vom Handy: Schickt es nach einem Unterbruch dasselbe nochmals, entsteht kein zweites Spiel. ----
-- Ein Spiel gehört immer zu einem Team, auch wenn der Gameday mehreren Teams oder dem ganzen Verein gehört. Ohne Punkte: noch nicht gespielt.
create table if not exists private.spiele (
  id uuid primary key,
  nr bigint generated always as identity,
  event_id bigint not null references public.events (id) on delete cascade,
  team text not null references public.teams (key) on delete cascade,
  gegner text not null check (char_length(gegner) between 1 and 40),
  wir int check (wir between 0 and 199),
  sie int check (sie between 0 and 199),
  edited_by uuid references public.profiles (id) on delete set null,
  edited_at timestamptz not null default now(),
  check ((wir is null) = (sie is null))
);
create index if not exists spiele_event on private.spiele (event_id, team, nr);
create table if not exists private.spiel_stats (
  spiel_id uuid not null references private.spiele (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  td int not null default 0 check (td between 0 and 99),
  xp1 int not null default 0 check (xp1 between 0 and 99),
  xp2 int not null default 0 check (xp2 between 0 and 99),
  ints int not null default 0 check (ints between 0 and 99),
  flag int not null default 0 check (flag between 0 and 99),
  sack int not null default 0 check (sack between 0 and 99),
  saf int not null default 0 check (saf between 0 and 99),
  primary key (spiel_id, user_id)
);
create index if not exists spiel_stats_user on private.spiel_stats (user_id);
-- Gamedays und Ref-Einsätze löscht die Datenbank nach zwei Jahren. Damit «Alle Saisons» trotzdem stimmt, bleibt pro Person die Anzahl.
create table if not exists private.frueher (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  gamedays int not null default 0,
  refs int not null default 0
);
alter table private.spiele enable row level security;
alter table private.spiel_stats enable row level security;
alter table private.frueher enable row level security;
revoke all on private.spiele, private.spiel_stats, private.frueher from public, anon, authenticated;

-- ---- Für welche Teams darf ich bei diesem Gameday eintragen? Coaches für ihre eigenen, Admins für alle. Erst ab der Startzeit, wie im Archiv. ----
create or replace function private.spiel_teams(p_event bigint) returns text[]
language sql stable security definer set search_path = '' as $$
  select array(select t.key from public.teams t where (e.teams is null or t.key = any (e.teams)) and private.own_team(t.key) order by t.created_at, t.key)
  from public.events e where e.id = p_event and e.kind = 'gameday' and not e.cancelled and private.im_archiv(e)
$$;
-- Siege, Niederlagen, Unentschieden und Spiele ohne Resultat. Leer, solange nichts eingetragen ist.
create or replace function private.bilanz(p_event bigint, p_team text) returns int[]
language sql stable security definer set search_path = '' as $$
  select case when count(*) > 0 then array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie), count(*) filter (where wir is null)]::int[] end
  from private.spiele where event_id = p_event and (p_team is null or team = p_team)
$$;
-- War diese Person an diesem Gameday? Es zählt, was ein Coach bestätigt hat. Wer Stats hat, war sicher da.
create or replace function private.war_da(e public.events, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select e.kind = 'gameday' and not e.cancelled and private.im_archiv(e)
    and exists (select 1 from public.event_votes v where v.event_id = e.id and v.user_id = p_user and v.coming)
    and (e.checked_at is not null or exists (select 1 from private.spiele s join private.spiel_stats x on x.spiel_id = s.id where s.event_id = e.id and x.user_id = p_user))
$$;
-- Wer bei einem Spiel dieses Teams Stats haben kann: wer im Team ist, wer an diesem Gameday dabei war, oder wer dort schon Stats hat.
-- Und nur Leute, die man auch im Archiv sieht (archiv_person).
create or replace function private.spiel_person(p_event bigint, p_teams text[], p public.profiles) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.archiv_person(p) and ((p.blocked_at is null and coalesce(p.teams, array[p.team]) && p_teams)
    or exists (select 1 from public.event_votes v where v.event_id = p_event and v.user_id = p.id and v.coming)
    or exists (select 1 from private.spiele s join private.spiel_stats x on x.spiel_id = s.id where s.event_id = p_event and s.team = any (p_teams) and x.user_id = p.id))
$$;

-- ---- Zum Eintragen: die Spiele mit ihren Stats und die Leute, die in Frage kommen ----
create or replace function public.event_games(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('title', e.title, 'checked', e.checked_at is not null, 'teams', d.teams,
    'games', (select coalesce(json_agg(json_build_object('id', s.id, 'team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie,
        'stats', (select coalesce(json_agg(json_build_object('id', p.id, 'td', x.td, 'xp1', x.xp1, 'xp2', x.xp2, 'int', x.ints, 'flag', x.flag, 'sack', x.sack, 'saf', x.saf) order by p.number nulls last, lower(p.name)), '[]')
          from private.spiel_stats x join public.profiles p on p.id = x.user_id where x.spiel_id = s.id and private.archiv_person(p))) order by s.nr), '[]')
      from private.spiele s where s.event_id = e.id and s.team = any (d.teams)),
    'people', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'teams', coalesce(p.teams, array_remove(array[p.team], null)),
        'there', exists (select 1 from public.event_votes v where v.event_id = e.id and v.user_id = p.id and v.coming)) order by lower(p.name), p.number), '[]')
      from public.profiles p where private.spiel_person(e.id, d.teams, p)))
  from public.events e, lateral (select private.spiel_teams(e.id) as teams) d where e.id = p_event and cardinality(d.teams) > 0
$$;

-- ---- Resultate speichern: die Spiele eines Teams an diesem Gameday. p_weg: Spiele, die der Coach gelöscht hat. ----
-- Was inzwischen jemand anderes eingetragen hat, bleibt so stehen.
create or replace function public.save_games(p_event bigint, p_team text, p_games jsonb, p_weg uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare g jsonb; ids uuid[]; weg uuid[] := coalesce(p_weg, '{}');
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  perform 1 from public.events where id = p_event for no key update; -- zwei Coaches gleichzeitig: einer nach dem anderen
  if not coalesce(p_team = any (private.spiel_teams(p_event)), false) then return 'event_weg'; end if;
  if jsonb_typeof(p_games) is distinct from 'array' then return 'spiel_weg'; end if;
  if jsonb_array_length(p_games) > 12 then return 'spiele_viele'; end if;
  -- zuerst alles prüfen, erst dann speichern
  for g in select x.value from jsonb_array_elements(p_games) x loop
    if jsonb_typeof(g) <> 'object' or coalesce(g ->> 'id', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return 'spiel_weg'; end if;
    if char_length(btrim(regexp_replace(coalesce(g ->> 'vs', ''), '\s+', ' ', 'g'))) not between 1 and 40 then return 'gegner'; end if;
    continue when (g ->> 'us') is null and (g ->> 'them') is null;
    if coalesce(g ->> 'us', '') !~ '^[0-9]{1,3}$' or coalesce(g ->> 'them', '') !~ '^[0-9]{1,3}$' then return 'punkte'; end if;
    if (g ->> 'us')::int > 199 or (g ->> 'them')::int > 199 then return 'punkte'; end if;
  end loop;
  ids := array(select (x.value ->> 'id')::uuid from jsonb_array_elements(p_games) x);
  if cardinality(ids) <> (select count(distinct i) from unnest(ids) i)
    or exists (select 1 from private.spiele s where s.id = any (ids) and (s.event_id <> p_event or s.team <> p_team)) then return 'spiel_weg'; end if;
  if (select count(*) from (select s.id from private.spiele s where s.event_id = p_event and s.team = p_team and s.id <> all (weg) union select unnest(ids)) x) > 12 then return 'spiele_viele'; end if;
  delete from private.spiele where event_id = p_event and team = p_team and id = any (weg) and id <> all (ids);
  for g in select x.value from jsonb_array_elements(p_games) with ordinality x (value, n) order by x.n loop
    insert into private.spiele as s (id, event_id, team, gegner, wir, sie, edited_by)
      values ((g ->> 'id')::uuid, p_event, p_team, btrim(regexp_replace(g ->> 'vs', '\s+', ' ', 'g')), (g ->> 'us')::int, (g ->> 'them')::int, auth.uid())
    on conflict (id) do update set gegner = excluded.gegner, wir = excluded.wir, sie = excluded.sie, edited_by = excluded.edited_by, edited_at = now()
      where s.gegner <> excluded.gegner or s.wir is distinct from excluded.wir or s.sie is distinct from excluded.sie;
  end loop;
  return 'ok';
end $$;

-- ---- Stats eines Spiels speichern, sie ersetzen die bisherigen. Wer Stats hat, gilt an diesem Gameday als dabei. ----
-- p_wir und p_sie: das Resultat aus dem Spielbericht, falls der Coach es übernimmt. Den Text selbst speichert die Datenbank nicht.
create or replace function public.save_game_stats(p_game uuid, p_stats jsonb, p_wir int, p_sie int) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.spiele; wer uuid[];
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into s from private.spiele where id = p_game for no key update;
  if s.id is null or not coalesce(s.team = any (private.spiel_teams(s.event_id)), false) then return 'spiel_weg'; end if;
  if jsonb_typeof(p_stats) is distinct from 'array' then return 'stats_falsch'; end if;
  if jsonb_array_length(p_stats) > 60 or (p_wir is null) <> (p_sie is null) or p_wir not between 0 and 199 or p_sie not between 0 and 199 then return 'stats_falsch'; end if;
  if exists (select 1 from jsonb_array_elements(p_stats) x where jsonb_typeof(x.value) <> 'object' or coalesce(x.value ->> 'id', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or exists (select 1 from unnest(array['td', 'xp1', 'xp2', 'int', 'flag', 'sack', 'saf']) k where coalesce(x.value ->> k, '0') !~ '^[0-9]{1,2}$')) then return 'stats_falsch'; end if;
  wer := array(select distinct (x.value ->> 'id')::uuid from jsonb_array_elements(p_stats) x);
  if cardinality(wer) <> jsonb_array_length(p_stats) then return 'stats_falsch'; end if;
  if (select count(*) from public.profiles p where p.id = any (wer) and private.spiel_person(s.event_id, array[s.team], p)) <> cardinality(wer) then return 'stats_person'; end if;
  -- Wen dieser Coach nicht sieht, weil die Person das Team gewechselt hat, der behält seine Stats
  delete from private.spiel_stats a where a.spiel_id = s.id and exists (select 1 from public.profiles p where p.id = a.user_id and private.archiv_person(p));
  insert into private.spiel_stats (spiel_id, user_id, td, xp1, xp2, ints, flag, sack, saf)
    select s.id, z.id, z.td, z.xp1, z.xp2, z.i, z.flag, z.sack, z.saf
    from (select (v ->> 'id')::uuid as id, coalesce((v ->> 'td')::int, 0) as td, coalesce((v ->> 'xp1')::int, 0) as xp1, coalesce((v ->> 'xp2')::int, 0) as xp2, coalesce((v ->> 'int')::int, 0) as i,
        coalesce((v ->> 'flag')::int, 0) as flag, coalesce((v ->> 'sack')::int, 0) as sack, coalesce((v ->> 'saf')::int, 0) as saf from jsonb_array_elements(p_stats) x (v)) z
    where z.td + z.xp1 + z.xp2 + z.i + z.flag + z.sack + z.saf > 0;
  insert into public.event_votes (event_id, user_id, coming) select s.event_id, a.user_id, true from private.spiel_stats a where a.spiel_id = s.id and a.user_id = any (wer)
    on conflict (event_id, user_id) do update set coming = true, updated_at = now() where not public.event_votes.coming;
  if p_wir is not null then update private.spiele set wir = p_wir, sie = p_sie, edited_by = auth.uid(), edited_at = now() where id = s.id and (wir, sie) is distinct from (p_wir, p_sie); end if;
  return 'ok';
end $$;

-- ---- Die eigene Seite: Record, Gamedays, Ref-Einsätze und Stats dieser Saison (Kalenderjahr), dazu Record und letzte Spiele aller Teams ----
create or replace function public.my_season() returns json
language sql stable security definer set search_path = '' as $$
  with ich as (select id, coalesce(teams, array_remove(array[team], null)) as teams from public.profiles where id = auth.uid() and blocked_at is null),
    j as (select extract(year from private.today())::int as jahr),
    e as (select v.id, v.teams, v.starts_at, extract(year from v.starts_at at time zone 'Europe/Zurich')::int as jahr, (v.starts_at at time zone 'Europe/Zurich')::date as tag, private.war_da(v, ich.id) as da
      from ich, public.events v where v.kind = 'gameday' and not v.cancelled and private.im_archiv(v)),
    g as (select s.id, s.nr, s.team, s.gegner, s.wir, s.sie, e.id as event_id, e.teams, e.starts_at, e.jahr, e.tag, e.da from private.spiele s join e on e.id = s.event_id),
    -- meine Spiele: bei einem Gameday mit mehreren Teams nur die meines Teams, oder wo ich Stats habe
    m as (select g.* from g, ich where g.wir is not null and g.da
      and (g.teams = array[g.team] or g.team = any (ich.teams) or exists (select 1 from private.spiel_stats x where x.spiel_id = g.id and x.user_id = ich.id))),
    r as (select extract(year from f.day)::int as jahr from ich join private.ref_da a on a.user_id = ich.id join private.ref_einsaetze f on f.id = a.einsatz_id
      where f.checked_at is not null and private.ref_vorbei(f.id)),
    st as (select x.* from ich join private.spiel_stats x on x.user_id = ich.id join g on g.id = x.spiel_id join j on j.jahr = g.jahr)
  select json_build_object('year', j.jahr,
    'me', json_build_object(
      'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from m where m.jahr = j.jahr),
      'days', (select count(*) from e where e.da and e.jahr = j.jahr),
      'days_all', (select count(*) from e where e.da) + coalesce((select f.gamedays from private.frueher f where f.user_id = ich.id), 0),
      'refs', (select count(*) from r where r.jahr = j.jahr),
      'refs_all', (select count(*) from r) + coalesce((select f.refs from private.frueher f where f.user_id = ich.id), 0),
      'stats', (select json_build_object('td', coalesce(sum(td), 0), 'xp1', coalesce(sum(xp1), 0), 'xp2', coalesce(sum(xp2), 0), 'int', coalesce(sum(ints), 0),
        'flag', coalesce(sum(flag), 0), 'sack', coalesce(sum(sack), 0), 'saf', coalesce(sum(saf), 0)) from st),
      'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie) order by x.starts_at desc, x.event_id, x.nr), '[]')
        from (select * from m order by m.starts_at desc, m.event_id, m.nr limit 60) x)),
    'teams', (select coalesce(json_agg(json_build_object('key', t.key,
        'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from g where g.team = t.key and g.jahr = j.jahr),
        'form', (select coalesce(string_agg(case when x.wir > x.sie then 'S' when x.wir < x.sie then 'N' else 'U' end, '' order by x.starts_at, x.event_id, x.nr), '')
          from (select * from g where g.team = t.key and g.jahr = j.jahr and g.wir is not null order by g.starts_at desc, g.event_id desc, g.nr desc limit 5) x)) order by t.created_at, t.key), '[]') from public.teams t),
    'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie) order by x.starts_at desc, x.event_id, x.nr), '[]')
      from (select * from g where g.wir is not null order by g.starts_at desc, g.event_id, g.nr limit 60) x))
  from ich, j
$$;

-- ---- Bevor ein mehr als zwei Jahre alter Gameday oder Ref-Einsatz verschwindet: pro Person die Anzahl merken. Ohne Datum und Ort. ----
create or replace function private.merken() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'events' then
    insert into private.frueher as f (user_id, gamedays) select v.user_id, 1 from public.event_votes v where v.event_id = old.id and private.war_da(old, v.user_id)
      on conflict (user_id) do update set gamedays = f.gamedays + 1;
  else
    insert into private.frueher as f (user_id, refs) select d.user_id, 1 from private.ref_da d where d.einsatz_id = old.id
      on conflict (user_id) do update set refs = f.refs + 1;
  end if;
  return old;
end $$;
drop trigger if exists merken on public.events;
drop trigger if exists merken on private.ref_einsaetze;
create trigger merken before delete on public.events for each row when (old.kind = 'gameday' and old.starts_at < now() - interval '2 years') execute function private.merken();
create trigger merken before delete on private.ref_einsaetze for each row when (old.checked_at is not null and old.day < (now() - interval '2 years')::date) execute function private.merken();

-- ---- Archiv wie in Schritt 21, dazu «res»: Siege, Niederlagen, Unentschieden und Spiele ohne Resultat ----
create or replace function public.archive_team(p_team text, how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      t.checked_at is not null as checked, (select count(*) from public.votes v join public.profiles p on p.id = v.user_id where v.training_id = t.id and v.coming and private.archiv_person(p)) as yes,
      null::text as kind, true as rm, null::int[] as res
    from public.trainings t where t.ends_at <= now() and p_team = any (t.teams)
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled, e.checked_at is not null,
      (select count(*) from public.event_votes v join public.profiles p on p.id = v.user_id where v.event_id = e.id and v.coming and private.archiv_person(p)), e.kind,
      private.can_teams(e.teams), private.bilanz(e.id, p_team)
    from public.events e where e.kind = 'gameday' and (e.teams is null or p_team = any (e.teams)) and private.im_archiv(e)
    union all
    select 'r', r.id, r.team, array[r.team], case when r.title <> '' then 'Ref-Einsatz: ' || r.title else 'Ref-Einsatz' end, r.place,
      ((r.day + coalesce((select min(x.at) from private.ref_spiele x where x.einsatz_id = r.id), time '00:00')) at time zone 'Europe/Zurich'), null::date, false,
      r.checked_at is not null,
      case when r.checked_at is not null then (select count(*) from private.ref_da d where d.einsatz_id = r.id)
        else (select count(distinct s.user_id) from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.answer is distinct from false) end,
      null::text, true, null::int[]
    from private.ref_einsaetze r where r.team = p_team and private.ref_vorbei(r.id))
  select case when private.own_team(p_team) then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 3), 1), 400)) x)) end
$$;

create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled, t.checked_at is not null as checked,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes, null::text as kind, null::int[] as res from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled, case when e.kind = 'gameday' then e.checked_at is not null end,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming), e.kind, case when e.kind = 'gameday' then private.bilanz(e.id, null) end from public.events e where e.kind <> 'ref' and private.im_archiv(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;

-- ---- Events wie in Schritt 14, dazu die Spiele ----
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, private.can_teams(e.teams) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait,
      case when private.can_teams(e.teams) then json_build_object('at', e.push_at, 'text', e.push_text, 'sent', e.push_sent_at) end as push,
      -- Resultate sehen alle, die den Gameday sehen. «res»: diese Person darf sie jetzt eintragen.
      (select json_agg(json_build_object('team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie) order by s.nr) from private.spiele s where s.event_id = e.id) as games,
      coalesce(cardinality(private.spiel_teams(e.id)) > 0, false) as res
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

-- ---- Wer was aufrufen darf ----
revoke all on function private.stand(), private.spiel_teams(bigint), private.bilanz(bigint, text), private.war_da(public.events, uuid), private.spiel_person(bigint, text[], public.profiles), private.merken(),
  public.event_games(bigint), public.save_games(bigint, text, jsonb, uuid[]), public.save_game_stats(uuid, jsonb, int, int), public.my_season() from public, anon, authenticated;
grant execute on function public.event_games(bigint), public.save_games(bigint, text, jsonb, uuid[]), public.save_game_stats(uuid, jsonb, int, int), public.my_season() to authenticated;

notify pgrst, 'reload schema';

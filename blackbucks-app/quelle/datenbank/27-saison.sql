-- Blackbucks, Schritt 27: neue Saison beginnen, die Rolle Vorstand, höchstens zwei Admins und zwei Globaladmins,
-- Ref-Einsätze zählen bei jedem eigenen Team, und auf der eigenen Seite steht, wer im Team vorne liegt.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 26 ausführen, dann diesen.'; end if;
  if private.stand() < 26 then raise exception 'Zuerst den Text von Schritt 26 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 27 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 27 $$;

-- ---- Saison ----
-- Bisher war eine Saison ein Kalenderjahr. Jetzt beginnt eine neue, wenn ein Admin sie beginnt, und alles zählt ab diesem Moment.
-- Gelöscht wird dabei nichts: Nimmt der Admin sie in den ersten 7 Tagen zurück, ist alles wieder wie vorher.
create table if not exists private.saisons (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 20),
  ab timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.saisons enable row level security;
revoke all on private.saisons from public, anon, authenticated;
-- Die erste ist das laufende Jahr. Damit bleibt alles, wie es war.
insert into private.saisons (name, ab)
  select extract(year from private.today())::int::text, make_timestamptz(extract(year from private.today())::int, 1, 1, 0, 0, 0, 'Europe/Zurich')
  where not exists (select 1 from private.saisons);

create or replace function private.saison_ab() returns timestamptz
language sql stable security definer set search_path = '' as $$ select ab from private.saisons order by ab desc, id desc limit 1 $$;
-- In welche Saison fällt dieser Zeitpunkt? Vor der ersten gilt das Kalenderjahr.
create or replace function private.saison_von(t timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select name from private.saisons where ab <= t order by ab desc, id desc limit 1), extract(year from t at time zone 'Europe/Zurich')::int::text) $$;
-- Beginn eines Ref-Einsatzes: der Tag und das erste Spiel
create or replace function private.ref_zeit(p_id bigint) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (r.day + coalesce((select min(x.at) from private.ref_spiele x where x.einsatz_id = r.id), time '00:00')) at time zone 'Europe/Zurich' from private.ref_einsaetze r where r.id = p_id $$;

create or replace function public.start_season(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := private.tidy(p_name); s private.saisons;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 20 then return 'saison_name'; end if;
  perform pg_advisory_xact_lock(27, 2); -- zwei Admins gleichzeitig: einer nach dem anderen
  if exists (select 1 from private.saisons where lower(name) = lower(n)) then return 'saison_gibt_es'; end if;
  -- Solange sich die laufende zurücknehmen lässt, beginnt keine weitere: Wer sich vertan hat, nimmt sie zuerst zurück.
  select * into s from private.saisons order by ab desc, id desc limit 1;
  if (select count(*) from private.saisons) > 1 and s.created_at > now() - interval '7 days' then return 'saison_eben'; end if;
  insert into private.saisons (name, ab) values (n, now());
  return 'ok';
end $$;

-- p_name: welche Saison zurück soll. Tippen zwei Admins gleichzeitig, geht so nie eine zu viel weg.
create or replace function public.undo_season(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.saisons;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 2);
  select * into s from private.saisons order by ab desc, id desc limit 1;
  if s.name is distinct from p_name then return 'saison_andere'; end if;
  if (select count(*) from private.saisons) < 2 or s.created_at <= now() - interval '7 days' then return 'saison_fest'; end if;
  delete from private.saisons where id = s.id;
  return 'ok';
end $$;

-- Der Tacho auf der Startseite: alle Trainings dieser Saison
create or replace function private.my_stats() returns json
language sql stable security definer set search_path = '' as $$
  with p as (select id, created_at, coalesce(teams, array[team]) as teams from public.profiles where id = auth.uid()),
    x as (select t.id, t.starts_at, coalesce(v.coming, false) as da from p join public.trainings t on t.teams && p.teams and t.ends_at <= now() and t.decision is distinct from 'abgesagt' and t.starts_at >= private.saison_ab()
      left join public.votes v on v.training_id = t.id and v.user_id = p.id)
  select json_build_object('total', count(*), 'mine', count(*) filter (where da)) from x, p
  where x.starts_at >= least(p.created_at, (select min(starts_at) from x where da))
$$;

-- Die Präsenz für Coaches: nie weiter zurück als bis zum Beginn der Saison. Ref-Einsätze zählen bei der Person, egal für welches Team sie gepfiffen hat.
create or replace function public.team_stats(p_team text, p_since date) returns json
language sql stable security definer set search_path = '' as $$
  with ok as (select private.own_team(p_team) and p_since is not null as ok, greatest(p_since::timestamp at time zone 'Europe/Zurich', private.saison_ab(), now() - interval '2 years') as ab),
    t as (select id, starts_at, checked_at is not null as checked from public.trainings, ok
      where ok.ok and p_team = any (teams) and ends_at <= now() and decision is distinct from 'abgesagt' and starts_at >= ok.ab),
    g as (select e.id, e.starts_at, e.checked_at is not null as checked from public.events e, ok
      where ok.ok and e.kind = 'gameday' and not e.cancelled and (e.teams is null or p_team = any (e.teams)) and private.im_archiv(e) and e.starts_at >= ok.ab),
    rf as (select e.id, e.team, e.checked_at is not null as checked from private.ref_einsaetze e, ok where ok.ok and private.ref_vorbei(e.id) and private.ref_zeit(e.id) >= ok.ab),
    p as (select id, name, number, photo, created_at from public.profiles, ok where ok.ok and blocked_at is null and p_team = any (coalesce(teams, array[team]))),
    x as (select p.id, t.starts_at, coalesce(v.coming, false) as da from p join t on t.checked left join public.votes v on v.training_id = t.id and v.user_id = p.id),
    y as (select p.id, g.starts_at, coalesce(v.coming, false) as da from p join g on g.checked left join public.event_votes v on v.event_id = g.id and v.user_id = p.id),
    s as (select p.id, p.name, p.number, p.photo,
        count(x.starts_at) filter (where x.starts_at >= least(p.created_at, (select min(z.starts_at) from x z where z.id = p.id and z.da))) as total,
        count(x.starts_at) filter (where x.da) as there,
        (select count(*) from y where y.id = p.id and y.starts_at >= least(p.created_at, (select min(z.starts_at) from y z where z.id = p.id and z.da))) as games_total,
        (select count(*) from y where y.id = p.id and y.da) as games,
        (select count(*) from private.ref_da d join rf on rf.id = d.einsatz_id where rf.checked and d.user_id = p.id) as refs
      from p left join x on x.id = p.id group by p.id, p.name, p.number, p.photo, p.created_at)
  select case when (select ok from ok) then json_build_object(
    'checked', (select count(*) from t where checked), 'open', (select count(*) from t where not checked),
    'game_checked', (select count(*) from g where checked), 'game_open', (select count(*) from g where not checked),
    'ref_open', (select count(*) from rf where not checked and team = p_team),
    'people', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'number', number, 'photo', photo, 'there', there, 'total', total,
        'games', games, 'games_total', games_total, 'refs', refs)
      order by case when total > 0 then there::numeric / total end desc nulls last, there desc, lower(name)), '[]') from s)) end
$$;

-- Die eigene Seite hinter dem Tacho. «top»: in welchen Teams jemand bei einer Art von Stats den höchsten Wert hat.
-- Verglichen wird pro Team: nur die Spiele dieses Teams in dieser Saison, und nur Leute, die jetzt im Team sind. Bei Gleichstand liegen beide vorne.
-- Wie viel andere haben, verrät die Funktion nicht.
create or replace function public.my_season() returns json
language sql stable security definer set search_path = '' as $$
  with ich as (select id, coalesce(teams, array_remove(array[team], null)) as teams from public.profiles where id = auth.uid() and blocked_at is null),
    j as (select name as saison, ab from private.saisons order by ab desc, id desc limit 1),
    e as (select v.id, v.teams, v.starts_at, v.starts_at >= j.ab as jetzt, (v.starts_at at time zone 'Europe/Zurich')::date as tag, private.war_da(v, ich.id) as da
      from ich, j, public.events v where v.kind = 'gameday' and not v.cancelled and private.im_archiv(v)),
    g as (select s.id, s.nr, s.team, s.gegner, s.wir, s.sie, e.id as event_id, e.teams, e.starts_at, e.jetzt, e.tag, e.da from private.spiele s join e on e.id = s.event_id),
    -- meine Spiele: bei einem Gameday mit mehreren Teams nur die meines Teams, oder wo ich Stats habe
    m as (select g.* from g, ich where g.wir is not null and g.da
      and (g.teams = array[g.team] or g.team = any (ich.teams) or exists (select 1 from private.spiel_stats x where x.spiel_id = g.id and x.user_id = ich.id))),
    r as (select private.ref_zeit(f.id) >= j.ab as jetzt from ich, j, private.ref_da a join private.ref_einsaetze f on f.id = a.einsatz_id
      where a.user_id = ich.id and f.checked_at is not null and private.ref_vorbei(f.id)),
    st as (select x.* from ich join private.spiel_stats x on x.user_id = ich.id join g on g.id = x.spiel_id where g.jetzt),
    w as (select g.team, x.user_id, sum(x.td) as td, sum(x.xp1) as xp1, sum(x.xp2) as xp2, sum(x.ints) as ints, sum(x.flag) as flag, sum(x.sack) as sack, sum(x.saf) as saf
      from ich, g join private.spiel_stats x on x.spiel_id = g.id join public.profiles p on p.id = x.user_id
      where g.jetzt and g.team = any (ich.teams) and p.blocked_at is null and g.team = any (coalesce(p.teams, array[p.team])) group by g.team, x.user_id),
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

-- ---- Vorstand ----
-- Schreibt Mitteilungen, plant Events für alle Teams und den Verein und bearbeitet die Inhalte. Mitglieder, Teams, Archiv und Resultate gehen ihn nichts an.
create or replace function private.is_vorstand() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null and 'vorstand' = any (roles)) $$;
-- Admins und Vorstand zusammen
create or replace function private.leitung() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_admin() or private.is_vorstand() $$;
-- Ein Event ändern, absagen, löschen: Admins und die Coaches seiner Teams wie bisher, der Vorstand, solange es nicht im Archiv ist
create or replace function private.can_plan(e public.events) returns boolean
language sql stable security definer set search_path = '' as $$ select private.can_teams(e.teams) or (private.is_vorstand() and not private.im_archiv(e)) $$;
create or replace function private.sees_teams(p_teams text[]) returns boolean
language sql stable security definer set search_path = '' as $$ select private.my_teams() is not null and (p_teams is null or p_teams && private.my_teams() or private.leitung()) $$;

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
      coalesce(cardinality(private.spiel_teams(e.id)) > 0, false) as res
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

create or replace function public.save_event_for(p_id bigint, p_kind text, p_teams text[], p_title text, p_place text, p_day date, p_time time, p_last date, p_until date, p_about text, p_photo text) returns json
language plpgsql security definer set search_path = '' as $$
declare e public.events; ti text := private.tidy(p_title); pl text := private.tidy(p_place); ab text := trim(coalesce(p_about, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich';
  la date := nullif(p_last, p_day); today date := (now() at time zone 'Europe/Zurich')::date; moved boolean; f uuid; r text;
  nt text[] := case when cardinality(p_teams) > 0 then array(select key from public.teams where key = any (p_teams) order by created_at) end;
begin
  if private.coach_teams() is null and not private.is_vorstand() then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null then
    select * into e from public.events where id = p_id and kind <> 'ref';
    if e.id is null or not private.can_plan(e) then return json_build_object('r', 'event_weg'); end if;
  end if;
  if not (private.can_teams(nt) or private.is_vorstand()) then return json_build_object('r', 'event_recht'); end if;
  if cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return json_build_object('r', 'team_weg'); end if;
  r := case
    when p_kind is null or p_kind not in ('gameday', 'weekend', 'hv', 'event') or p_day is null or p_time is null then 'fehlt_event'
    when char_length(ti) not between 2 and 60 then 'titel'
    when char_length(pl) not between 2 and 80 then 'ort'
    when s <= now() and s is distinct from e.starts_at then 'vergangen'
    when p_day > today + 800 then 'zu_weit_event'
    when la < p_day or la > p_day + 30 then 'letzter_tag'
    when p_until > p_day then 'schluss_spaet'
    when p_until < today and p_until is distinct from e.signup_until then 'schluss_vorbei'
    when char_length(ab) > 1500 then 'text_lang'
    when p_photo <> '' and not private.is_photo(p_photo) then 'foto' end;
  if r is not null then return json_build_object('r', r); end if;
  if p_id is null then
    insert into public.events (kind, teams, team, title, place, starts_at, last_day, signup_until, about, created_by) values (p_kind, nt, nt[1], ti, pl, s, la, p_until, ab, auth.uid()) returning * into e;
  else
    moved := (e.starts_at at time zone 'Europe/Zurich')::date <> p_day;
    update public.events set kind = p_kind, teams = nt, team = nt[1], title = ti, place = pl, starts_at = s, last_day = la, signup_until = p_until, about = ab, cancelled = cancelled and not moved where id = p_id;
    if moved then delete from public.event_votes where event_id = p_id;
    elsif e.teams is distinct from nt then delete from public.event_votes v using public.profiles p where v.event_id = p_id and p.id = v.user_id and not private.invited(nt, p);
    end if;
  end if;
  if p_photo is not null then
    if p_photo <> '' then insert into private.photos (event_id, data) values (e.id, p_photo) returning id into f; end if;
    update public.events set photo = f where id = e.id;
    delete from private.photos where event_id = e.id and id is distinct from f;
  end if;
  return json_build_object('r', 'ok', 'id', e.id);
end $$;

create or replace function public.save_event_push(p_id bigint, p_on boolean, p_at timestamptz, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; t text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
begin
  if private.coach_teams() is null and not private.is_vorstand() then return 'kein_coach'; end if;
  select * into e from public.events where id = p_id and kind <> 'ref' for update;
  if e.id is null or not private.can_plan(e) then return 'event_weg'; end if;
  if e.push_sent_at is not null then return 'push_schon'; end if;
  if not coalesce(p_on, false) then
    update public.events set push_at = null, push_text = null where id = e.id;
    return 'ok';
  end if;
  if char_length(t) not between 2 and 160 then return 'push_text'; end if;
  if p_at is null or p_at < now() + interval '1 minute' then return 'push_zeit'; end if;
  if p_at > coalesce((e.last_day + 1) at time zone 'Europe/Zurich', e.starts_at + interval '1 day') or p_at > now() + interval '400 days' then return 'push_spaet'; end if;
  update public.events set push_at = date_trunc('minute', p_at), push_text = t where id = e.id;
  return 'ok';
end $$;

create or replace function public.cancel_event(p_id bigint, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id and kind <> 'ref';
  if e.id is null or not private.can_plan(e) then return 'event_weg'; end if;
  update public.events set cancelled = coalesce(p_on, false) where id = p_id;
  return 'ok';
end $$;

create or replace function public.remove_event(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id;
  if e.id is null or not private.can_plan(e) then return 'event_weg'; end if;
  delete from public.events where id = p_id;
  return 'ok';
end $$;

create or replace function public.save_course(p_id bigint, p_title text, p_place text, p_day date, p_time time, p_link text) returns text
language plpgsql security definer set search_path = '' as $$
declare ti text := private.tidy(p_title); pl text := private.tidy(p_place); li text := trim(coalesce(p_link, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich'; old timestamptz;
begin
  if not private.leitung() then return 'kein_admin'; end if;
  if p_id is not null then
    select starts_at into old from public.events where id = p_id and kind = 'ref';
    if not found then return 'event_weg'; end if;
  end if;
  if s is null then return 'fehlt_event'; end if;
  if char_length(ti) not between 2 and 60 then return 'titel'; end if;
  if char_length(pl) not between 2 and 80 then return 'ort'; end if;
  if s <= now() and s is distinct from old then return 'vergangen'; end if;
  if li !~ '^https?://[^\s<>"]+\.[^\s<>"]+$' or char_length(li) > 500 then return 'link'; end if;
  if p_id is null then insert into public.events (kind, title, place, starts_at, link, created_by) values ('ref', ti, pl, s, li, auth.uid());
  else update public.events set title = ti, place = pl, starts_at = s, link = li where id = p_id; end if;
  return 'ok';
end $$;

create or replace function public.save_page(p_key text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.leitung() then return 'kein_admin'; end if;
  if p_key is null or p_key not in ('ref', 'js', 'info', 'verband', 'neu') or jsonb_typeof(p_data) is distinct from 'object' then return 'fehlt_event'; end if;
  if char_length(p_data::text) > 40000 then return 'text_lang'; end if;
  insert into public.pages (key, data) values (p_key, p_data) on conflict (key) do update set data = excluded.data, updated_at = now();
  perform private.drop_page_photos();
  return 'ok';
end $$;

create or replace function public.add_page_photo(p_key text, p_data text) returns json
language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if not private.leitung() then return json_build_object('r', 'kein_admin'); end if;
  if p_key is null or p_key not in ('ref', 'info', 'verband', 'neu') then return json_build_object('r', 'fehlt_event'); end if;
  if p_data is null or char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' then return json_build_object('r', 'foto'); end if;
  insert into public.pages (key, data) values (p_key, '{}') on conflict (key) do nothing;
  insert into private.photos (page, data) values (p_key, p_data) returning id into f;
  return json_build_object('r', 'ok', 'id', f);
end $$;

create or replace function public.notices_admin() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.leitung() then json_build_object(
    'people', (select count(*) from public.profiles where blocked_at is null),
    'items', coalesce((select json_agg(x order by x.at desc, x.id desc) from (select n.id, n.title, n.text, n.until, n.created_at as at, coalesce(n.until >= private.today(), true) as live,
      (select name from public.profiles where id = n.created_by) as by, (select count(*) from private.notice_seen s join public.profiles p on p.id = s.user_id where s.notice = n.id and p.blocked_at is null) as seen
      from private.notices n order by n.created_at desc, n.id desc limit 20) x), '[]')) end
$$;

create or replace function public.save_notice(p_title text, p_text text, p_until date) returns json
language plpgsql security definer set search_path = '' as $$
declare ti text := private.tidy(p_title); tx text := trim(coalesce(p_text, '')); k bigint;
begin
  if not private.leitung() then return json_build_object('r', 'kein_admin'); end if;
  if char_length(ti) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if char_length(tx) > 800 then return json_build_object('r', 'text_lang'); end if;
  if p_until < private.today() then return json_build_object('r', 'bis_vorbei'); end if;
  if p_until > private.today() + 366 then return json_build_object('r', 'zu_weit'); end if;
  if (select count(*) from private.notices where coalesce(until >= private.today(), true)) >= 10 then return json_build_object('r', 'zu_viele'); end if;
  delete from private.notices where created_at < now() - interval '1 year' and coalesce(until < private.today(), true);
  insert into private.notices (title, text, until, created_by) values (ti, tx, p_until, auth.uid()) returning id into k;
  return json_build_object('r', 'ok', 'id', k);
end $$;

create or replace function public.remove_notice(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.leitung() then return 'kein_admin'; end if;
  delete from private.notices where id = p_id;
  return case when found then 'ok' else 'mitteilung_weg' end;
end $$;

-- Zahlen zum Verein für den Reiter Vorstand: nur Anzahlen, keine Namen. Trainings und Gamedays dieser Saison, dazu was noch geplant ist.
create or replace function public.club_numbers() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.leitung() then json_build_object(
    'people', (select count(*) from public.profiles where blocked_at is null),
    'coaches', (select count(*) from public.profiles where blocked_at is null and (role = 'coach' or 'coach' = any (roles))),
    'trainings', (select count(*) from public.trainings where ends_at <= now() and decision is distinct from 'abgesagt' and starts_at >= private.saison_ab()),
    'trainings_next', (select count(*) from public.trainings where ends_at > now() and decision is distinct from 'abgesagt'),
    'gamedays', (select count(*) from public.events e where e.kind = 'gameday' and not e.cancelled and private.im_archiv(e) and e.starts_at >= private.saison_ab()),
    'gamedays_next', (select count(*) from public.events e where e.kind = 'gameday' and not e.cancelled and not private.im_archiv(e)),
    'teams', (select coalesce(json_agg(json_build_object('key', t.key, 'n', (select count(*) from public.profiles p where p.blocked_at is null and t.key = any (coalesce(p.teams, array[p.team])))) order by t.created_at, t.key), '[]') from public.teams t)) end
$$;

-- ---- Höchstens zwei Admins und zwei Globaladmins ----
-- Gesperrte zählen nicht. Sind es heute schon mehr, nimmt niemand jemandem etwas weg, es kommt nur niemand mehr dazu.
create or replace function private.plaetze(p_role text) returns int
language sql stable security definer set search_path = '' as $$ select count(*)::int from public.profiles where role = p_role and blocked_at is null $$;

create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 1); -- zwei Admins gleichzeitig: einer nach dem anderen, sonst wären es am Ende drei
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin', 'ordner_verwaltung'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (r) then return 'selbst'; end if;
  if 'admin' = any (r) and t.role not in ('admin', 'globaladmin') and private.plaetze('admin') >= 2 then return 'admins_voll'; end if;
  update public.profiles set
    teams = array(select key from public.teams where key = any (p_teams) order by created_at),
    team = case when t.team = any (p_teams) then t.team else (select key from public.teams where key = any (p_teams) order by created_at limit 1) end,
    roles = array(select distinct unnest(r) order by 1), in_contacts = coalesce(p_contacts, false),
    new_until = case when 'nicht_neu' = any (p_roles) then null when 'neu' = any (p_roles) and t.new_until >= private.today() then t.new_until when 'neu' = any (p_roles) then private.today() + 60 else t.new_until end,
    role = case when t.role = 'globaladmin' then 'globaladmin' when 'admin' = any (r) then 'admin' when 'coach' = any (r) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and not (x.teams && p_teams);
  delete from public.event_votes v using public.events x where v.user_id = person and x.id = v.event_id and x.starts_at > now() and x.teams is not null and not (x.teams && p_teams);
  return 'ok';
end $$;

create or replace function public.block_person(p_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 1);
  select * into t from public.profiles where id = p_id;
  if t.id is null then return 'person_weg'; end if;
  if t.id = auth.uid() then return 'selbst'; end if;
  if t.role = 'globaladmin' then return 'globaladmin'; end if;
  if coalesce(p_on, false) then
    update public.profiles set blocked_at = coalesce(blocked_at, now()) where id = t.id;
    delete from public.votes v using public.trainings x where v.user_id = t.id and x.id = v.training_id and x.starts_at > now();
    delete from public.event_votes v using public.events x where v.user_id = t.id and x.id = v.event_id and x.starts_at > now();
  elsif t.blocked_at is not null and t.role = 'admin' and private.plaetze('admin') >= 2 then
    -- Ein gesperrter Admin kommt zurück, aber beide Plätze sind inzwischen besetzt: dann ohne diese Rolle
    update public.profiles set blocked_at = null, roles = array_remove(roles, 'admin'), role = case when 'coach' = any (roles) then 'coach' else 'mitglied' end where id = t.id;
    return 'ok_ohne_admin';
  else
    update public.profiles set blocked_at = null where id = t.id;
  end if;
  return 'ok';
end $$;

-- Den Globaladmin ganz abgeben: an einen Admin, der seine Authenticator-App eingerichtet hat. Die beiden tauschen ihre Rolle.
create or replace function public.hand_over(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ich public.profiles; t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  if p_id = auth.uid() then return 'selbst'; end if;
  perform pg_advisory_xact_lock(27, 1);
  -- Beide Zeilen sperren und erst danach prüfen: Zweimal gleichzeitig angetippt, gibt es trotzdem nur einen Nachfolger.
  perform 1 from public.profiles where id in (auth.uid(), p_id) order by id for update;
  select * into ich from public.profiles where id = auth.uid();
  select * into t from public.profiles where id = p_id;
  if ich.role is distinct from 'globaladmin' or ich.blocked_at is not null then return 'kein_globaladmin'; end if;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if t.role = 'globaladmin' then return 'schon_global'; end if;
  if t.role <> 'admin' then return 'kein_ziel'; end if;
  if private.has_2fa(t.id) is not true then return 'kein_2fa'; end if;
  -- Das Tutorial für Admins hat für den Globaladmin eine Folie mehr, darum kommt die Karte dafür nochmals.
  update public.profiles set role = 'globaladmin', done = array_remove(done, 'tutadmin') where id = t.id;
  update public.profiles set role = 'admin', roles = array(select distinct r from unnest(array_append(roles, 'admin')) r order by 1) where id = ich.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist jetzt Globaladmin', 'Die Rolle wurde dir übergeben. Unten im Reiter Admin steht ein neuer Bereich für dich.'
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return 'ok';
end $$;

-- Einen zweiten Globaladmin dazunehmen: Fällt einer aus, macht der andere weiter.
create or replace function public.make_global(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  perform pg_advisory_xact_lock(27, 1);
  if not private.is_global() then return 'kein_globaladmin'; end if; -- hat der andere die Rolle gerade weggenommen?
  select * into t from public.profiles where id = p_id for update;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if t.role = 'globaladmin' then return 'schon_global'; end if;
  if t.role <> 'admin' then return 'kein_ziel'; end if;
  if private.has_2fa(t.id) is not true then return 'kein_2fa'; end if;
  if private.plaetze('globaladmin') >= 2 then return 'globals_voll'; end if;
  update public.profiles set role = 'globaladmin', done = array_remove(done, 'tutadmin') where id = t.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist jetzt Globaladmin', 'Ihr seid jetzt zu zweit. Unten im Reiter Admin steht ein neuer Bereich für dich.'
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return 'ok';
end $$;

-- Dem anderen Globaladmin die Rolle wegnehmen, zum Beispiel wenn er den Verein verlässt. Er ist danach Admin, wenn noch ein Platz frei ist.
create or replace function public.drop_global(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; frei boolean;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  if p_id = auth.uid() then return 'selbst'; end if;
  perform pg_advisory_xact_lock(27, 1);
  if not private.is_global() then return 'kein_globaladmin'; end if;
  select * into t from public.profiles where id = p_id for update;
  if t.id is null then return 'person_weg'; end if;
  if t.role <> 'globaladmin' then return 'nicht_global'; end if;
  frei := private.plaetze('admin') < 2;
  update public.profiles set role = case when frei then 'admin' when 'coach' = any (roles) then 'coach' else 'mitglied' end,
    roles = case when frei then array(select distinct r from unnest(array_append(roles, 'admin')) r order by 1) else array_remove(roles, 'admin') end where id = t.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist nicht mehr Globaladmin', case when frei then 'Du bist weiterhin Admin.' else 'Auch die Rolle Admin hast du nicht mehr, beide Plätze sind besetzt.' end
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return case when frei then 'ok' else 'ok_ohne_admin' end;
end $$;

-- Die eigenen Angaben, dazu die laufende Saison. «weg»: bis dann können Admins die neue Saison zurücknehmen.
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
    'saison', (select json_build_object('name', s.name, 'ab', s.ab, 'weg', case when s.created_at > now() - interval '7 days' and private.is_admin() and (select count(*) from private.saisons) > 1 then s.created_at + interval '7 days' end)
      from private.saisons s order by s.ab desc, s.id desc limit 1), 'db', private.stand())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function private.stand(), private.saison_ab(), private.saison_von(timestamptz), private.ref_zeit(bigint), private.is_vorstand(), private.leitung(), private.can_plan(public.events), private.plaetze(text),
  public.start_season(text), public.undo_season(text), public.club_numbers(), public.make_global(uuid), public.drop_global(uuid) from public, anon, authenticated;
grant execute on function public.start_season(text), public.undo_season(text), public.club_numbers(), public.make_global(uuid), public.drop_global(uuid) to authenticated;

notify pgrst, 'reload schema';

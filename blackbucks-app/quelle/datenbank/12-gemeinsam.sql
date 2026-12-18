-- Blackbucks, Schritt 12: Trainings für mehrere Teams, Teamfarbe Grün, Bilder bei Events, gesperrte Personen ganz löschen
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('public.approve_eintrag(bigint)') is null then
    raise exception 'Zuerst den Text von Schritt 11 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Teamfarbe Grün ----
alter table public.teams drop constraint if exists teams_look_check;
alter table public.teams add constraint teams_look_check check (look in ('black', 'white', 'verein', 'grau', 'gruen'));
create or replace function public.save_team(p_key text, p_name text, p_look text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 30 then return 'teamname'; end if;
  if p_look is null or p_look not in ('black', 'white', 'verein', 'grau', 'gruen') then return 'farbe'; end if;
  if p_key is null then
    if (select count(*) from public.teams) >= 12 then return 'genug_teams'; end if;
    insert into public.teams (key, name, look) values ('t' || left(replace(gen_random_uuid()::text, '-', ''), 10), n, p_look);
  else
    update public.teams set name = n, look = p_look where key = p_key;
    if not found then return 'team_weg'; end if;
  end if;
  return 'ok';
exception when unique_violation then return 'team_gibt_es';
end $$;

-- ---- Trainings für mehrere Teams ----
-- teams: alle Teams eines Trainings. team bleibt das erste davon, so laufen ältere Apps und Texte weiter.
alter table public.trainings add column if not exists teams text[];
create or replace function private.training_teams() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.teams is null or new.teams = '{}' then new.teams := array[new.team];
  elsif tg_op = 'UPDATE' and new.teams = old.teams and new.team is distinct from old.team then new.teams := array[new.team];
  end if;
  new.team := new.teams[1];
  return new;
end $$;
drop trigger if exists teams_mit on public.trainings;
create trigger teams_mit before insert or update on public.trainings for each row execute function private.training_teams();
update public.trainings set teams = array[team] where teams is null;
alter table public.trainings alter column teams set not null;
create index if not exists trainings_teams on public.trainings using gin (teams);
-- Sehen: wer in einem der Teams ist, und Admins
drop policy if exists "eigenes Team" on public.trainings;
create policy "eigenes Team" on public.trainings for select to authenticated
  using (teams && (select private.my_teams()) or (select private.is_admin()));

-- Karten der Trainings. Bei einem Training mehrerer Teams stehen alle Eingeladenen auf der Liste, darum läuft das als Besitzer.
-- p_teams kommt nur von overview, overview_more und overview_team: die eigenen Teams oder, für Admins, ein Team.
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.teams, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.teams && private.my_teams() as member, private.can_teams(t.teams) as can,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team])) as people
    from public.trainings t where t.ends_at > now() and t.teams && p_teams and private.my_teams() is not null
      and (t.teams && private.my_teams() or private.is_admin())
    order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;
-- Alles für die App auf einmal, wie bisher. Die Zahl der Trainings zählt auch die mehrerer Teams.
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and teams && p_teams),
    'trainings', private.cards(p_teams, how_many),
    'events', private.events_json(),
    'coaches', private.coaches(),
    'contacts', private.contacts(),
    'jobs', private.jobs_json(),
    'notices', private.notices_json())
$$;
create or replace function private.my_stats() returns json
language sql stable security definer set search_path = '' as $$
  with p as (select id, created_at, coalesce(teams, array[team]) as teams from public.profiles where id = auth.uid()),
    x as (select t.id, t.starts_at, coalesce(v.coming, false) as da from p join public.trainings t on t.teams && p.teams and t.ends_at <= now() and t.decision is distinct from 'abgesagt'
      left join public.votes v on v.training_id = t.id and v.user_id = p.id)
  select json_build_object('total', count(*), 'mine', count(*) filter (where da)) from x, p
  where x.starts_at >= greatest(least(p.created_at, (select min(starts_at) from x where da)), now() - interval '1 year')
$$;
create or replace function public.vote(training bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if is_coming is null then return 'nicht_gefunden'; end if;
  select * into t from public.trainings where id = training and teams && private.my_teams();
  if t.id is null then return 'nicht_gefunden'; end if;
  if t.decision = 'abgesagt' then return 'abgesagt'; end if;
  if now() >= private.closes_at(t.starts_at) then return 'zu_spaet'; end if;
  insert into public.votes (training_id, user_id, coming) values (training, auth.uid(), is_coming)
  on conflict (training_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;
-- Zusagen und absagen: Admins, und Coaches, die alle Teams des Trainings leiten
create or replace function public.decide(training bigint, what text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training;
  if t.id is null or not private.can_teams(t.teams) or what not in ('zugesagt', 'abgesagt') then return 'nicht_gefunden'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  update public.trainings set decision = what, decided_by = auth.uid(), decided_at = now() where id = training;
  return 'ok';
end $$;
-- Ändern wie bisher: Datum, Zeit und Ort, die Teams bleiben
create or replace function public.change_training(training bigint, p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training;
  if t.id is null or not private.can_teams(t.teams) then return 'nicht_gefunden'; end if;
  return public.change_training_for(training, t.teams, p_day, p_from, p_to, p_place);
end $$;
-- Ändern mit Teams. Andere Teams geben nur Admins. Wer danach nicht mehr eingeladen ist, verliert seine Antwort.
create or replace function public.change_training_for(training bigint, p_teams text[], p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; r text := private.check_training(p_day, p_from, p_to, p_place); moved boolean; s timestamptz := (p_day + p_from) at time zone 'Europe/Zurich';
  nt text[] := array(select key from public.teams where key = any (p_teams) order by created_at);
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training for update;
  if t.id is null or not private.can_teams(t.teams) then return 'nicht_gefunden'; end if;
  if cardinality(nt) = 0 then return 'teams_leer'; end if;
  if cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return 'team_weg'; end if;
  if nt is distinct from t.teams and not private.is_admin() then return 'kein_admin'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  if r <> 'ok' then return r; end if;
  if exists (select 1 from public.trainings x where x.id <> t.id and x.teams && nt and x.starts_at = s) then return 'schon_da'; end if;
  moved := (t.starts_at at time zone 'Europe/Zurich')::date <> p_day;
  update public.trainings set teams = nt, starts_at = s, ends_at = (p_day + p_to) at time zone 'Europe/Zurich', place = trim(p_place),
    decision = case when moved then null else t.decision end where id = t.id;
  if moved then delete from public.votes where training_id = t.id;
  elsif nt is distinct from t.teams then
    delete from public.votes v using public.profiles p where v.training_id = t.id and p.id = v.user_id and not (coalesce(p.teams, array[p.team]) && nt);
  end if;
  return 'ok';
exception when unique_violation then return 'schon_da';
end $$;
create or replace function public.remove_training(training bigint, later boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; n int;
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  select * into t from public.trainings where id = training;
  if t.id is null or not private.can_teams(t.teams) then return json_build_object('r', 'nicht_gefunden'); end if;
  if now() >= t.starts_at then return json_build_object('r', 'vorbei'); end if;
  delete from public.trainings where (id = t.id or (later and series = t.series and starts_at > t.starts_at)) and private.can_teams(teams);
  get diagnostics n = row_count;
  return json_build_object('r', 'ok', 'n', n);
end $$;
-- Erstellen für ein Team, wie bisher. Hat eines der Teams zur gleichen Zeit schon ein Training, kommt keines dazu.
create or replace function public.add_trainings_for(p_team text, p_day date, p_from time, p_to time, p_place text, p_last date default null) returns json
language plpgsql security definer set search_path = '' as $$
begin
  return public.add_trainings_teams(array[p_team], p_day, p_from, p_to, p_place, p_last);
end $$;
-- Erstellen für ein oder mehrere Teams. Mehrere Teams nur für Admins.
create or replace function public.add_trainings_teams(p_teams text[], p_day date, p_from time, p_to time, p_place text, p_last date default null) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := private.check_training(p_day, p_from, p_to, p_place); s uuid := gen_random_uuid(); n int;
  nt text[] := array(select key from public.teams where key = any (p_teams) order by created_at);
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if cardinality(nt) = 0 or cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return json_build_object('r', 'kein_coach'); end if;
  if cardinality(nt) > 1 and not private.is_admin() then return json_build_object('r', 'kein_admin'); end if;
  if not private.can_teams(nt) then return json_build_object('r', 'kein_coach'); end if;
  if r <> 'ok' then return json_build_object('r', r); end if;
  if p_last < p_day then return json_build_object('r', 'letztes'); end if;
  if p_last > p_day + 370 then return json_build_object('r', 'zu_weit'); end if;
  insert into public.trainings (team, teams, starts_at, ends_at, place, series)
  select nt[1], nt, (d + p_from) at time zone 'Europe/Zurich', (d + p_to) at time zone 'Europe/Zurich', trim(p_place), s
  from generate_series(p_day::timestamp, coalesce(p_last, p_day)::timestamp, interval '7 days') d
  where not exists (select 1 from public.trainings x where x.teams && nt and x.starts_at = (d + p_from) at time zone 'Europe/Zurich')
  on conflict (team, starts_at) do nothing;
  get diagnostics n = row_count;
  return json_build_object('r', case when n = 0 then 'schon_da' else 'ok' end, 'n', n);
end $$;
-- Archiv: Trainings mit allen ihren Teams
create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming) from public.events e where e.kind <> 'ref' and private.is_over(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, teams from public.trainings where p_type = 't' and id = p_id and ends_at <= now()
      union all select e.id, e.teams from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where private.invited(x.teams, p) or v.coming), '[]') end
$$;
-- Wer das Team wechselt, verliert die Antworten für kommende Trainings, zu denen er nicht mehr eingeladen ist
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin', 'ordner_verwaltung'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (r) then return 'selbst'; end if;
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
create or replace function public.set_person(person uuid, p_teams text[], p_roles text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if coalesce(cardinality(p_teams), 0) = 0 or not p_teams <@ array['black', 'white'] then return 'ohne_team'; end if;
  if p_roles is null or not p_roles <@ array['coach', 'admin'] then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (p_roles) then return 'selbst'; end if;
  update public.profiles set
    teams = array(select distinct unnest(p_teams) order by 1), team = case when t.team = any (p_teams) then t.team else p_teams[1] end,
    roles = array(select distinct unnest(p_roles) order by 1),
    role = case when t.role = 'globaladmin' then 'globaladmin' when 'admin' = any (p_roles) then 'admin' when 'coach' = any (p_roles) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and not (x.teams && p_teams);
  return 'ok';
end $$;
-- Ein Team löschen: Trainings und Events mehrerer Teams bleiben für die anderen Teams
create or replace function public.remove_team(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if not exists (select 1 from public.teams where key = p_key) then return 'team_weg'; end if;
  if (select count(*) from public.teams) < 2 then return 'letztes_team'; end if;
  update public.profiles p set teams = array_remove(coalesce(p.teams, array[p.team]), p_key),
    team = case when p.team = p_key then (array_remove(coalesce(p.teams, array[p.team]), p_key))[1] else p.team end
  where p_key = any (coalesce(p.teams, array[p.team]));
  update public.events set teams = array_remove(teams, p_key) where p_key = any (teams) and cardinality(teams) > 1;
  update public.trainings set teams = array_remove(teams, p_key) where p_key = any (teams) and cardinality(teams) > 1;
  delete from public.teams where key = p_key;
  return 'ok';
end $$;

-- ---- Bilder bei Events: eines der Bilder der App, sonst passt die App eines zur Art und zum Team ----
create or replace function private.pic_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or p in ('verein', 'hv', 'bowls', 'weekend', 'film', 'home', 'playoffs', 'training',
    'event-black', 'event-white', 'event-verein', 'event-grau', 'event-gruen', 'gameday-black', 'gameday-white', 'gameday-verein', 'gameday-grau', 'gameday-gruen')
$$;
alter table public.events add column if not exists pic text;
alter table public.events drop constraint if exists events_pic_check;
alter table public.events add constraint events_pic_check check (private.pic_ok(pic));
create or replace function public.save_event_pic(p_id bigint, p_kind text, p_teams text[], p_title text, p_place text, p_day date, p_time time, p_last date, p_until date,
  p_about text, p_photo text, p_pic text) returns json
language plpgsql security definer set search_path = '' as $$
declare r json;
begin
  if not private.pic_ok(p_pic) then return json_build_object('r', 'bild'); end if;
  r := public.save_event_for(p_id, p_kind, p_teams, p_title, p_place, p_day, p_time, p_last, p_until, p_about, p_photo);
  if r ->> 'r' = 'ok' then update public.events set pic = p_pic where id = (r ->> 'id')::bigint; end if;
  return r;
end $$;
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, private.can_teams(e.teams) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

-- ---- Gesperrte Personen ganz löschen: nur der Globaladmin, mit dem Code aus der Authenticator-App ----
-- Weg sind danach: Konto mit E-Mail und Passwort, Anmeldungen und Authenticator-App, Profil mit Foto und Handynummer,
-- alle Antworten zu Trainings und Events, gelesene Mitteilungen und Versuche mit Codes. Was die Person für den Verein erstellt hat
-- (Events, Übungen, Videos), bleibt, aber ohne Verbindung zu ihr. Klappt etwas nicht, wird gar nichts gelöscht.
create or replace function public.delete_person(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; m text;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  select * into t from public.profiles where id = p_id;
  if t.id is null then return 'person_weg'; end if;
  if t.id = auth.uid() then return 'selbst'; end if;
  if t.role = 'globaladmin' then return 'globaladmin'; end if;
  if t.blocked_at is null then return 'nicht_gesperrt'; end if;
  select email into m from auth.users where id = p_id;
  begin
    -- Videos im Ordner gehören dem Verein: sie bleiben, nur ohne Besitzer
    begin
      update storage.objects set owner = null where owner = p_id;
      update storage.objects set owner_id = null where owner_id = p_id::text;
    exception when others then null;
    end;
    update private.eintraege set updated_by = null where updated_by = p_id;
    delete from private.tries where user_id = p_id;
    delete from private.ordner_tries where user_id = p_id;
    -- löscht auch Profil, Foto, Handynummer, Antworten, gelesene Mitteilungen, Anmeldungen und Authenticator-App
    delete from auth.users where id = p_id;
  exception when others then
    raise warning 'Person nicht gelöscht: %', sqlerrm;
    return 'nicht_geloescht';
  end;
  -- Spuren in den Protokollen von Supabase, soweit es sie gibt
  begin delete from auth.refresh_tokens where user_id = p_id::text; exception when others then null; end;
  begin delete from auth.flow_state where user_id = p_id; exception when others then null; end;
  begin
    delete from auth.audit_log_entries where payload ->> 'actor_id' = p_id::text or payload -> 'traits' ->> 'user_id' = p_id::text
      or (m is not null and (payload ->> 'actor_username' = m or payload -> 'traits' ->> 'user_email' = m));
  exception when others then null;
  end;
  return 'ok';
end $$;

-- ---- Die eigenen Angaben, neu mit dem Stand der Datenbank ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 12)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function private.training_teams(), private.pic_ok(text), public.change_training_for(bigint, text[], date, time, time, text),
  public.add_trainings_teams(text[], date, time, time, text, date), public.save_event_pic(bigint, text, text[], text, text, date, time, date, date, text, text, text),
  public.delete_person(uuid) from public, anon, authenticated;
grant execute on function public.change_training_for(bigint, text[], date, time, time, text), public.add_trainings_teams(text[], date, time, time, text, date),
  public.save_event_pic(bigint, text, text[], text, text, date, time, date, date, text, text, text), public.delete_person(uuid) to authenticated;
notify pgrst, 'reload schema';

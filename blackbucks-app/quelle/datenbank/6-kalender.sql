-- Blackbucks, Schritt 6: Kalender mit Events und Kursen, Fotos, Handynummern und Kontakte
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

alter table public.profiles add column if not exists first_name text;
alter table public.profiles add column if not exists photo uuid;

-- Handynummern liegen getrennt in einem Bereich, den niemand von aussen abfragen kann.
-- Heraus kommen sie nur über private.person_json, und nur bei Personen mit einer Rolle.
create table if not exists private.phones (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  shown boolean not null default false
);
-- Events und Refkurse. Ohne Team gilt ein Event für den ganzen Verein. Zugriff nur über Funktionen.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('gameday', 'weekend', 'hv', 'event', 'ref')),
  team text references public.teams (key) on delete cascade,
  title text not null check (char_length(title) between 2 and 60),
  place text not null check (char_length(place) between 2 and 80),
  starts_at timestamptz not null,
  last_day date,
  signup_until date,
  about text not null default '' check (char_length(about) <= 1500),
  link text check (link ~ '^https?://[^\s<>"]+$' and char_length(link) <= 500),
  photo uuid,
  cancelled boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.event_votes (
  event_id bigint not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  coming boolean not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
-- Texte der Seiten Refkurse und J+S, die Admins ändern können
create table if not exists public.pages (key text primary key check (key in ('ref', 'js')), data jsonb not null, updated_at timestamptz not null default now());
-- Fotos sind klein und gehören zu einer Person oder zu einem Event. Wird das gelöscht, verschwindet auch das Foto.
create table if not exists private.photos (
  id uuid primary key default gen_random_uuid(),
  owner uuid references public.profiles (id) on delete cascade,
  event_id bigint references public.events (id) on delete cascade,
  data text not null check (char_length(data) <= 120000 and data ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'),
  created_at timestamptz not null default now()
);
alter table private.phones enable row level security;
alter table public.events enable row level security;
alter table public.event_votes enable row level security;
alter table public.pages enable row level security;
alter table private.photos enable row level security;
revoke all on private.phones, public.events, public.event_votes, public.pages, private.photos from public, anon, authenticated;

create or replace function private.tidy(t text) returns text
language sql immutable set search_path = '' as $$ select trim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) $$;
create or replace function private.is_photo(t text) returns boolean
language sql immutable set search_path = '' as $$ select char_length(t) <= 120000 and t ~ '^/9j/[A-Za-z0-9+/]+={0,2}$' $$;
-- Aus 079 555 01 24, 0041 79 … oder +41 (0)79 … wird +41795550124. Leer bleibt leer, Unbrauchbares wird zu '?'.
create or replace function private.clean_phone(t text) returns text
language sql immutable set search_path = '' as $$
  select case when x = '' then null when y ~ '^\+[1-9][0-9]{7,14}$' then y else '?' end from (
    select x, case when x like '+%' then x when x like '00%' then '+' || substr(x, 3) when x ~ '^0[1-9][0-9]{8}$' then '+41' || substr(x, 2)
      when x ~ '^7[0-9]{8}$' then '+41' || x when x ~ '^41[0-9]{9}$' then '+' || x else '?' end as y
    from (select regexp_replace(replace(coalesce(t, ''), '(0)', ''), '[\s./()-]', '', 'g') as x) a) b
$$;

-- ---- Profil und Fotos ----
-- p_photo: leer lassen = Foto bleibt, '' = Foto entfernen, sonst das neue Foto
create or replace function public.save_me(p_first text, p_last text, p_number int, p_phone text, p_show boolean, p_photo text) returns text
language plpgsql security definer set search_path = '' as $$
declare f text := private.tidy(p_first); n text := private.tidy(p_first || ' ' || coalesce(p_last, '')); t text := private.clean_phone(p_phone); new uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then return 'person_weg'; end if;
  if char_length(f) < 1 or char_length(n) not between 2 and 40 then return 'name'; end if;
  if p_number not between 0 and 99 then return 'number'; end if;
  if t = '?' then return 'telefon'; end if;
  if p_photo <> '' and not private.is_photo(p_photo) then return 'foto'; end if;
  update public.profiles set name = n, first_name = f, number = p_number where id = auth.uid();
  if t is null then delete from private.phones where user_id = auth.uid();
  else insert into private.phones (user_id, phone, shown) values (auth.uid(), t, coalesce(p_show, false)) on conflict (user_id) do update set phone = excluded.phone, shown = excluded.shown; end if;
  if p_photo is not null then
    if p_photo <> '' then insert into private.photos (owner, data) values (auth.uid(), p_photo) returning id into new; end if;
    update public.profiles set photo = new where id = auth.uid();
    delete from private.photos where owner = auth.uid() and id is distinct from new;
  end if;
  return 'ok';
end $$;

-- Fotos abholen, nur für Mitglieder
create or replace function public.photos(p_ids uuid[]) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce((select json_agg(json_build_object('id', id, 'data', data)) from (select id, data from private.photos where id = any (p_ids) and private.my_teams() is not null limit 60) x), '[]')
$$;

create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false))
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
-- So sehen andere eine Person mit einer Rolle. WhatsApp geht immer, die Nummer selbst steht nur dort, wenn die Person das will.
create or replace function private.person_json(p public.profiles) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'me', p.id = auth.uid(),
    'roles', case when p.role = 'globaladmin' then array_remove(p.roles, 'admin') else p.roles end, 'teams', coalesce(p.teams, array_remove(array[p.team], null)),
    'look', coalesce((select look from public.teams where key = p.team), 'verein'), 'wa', (select ltrim(phone, '+') from private.phones where user_id = p.id), 'tel', (select phone from private.phones where user_id = p.id and shown))
$$;
-- Kontakte: alle aus dem ganzen Verein, die eine Rolle haben. Globaladmin allein zählt nicht.
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(private.person_json(p) order by lower(p.name)) from public.profiles p
    where cardinality(case when p.role = 'globaladmin' then array_remove(p.roles, 'admin') else p.roles end) > 0), '[]') end
$$;
create or replace function private.coaches() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(private.person_json(p) order by not 'coach' = any (p.roles), lower(p.name)), '[]')
  from public.profiles p where p.roles && array['coach', 'spielervertretung'] and coalesce(p.teams, array[p.team]) && private.my_teams()
$$;

-- ---- Events ----
-- Verwalten: Coaches für ihre Teams, Admins für alle und für den ganzen Verein
create or replace function private.can_event(p_team text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or coalesce(p_team = any (private.coach_teams()), false) $$;
create or replace function private.sees_event(p_team text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.my_teams() is not null and (p_team is null or p_team = any (private.my_teams()) or private.is_admin()) $$;
-- Anmelden geht bis zum Ende des Tages, höchstens bis zum Beginn
create or replace function private.event_closes(e public.events) returns timestamptz
language sql stable set search_path = '' as
$$ select least((e.signup_until + 1)::timestamp at time zone 'Europe/Zurich', e.starts_at) $$;

-- Alle Events, die noch nicht vorbei sind, mit der eigenen Antwort und den Zahlen
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.team is null or e.team = any (private.my_teams())) as member, private.can_event(e.team) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where e.team is null or e.team = any (coalesce(p.teams, array[p.team]))) n
    where e.kind <> 'ref' and private.sees_event(e.team) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;
-- Wer kommt? Alle, die eingeladen sind, sehen die Liste.
create or replace function public.event_people(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by lower(p.name)), '[]')
  from public.events e join public.profiles p on e.team is null or e.team = any (coalesce(p.teams, array[p.team]))
  left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
  where e.id = p_event and e.kind <> 'ref' and e.signup_until is not null and private.sees_event(e.team)
$$;

create or replace function public.vote_event(p_event bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event and kind <> 'ref' and signup_until is not null and private.my_teams() is not null and (team is null or team = any (private.my_teams()));
  if e.id is null or is_coming is null then return 'event_weg'; end if;
  if e.cancelled then return 'event_abgesagt'; end if;
  if now() >= private.event_closes(e) then return 'zu_spaet'; end if;
  insert into public.event_votes (event_id, user_id, coming) values (p_event, auth.uid(), is_coming)
  on conflict (event_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;

-- Ein Event erstellen (p_id leer) oder ändern. p_photo wie beim Profil. Bei einem neuen Datum gelten die alten Antworten nicht mehr.
create or replace function public.save_event(p_id bigint, p_kind text, p_team text, p_title text, p_place text, p_day date, p_time time, p_last date, p_until date, p_about text, p_photo text) returns json
language plpgsql security definer set search_path = '' as $$
declare e public.events; ti text := private.tidy(p_title); pl text := private.tidy(p_place); ab text := trim(coalesce(p_about, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich';
  la date := nullif(p_last, p_day); today date := (now() at time zone 'Europe/Zurich')::date; moved boolean; f uuid; r text;
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null then
    select * into e from public.events where id = p_id and kind <> 'ref';
    if e.id is null or not private.can_event(e.team) then return json_build_object('r', 'event_weg'); end if;
  elsif not private.can_event(p_team) then return json_build_object('r', 'event_recht');
  elsif p_team is not null and not exists (select 1 from public.teams where key = p_team) then return json_build_object('r', 'team_weg');
  end if;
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
    insert into public.events (kind, team, title, place, starts_at, last_day, signup_until, about, created_by) values (p_kind, p_team, ti, pl, s, la, p_until, ab, auth.uid()) returning * into e;
  else
    moved := (e.starts_at at time zone 'Europe/Zurich')::date <> p_day;
    update public.events set kind = p_kind, title = ti, place = pl, starts_at = s, last_day = la, signup_until = p_until, about = ab, cancelled = cancelled and not moved where id = p_id;
    if moved then delete from public.event_votes where event_id = p_id; end if;
  end if;
  if p_photo is not null then
    if p_photo <> '' then insert into private.photos (event_id, data) values (e.id, p_photo) returning id into f; end if;
    update public.events set photo = f where id = e.id;
    delete from private.photos where event_id = e.id and id is distinct from f;
  end if;
  return json_build_object('r', 'ok', 'id', e.id);
end $$;

-- Absagen oder die Absage zurücknehmen. Abgesagte Events bleiben sichtbar.
create or replace function public.cancel_event(p_id bigint, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id and kind <> 'ref';
  if e.id is null or not private.can_event(e.team) then return 'event_weg'; end if;
  update public.events set cancelled = coalesce(p_on, false) where id = p_id;
  return 'ok';
end $$;
create or replace function public.remove_event(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id;
  if e.id is null or not private.can_event(e.team) then return 'event_weg'; end if;
  delete from public.events where id = p_id;
  return 'ok';
end $$;

-- ---- Kurse ----
create or replace function public.courses() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object(
    'courses', (select coalesce(json_agg(json_build_object('id', id, 'title', title, 'place', place, 'starts_at', starts_at, 'link', link) order by starts_at, id), '[]') from public.events
      where kind = 'ref' and (starts_at at time zone 'Europe/Zurich')::date >= (now() at time zone 'Europe/Zurich')::date),
    'pages', (select coalesce(json_object_agg(key, data), '{}') from public.pages)) end
$$;
create or replace function public.save_course(p_id bigint, p_title text, p_place text, p_day date, p_time time, p_link text) returns text
language plpgsql security definer set search_path = '' as $$
declare ti text := private.tidy(p_title); pl text := private.tidy(p_place); li text := trim(coalesce(p_link, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich'; old timestamptz;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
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
  if not private.is_admin() then return 'kein_admin'; end if;
  if p_key is null or p_key not in ('ref', 'js') or jsonb_typeof(p_data) is distinct from 'object' then return 'fehlt_event'; end if;
  if char_length(p_data::text) > 8000 then return 'text_lang'; end if;
  insert into public.pages (key, data) values (p_key, p_data) on conflict (key) do update set data = excluded.data, updated_at = now();
  return 'ok';
end $$;

-- ---- Bisheriges, erweitert ----
-- Eine Person speichern: wie bisher, neu zählen auch Antworten bei Events eines Teams nicht mehr, in dem sie nicht mehr ist
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if p_roles is null or not p_roles <@ array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin'] then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (p_roles) then return 'selbst'; end if;
  update public.profiles set
    teams = array(select key from public.teams where key = any (p_teams) order by created_at),
    team = case when t.team = any (p_teams) then t.team else (select key from public.teams where key = any (p_teams) order by created_at limit 1) end,
    roles = array(select distinct unnest(p_roles) order by 1), in_contacts = coalesce(p_contacts, false),
    role = case when t.role = 'globaladmin' then 'globaladmin' when 'admin' = any (p_roles) then 'admin' when 'coach' = any (p_roles) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and x.team <> all (p_teams);
  delete from public.event_votes v using public.events x where v.user_id = person and x.id = v.event_id and x.starts_at > now() and x.team <> all (p_teams);
  return 'ok';
end $$;

create or replace function public.people() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'email', u.email, 'photo', p.photo,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'roles', p.roles, 'role', p.role, 'contacts', p.in_contacts, 'me', p.id = auth.uid())
    order by cardinality(coalesce(p.teams, array_remove(array[p.team], null))) > 0, lower(p.name), p.number) from public.profiles p join auth.users u on u.id = p.id) end
$$;

-- Trainings als Karten, neu mit den Fotos
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.team = any (private.my_teams()) as member,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where t.team = any (coalesce(p.teams, array[p.team]))) as people
    from public.trainings t where t.ends_at > now() and t.team = any (p_teams) order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;

-- Alles für die App auf einmal
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and team = any (p_teams)),
    'trainings', private.cards(p_teams, how_many),
    'events', private.events_json(),
    'coaches', private.coaches(),
    'contacts', private.contacts())
$$;

revoke all on function public.save_me(text, text, int, text, boolean, text), public.photos(uuid[]), public.event_people(bigint), public.vote_event(bigint, boolean),
  public.save_event(bigint, text, text, text, text, date, time, date, date, text, text), public.cancel_event(bigint, boolean), public.remove_event(bigint),
  public.courses(), public.save_course(bigint, text, text, date, time, text), public.save_page(text, jsonb),
  private.tidy(text), private.is_photo(text), private.clean_phone(text), private.person_json(public.profiles), private.coaches(), private.me_json(), private.can_event(text), private.sees_event(text),
  private.event_closes(public.events), private.events_json() from public, anon, authenticated;
grant execute on function public.save_me(text, text, int, text, boolean, text), public.photos(uuid[]), public.event_people(bigint), public.vote_event(bigint, boolean),
  public.save_event(bigint, text, text, text, text, date, time, date, date, text, text), public.cancel_event(bigint, boolean), public.remove_event(bigint),
  public.courses(), public.save_course(bigint, text, text, date, time, text), public.save_page(text, jsonb),
  private.coaches(), private.me_json(), private.events_json() to authenticated;
notify pgrst, 'reload schema';

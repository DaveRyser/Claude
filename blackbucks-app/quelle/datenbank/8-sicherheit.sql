-- Blackbucks, Schritt 8: Zwei-Faktor für Admins, Personen sperren, Vereinspasswort in der App, eigene Rollen
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'new_until') then
    raise exception 'Zuerst den Text von Schritt 7 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Tabellen ----
-- Gesperrte Personen sehen nichts mehr und tauchen nirgends mehr auf. Teams und Rollen bleiben, falls man sie wieder freigibt.
alter table public.profiles add column if not exists blocked_at timestamptz;
-- Wann das Vereinspasswort zuletzt geändert wurde
alter table private.club add column if not exists set_at timestamptz not null default now();
-- Eigene Rollen vom Globaladmin. Sie geben keine Rechte, nur einen Namen und auf Wunsch einen Platz bei den Kontakten.
create table if not exists private.roles (
  key text primary key check (key ~ '^x[a-z0-9]{7}$'),
  name text not null check (char_length(name) between 2 and 30),
  contact boolean not null default true,
  created_at timestamptz not null default now()
);
alter table private.roles enable row level security;
revoke all on private.roles from public, anon, authenticated;

-- ---- Wer darf was ----
-- Admin-Rechte gibt es nur nach dem Code aus der Authenticator-App (aal2) und nur, solange die Person nicht gesperrt ist.
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'globaladmin') and blocked_at is null) $$;
create or replace function private.is_global() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (select 1 from public.profiles where id = auth.uid() and role = 'globaladmin' and blocked_at is null) $$;
-- Gesperrte sind in keinem Team mehr. Damit sehen sie keine Trainings, Events, Kontakte, Fotos und Seiten.
create or replace function private.my_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select coalesce(teams, array_remove(array[team], null)) from public.profiles where id = auth.uid() and blocked_at is null $$;
-- Ein Admin ohne Code hat die Rechte eines Mitglieds, auch bei den Trainings
create or replace function private.coach_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select case when blocked_at is not null then null
     when role in ('admin', 'globaladmin') and coalesce(auth.jwt() ->> 'aal', '') = 'aal2' then array(select key from public.teams order by created_at)
     when role = 'coach' then coalesce(teams, array_remove(array[team], null)) end
   from public.profiles where id = auth.uid() $$;

drop policy if exists "eigenes Team" on public.profiles;
create policy "eigenes Team" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or blocked_at is null and coalesce(teams, array[team]) && (select private.my_teams()) or (select private.is_admin()));

-- Hat die Person eine Authenticator-App eingerichtet? Leer, falls Supabase das nicht verrät.
create or replace function private.has_2fa(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from auth.mfa_factors where user_id = p_id and status::text = 'verified');
exception when others then return null;
end $$;

-- ---- Rollen ----
create or replace function private.jobs_json() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(json_build_object('key', key, 'name', name, 'contact', contact) order by lower(name)) from private.roles), '[]') end
$$;
-- Welche Rollen andere sehen: eigene Rollen nur, wenn sie bei den Kontakten stehen sollen. Beim Globaladmin zählt Admin nicht.
create or replace function private.shown_roles(p public.profiles) returns text[]
language sql stable security definer set search_path = '' as $$
  select array(select r from unnest(p.roles) r where not (p.role = 'globaladmin' and r = 'admin')
    and (r !~ '^x[a-z0-9]{7}$' or exists (select 1 from private.roles x where x.key = r and x.contact)))
$$;
create or replace function public.save_role(p_key text, p_name text, p_contact boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); k text;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if char_length(n) < 2 or char_length(n) > 30 then return 'name'; end if;
  if lower(n) in ('coach', 'spielervertreter:in', 'vorstand', 'präsident:in', 'co-präsident:in', 'finanzen', 'sportchef:in', 'materialverantwortlich', 'hudl-verantwortlich',
      'j+s', 'admin', 'globaladmin', 'mitglied', 'neu', 'neumitglied')
    or exists (select 1 from private.roles where lower(name) = lower(n) and key is distinct from p_key) then return 'rolle_gibt_es'; end if;
  if p_key is null then
    if (select count(*) from private.roles) >= 30 then return 'zu_viele'; end if;
    loop
      k := 'x' || substr(md5(random()::text || clock_timestamp()::text), 1, 7);
      insert into private.roles (key, name, contact) values (k, n, coalesce(p_contact, true)) on conflict (key) do nothing;
      exit when found;
    end loop;
  else
    update private.roles set name = n, contact = coalesce(p_contact, true) where key = p_key;
    if not found then return 'rolle_weg'; end if;
  end if;
  return 'ok';
end $$;
create or replace function public.remove_role(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  delete from private.roles where key = p_key;
  if not found then return 'rolle_weg'; end if;
  update public.profiles set roles = array_remove(roles, p_key) where p_key = any (roles);
  return 'ok';
end $$;

-- ---- Profil, Kontakte und Listen: Gesperrte tauchen nirgends mehr auf ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
create or replace function private.person_json(p public.profiles) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'me', p.id = auth.uid(),
    'roles', private.shown_roles(p), 'teams', coalesce(p.teams, array_remove(array[p.team], null)),
    'look', coalesce((select look from public.teams where key = p.team), 'verein'), 'wa', (select ltrim(phone, '+') from private.phones where user_id = p.id), 'tel', (select phone from private.phones where user_id = p.id and shown))
$$;
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(private.person_json(p) order by lower(p.name)) from public.profiles p
    where p.blocked_at is null and cardinality(private.shown_roles(p)) > 0), '[]') end
$$;
create or replace function private.coaches() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(private.person_json(p) order by not 'coach' = any (p.roles), lower(p.name)), '[]')
  from public.profiles p where p.blocked_at is null and p.roles && array['coach', 'spielervertretung'] and coalesce(p.teams, array[p.team]) && private.my_teams()
$$;
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.team = any (private.my_teams()) as member,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where p.blocked_at is null and t.team = any (coalesce(p.teams, array[p.team]))) as people
    from public.trainings t where t.ends_at > now() and t.team = any (p_teams) order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.team is null or e.team = any (private.my_teams())) as member, private.can_event(e.team) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where p.blocked_at is null and (e.team is null or e.team = any (coalesce(p.teams, array[p.team])))) n
    where e.kind <> 'ref' and private.sees_event(e.team) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;
create or replace function public.event_people(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by lower(p.name)), '[]')
  from public.events e join public.profiles p on p.blocked_at is null and (e.team is null or e.team = any (coalesce(p.teams, array[p.team])))
  left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
  where e.id = p_event and e.kind <> 'ref' and e.signup_until is not null and private.sees_event(e.team)
$$;
-- Alles für die App auf einmal, neu mit den eigenen Rollen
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
    'contacts', private.contacts(),
    'jobs', private.jobs_json())
$$;

-- Admins: alle Personen, ohne die Gesperrten
create or replace function public.people() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'email', u.email, 'photo', p.photo,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'roles', p.roles, 'role', p.role, 'contacts', p.in_contacts, 'me', p.id = auth.uid(),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end)
    order by cardinality(coalesce(p.teams, array_remove(array[p.team], null))) > 0, lower(p.name), p.number) from public.profiles p join auth.users u on u.id = p.id where p.blocked_at is null) end
$$;
-- Archiv: Gesperrte nur dort, wo sie dabei waren
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, team from public.trainings where p_type = 't' and id = p_id and ends_at <= now() union all select e.id, e.team from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where p.blocked_at is null and (x.team is null or x.team = any (coalesce(p.teams, array[p.team]))) or v.coming), '[]') end
$$;
-- Eine Person speichern, wie bisher. Neu: auch eigene Rollen, und Gesperrte lassen sich nicht ändern.
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (r) then return 'selbst'; end if;
  update public.profiles set
    teams = array(select key from public.teams where key = any (p_teams) order by created_at),
    team = case when t.team = any (p_teams) then t.team else (select key from public.teams where key = any (p_teams) order by created_at limit 1) end,
    roles = array(select distinct unnest(r) order by 1), in_contacts = coalesce(p_contacts, false),
    new_until = case when 'nicht_neu' = any (p_roles) then null when 'neu' = any (p_roles) and t.new_until >= private.today() then t.new_until when 'neu' = any (p_roles) then private.today() + 60 else t.new_until end,
    role = case when t.role = 'globaladmin' then 'globaladmin' when 'admin' = any (r) then 'admin' when 'coach' = any (r) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and x.team <> all (p_teams);
  delete from public.event_votes v using public.events x where v.user_id = person and x.id = v.event_id and x.starts_at > now() and x.team <> all (p_teams);
  return 'ok';
end $$;

-- ---- Nur für den Globaladmin ----
-- Personen sperren und wieder freigeben. Antworten für kommende Trainings und Events fallen weg.
create or replace function public.block_list() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_global() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'look', coalesce((select look from public.teams where key = p.team), 'verein'), 'blocked', p.blocked_at)
    order by p.blocked_at is null, lower(p.name), p.number) from public.profiles p where p.id <> auth.uid() and p.role <> 'globaladmin'), '[]') end
$$;
create or replace function public.block_person(p_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  select * into t from public.profiles where id = p_id;
  if t.id is null then return 'person_weg'; end if;
  if t.id = auth.uid() then return 'selbst'; end if;
  if t.role = 'globaladmin' then return 'globaladmin'; end if;
  if coalesce(p_on, false) then
    update public.profiles set blocked_at = coalesce(blocked_at, now()) where id = t.id;
    delete from public.votes v using public.trainings x where v.user_id = t.id and x.id = v.training_id and x.starts_at > now();
    delete from public.event_votes v using public.events x where v.user_id = t.id and x.id = v.event_id and x.starts_at > now();
  else
    update public.profiles set blocked_at = null where id = t.id;
  end if;
  return 'ok';
end $$;
-- Neues Vereinspasswort. Das alte gilt sofort nicht mehr. Wer schon dabei ist, merkt nichts.
create or replace function public.set_club_code(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare c private.club; v text := trim(p_code); s text := gen_random_uuid()::text;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if v is null or char_length(v) < 8 then return 'kurz'; end if;
  if char_length(v) > 60 then return 'lang'; end if;
  select * into c from private.club;
  if c.hash = encode(sha256(convert_to(c.salt || v, 'UTF8')), 'hex') then return 'gleich'; end if;
  insert into private.club (id, salt, hash, set_at) values (true, s, encode(sha256(convert_to(s || v, 'UTF8')), 'hex'), now())
  on conflict (id) do update set salt = excluded.salt, hash = excluded.hash, set_at = excluded.set_at;
  return 'ok';
end $$;
-- Zwei-Faktor der Admins: wer hat ihn eingerichtet, und zurücksetzen, wenn ein Handy weg ist
create or replace function public.admins_2fa() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_global() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'role', p.role,
    'look', coalesce((select look from public.teams where key = p.team), 'verein'), 'me', p.id = auth.uid(), 'mfa', private.has_2fa(p.id))
    order by p.role = 'globaladmin' desc, lower(p.name)) from public.profiles p where p.role in ('admin', 'globaladmin') and p.blocked_at is null), '[]') end
$$;
-- Bei anderen meldet es auch alle Geräte ab, damit ein verlorenes Handy nicht angemeldet bleibt
create or replace function public.reset_2fa(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  select * into t from public.profiles where id = p_id;
  if t.id is null then return 'person_weg'; end if;
  if t.role not in ('admin', 'globaladmin') then return 'kein_ziel'; end if;
  begin
    delete from auth.mfa_factors where user_id = t.id;
  exception when others then return 'geht_nicht';
  end;
  if t.id <> auth.uid() then
    begin
      delete from auth.sessions where user_id = t.id;
    exception when others then null;
    end;
  end if;
  return 'ok';
end $$;

revoke all on function private.is_global(), private.has_2fa(uuid), private.jobs_json(), private.shown_roles(public.profiles), public.save_role(text, text, boolean), public.remove_role(text),
  public.block_list(), public.block_person(uuid, boolean), public.set_club_code(text), public.admins_2fa(), public.reset_2fa(uuid) from public, anon, authenticated;
grant execute on function private.jobs_json(), public.save_role(text, text, boolean), public.remove_role(text),
  public.block_list(), public.block_person(uuid, boolean), public.set_club_code(text), public.admins_2fa(), public.reset_2fa(uuid) to authenticated;
notify pgrst, 'reload schema';

-- Blackbucks, Schritt 7: Archiv, Neumitglied und Seiten, die Admins selbst ändern
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

-- Neumitglied: bis und mit diesem Tag sieht die Person den Reiter «Neu». done sind die abgehakten ersten Schritte.
alter table public.profiles add column if not exists new_until date;
alter table public.profiles add column if not exists done text[] not null default '{}';

-- Seiten aus Bausteinen: Info vom Verein und vom Verband, Neu im Team, Refkurse, J+S. Bilder darin dürfen grösser sein als Porträts.
alter table public.pages drop constraint if exists pages_key_check;
alter table public.pages add constraint pages_key_check check (key in ('ref', 'js', 'info', 'verband', 'neu'));
alter table private.photos add column if not exists page text references public.pages (key) on delete cascade;
alter table private.photos drop constraint if exists photos_data_check;
alter table private.photos add constraint photos_data_check check (char_length(data) <= case when page is null then 120000 else 400000 end and data ~ '^/9j/[A-Za-z0-9+/]+={0,2}$');

create or replace function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Zurich')::date $$;
-- Bilder, auf die kein Baustein mehr zeigt. Erst nach zehn Minuten: Vielleicht speichert jemand den Baustein dazu gerade noch.
create or replace function private.drop_page_photos() returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.photos f using public.pages p where p.key = f.page and f.created_at < now() - interval '10 minutes' and position(f.id::text in p.data::text) = 0
$$;

-- ---- Neumitglied ----
-- Wer frisch beigetreten ist, kann sich selbst als neu eintragen, in der ersten Woche. Danach macht das ein Admin.
create or replace function public.be_new(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  select * into t from public.profiles where id = auth.uid();
  if t.id is null then return 'person_weg'; end if;
  if coalesce(p_on, false) and t.created_at < now() - interval '7 days' and coalesce(t.new_until < private.today(), true) then return 'nur_admin'; end if;
  update public.profiles set new_until = case when coalesce(p_on, false) then greatest(t.new_until, private.today() + 60) end where id = t.id;
  return 'ok';
end $$;
-- Einen ersten Schritt abhaken oder wieder öffnen
create or replace function public.tick_step(p_key text, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or p_key !~ '^[a-z0-9]{1,20}$' then return 'nicht_gefunden'; end if;
  update public.profiles set done = (case when coalesce(p_on, false) then array_append(array_remove(done, p_key), p_key) else array_remove(done, p_key) end)[1:100] where id = auth.uid();
  return case when found then 'ok' else 'person_weg' end;
end $$;

-- Das eigene Profil, neu mit den verbleibenden Tagen als Neumitglied
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days')
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- Eine Person speichern, wie bisher. Neu: 'neu' in den Rollen macht sie für 60 Tage zum Neumitglied, 'nicht_neu' nimmt es weg. Neumitglied ist keine Rolle für die Kontakte.
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin'] then return 'rolle_unbekannt'; end if;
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

create or replace function public.people() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'email', u.email, 'photo', p.photo,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'roles', p.roles, 'role', p.role, 'contacts', p.in_contacts, 'me', p.id = auth.uid(),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end)
    order by cardinality(coalesce(p.teams, array_remove(array[p.team], null))) > 0, lower(p.name), p.number) from public.profiles p join auth.users u on u.id = p.id) end
$$;

-- ---- Archiv: vergangene Trainings und Events, nur für Admins ----
create or replace function private.is_over(e public.events) returns boolean
language sql stable set search_path = '' as $$ select coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) < private.today() $$;

create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.title, e.place, e.starts_at, e.last_day, e.cancelled,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming) from public.events e where e.kind <> 'ref' and private.is_over(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;
-- Wer war dabei? Dazu alle, die man noch hinzufügen kann: das Team, bei Vereinsevents der ganze Verein.
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, team from public.trainings where p_type = 't' and id = p_id and ends_at <= now() union all select e.id, e.team from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where x.team is null or x.team = any (coalesce(p.teams, array[p.team])) or v.coming), '[]') end
$$;
-- Speichern, wer da war. Das zählt in der Statistik auf der Startseite.
create or replace function public.save_archive(p_type text, p_id bigint, p_people uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare wer uuid[] := coalesce(p_people, '{}');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if p_type = 't' then
    if not exists (select 1 from public.trainings where id = p_id and ends_at <= now() and decision is distinct from 'abgesagt') then return 'nicht_gefunden'; end if;
    insert into public.votes (training_id, user_id, coming) select p_id, id, true from public.profiles where id = any (wer)
    on conflict (training_id, user_id) do update set coming = true, updated_at = now() where not public.votes.coming;
    update public.votes set coming = false, updated_at = now() where training_id = p_id and coming and user_id <> all (wer);
  else
    if p_type is distinct from 'e' or not exists (select 1 from public.events e where e.id = p_id and e.kind <> 'ref' and not e.cancelled and private.is_over(e)) then return 'event_weg'; end if;
    insert into public.event_votes (event_id, user_id, coming) select p_id, id, true from public.profiles where id = any (wer)
    on conflict (event_id, user_id) do update set coming = true, updated_at = now() where not public.event_votes.coming;
    update public.event_votes set coming = false, updated_at = now() where event_id = p_id and coming and user_id <> all (wer);
  end if;
  return 'ok';
end $$;
-- Ein Training oder Event, das gar nicht stattgefunden hat, aus dem Archiv löschen
create or replace function public.remove_past(p_type text, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if p_type = 't' then delete from public.trainings where id = p_id and ends_at <= now();
  else delete from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e); end if;
  return case when found then 'ok' else 'event_weg' end;
end $$;

-- Tacho: zählt seit dem Beitritt. Hat ein Admin jemanden bei einem früheren Training nachgetragen, zählt es seit diesem.
create or replace function private.my_stats() returns json
language sql stable security definer set search_path = '' as $$
  with p as (select id, created_at, coalesce(teams, array[team]) as teams from public.profiles where id = auth.uid()),
    x as (select t.id, t.starts_at, coalesce(v.coming, false) as da from p join public.trainings t on t.team = any (p.teams) and t.ends_at <= now() and t.decision is distinct from 'abgesagt'
      left join public.votes v on v.training_id = t.id and v.user_id = p.id)
  select json_build_object('total', count(*), 'mine', count(*) filter (where da)) from x, p
  where x.starts_at >= greatest(least(p.created_at, (select min(starts_at) from x where da)), now() - interval '1 year')
$$;

-- Was zwei Jahre vorbei ist, löscht die Datenbank von selbst, immer wenn jemand ein Training oder Event erstellt
create or replace function private.cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trainings where ends_at < now() - interval '2 years';
  delete from public.events where starts_at < now() - interval '2 years';
  delete from private.tries where at < now() - interval '1 day';
  perform private.drop_page_photos();
  return null;
end $$;
drop trigger if exists aufraeumen on public.trainings;
drop trigger if exists aufraeumen on public.events;
create trigger aufraeumen after insert on public.trainings for each statement execute function private.cleanup();
create trigger aufraeumen after insert on public.events for each statement execute function private.cleanup();

-- ---- Seiten ----
-- Kurse und alle Seiten für Mitglieder, neu mit dem Datum der letzten Änderung
create or replace function public.courses() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object(
    'courses', (select coalesce(json_agg(json_build_object('id', id, 'title', title, 'place', place, 'starts_at', starts_at, 'link', link) order by starts_at, id), '[]') from public.events
      where kind = 'ref' and (starts_at at time zone 'Europe/Zurich')::date >= private.today()),
    'pages', (select coalesce(json_object_agg(key, data), '{}') from public.pages),
    'updated', (select coalesce(json_object_agg(key, updated_at), '{}') from public.pages)) end
$$;
-- Ein Bild für eine Seite hochladen. Es bleibt, solange ein Baustein darauf zeigt.
create or replace function public.add_page_photo(p_key text, p_data text) returns json
language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if not private.is_admin() then return json_build_object('r', 'kein_admin'); end if;
  if p_key is null or p_key not in ('ref', 'info', 'verband', 'neu') then return json_build_object('r', 'fehlt_event'); end if;
  if p_data is null or char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' then return json_build_object('r', 'foto'); end if;
  insert into public.pages (key, data) values (p_key, '{}') on conflict (key) do nothing;
  insert into private.photos (page, data) values (p_key, p_data) returning id into f;
  return json_build_object('r', 'ok', 'id', f);
end $$;
create or replace function public.save_page(p_key text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if p_key is null or p_key not in ('ref', 'js', 'info', 'verband', 'neu') or jsonb_typeof(p_data) is distinct from 'object' then return 'fehlt_event'; end if;
  if char_length(p_data::text) > 40000 then return 'text_lang'; end if;
  insert into public.pages (key, data) values (p_key, p_data) on conflict (key) do update set data = excluded.data, updated_at = now();
  perform private.drop_page_photos();
  return 'ok';
end $$;

revoke all on function public.be_new(boolean), public.tick_step(text, boolean), public.archive(int), public.archive_people(text, bigint), public.save_archive(text, bigint, uuid[]), public.remove_past(text, bigint),
  public.add_page_photo(text, text), private.today(), private.is_over(public.events), private.cleanup(), private.drop_page_photos() from public, anon, authenticated;
grant execute on function public.be_new(boolean), public.tick_step(text, boolean), public.archive(int), public.archive_people(text, bigint), public.save_archive(text, bigint, uuid[]), public.remove_past(text, bigint),
  public.add_page_photo(text, text) to authenticated;
notify pgrst, 'reload schema';

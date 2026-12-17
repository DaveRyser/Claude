-- Blackbucks, Schritt 4: Teams und Rollen direkt in der App vergeben
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

-- Jede Person kann in einem oder in beiden Teams sein und mehrere Rollen haben.
-- «role» bleibt die Stufe, die zählt: mitglied, coach, admin oder globaladmin.
alter table public.profiles add column if not exists teams text[];
alter table public.profiles add column if not exists roles text[] not null default '{}';
update public.profiles set teams = array[team] where teams is null;
update public.profiles set roles = array[role] where role in ('coach', 'admin') and roles = '{}';

-- In welchen Teams ist die angemeldete Person?
create or replace function private.my_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select coalesce(teams, array[team]) from public.profiles where id = auth.uid() $$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'globaladmin')) $$;

-- Für welche Teams darf sie Trainings verwalten? Coaches für ihre, Admins für beide. Leer bei Mitgliedern.
create or replace function private.coach_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select case when role in ('admin', 'globaladmin') then array['black', 'white'] when role = 'coach' then coalesce(teams, array[team]) end
   from public.profiles where id = auth.uid() $$;

-- Wer sieht was: die eigenen Teams, Admins beide
drop policy if exists "eigenes Team" on public.profiles;
drop policy if exists "eigenes Team" on public.trainings;
drop policy if exists "eigenes Team" on public.votes;
create policy "eigenes Team" on public.profiles for select to authenticated
  using (coalesce(teams, array[team]) && (select private.my_teams()) or (select private.is_admin()));
create policy "eigenes Team" on public.trainings for select to authenticated
  using (team = any ((select private.my_teams())::text[]) or (select private.is_admin()));
create policy "eigenes Team" on public.votes for select to authenticated
  using (exists (select 1 from public.trainings t where t.id = training_id));

-- Alle Personen, nur für Admins
create or replace function public.people() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select json_agg(json_build_object('id', id, 'name', name, 'number', number,
    'teams', coalesce(teams, array[team]), 'roles', roles, 'role', role, 'me', id = auth.uid()) order by lower(name), number) from public.profiles) end
$$;

-- Teams und Rollen einer Person setzen. Den Globaladmin kann niemand sonst ändern, und niemand nimmt sich selbst die Rolle Admin weg.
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
  -- Antworten für kommende Trainings eines Teams, in dem die Person nicht mehr ist, zählen nicht mehr
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and x.team <> all (p_teams);
  return 'ok';
end $$;

-- Wie bisher, neu für Personen in beiden Teams und für Admins
create or replace function public.vote(training bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if is_coming is null then return 'nicht_gefunden'; end if;
  select * into t from public.trainings where id = training and team = any (private.my_teams());
  if t.id is null then return 'nicht_gefunden'; end if;
  if t.decision = 'abgesagt' then return 'abgesagt'; end if;
  if now() >= private.closes_at(t.starts_at) then return 'zu_spaet'; end if;
  insert into public.votes (training_id, user_id, coming) values (training, auth.uid(), is_coming)
  on conflict (training_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;

create or replace function public.decide(training bigint, what text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training and team = any (private.coach_teams());
  if t.id is null or what not in ('zugesagt', 'abgesagt') then return 'nicht_gefunden'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  update public.trainings set decision = what, decided_by = auth.uid(), decided_at = now() where id = training;
  return 'ok';
end $$;

create or replace function public.add_trainings_for(p_team text, p_day date, p_from time, p_to time, p_place text, p_last date default null) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := private.check_training(p_day, p_from, p_to, p_place); s uuid := gen_random_uuid(); n int;
begin
  if private.coach_teams() is null or p_team is null or p_team <> all (private.coach_teams()) then return json_build_object('r', 'kein_coach'); end if;
  if r <> 'ok' then return json_build_object('r', r); end if;
  if p_last < p_day then return json_build_object('r', 'letztes'); end if;
  if p_last > p_day + 370 then return json_build_object('r', 'zu_weit'); end if;
  insert into public.trainings (team, starts_at, ends_at, place, series)
  select p_team, (d + p_from) at time zone 'Europe/Zurich', (d + p_to) at time zone 'Europe/Zurich', trim(p_place), s
  from generate_series(p_day::timestamp, coalesce(p_last, p_day)::timestamp, interval '7 days') d
  on conflict (team, starts_at) do nothing;
  get diagnostics n = row_count;
  return json_build_object('r', case when n = 0 then 'schon_da' else 'ok' end, 'n', n);
end $$;

create or replace function public.change_training(training bigint, p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; r text := private.check_training(p_day, p_from, p_to, p_place); moved boolean;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training and team = any (private.coach_teams());
  if t.id is null then return 'nicht_gefunden'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  if r <> 'ok' then return r; end if;
  moved := (t.starts_at at time zone 'Europe/Zurich')::date <> p_day;
  update public.trainings set starts_at = (p_day + p_from) at time zone 'Europe/Zurich', ends_at = (p_day + p_to) at time zone 'Europe/Zurich', place = trim(p_place),
    decision = case when moved then null else t.decision end where id = t.id;
  if moved then delete from public.votes where training_id = t.id; end if;
  return 'ok';
exception when unique_violation then return 'schon_da';
end $$;

create or replace function public.remove_training(training bigint, later boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; n int;
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  select * into t from public.trainings where id = training and team = any (private.coach_teams());
  if t.id is null then return json_build_object('r', 'nicht_gefunden'); end if;
  if now() >= t.starts_at then return json_build_object('r', 'vorbei'); end if;
  delete from public.trainings where team = t.team and (id = t.id or (later and series = t.series and starts_at > t.starts_at));
  get diagnostics n = row_count;
  return json_build_object('r', 'ok', 'n', n);
end $$;

-- Alles für die Startseite, für die gewünschten Teams. Läuft mit den Rechten der angemeldeten Person.
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', (select row_to_json(p) from (select name, number, team, role, coalesce(teams, array[team]) as teams, roles from public.profiles where id = auth.uid()) p),
    'manages', private.coach_teams(),
    'total', (select count(*) from public.trainings where ends_at > now() and team = any (p_teams)),
    'trainings', coalesce((select json_agg(x order by x.starts_at, x.team) from (
      select t.id, t.team, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
        private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
        now() < t.starts_at as before_start, t.team = any (private.my_teams()) as member,
        (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
        (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
        (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'coming', v.coming) order by p.name), '[]')
           from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where t.team = any (coalesce(p.teams, array[p.team]))) as people
      from public.trainings t where t.ends_at > now() and t.team = any (p_teams) order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x), '[]'))
$$;
create or replace function public.overview() returns json
language sql stable security invoker set search_path = '' as $$ select private.list_for(private.my_teams(), 5) $$;
create or replace function public.overview_more(how_many int) returns json
language sql stable security invoker set search_path = '' as $$ select private.list_for(private.my_teams(), how_many) $$;
-- Admins schauen ein Team einzeln an. Für alle anderen gelten immer die eigenen Teams.
create or replace function public.overview_team(p_team text, how_many int) returns json
language sql stable security invoker set search_path = '' as $$ select private.list_for(case when private.is_admin() then array[p_team] else private.my_teams() end, how_many) $$;

revoke all on function public.people(), public.set_person(uuid, text[], text[]), public.add_trainings_for(text, date, time, time, text, date), public.overview_team(text, int),
  private.list_for(text[], int), private.my_teams(), private.is_admin(), private.coach_teams() from public, anon, authenticated;
grant execute on function public.people(), public.set_person(uuid, text[], text[]), public.add_trainings_for(text, date, time, time, text, date), public.overview_team(text, int),
  private.list_for(text[], int), private.my_teams(), private.is_admin(), private.coach_teams() to authenticated;
notify pgrst, 'reload schema';

-- Blackbucks, Schritt 5: Teams verwalten, alle Rollen, Kontakte und die Startseite
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

-- Teams stehen neu in einer eigenen Tabelle, damit Admins sie erstellen und löschen können
create table if not exists public.teams (
  key text primary key,
  name text not null check (char_length(name) between 2 and 30),
  look text not null default 'verein' check (look in ('black', 'white', 'verein')),
  created_at timestamptz not null default now()
);
create unique index if not exists teams_name on public.teams (lower(name));
insert into public.teams (key, name, look, created_at)
select * from (values ('black', 'Team Black', 'black', now()), ('white', 'Team White', 'white', now() + interval '1 second')) v
where not exists (select 1 from public.teams);
alter table public.teams enable row level security;
revoke all on public.teams from public, anon, authenticated;
grant select on public.teams to authenticated;
drop policy if exists "alle Teams" on public.teams;
create policy "alle Teams" on public.teams for select to authenticated using (true);

-- Wird ein Team gelöscht, verschwinden seine Trainings, und seine Mitglieder haben kein Team mehr
alter table public.profiles drop constraint if exists profiles_team_check;
alter table public.profiles alter column team drop not null;
alter table public.profiles drop constraint if exists profiles_team_fkey;
alter table public.profiles add constraint profiles_team_fkey foreign key (team) references public.teams (key) on delete set null;
alter table public.profiles add column if not exists in_contacts boolean not null default false;
update public.profiles set roles = array_append(roles, role) where role in ('coach', 'admin') and not role = any (roles);
update public.profiles set teams = array[team] where teams is null and team is not null;
alter table public.trainings drop constraint if exists trainings_team_check;
alter table public.trainings drop constraint if exists trainings_team_fkey;
alter table public.trainings add constraint trainings_team_fkey foreign key (team) references public.teams (key) on delete cascade;

create or replace function private.my_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select coalesce(teams, array_remove(array[team], null)) from public.profiles where id = auth.uid() $$;

create or replace function private.coach_teams() returns text[]
language sql stable security definer set search_path = '' as
$$ select case when role in ('admin', 'globaladmin') then array(select key from public.teams order by created_at) when role = 'coach' then coalesce(teams, array_remove(array[team], null)) end
   from public.profiles where id = auth.uid() $$;

-- Sich selbst sieht man immer, auch ohne Team
drop policy if exists "eigenes Team" on public.profiles;
create policy "eigenes Team" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or coalesce(teams, array[team]) && (select private.my_teams()) or (select private.is_admin()));

-- Beitreten: wie bisher, das Team muss es geben
create or replace function public.join_club(code text, my_name text, my_number int, my_team text) returns text
language plpgsql security definer set search_path = '' as $$
declare c private.club;
begin
  if auth.uid() is null then return 'kein_login'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then return 'ok'; end if;
  if (select count(*) >= 30 or count(*) filter (where user_id = auth.uid()) >= 5
      from private.tries where at > now() - interval '1 hour') then return 'zu_viele'; end if;
  select * into c from private.club;
  if c.hash is null or code is null or c.hash <> encode(sha256(convert_to(c.salt || trim(code), 'UTF8')), 'hex') then
    insert into private.tries (user_id) values (auth.uid());
    return 'falsch';
  end if;
  if not exists (select 1 from public.teams where key = my_team) then return 'team_weg'; end if;
  insert into public.profiles (id, name, number, team, teams) values (auth.uid(), trim(my_name), my_number, my_team, array[my_team]);
  return 'ok';
end $$;

-- Eigenen Namen und eigene Trikotnummer ändern
create or replace function public.update_me(my_name text, my_number int) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(my_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(n) not between 2 and 40 then return 'name'; end if;
  if my_number not between 0 and 99 then return 'number'; end if;
  update public.profiles set name = n, number = my_number where id = auth.uid();
  return case when found then 'ok' else 'person_weg' end;
end $$;

-- Für Admins: alle Personen. Wer noch kein Team hat, steht zuoberst.
create or replace function public.people() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'email', u.email,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'roles', p.roles, 'role', p.role, 'contacts', p.in_contacts, 'me', p.id = auth.uid())
    order by cardinality(coalesce(p.teams, array_remove(array[p.team], null))) > 0, lower(p.name), p.number) from public.profiles p join auth.users u on u.id = p.id) end
$$;

-- Eine Person speichern. Den Globaladmin kann niemand sonst ändern, und niemand nimmt sich selbst die Rolle Admin weg.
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
  -- Antworten für kommende Trainings eines Teams, in dem die Person nicht mehr ist, zählen nicht mehr
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and x.team <> all (p_teams);
  return 'ok';
end $$;

create or replace function public.add_team(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 30 then return 'teamname'; end if;
  if (select count(*) from public.teams) >= 12 then return 'genug_teams'; end if;
  insert into public.teams (key, name) values ('t' || left(replace(gen_random_uuid()::text, '-', ''), 10), n);
  return 'ok';
exception when unique_violation then return 'team_gibt_es';
end $$;

create or replace function public.remove_team(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if not exists (select 1 from public.teams where key = p_key) then return 'team_weg'; end if;
  if (select count(*) from public.teams) < 2 then return 'letztes_team'; end if;
  update public.profiles p set teams = array_remove(coalesce(p.teams, array[p.team]), p_key),
    team = case when p.team = p_key then (array_remove(coalesce(p.teams, array[p.team]), p_key))[1] else p.team end
  where p_key = any (coalesce(p.teams, array[p.team]));
  delete from public.teams where key = p_key;
  return 'ok';
end $$;

-- Tacho: Trainings der eigenen Teams seit dem Beitritt, höchstens ein Jahr zurück, ohne abgesagte
create or replace function private.my_stats() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('total', count(t.id), 'mine', count(v.coming) filter (where v.coming))
  from public.profiles p
  join public.trainings t on t.team = any (coalesce(p.teams, array[p.team])) and t.ends_at <= now() and t.decision is distinct from 'abgesagt'
    and t.starts_at >= greatest(p.created_at, now() - interval '1 year')
  left join public.votes v on v.training_id = t.id and v.user_id = p.id
  where p.id = auth.uid()
$$;

-- Kontakte aus dem ganzen Verein, nur für Mitglieder: Name, Nummer und Ämtli
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(json_build_object('name', p.name, 'number', p.number, 'roles', p.roles,
    'look', coalesce((select look from public.teams where key = p.team), 'verein')) order by lower(p.name)) from public.profiles p where p.in_contacts), '[]') end
$$;

-- Trainings als Karten. Läuft mit den Rechten der angemeldeten Person.
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.team = any (private.my_teams()) as member,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where t.team = any (coalesce(p.teams, array[p.team]))) as people
    from public.trainings t where t.ends_at > now() and t.team = any (p_teams) order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;

-- Alles für die App auf einmal
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', (select row_to_json(p) from (select name, number, team, role, coalesce(teams, array_remove(array[team], null)) as teams, roles from public.profiles where id = auth.uid()) p),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and team = any (p_teams)),
    'trainings', private.cards(p_teams, how_many),
    'coaches', (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'roles', p.roles, 'teams', coalesce(p.teams, array[p.team])) order by not 'coach' = any (p.roles), lower(p.name)), '[]')
      from public.profiles p where p.roles && array['coach', 'spielervertretung'] and coalesce(p.teams, array[p.team]) && private.my_teams()),
    'contacts', private.contacts())
$$;

revoke all on function public.update_me(text, int), public.save_person(uuid, text[], text[], boolean), public.add_team(text), public.remove_team(text),
  private.my_stats(), private.contacts(), private.cards(text[], int) from public, anon, authenticated;
grant execute on function public.update_me(text, int), public.save_person(uuid, text[], text[], boolean), public.add_team(text), public.remove_team(text),
  private.my_stats(), private.contacts(), private.cards(text[], int) to authenticated;
notify pgrst, 'reload schema';

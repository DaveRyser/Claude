-- Blackbucks, Schritt 13: Coaches planen Trainings für alle Teams, Archiv und Präsenz-Statistik für Coaches
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('public.delete_person(uuid)') is null then
    raise exception 'Zuerst den Text von Schritt 12 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Ausgefüllt: ein Coach oder Admin hat im Archiv bestätigt, wer da war. Nur solche Trainings zählen in der Präsenz. ----
alter table public.trainings add column if not exists checked_at timestamptz;
alter table public.trainings add column if not exists checked_by uuid references public.profiles (id) on delete set null;

-- ---- Trainings: alle Coaches dürfen sie für alle Teams planen, ändern, zu- und absagen, damit z.B. Black mit White trainieren kann ----
create or replace function private.can_train(p_teams text[]) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(cardinality(p_teams) > 0, false) and (private.is_admin() or private.coach_teams() is not null) $$;
-- Archiv und Statistik: Coaches nur für ihre eigenen Teams, Admins für alle
create or replace function private.own_team(p_team text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or coalesce(p_team = any (private.coach_teams()), false) $$;
create or replace function private.archive_ok(p_type text, p_id bigint) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or (p_type = 't' and exists (select 1 from public.trainings where id = p_id and teams && coalesce(private.coach_teams(), '{}'))) $$;

-- Sehen: wer in einem der Teams ist, alle Coaches und Admins
drop policy if exists "eigenes Team" on public.trainings;
create policy "eigenes Team" on public.trainings for select to authenticated
  using (teams && (select private.my_teams()) or (select private.is_admin()) or (select private.coach_teams()) is not null);

-- Karten: Coaches sehen auch die Trainings anderer Teams, wenn sie das Team oben wählen
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.teams, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.teams && private.my_teams() as member, private.can_train(t.teams) as can,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team])) as people
    from public.trainings t where t.ends_at > now() and t.teams && p_teams and private.my_teams() is not null
      and (t.teams && private.my_teams() or private.is_admin() or private.coach_teams() is not null)
    order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;
-- Ein Team anschauen: Admins und Coaches jedes Team, alle anderen ihre eigenen
create or replace function public.overview_team(p_team text, how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select private.list_for(case when private.is_admin() or private.coach_teams() is not null then array[p_team] else private.my_teams() end, how_many) $$;
create or replace function public.decide(training bigint, what text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training;
  if t.id is null or not private.can_train(t.teams) or what not in ('zugesagt', 'abgesagt') then return 'nicht_gefunden'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  update public.trainings set decision = what, decided_by = auth.uid(), decided_at = now() where id = training;
  return 'ok';
end $$;
create or replace function public.change_training(training bigint, p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training;
  if t.id is null or not private.can_train(t.teams) then return 'nicht_gefunden'; end if;
  return public.change_training_for(training, t.teams, p_day, p_from, p_to, p_place);
end $$;
create or replace function public.change_training_for(training bigint, p_teams text[], p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; r text := private.check_training(p_day, p_from, p_to, p_place); moved boolean; s timestamptz := (p_day + p_from) at time zone 'Europe/Zurich';
  nt text[] := array(select key from public.teams where key = any (p_teams) order by created_at);
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training for update;
  if t.id is null or not private.can_train(t.teams) then return 'nicht_gefunden'; end if;
  if cardinality(nt) = 0 then return 'teams_leer'; end if;
  if cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return 'team_weg'; end if;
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
  if t.id is null or not private.can_train(t.teams) then return json_build_object('r', 'nicht_gefunden'); end if;
  if now() >= t.starts_at then return json_build_object('r', 'vorbei'); end if;
  delete from public.trainings where (id = t.id or (later and series = t.series and starts_at > t.starts_at)) and private.can_train(teams);
  get diagnostics n = row_count;
  return json_build_object('r', 'ok', 'n', n);
end $$;
create or replace function public.add_trainings_teams(p_teams text[], p_day date, p_from time, p_to time, p_place text, p_last date default null) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := private.check_training(p_day, p_from, p_to, p_place); s uuid := gen_random_uuid(); n int;
  nt text[] := array(select key from public.teams where key = any (p_teams) order by created_at);
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if cardinality(nt) = 0 or cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return json_build_object('r', 'kein_coach'); end if;
  if not private.can_train(nt) then return json_build_object('r', 'kein_coach'); end if;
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
-- Archiv der Admins: neu mit «ausgefüllt»
create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled, t.checked_at is not null as checked,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled, null::boolean,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming) from public.events e where e.kind <> 'ref' and private.is_over(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;
-- Archiv eines Teams, nur Trainings: für Coaches dieses Teams und Admins
create or replace function public.archive_team(p_team text, how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      t.checked_at is not null as checked, (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes
    from public.trainings t where t.ends_at <= now() and p_team = any (t.teams))
  select case when private.own_team(p_team) then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.id), '[]') from (select * from a order by starts_at desc, id limit least(greatest(coalesce(how_many, 3), 1), 400)) x)) end
$$;
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.archive_ok(p_type, p_id) then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, teams from public.trainings where p_type = 't' and id = p_id and ends_at <= now()
      union all select e.id, e.teams from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where private.invited(x.teams, p) or v.coming), '[]') end
$$;
-- Speichern im Archiv: Coaches für Trainings ihrer Teams. Ein Training gilt danach als ausgefüllt.
create or replace function public.save_archive(p_type text, p_id bigint, p_people uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare wer uuid[] := coalesce(p_people, '{}');
begin
  if not private.archive_ok(p_type, p_id) then return case when private.coach_teams() is null then 'kein_admin' else 'nicht_gefunden' end; end if;
  if p_type = 't' then
    if not exists (select 1 from public.trainings where id = p_id and ends_at <= now() and decision is distinct from 'abgesagt') then return 'nicht_gefunden'; end if;
    insert into public.votes (training_id, user_id, coming) select p_id, id, true from public.profiles where id = any (wer)
    on conflict (training_id, user_id) do update set coming = true, updated_at = now() where not public.votes.coming;
    update public.votes set coming = false, updated_at = now() where training_id = p_id and coming and user_id <> all (wer);
    update public.trainings set checked_at = now(), checked_by = auth.uid() where id = p_id;
  else
    if p_type is distinct from 'e' or not exists (select 1 from public.events e where e.id = p_id and e.kind <> 'ref' and not e.cancelled and private.is_over(e)) then return 'event_weg'; end if;
    insert into public.event_votes (event_id, user_id, coming) select p_id, id, true from public.profiles where id = any (wer)
    on conflict (event_id, user_id) do update set coming = true, updated_at = now() where not public.event_votes.coming;
    update public.event_votes set coming = false, updated_at = now() where event_id = p_id and coming and user_id <> all (wer);
  end if;
  return 'ok';
end $$;
create or replace function public.remove_past(p_type text, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.archive_ok(p_type, p_id) then return case when private.coach_teams() is null then 'kein_admin' else 'event_weg' end; end if;
  if p_type = 't' then delete from public.trainings where id = p_id and ends_at <= now();
  else delete from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e); end if;
  return case when found then 'ok' else 'event_weg' end;
end $$;
-- Präsenz eines Teams: wie oft war jemand da, gezählt nur in ausgefüllten Trainings seit p_since und seit dem Beitritt.
-- Coaches sehen nur ihre eigenen Teams. Jede Person sieht ihre eigene Zahl weiterhin auf der Startseite.
create or replace function public.team_stats(p_team text, p_since date) returns json
language sql stable security definer set search_path = '' as $$
  with ok as (select private.own_team(p_team) and p_since is not null as ok),
    t as (select id, starts_at, checked_at is not null as checked from public.trainings, ok
      where ok.ok and p_team = any (teams) and ends_at <= now() and decision is distinct from 'abgesagt'
        and starts_at >= greatest(p_since, (now() - interval '2 years')::date) at time zone 'Europe/Zurich'),
    p as (select id, name, number, photo, created_at from public.profiles, ok where ok.ok and blocked_at is null and p_team = any (coalesce(teams, array[team]))),
    x as (select p.id, t.starts_at, coalesce(v.coming, false) as da from p join t on t.checked left join public.votes v on v.training_id = t.id and v.user_id = p.id),
    s as (select p.id, p.name, p.number, p.photo,
        count(x.starts_at) filter (where x.starts_at >= least(p.created_at, (select min(y.starts_at) from x y where y.id = p.id and y.da))) as total,
        count(x.starts_at) filter (where x.da) as there
      from p left join x on x.id = p.id group by p.id, p.name, p.number, p.photo, p.created_at)
  select case when (select ok from ok) then json_build_object(
    'checked', (select count(*) from t where checked), 'open', (select count(*) from t where not checked),
    'people', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'number', number, 'photo', photo, 'there', there, 'total', total)
      order by case when total > 0 then there::numeric / total end desc nulls last, there desc, lower(name)), '[]') from s)) end
$$;
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 13)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function private.can_train(text[]), private.own_team(text), private.archive_ok(text, bigint), public.archive_team(text, int), public.team_stats(text, date) from public, anon, authenticated;
grant execute on function public.archive_team(text, int), public.team_stats(text, date) to authenticated;
notify pgrst, 'reload schema';

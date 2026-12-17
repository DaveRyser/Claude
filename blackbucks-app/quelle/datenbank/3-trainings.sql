-- Blackbucks, Schritt 3: Coaches erstellen, ändern und löschen Trainings
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

-- Trainings, die zusammen erstellt wurden, gehören zu einer Serie. Die Testtrainings werden pro Team zu einer Serie.
alter table public.trainings add column if not exists series uuid;
update public.trainings set series = md5('test-' || team)::uuid where series is null;

-- Anmeldeschluss in Schweizer Zeit: 12:00 am Trainingstag. Beginnt das Training vor 18:00, gilt 12:00 am Vortag.
create or replace function private.closes_at(starts timestamptz) returns timestamptz
language sql stable set search_path = '' as
$$ select (date_trunc('day', starts at time zone 'Europe/Zurich')
     + case when (starts at time zone 'Europe/Zurich')::time < '18:00' then interval '-12 hours' else interval '12 hours' end) at time zone 'Europe/Zurich' $$;

-- Für welches Team darf die angemeldete Person Trainings verwalten? Leer, wenn sie kein Coach ist.
create or replace function private.coach_team() returns text
language sql stable security definer set search_path = '' as
$$ select team from public.profiles where id = auth.uid() and role in ('coach', 'admin', 'globaladmin') $$;

-- Stimmen die Angaben? Gibt 'ok' oder den Grund zurück.
create or replace function private.check_training(p_day date, p_from time, p_to time, p_place text) returns text
language sql stable set search_path = '' as
$$ select case
     when p_day is null or p_from is null or p_to is null then 'fehlt'
     when p_to <= p_from then 'zeit'
     when char_length(trim(coalesce(p_place, ''))) not between 2 and 80 then 'ort'
     when (p_day + p_from) at time zone 'Europe/Zurich' <= now() then 'vergangen'
     when p_day > current_date + 400 then 'zu_weit'
     else 'ok' end $$;

-- Ein Training erstellen, oder jede Woche eines bis zum letzten Datum
create or replace function public.add_trainings(p_day date, p_from time, p_to time, p_place text, p_last date default null) returns json
language plpgsql security definer set search_path = '' as $$
declare my text := private.coach_team(); r text := private.check_training(p_day, p_from, p_to, p_place); s uuid := gen_random_uuid(); n int;
begin
  if my is null then return json_build_object('r', 'kein_coach'); end if;
  if r <> 'ok' then return json_build_object('r', r); end if;
  if p_last < p_day then return json_build_object('r', 'letztes'); end if;
  if p_last > p_day + 370 then return json_build_object('r', 'zu_weit'); end if;
  insert into public.trainings (team, starts_at, ends_at, place, series)
  select my, (d + p_from) at time zone 'Europe/Zurich', (d + p_to) at time zone 'Europe/Zurich', trim(p_place), s
  from generate_series(p_day::timestamp, coalesce(p_last, p_day)::timestamp, interval '7 days') d
  on conflict (team, starts_at) do nothing;
  get diagnostics n = row_count;
  return json_build_object('r', case when n = 0 then 'schon_da' else 'ok' end, 'n', n);
end $$;

-- Ein Training ändern. Bei einem neuen Datum gelten die alten Antworten nicht mehr.
create or replace function public.change_training(training bigint, p_day date, p_from time, p_to time, p_place text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; r text := private.check_training(p_day, p_from, p_to, p_place); moved boolean;
begin
  if private.coach_team() is null then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training and team = private.coach_team();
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

-- Ein Training löschen, auf Wunsch mit allen späteren derselben Serie
create or replace function public.remove_training(training bigint, later boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare t public.trainings; n int;
begin
  if private.coach_team() is null then return json_build_object('r', 'kein_coach'); end if;
  select * into t from public.trainings where id = training and team = private.coach_team();
  if t.id is null then return json_build_object('r', 'nicht_gefunden'); end if;
  if now() >= t.starts_at then return json_build_object('r', 'vorbei'); end if;
  delete from public.trainings where team = t.team and (id = t.id or (later and series = t.series and starts_at > t.starts_at));
  get diagnostics n = row_count;
  return json_build_object('r', 'ok', 'n', n);
end $$;

-- Alles für die Startseite, neu mit Anmeldeschluss und Serie. Läuft mit den Rechten der angemeldeten Person.
create or replace function private.list(how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', (select row_to_json(p) from (select name, number, team, role from public.profiles where id = auth.uid()) p),
    'total', (select count(*) from public.trainings where ends_at > now()),
    'trainings', coalesce((select json_agg(x order by x.starts_at) from (
      select t.id, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
        private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
        now() < t.starts_at as before_start,
        (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
        (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
        (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'coming', v.coming) order by p.name), '[]')
           from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id) as people
      from public.trainings t where t.ends_at > now() order by t.starts_at limit least(greatest(coalesce(how_many, 5), 1), 60)) x), '[]'))
$$;
create or replace function public.overview() returns json
language sql stable security invoker set search_path = '' as $$ select private.list(5) $$;
create or replace function public.overview_more(how_many int) returns json
language sql stable security invoker set search_path = '' as $$ select private.list(how_many) $$;

revoke all on function public.add_trainings(date, time, time, text, date), public.change_training(bigint, date, time, time, text), public.remove_training(bigint, boolean),
  public.overview_more(int), private.list(int), private.coach_team(), private.check_training(date, time, time, text) from public, anon, authenticated;
grant execute on function public.add_trainings(date, time, time, text, date), public.change_training(bigint, date, time, time, text), public.remove_training(bigint, boolean),
  public.overview_more(int), private.list(int) to authenticated;
notify pgrst, 'reload schema';

select 'Schritt 3 ist fertig' as "Ergebnis", count(*) as "Trainings in der Datenbank" from public.trainings;

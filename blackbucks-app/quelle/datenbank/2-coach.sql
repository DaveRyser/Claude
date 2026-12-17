-- Blackbucks, Schritt 2: Coaches können Trainings zusagen und absagen
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

alter table public.trainings add column if not exists decision text check (decision in ('zugesagt', 'abgesagt'));
alter table public.trainings add column if not exists decided_by uuid references public.profiles (id) on delete set null;
alter table public.trainings add column if not exists decided_at timestamptz;

-- Was gilt im Moment? Bis 12:00 offen. Danach findet es ab 10 Zusagen statt, oder wenn der Coach zusagt,
-- oder wenn er bis 18:00 nichts sagt. Eine Absage gilt immer.
create or replace function private.status(starts timestamptz, decision text, yes bigint, moment timestamptz) returns text
language sql stable set search_path = '' as
$$ select case
     when decision = 'abgesagt' then 'abgesagt'
     when moment < private.closes_at(starts) then 'offen'
     when decision = 'zugesagt' or yes >= 10 or moment >= private.closes_at(starts) + interval '6 hours' then 'statt'
     else 'wartet' end $$;

-- Zusagen, absagen oder den Entscheid zurücknehmen (what ist dann leer). Nur Coaches und Admins, nur im eigenen Team, nur vor Beginn.
create or replace function public.decide(training bigint, what text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role in ('coach', 'admin', 'globaladmin')) then return 'kein_coach'; end if;
  select * into t from public.trainings where id = training and team = private.my_team();
  if t.id is null or what not in ('zugesagt', 'abgesagt') then return 'nicht_gefunden'; end if;
  if now() >= t.starts_at then return 'vorbei'; end if;
  update public.trainings set decision = what, decided_by = auth.uid(), decided_at = now() where id = training;
  return 'ok';
end $$;

-- Wie bisher, neu: Für ein abgesagtes Training kann man sich nicht mehr an- oder abmelden.
create or replace function public.vote(training bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.trainings;
begin
  if is_coming is null then return 'nicht_gefunden'; end if;
  select * into t from public.trainings where id = training and team = private.my_team();
  if t.id is null then return 'nicht_gefunden'; end if;
  if t.decision = 'abgesagt' then return 'abgesagt'; end if;
  if now() >= private.closes_at(t.starts_at) then return 'zu_spaet'; end if;
  insert into public.votes (training_id, user_id, coming) values (training, auth.uid(), is_coming)
  on conflict (training_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;

-- Wie bisher, neu mit dem Stand jedes Trainings
create or replace function public.overview() returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', (select row_to_json(p) from (select name, number, team, role from public.profiles where id = auth.uid()) p),
    'trainings', coalesce((select json_agg(x order by x.starts_at) from (
      select t.id, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open,
        private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
        now() < t.starts_at as before_start,
        (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
        (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'coming', v.coming) order by p.name), '[]')
           from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id) as people
      from public.trainings t where t.ends_at > now() order by t.starts_at limit 5) x), '[]'))
$$;

revoke all on function public.decide(bigint, text), private.status(timestamptz, text, bigint, timestamptz) from public, anon;
grant execute on function public.decide(bigint, text), private.status(timestamptz, text, bigint, timestamptz) to authenticated;
notify pgrst, 'reload schema';

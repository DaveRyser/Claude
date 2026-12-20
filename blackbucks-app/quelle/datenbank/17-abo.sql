-- Blackbucks, Schritt 17: Kalender-Abo. Jede Person bekommt einen eigenen, geheimen Link für ihren Kalender.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Danach braucht es noch die Funktion «kalender» (eigener Text, wie bei «push»).

do $$ begin
  if to_regprocedure('private.kalender_ok(text)') is null then
    raise exception 'Zuerst den Text von Schritt 16 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Die geheimen Links. Nur über die Funktionen unten erreichbar, nie direkt. ----
-- Wird eine Person gelöscht, ist auch ihr Link weg.
create table if not exists private.abos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table private.abos enable row level security;
revoke all on private.abos from public, anon, authenticated;

-- Den eigenen Link holen. Gibt es noch keinen, oder will man einen neuen (p_neu), entsteht einer. Der alte geht dann nicht mehr.
create or replace function public.abo_link(p_neu boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if auth.uid() is null or private.my_teams() is null then return null; end if;
  if not p_neu then select token into t from private.abos where user_id = auth.uid(); end if;
  if t is null then
    t := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into private.abos (user_id, token) values (auth.uid(), t)
      on conflict (user_id) do update set token = excluded.token, created_at = now();
  end if;
  return t;
end $$;

-- Für die Funktion «kalender»: die Termine zu einem Link. Sie verbindet sich direkt mit der Datenbank, über die App kommt niemand hierhin.
-- Trainings der eigenen Teams und Events der eigenen Teams und des Vereins, ohne Refkurse. Von 60 Tagen zurück bis gut ein Jahr voraus.
-- Abgesagte bleiben drin und sind als abgesagt markiert. Gesperrte bekommen nichts. Keine Namen von Personen.
create or replace function private.abo_feed(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  with a as (select coalesce(p.teams, array_remove(array[p.team], null)) as teams from private.abos a join public.profiles p on p.id = a.user_id
             where a.token = p_token and p_token ~ '^[0-9a-f]{64}$' and p.blocked_at is null)
  select json_build_object(
    'teams', (select coalesce(json_object_agg(k.key, k.name), '{}') from public.teams k),
    'trainings', (select coalesce(json_agg(json_build_object('id', x.id, 'teams', coalesce(x.teams, array[x.team]), 'place', x.place, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'closes_at', private.closes_at(x.starts_at), 'cancelled', x.decision is not distinct from 'abgesagt') order by x.starts_at, x.id), '[]')
      from public.trainings x where coalesce(x.teams, array[x.team]) && a.teams and x.starts_at > now() - interval '60 days' and x.starts_at < now() + interval '400 days'),
    'events', (select coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'place', e.place, 'starts_at', e.starts_at, 'last_day', e.last_day, 'about', e.about,
        'cancelled', e.cancelled) order by e.starts_at, e.id), '[]')
      from public.events e where e.kind <> 'ref' and (e.teams is null or e.teams && a.teams)
        and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date - 60 and e.starts_at < now() + interval '400 days'))
  from a
$$;

revoke all on function public.abo_link(boolean), private.abo_feed(text) from public, anon, authenticated;
grant execute on function public.abo_link(boolean) to authenticated;

-- ---- Die App erkennt an der Zahl, dass es das Abo gibt ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 17)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
notify pgrst, 'reload schema';

-- Blackbucks, Schritt 14: Push-Nachrichten
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Danach braucht es noch die Funktion «push» unter «Edge Functions» (eigener Text). Sie verschickt die Nachrichten.

do $$ begin
  if to_regprocedure('public.team_stats(text, date)') is null then
    raise exception 'Zuerst den Text von Schritt 13 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Geräte: jedes Handy mit eingeschalteten Push-Nachrichten. Nur über Funktionen erreichbar. ----
create table if not exists private.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  ok_at timestamptz
);
create index if not exists push_subs_user on private.push_subs (user_id);
alter table private.push_subs enable row level security;

-- Schlüssel: cron_key kennt nur die Datenbank, die Funktion «push» bekommt ihn bei jedem Aufruf mit.
-- Die VAPID-Schlüssel erzeugt die Funktion beim ersten Mal selbst. Der private Teil verlässt Supabase nie.
create table if not exists private.push_config (
  id int primary key default 1 check (id = 1),
  cron_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_public text,
  vapid_private text,
  test_prefix text
);
insert into private.push_config (id) values (1) on conflict (id) do nothing;
alter table private.push_config enable row level security;

-- Wer welche Nachricht schon bekommen hat: jede Erinnerung nur einmal
create table if not exists private.push_log (
  kind text not null,
  ref bigint not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (kind, ref, user_id)
);
alter table private.push_log enable row level security;
-- Testnachrichten aus dem Profil
create table if not exists private.push_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table private.push_queue enable row level security;

-- Events: eine Push-Nachricht pro Event, mit Zeit und Text
alter table public.events add column if not exists push_at timestamptz;
alter table public.events add column if not exists push_text text;
alter table public.events add column if not exists push_sent_at timestamptz;

-- Nur echte Push-Dienste (Google, Mozilla, Apple, Microsoft). So kann niemand die Funktion an eine fremde Adresse schicken lassen.
create or replace function private.push_host_ok(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[!-~]{8,}$', false)
    or coalesce(starts_with(p, (select test_prefix from private.push_config where id = 1)), false)
$$;
create or replace function private.push_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null)
$$;

-- ---- Für die App ----
-- Ein Handy anmelden. Dieselbe Adresse auf einem anderen Konto gehört danach dem neuen Konto.
create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns text
language plpgsql security definer set search_path = '' as $$
declare k text := rtrim(coalesce(p_p256dh, ''), '='); a text := rtrim(coalesce(p_auth, ''), '=');
begin
  if not private.push_member() then return 'kein_profil'; end if;
  if p_endpoint is null or char_length(p_endpoint) > 1000 or not private.push_host_ok(p_endpoint) then return 'push_ungueltig'; end if;
  if k !~ '^B[A-Za-z0-9_-]{86}$' or a !~ '^[A-Za-z0-9_-]{22}$' then return 'push_ungueltig'; end if;
  insert into private.push_subs (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, k, a)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from private.push_subs where user_id = auth.uid() and endpoint <> p_endpoint
    and id not in (select id from private.push_subs where user_id = auth.uid() and endpoint <> p_endpoint order by created_at desc, id desc limit 9);
  return 'ok';
end $$;
create or replace function public.delete_push(p_endpoint text) returns text
language sql security definer set search_path = '' as $$
  with d as (delete from private.push_subs where endpoint = p_endpoint and user_id = auth.uid() returning 1) select 'ok' $$;
-- Für die App: der öffentliche Schlüssel und ob dieses Handy angemeldet ist
create or replace function public.push_state(p_endpoint text) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.push_member() then json_build_object('key', (select vapid_public from private.push_config where id = 1),
    'here', exists (select 1 from private.push_subs where endpoint = p_endpoint and user_id = auth.uid()),
    'devices', (select count(*) from private.push_subs where user_id = auth.uid())) end
$$;
-- Testnachricht an die eigenen Handys, höchstens eine pro Minute
create or replace function public.push_test() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_member() then return 'kein_profil'; end if;
  if not exists (select 1 from private.push_subs where user_id = auth.uid()) then return 'push_kein_geraet'; end if;
  if exists (select 1 from private.push_queue where user_id = auth.uid() and created_at > now() - interval '1 minute') then return 'push_warte'; end if;
  insert into private.push_queue (user_id, title, body) values (auth.uid(), 'Blackbucks App', 'Push-Nachrichten sind eingeschaltet. So sieht eine Nachricht aus.');
  return 'ok';
end $$;
-- Push-Nachricht eines Events: wer das Event ändern darf, plant sie. Eine pro Event, danach nicht mehr änderbar.
create or replace function public.save_event_push(p_id bigint, p_on boolean, p_at timestamptz, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; t text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into e from public.events where id = p_id and kind <> 'ref' for update;
  if e.id is null or not private.can_teams(e.teams) then return 'event_weg'; end if;
  if e.push_sent_at is not null then return 'push_schon'; end if;
  if not coalesce(p_on, false) then
    update public.events set push_at = null, push_text = null where id = e.id;
    return 'ok';
  end if;
  if char_length(t) not between 2 and 160 then return 'push_text'; end if;
  if p_at is null or p_at < now() + interval '1 minute' then return 'push_zeit'; end if;
  if p_at > coalesce((e.last_day + 1) at time zone 'Europe/Zurich', e.starts_at + interval '1 day') or p_at > now() + interval '400 days' then return 'push_spaet'; end if;
  update public.events set push_at = date_trunc('minute', p_at), push_text = t where id = e.id;
  return 'ok';
end $$;

-- Events für die App: wer das Event ändern darf, sieht die geplante Push-Nachricht
create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, private.can_teams(e.teams) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait,
      case when private.can_teams(e.teams) then json_build_object('at', e.push_at, 'text', e.push_text, 'sent', e.push_sent_at) end as push
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

-- Jetzt. Im Test lässt sich die Zeit verschieben, sonst ist es einfach now().
create or replace function private.push_now() returns timestamptz
language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.push_now', true), '')::timestamptz, now()) $$;

-- ---- Für die Funktion «push». Sie verbindet sich direkt mit der Datenbank, über die App kommt niemand an diese Funktionen. ----
-- Was jetzt fällig ist. Trainings: um 11:00, eine Stunde vor dem Anmeldeschluss, an alle Eingeladenen ohne Antwort.
create or replace function private.push_due() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select vapid_public is null from private.push_config where id = 1)
    or exists (select 1 from public.trainings t where t.decision is distinct from 'abgesagt' and private.push_now() >= private.closes_at(t.starts_at) - interval '1 hour' and private.push_now() < private.closes_at(t.starts_at)
      and exists (select 1 from public.profiles p join private.push_subs s on s.user_id = p.id where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team])
        and not exists (select 1 from public.votes v where v.training_id = t.id and v.user_id = p.id)
        and not exists (select 1 from private.push_log l where l.kind = 't' and l.ref = t.id and l.user_id = p.id)))
    or exists (select 1 from public.events e where e.push_at <= private.push_now() and e.push_sent_at is null and e.push_text is not null)
    or exists (select 1 from private.push_queue q where q.sent_at is null)
$$;
-- Holt die fälligen Nachrichten und merkt sie als verschickt. Jede Nachricht geht an alle Handys der Person.
create or replace function private.push_claim(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
declare c private.push_config; m json;
begin
  select * into c from private.push_config where id = 1;
  if p_key is null or p_key is distinct from c.cron_key then return null; end if;
  with t as (
      select t.id, t.teams, private.closes_at(t.starts_at) as closes from public.trainings t
      where t.decision is distinct from 'abgesagt' and private.push_now() >= private.closes_at(t.starts_at) - interval '1 hour' and private.push_now() < private.closes_at(t.starts_at)),
    tl as (
      insert into private.push_log (kind, ref, user_id)
      select 't', t.id, p.id from t join public.profiles p on p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team])
      where not exists (select 1 from public.votes v where v.training_id = t.id and v.user_id = p.id) and exists (select 1 from private.push_subs s where s.user_id = p.id)
      on conflict do nothing returning ref, user_id),
    ev as (
      update public.events e set push_sent_at = now()
      where e.push_at <= private.push_now() and e.push_sent_at is null and e.push_text is not null
      returning e.id, e.teams, e.title, e.push_text, e.cancelled, e.kind, e.push_at, coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) as last),
    el as (
      insert into private.push_log (kind, ref, user_id)
      select 'e', ev.id, p.id from ev join public.profiles p on private.invited(ev.teams, p)
      where not ev.cancelled and ev.kind <> 'ref' and ev.push_at > private.push_now() - interval '1 day' and ev.last >= private.today()
        and exists (select 1 from private.push_subs s where s.user_id = p.id)
      on conflict do nothing returning ref, user_id),
    q as (
      update private.push_queue set sent_at = now() where sent_at is null returning id, user_id, title, body, created_at),
    msg as (
      select tl.user_id, 'Blackbucks App | meld dich an!' as title,
        'Hey ' || coalesce(nullif(p.first_name, ''), split_part(p.name, ' ', 1)) || ', melde dich noch für das Training an! Mir fröiie üs uf di!' as body,
        't' || tl.ref as tag, greatest(60, extract(epoch from (t.closes - private.push_now()))::int) as ttl
      from tl join t on t.id = tl.ref join public.profiles p on p.id = tl.user_id
      union all
      select el.user_id, left('Blackbucks App | ' || ev.title, 80), ev.push_text, 'e' || el.ref, 43200 from el join ev on ev.id = el.ref
      union all
      select q.user_id, q.title, q.body, 'q' || q.id, 3600 from q where q.created_at > now() - interval '1 hour')
  select coalesce(json_agg(json_build_object('sub', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'title', msg.title, 'body', msg.body, 'tag', msg.tag, 'ttl', msg.ttl) order by s.id), '[]') into m
  from msg join private.push_subs s on s.user_id = msg.user_id;
  return json_build_object('vapid', case when c.vapid_public is not null then json_build_object('pub', c.vapid_public, 'jwk', c.vapid_private::json) end, 'messages', m);
end $$;
-- Die Funktion legt die VAPID-Schlüssel einmal ab. Gibt es sie schon, gelten die bestehenden.
create or replace function private.push_set_vapid(p_key text, p_pub text, p_jwk text) returns json
language plpgsql security definer set search_path = '' as $$
declare c private.push_config;
begin
  select * into c from private.push_config where id = 1 for update;
  if p_key is null or p_key is distinct from c.cron_key then return null; end if;
  if c.vapid_public is null then
    if p_pub !~ '^B[A-Za-z0-9_-]{86}$' or (p_jwk::json ->> 'd') is null then return null; end if;
    update private.push_config set vapid_public = p_pub, vapid_private = p_jwk where id = 1 returning * into c;
  end if;
  return json_build_object('pub', c.vapid_public, 'jwk', c.vapid_private::json);
end $$;
-- Rückmeldung: verschickt, oder das Handy gibt es nicht mehr
create or replace function private.push_done(p_key text, p_ok bigint[], p_gone bigint[]) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or p_key is distinct from (select cron_key from private.push_config where id = 1) then return 'nein'; end if;
  update private.push_subs set ok_at = now() where id = any (coalesce(p_ok, '{}'));
  delete from private.push_subs where id = any (coalesce(p_gone, '{}'));
  delete from private.push_log where at < now() - interval '90 days';
  delete from private.push_queue where created_at < now() - interval '7 days';
  return 'ok';
end $$;
-- Jede Minute: nur wenn etwas fällig ist, ruft die Datenbank die Funktion «push» auf
create or replace function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_due() then return; end if;
  perform net.http_post(url := 'https://napwcefifbvnoolaubuy.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', (select cron_key from private.push_config where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
end $$;

-- Persönliche Daten: Wer sein Konto löscht oder gelöscht wird, verliert auch seine Handys (über die Verknüpfung mit dem Profil).

create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 14)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function private.push_now(), private.push_host_ok(text), private.push_member(), public.save_push(text, text, text), public.delete_push(text), public.push_state(text), public.push_test(),
  public.save_event_push(bigint, boolean, timestamptz, text), private.push_due(), private.push_claim(text), private.push_set_vapid(text, text, text), private.push_done(text, bigint[], bigint[]),
  private.push_tick() from public, anon, authenticated;
grant execute on function public.save_push(text, text, text), public.delete_push(text), public.push_state(text), public.push_test(), public.save_event_push(bigint, boolean, timestamptz, text) to authenticated;

-- Jede Minute nachschauen. Gibt es pg_cron und pg_net nicht (nur im Test), kommt eine Notiz und sonst nichts.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    perform cron.unschedule(jobid) from cron.job where jobname in ('blackbucks-push', 'blackbucks-push-aufraeumen');
    perform cron.schedule('blackbucks-push', '* * * * *', 'select private.push_tick()');
    -- Jede Nacht das Protokoll der Aufrufe kürzen, damit die Datenbank nicht wächst
    perform cron.schedule('blackbucks-push-aufraeumen', '17 3 * * *',
      'delete from cron.job_run_details where end_time < now() - interval ''7 days'' and jobid in (select jobid from cron.job where jobname like ''blackbucks-%'')');
  else
    raise notice 'pg_cron oder pg_net fehlt: Push-Nachrichten gehen erst, wenn es beide gibt.';
  end if;
end $$;
notify pgrst, 'reload schema';

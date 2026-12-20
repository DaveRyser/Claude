-- Blackbucks, Schritt 15: Push-Nachrichten ohne doppelten App-Namen, bei Kontakt keine Admins mehr, nur ein Globaladmin
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.push_claim(text)') is null then
    raise exception 'Zuerst den Text von Schritt 14 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Push-Nachrichten: Das Handy schreibt den Namen der App schon selbst dazu, darum steht er nicht mehr im Titel ----
-- Testnachricht: Titel «Push-Nachrichten sind eingeschaltet»
create or replace function public.push_test() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_member() then return 'kein_profil'; end if;
  if not exists (select 1 from private.push_subs where user_id = auth.uid()) then return 'push_kein_geraet'; end if;
  if exists (select 1 from private.push_queue where user_id = auth.uid() and created_at > now() - interval '1 minute') then return 'push_warte'; end if;
  insert into private.push_queue (user_id, title, body) values (auth.uid(), 'Push-Nachrichten sind eingeschaltet', 'So sieht eine Nachricht aus.');
  return 'ok';
end $$;
-- Training: Titel «Meld dich an!», Event: der Name des Events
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
      select tl.user_id, 'Meld dich an!' as title,
        'Hey ' || coalesce(nullif(p.first_name, ''), split_part(p.name, ' ', 1)) || ', melde dich noch für das Training an! Mir fröiie üs uf di!' as body,
        't' || tl.ref as tag, greatest(60, extract(epoch from (t.closes - private.push_now()))::int) as ttl
      from tl join t on t.id = tl.ref join public.profiles p on p.id = tl.user_id
      union all
      select el.user_id, left(ev.title, 80), ev.push_text, 'e' || el.ref, 43200 from el join ev on ev.id = el.ref
      union all
      select q.user_id, q.title, q.body, 'q' || q.id, 3600 from q where q.created_at > now() - interval '1 hour')
  select coalesce(json_agg(json_build_object('sub', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'title', msg.title, 'body', msg.body, 'tag', msg.tag, 'ttl', msg.ttl) order by s.id), '[]') into m
  from msg join private.push_subs s on s.user_id = msg.user_id;
  return json_build_object('vapid', case when c.vapid_public is not null then json_build_object('pub', c.vapid_public, 'jwk', c.vapid_private::json) end, 'messages', m);
end $$;

-- ---- Kontakt: Vorstand und Verantwortliche wie bisher. Admins stehen nicht mehr dort, dafür ein Globaladmin als Ansprechperson für die App.
-- Gibt es mehrere Globaladmins, steht nur einer da: der mit dem ältesten Konto. ----
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  with g as (select p.id from public.profiles p where p.role = 'globaladmin' and p.blocked_at is null order by p.created_at, p.id limit 1)
  select case when private.my_teams() is not null then coalesce((select json_agg((private.person_json(p)::jsonb || jsonb_build_object('global', p.id is not distinct from (select id from g)))::json order by lower(p.name))
    from public.profiles p where p.blocked_at is null and (p.id = (select id from g)
      or exists (select 1 from unnest(private.shown_roles(p)) r where r not in ('coach', 'spielervertretung', 'admin')))), '[]') end
$$;

create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 15)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- Rechte wie in Schritt 14 (beim Ersetzen bleiben sie ohnehin, so ist es sicher)
revoke all on function public.push_test(), private.push_claim(text) from public, anon, authenticated;
grant execute on function public.push_test() to authenticated;
notify pgrst, 'reload schema';

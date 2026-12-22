-- Blackbucks, Schritt 24: Bei jeder neuen Anmeldung bekommen die Admins eine Push-Nachricht.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Bisher kam höchstens alle 10 Minuten eine. Meldete sich kurz nach der ersten eine zweite Person an, erfuhr das niemand.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 23 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 24 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 24 $$;

-- Push an alle Admins, die Push-Nachrichten eingeschaltet haben, bei jeder neuen Anmeldung (join_club ruft das auf).
-- Verschickt wird jede Minute. Melden sich in dieser Minute mehrere an, bleibt es bei einer Nachricht, und die nennt die Zahl.
-- Der Name steht nicht drin: Die Nachricht erscheint auch auf einem gesperrten Bildschirm, und den Namen tippt jemand Fremdes ein.
create or replace function private.antrag_push() returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (user_id, title, body)
  select p.id, 'Neue Anmeldung', 'Jemand möchte dem Verein beitreten. Schau in der App unter Admin nach.'
  from public.profiles p
  where p.role in ('admin', 'globaladmin') and p.blocked_at is null
    and exists (select 1 from private.push_subs s where s.user_id = p.id)
    and not exists (select 1 from private.push_queue q where q.user_id = p.id and q.title = 'Neue Anmeldung' and q.sent_at is null and q.created_at > now() - interval '1 day')
$$;

-- Was gerade zu verschicken ist. Neu sind nur die Sperre am Anfang und die Anmeldungen am Schluss, alles andere bleibt wie in Schritt 20.
create or replace function private.push_claim(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
declare c private.push_config; m json;
begin
  select * into c from private.push_config where id = 1;
  if p_key is null or p_key is distinct from c.cron_key then return null; end if;
  -- Dieselbe Sperre wie beim Beitreten (join_club): Wer sich genau jetzt anmeldet, geht zwischen Zählen und Verschicken nicht vergessen.
  perform pg_advisory_xact_lock(23, 1);
  with t as (
      select t.id, t.teams, private.closes_at(t.starts_at) as closes from public.trainings t
      where t.decision is distinct from 'abgesagt' and private.push_now() >= private.closes_at(t.starts_at) - interval '2 hours' and private.push_now() < private.closes_at(t.starts_at)),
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
      select q.user_id, q.title, q.body, 'q' || q.id, 3600 from q where q.title <> 'Neue Anmeldung' and q.created_at > now() - interval '1 hour'
      union all
      -- Neue Anmeldungen: mit der Zahl von jetzt. Wartet niemand mehr, zum Beispiel weil ein anderer Admin schneller war, geht nichts hinaus.
      -- Die Nachricht gilt einen Tag lang. War das Handy über Nacht aus, kommt sie am Morgen noch an.
      select q.user_id, q.title, case when w.n > 1 then w.n || ' Personen warten auf deine Freigabe. Schau in der App unter Admin nach.' else q.body end, 'q' || q.id, 86400
      from q, (select count(*) as n from private.antraege) w where q.title = 'Neue Anmeldung' and w.n > 0 and q.created_at > now() - interval '1 day')
  select coalesce(json_agg(json_build_object('sub', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'title', msg.title, 'body', msg.body, 'tag', msg.tag, 'ttl', msg.ttl) order by s.id), '[]') into m
  from msg join private.push_subs s on s.user_id = msg.user_id;
  return json_build_object('vapid', case when c.vapid_public is not null then json_build_object('pub', c.vapid_public, 'jwk', c.vapid_private::json) end, 'messages', m);
end $$;

revoke all on function private.stand(), private.antrag_push(), private.push_claim(text) from public, anon, authenticated;

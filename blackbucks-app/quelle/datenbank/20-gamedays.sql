-- Blackbucks, Schritt 20: Gamedays in der Auswertung der Coaches, wie die Trainings. Vergangene Gamedays des Teams stehen im Archiv,
-- der Coach bestätigt, wer da war, und in der Präsenz steht bei jeder Person «Gameday: 3 von 4».
-- Coaches sehen in der Auswertung und beim Planen der Ref-Einsätze nur noch ihre eigenen Teams. Die Push-Erinnerung fürs Training kommt neu um 10:00.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.ref_vorbei(bigint)') is null then
    raise exception 'Zuerst den Text von Schritt 19 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Gamedays bestätigen wie Trainings: wann und von wem ----
alter table public.events add column if not exists checked_at timestamptz;
alter table public.events add column if not exists checked_by uuid references public.profiles (id) on delete set null;

-- ---- Ref-Einsätze planen: Coaches nur noch für die Teams, in denen sie selbst sind. Admins (mit Code) für alle. ----
create or replace function private.ref_can(p_team text) returns boolean
language sql stable security definer set search_path = '' as $$ select p_team is not null and private.own_team(p_team) $$;

-- ---- Wen ein Coach im Archiv sieht und eintragen darf: nur die Leute seiner Teams. Admins alle. ----
-- So sieht der Coach von Black bei einem Gameday des ganzen Vereins oder einem gemeinsamen Training nur sein Team.
create or replace function private.archiv_person(p public.profiles) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or coalesce(p.teams, array[p.team]) && coalesce(private.coach_teams(), '{}') $$;

-- ---- Wer darf im Archiv: Coaches auch bei den Gamedays ihrer Teams und bei Gamedays des ganzen Vereins. Admins bei allem. ----
create or replace function private.archive_ok(p_type text, p_id bigint) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin()
     or (p_type = 't' and exists (select 1 from public.trainings where id = p_id and teams && coalesce(private.coach_teams(), '{}')))
     or (p_type = 'r' and exists (select 1 from private.ref_einsaetze where id = p_id and team = any (coalesce(private.coach_teams(), '{}'))))
     or (p_type = 'e' and private.coach_teams() is not null
       and exists (select 1 from public.events where id = p_id and kind = 'gameday' and (teams is null or teams && private.coach_teams()))) $$;

-- ---- Archiv eines Teams: Trainings, Gamedays und Ref-Einsätze. «yes» zählt nur, wen man auch sieht. «rm»: darf man es hier löschen? ----
-- Einen Gameday löschen darf, wer ihn auch ändern darf: ein Gameday, der auch anderen Teams oder dem ganzen Verein gehört, nur ein Admin.
create or replace function public.archive_team(p_team text, how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      t.checked_at is not null as checked, (select count(*) from public.votes v join public.profiles p on p.id = v.user_id where v.training_id = t.id and v.coming and private.archiv_person(p)) as yes,
      null::text as kind, true as rm
    from public.trainings t where t.ends_at <= now() and p_team = any (t.teams)
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled, e.checked_at is not null,
      (select count(*) from public.event_votes v join public.profiles p on p.id = v.user_id where v.event_id = e.id and v.coming and private.archiv_person(p)), e.kind,
      private.can_teams(e.teams)
    from public.events e where e.kind = 'gameday' and (e.teams is null or p_team = any (e.teams)) and private.is_over(e)
    union all
    select 'r', r.id, r.team, array[r.team], case when r.title <> '' then 'Ref-Einsatz: ' || r.title else 'Ref-Einsatz' end, r.place,
      ((r.day + coalesce((select min(x.at) from private.ref_spiele x where x.einsatz_id = r.id), time '00:00')) at time zone 'Europe/Zurich'), null::date, false,
      r.checked_at is not null,
      case when r.checked_at is not null then (select count(*) from private.ref_da d where d.einsatz_id = r.id)
        else (select count(distinct s.user_id) from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.answer is distinct from false) end,
      null::text, true
    from private.ref_einsaetze r where r.team = p_team and private.ref_vorbei(r.id))
  select case when private.own_team(p_team) then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 3), 1), 400)) x)) end
$$;

create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled, t.checked_at is not null as checked,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes, null::text as kind from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled, case when e.kind = 'gameday' then e.checked_at is not null end,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming), e.kind from public.events e where e.kind <> 'ref' and private.is_over(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;

-- Wer bei einem Eintrag dabei war. Coaches sehen nur die Leute ihrer Teams. Ref-Einsatz wie in Schritt 19.
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when not private.archive_ok(p_type, p_id) then null
    when p_type = 'r' then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo,
        'there', case when r.checked_at is not null then exists (select 1 from private.ref_da d where d.einsatz_id = r.id and d.user_id = p.id)
          else exists (select 1 from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.user_id = p.id and s.answer is distinct from false) end)
        order by lower(p.name), p.number)
      from private.ref_einsaetze r cross join public.profiles p
      where r.id = p_id and private.ref_vorbei(r.id)
        and ((p.blocked_at is null and r.team = any (coalesce(p.teams, array[p.team])))
          or exists (select 1 from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.user_id = p.id)
          or exists (select 1 from private.ref_da d where d.einsatz_id = r.id and d.user_id = p.id))), '[]')
    else coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, teams from public.trainings where p_type = 't' and id = p_id and ends_at <= now()
      union all select e.id, e.teams from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where (private.invited(x.teams, p) or v.coming) and private.archiv_person(p)), '[]') end
$$;

-- Bestätigen. Coaches ändern nur die Leute ihrer Teams, alle anderen Antworten bleiben, wie sie sind.
create or replace function public.save_archive(p_type text, p_id bigint, p_people uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare wer uuid[] := coalesce(p_people, '{}');
begin
  if not private.archive_ok(p_type, p_id) then return case when private.coach_teams() is null then 'kein_admin' else 'nicht_gefunden' end; end if;
  if p_type = 't' then
    if not exists (select 1 from public.trainings where id = p_id and ends_at <= now() and decision is distinct from 'abgesagt') then return 'nicht_gefunden'; end if;
    insert into public.votes (training_id, user_id, coming) select p_id, p.id, true from public.profiles p where p.id = any (wer) and private.archiv_person(p)
    on conflict (training_id, user_id) do update set coming = true, updated_at = now() where not public.votes.coming;
    update public.votes v set coming = false, updated_at = now() where v.training_id = p_id and v.coming and v.user_id <> all (wer)
      and exists (select 1 from public.profiles p where p.id = v.user_id and private.archiv_person(p));
    update public.trainings set checked_at = now(), checked_by = auth.uid() where id = p_id;
  elsif p_type = 'r' then
    if not exists (select 1 from private.ref_einsaetze where id = p_id) or not private.ref_vorbei(p_id) then return 'ref_weg'; end if;
    delete from private.ref_da where einsatz_id = p_id and user_id <> all (wer);
    -- nur wer im Team ist oder bei diesem Einsatz eingeteilt war
    insert into private.ref_da (einsatz_id, user_id) select p_id, p.id from public.profiles p join private.ref_einsaetze r on r.id = p_id
      where p.id = any (wer)
        and ((p.blocked_at is null and r.team = any (coalesce(p.teams, array[p.team])))
          or exists (select 1 from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.user_id = p.id))
      on conflict do nothing;
    update private.ref_einsaetze set checked_at = now(), checked_by = auth.uid() where id = p_id;
  else
    if p_type is distinct from 'e' or not exists (select 1 from public.events e where e.id = p_id and e.kind <> 'ref' and not e.cancelled and private.is_over(e)) then return 'event_weg'; end if;
    insert into public.event_votes (event_id, user_id, coming) select p_id, p.id, true from public.profiles p where p.id = any (wer) and private.archiv_person(p)
    on conflict (event_id, user_id) do update set coming = true, updated_at = now() where not public.event_votes.coming;
    update public.event_votes v set coming = false, updated_at = now() where v.event_id = p_id and v.coming and v.user_id <> all (wer)
      and exists (select 1 from public.profiles p where p.id = v.user_id and private.archiv_person(p));
    update public.events set checked_at = now(), checked_by = auth.uid() where id = p_id;
  end if;
  return 'ok';
end $$;

create or replace function public.remove_past(p_type text, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.archive_ok(p_type, p_id) then return case when private.coach_teams() is null then 'kein_admin' else 'event_weg' end; end if;
  if p_type = 't' then delete from public.trainings where id = p_id and ends_at <= now();
  elsif p_type = 'r' then delete from private.ref_einsaetze where id = p_id and private.ref_vorbei(p_id);
  else
    if exists (select 1 from public.events where id = p_id and not private.can_teams(teams)) then return 'kein_admin'; end if;
    delete from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e);
  end if;
  return case when found then 'ok' else 'event_weg' end;
end $$;

-- ---- Präsenz: dazu pro Person die bestätigten Gamedays («games» von «games_total») und wie viele Gamedays noch offen sind ----
-- Gezählt wird wie bei den Trainings: nur bestätigte, nicht abgesagte, und erst ab dem Beitritt (oder ab dem ersten Mal dabei).
create or replace function public.team_stats(p_team text, p_since date) returns json
language sql stable security definer set search_path = '' as $$
  with ok as (select private.own_team(p_team) and p_since is not null as ok),
    t as (select id, starts_at, checked_at is not null as checked from public.trainings, ok
      where ok.ok and p_team = any (teams) and ends_at <= now() and decision is distinct from 'abgesagt'
        and starts_at >= greatest(p_since, (now() - interval '2 years')::date) at time zone 'Europe/Zurich'),
    g as (select e.id, e.starts_at, e.checked_at is not null as checked from public.events e, ok
      where ok.ok and e.kind = 'gameday' and not e.cancelled and (e.teams is null or p_team = any (e.teams)) and private.is_over(e)
        and e.starts_at >= greatest(p_since, (now() - interval '2 years')::date) at time zone 'Europe/Zurich'),
    rf as (select e.id, e.checked_at is not null as checked from private.ref_einsaetze e, ok
      where ok.ok and e.team = p_team and private.ref_vorbei(e.id) and e.day >= greatest(p_since, (now() - interval '2 years')::date)),
    p as (select id, name, number, photo, created_at from public.profiles, ok where ok.ok and blocked_at is null and p_team = any (coalesce(teams, array[team]))),
    x as (select p.id, t.starts_at, coalesce(v.coming, false) as da from p join t on t.checked left join public.votes v on v.training_id = t.id and v.user_id = p.id),
    y as (select p.id, g.starts_at, coalesce(v.coming, false) as da from p join g on g.checked left join public.event_votes v on v.event_id = g.id and v.user_id = p.id),
    s as (select p.id, p.name, p.number, p.photo,
        count(x.starts_at) filter (where x.starts_at >= least(p.created_at, (select min(z.starts_at) from x z where z.id = p.id and z.da))) as total,
        count(x.starts_at) filter (where x.da) as there,
        (select count(*) from y where y.id = p.id and y.starts_at >= least(p.created_at, (select min(z.starts_at) from y z where z.id = p.id and z.da))) as games_total,
        (select count(*) from y where y.id = p.id and y.da) as games,
        (select count(*) from private.ref_da d join rf on rf.id = d.einsatz_id where rf.checked and d.user_id = p.id) as refs
      from p left join x on x.id = p.id group by p.id, p.name, p.number, p.photo, p.created_at)
  select case when (select ok from ok) then json_build_object(
    'checked', (select count(*) from t where checked), 'open', (select count(*) from t where not checked),
    'game_checked', (select count(*) from g where checked), 'game_open', (select count(*) from g where not checked),
    'ref_open', (select count(*) from rf where not checked),
    'people', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'number', number, 'photo', photo, 'there', there, 'total', total,
        'games', games, 'games_total', games_total, 'refs', refs)
      order by case when total > 0 then there::numeric / total end desc nulls last, there desc, lower(name)), '[]') from s)) end
$$;

-- ---- Push-Erinnerung fürs Training: neu um 10:00, zwei Stunden vor dem Anmeldeschluss (bisher 11:00) ----
create or replace function private.push_due() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select vapid_public is null from private.push_config where id = 1)
    or exists (select 1 from public.trainings t where t.decision is distinct from 'abgesagt' and private.push_now() >= private.closes_at(t.starts_at) - interval '2 hours' and private.push_now() < private.closes_at(t.starts_at)
      and exists (select 1 from public.profiles p join private.push_subs s on s.user_id = p.id where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team])
        and not exists (select 1 from public.votes v where v.training_id = t.id and v.user_id = p.id)
        and not exists (select 1 from private.push_log l where l.kind = 't' and l.ref = t.id and l.user_id = p.id)))
    or exists (select 1 from public.events e where e.push_at <= private.push_now() and e.push_sent_at is null and e.push_text is not null)
    or exists (select 1 from private.push_queue q where q.sent_at is null)
$$;
create or replace function private.push_claim(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
declare c private.push_config; m json;
begin
  select * into c from private.push_config where id = 1;
  if p_key is null or p_key is distinct from c.cron_key then return null; end if;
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
      select q.user_id, q.title, q.body, 'q' || q.id, 3600 from q where q.created_at > now() - interval '1 hour')
  select coalesce(json_agg(json_build_object('sub', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'title', msg.title, 'body', msg.body, 'tag', msg.tag, 'ttl', msg.ttl) order by s.id), '[]') into m
  from msg join private.push_subs s on s.user_id = msg.user_id;
  return json_build_object('vapid', case when c.vapid_public is not null then json_build_object('pub', c.vapid_public, 'jwk', c.vapid_private::json) end, 'messages', m);
end $$;

revoke all on function private.archiv_person(public.profiles) from public, anon, authenticated;

create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 20)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

notify pgrst, 'reload schema';

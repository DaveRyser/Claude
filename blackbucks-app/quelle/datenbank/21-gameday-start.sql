-- Blackbucks, Schritt 21: Ein Gameday steht ab seiner Startzeit im Archiv der Coaches, nicht erst am Tag danach.
-- So trägt der Coach vor Ort gleich ein, wer da ist, und es zählt sofort in der Präsenz. Andere Events kommen weiter am Tag danach ins Archiv.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.archiv_person(public.profiles)') is null then
    raise exception 'Zuerst den Text von Schritt 20 ausführen, dann diesen.';
  end if;
end $$;

-- Ab wann ein Event im Archiv steht: ein Gameday ab seiner Startzeit, alle anderen Events ab dem Tag danach
create or replace function private.im_archiv(e public.events) returns boolean
language sql stable set search_path = '' as $$ select case when e.kind = 'gameday' then e.starts_at <= now() else private.is_over(e) end $$;
revoke all on function private.im_archiv(public.events) from public, anon, authenticated;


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
    from public.events e where e.kind = 'gameday' and (e.teams is null or p_team = any (e.teams)) and private.im_archiv(e)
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
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming), e.kind from public.events e where e.kind <> 'ref' and private.im_archiv(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;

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
      union all select e.id, e.teams from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.im_archiv(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where (private.invited(x.teams, p) or v.coming) and private.archiv_person(p)), '[]') end
$$;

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
    if p_type is distinct from 'e' or not exists (select 1 from public.events e where e.id = p_id and e.kind <> 'ref' and not e.cancelled and private.im_archiv(e)) then return 'event_weg'; end if;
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
    delete from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.im_archiv(e);
  end if;
  return case when found then 'ok' else 'event_weg' end;
end $$;

create or replace function public.team_stats(p_team text, p_since date) returns json
language sql stable security definer set search_path = '' as $$
  with ok as (select private.own_team(p_team) and p_since is not null as ok),
    t as (select id, starts_at, checked_at is not null as checked from public.trainings, ok
      where ok.ok and p_team = any (teams) and ends_at <= now() and decision is distinct from 'abgesagt'
        and starts_at >= greatest(p_since, (now() - interval '2 years')::date) at time zone 'Europe/Zurich'),
    g as (select e.id, e.starts_at, e.checked_at is not null as checked from public.events e, ok
      where ok.ok and e.kind = 'gameday' and not e.cancelled and (e.teams is null or p_team = any (e.teams)) and private.im_archiv(e)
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

create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 21)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

notify pgrst, 'reload schema';

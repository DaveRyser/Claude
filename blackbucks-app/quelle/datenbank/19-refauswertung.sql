-- Blackbucks, Schritt 19: Ref-Einsätze für Junioren (drei Refs, ohne Line Judge) und Liga (den Head Ref stellt die Liga),
-- und die Auswertung: Vergangene Ref-Einsätze stehen im Archiv der Coaches. Dort bestätigt der Coach, wer gepfiffen hat.
-- In der Präsenz steht danach bei jeder Person, wie viele Ref-Einsätze sie hat.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('public.ref_save(bigint, text, date, text, text, jsonb)') is null then
    raise exception 'Zuerst den Text von Schritt 18 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Art eines Spiels: normal (vier Refs), Junioren (drei Refs, ohne Line Judge), Liga (Head Ref von der Liga) ----
alter table private.ref_spiele add column if not exists art text not null default 'normal';
do $$ begin
  alter table private.ref_spiele add constraint ref_spiele_art check (art in ('normal', 'junioren', 'liga'));
exception when duplicate_object then null; end $$;
-- Bestätigt: wann und von wem. Wer wirklich gepfiffen hat, steht in ref_da.
alter table private.ref_einsaetze add column if not exists checked_at timestamptz;
alter table private.ref_einsaetze add column if not exists checked_by uuid references public.profiles (id) on delete set null;
create table if not exists private.ref_da (
  einsatz_id bigint not null references private.ref_einsaetze (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (einsatz_id, user_id)
);
create index if not exists ref_da_user on private.ref_da (user_id);
alter table private.ref_da enable row level security;
revoke all on private.ref_da from public, anon, authenticated;

-- Hat ein Spiel dieser Art diese Position? Bei Junioren fehlt der Line Judge (3), bei der Liga der Head Ref (1).
create or replace function private.ref_frei(p_art text, p_pos int) returns boolean
language sql immutable set search_path = '' as $$ select not ((p_art = 'junioren' and p_pos = 3) or (p_art = 'liga' and p_pos = 1)) $$;
-- Vorbei: eine Stunde nach dem Beginn des letzten Spiels. Dann kommt der Einsatz ins Archiv.
create or replace function private.ref_vorbei(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ((r.day + coalesce(max(x.at), time '00:00')) at time zone 'Europe/Zurich') + interval '1 hour' <= now()
    from private.ref_einsaetze r left join private.ref_spiele x on x.einsatz_id = r.id where r.id = p_id group by r.id, r.day), false)
$$;

-- ---- Einsätze ab heute, jetzt mit der Art jedes Spiels ----
create or replace function private.refs_json(p_teams text[]) returns json
language sql stable security definer set search_path = '' as $$
  with me as (select coalesce(private.my_teams(), '{}') as teams, private.my_teams() is not null as ok),
  r as (
    select r.*, private.ref_can(r.team) as can from private.ref_einsaetze r, me
    where me.ok and r.day >= private.today()
      and (r.team = any (me.teams)
        or exists (select 1 from private.ref_spiele g join private.ref_slots s on s.spiel_id = g.id where g.einsatz_id = r.id and s.user_id = auth.uid())
        or (r.team = any (coalesce(p_teams, '{}')) and private.ref_can(r.team)))
    order by r.day, r.id limit 100)
  select coalesce(json_agg(json_build_object('id', r.id, 'team', r.team, 'day', r.day, 'title', r.title, 'place', r.place, 'can', r.can,
      'member', r.team = any (me.teams),
      'games', (select coalesce(json_agg(json_build_object('id', g.id, 'at', to_char(g.at, 'HH24:MI'), 'name', g.name, 'art', g.art, 'starts_at', ((r.day + g.at) at time zone 'Europe/Zurich'),
          'slots', (select json_agg(case when p.id is not null then json_build_object('name', p.name, 'number', p.number, 'answer', s.answer,
                'mine', s.user_id = auth.uid(), 'uid', case when r.can then s.user_id end) end order by n.pos)
            from generate_series(1, 4) n(pos) left join private.ref_slots s on s.spiel_id = g.id and s.pos = n.pos
              left join public.profiles p on p.id = s.user_id and p.blocked_at is null)) order by g.at, g.id), '[]')
        from private.ref_spiele g where g.einsatz_id = r.id)) order by r.day, r.id), '[]')
  from r, me
$$;

-- ---- Speichern wie in Schritt 18, dazu die Art jedes Spiels. Positionen, die es bei dieser Art nicht gibt, bleiben leer. ----
-- Einsätze bleiben jetzt zwei Jahre, wie Trainings, damit sie in der Auswertung zählen.
create or replace function public.ref_save(p_id bigint, p_team text, p_day date, p_title text, p_place text, p_games jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  r private.ref_einsaetze; ti text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')); pl text := btrim(regexp_replace(coalesce(p_place, ''), '\s+', ' ', 'g'));
  g jsonb; gid bigint; at_new time; at_old time; i int; u uuid; old_user uuid; moved boolean := false; v_team text; vorher uuid[]; who record; uw uuid;
  titel text; v_art text;
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null then
    select * into r from private.ref_einsaetze where id = p_id for update;
    if r.id is null or not private.ref_can(r.team) then return json_build_object('r', 'ref_weg'); end if;
    if r.day < private.today() then return json_build_object('r', 'vorbei'); end if;
    v_team := r.team;
  else
    if not exists (select 1 from public.teams where key = p_team) then return json_build_object('r', 'team_weg'); end if;
    if not private.ref_can(p_team) then return json_build_object('r', 'kein_coach'); end if;
    v_team := p_team;
  end if;
  if p_day is null then return json_build_object('r', 'fehlt_datum'); end if;
  if p_day < private.today() then return json_build_object('r', 'vergangen'); end if;
  if p_day > private.today() + 370 then return json_build_object('r', 'zu_weit'); end if;
  if char_length(ti) > 40 then return json_build_object('r', 'ref_titel'); end if;
  if char_length(pl) > 80 then return json_build_object('r', 'ref_ort'); end if;
  if p_games is null or jsonb_typeof(p_games) <> 'array' or jsonb_array_length(p_games) = 0 then return json_build_object('r', 'ref_kein_spiel'); end if;
  if jsonb_array_length(p_games) > 12 then return json_build_object('r', 'ref_zu_viele'); end if;
  -- zuerst alles prüfen, erst dann speichern
  for g in select x.value from jsonb_array_elements(p_games) x loop
    if jsonb_typeof(g) <> 'object' or coalesce(g ->> 'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return json_build_object('r', 'ref_zeit'); end if;
    if char_length(btrim(regexp_replace(coalesce(g ->> 'name', ''), '\s+', ' ', 'g'))) > 60 then return json_build_object('r', 'ref_name'); end if;
    -- ohne Angabe (zum Beispiel aus der App vor Version 23) bleibt die Art eines bestehenden Spiels, wie sie ist
    v_art := coalesce(g ->> 'art', case when jsonb_typeof(g -> 'id') = 'number' then (select x.art from private.ref_spiele x where x.id = (g ->> 'id')::bigint and x.einsatz_id = p_id) end, 'normal');
    if v_art not in ('normal', 'junioren', 'liga') then return json_build_object('r', 'ref_art'); end if;
    if jsonb_typeof(g -> 'id') not in ('number', 'null') and g ? 'id' then return json_build_object('r', 'ref_weg'); end if;
    if jsonb_typeof(g -> 'id') = 'number' and (p_id is null or not exists (select 1 from private.ref_spiele x where x.id = (g ->> 'id')::bigint and x.einsatz_id = p_id)) then
      return json_build_object('r', 'ref_weg'); end if;
    if jsonb_typeof(g -> 'slots') is distinct from 'array' or jsonb_array_length(g -> 'slots') <> 4 then return json_build_object('r', 'ref_person'); end if;
    for i in 0..3 loop
      if jsonb_typeof(g -> 'slots' -> i) not in ('null', 'string') then return json_build_object('r', 'ref_person'); end if;
      if jsonb_typeof(g -> 'slots' -> i) = 'string' then
        if not private.ref_frei(v_art, i + 1) then return json_build_object('r', 'ref_art'); end if;
        if (g -> 'slots' ->> i) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return json_build_object('r', 'ref_person'); end if;
        u := (g -> 'slots' ->> i)::uuid;
        -- im Team und nicht gesperrt. Wer schon genau hier eingeteilt ist, darf bleiben, auch wenn er das Team gewechselt hat.
        if not exists (select 1 from public.profiles p where p.id = u and p.blocked_at is null
            and (v_team = any (coalesce(p.teams, array[p.team]))
              or (jsonb_typeof(g -> 'id') = 'number' and exists (select 1 from private.ref_slots s where s.spiel_id = (g ->> 'id')::bigint and s.pos = i + 1 and s.user_id = u)))) then
          return json_build_object('r', 'ref_person'); end if;
      end if;
    end loop;
  end loop;
  -- jedes bestehende Spiel nur einmal
  if exists (select 1 from jsonb_array_elements(p_games) x where jsonb_typeof(x.value -> 'id') = 'number' group by x.value ->> 'id' having count(*) > 1) then
    return json_build_object('r', 'ref_weg'); end if;
  -- dieselbe Person zur gleichen Zeit zweimal
  if exists (select 1 from jsonb_array_elements(p_games) x, jsonb_array_elements(x.value -> 'slots') s where jsonb_typeof(s.value) = 'string'
      group by x.value ->> 'at', s.value having count(*) > 1) then return json_build_object('r', 'ref_doppelt'); end if;

  -- Einsätze, die mehr als zwei Jahre vorbei sind, braucht niemand mehr
  delete from private.ref_einsaetze where day < (now() - interval '2 years')::date;
  -- wer vorher eingeteilt war und nicht abgesagt hatte
  if p_id is not null then
    select coalesce(array_agg(distinct s.user_id), '{}') into vorher from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id
      where x.einsatz_id = r.id and s.answer is distinct from false;
    moved := r.day <> p_day;
    update private.ref_einsaetze set day = p_day, title = ti, place = pl, edited_by = auth.uid() where id = r.id returning * into r;
  else
    vorher := '{}';
    insert into private.ref_einsaetze (team, day, title, place, edited_by) values (v_team, p_day, ti, pl, auth.uid()) returning * into r;
  end if;
  -- Spiele, die nicht mehr in der Liste sind, fallen weg
  delete from private.ref_spiele x where x.einsatz_id = r.id
    and x.id not in (select (y.value ->> 'id')::bigint from jsonb_array_elements(p_games) y where jsonb_typeof(y.value -> 'id') = 'number');
  for g in select x.value from jsonb_array_elements(p_games) x loop
    at_new := (g ->> 'at')::time;
    v_art := coalesce(g ->> 'art', case when jsonb_typeof(g -> 'id') = 'number' then (select x.art from private.ref_spiele x where x.id = (g ->> 'id')::bigint and x.einsatz_id = r.id) end, 'normal');
    if jsonb_typeof(g -> 'id') = 'number' then
      gid := (g ->> 'id')::bigint;
      select x.at into at_old from private.ref_spiele x where x.id = gid;
      update private.ref_spiele set at = at_new, name = btrim(regexp_replace(coalesce(g ->> 'name', ''), '\s+', ' ', 'g')), art = v_art where id = gid;
    else
      insert into private.ref_spiele (einsatz_id, at, name, art) values (r.id, at_new, btrim(regexp_replace(coalesce(g ->> 'name', ''), '\s+', ' ', 'g')), v_art) returning id into gid;
      at_old := at_new;
    end if;
    for i in 1..4 loop
      u := case when jsonb_typeof(g -> 'slots' -> (i - 1)) = 'string' then (g -> 'slots' ->> (i - 1))::uuid end;
      old_user := (select s.user_id from private.ref_slots s where s.spiel_id = gid and s.pos = i);
      if u is null then
        delete from private.ref_slots where spiel_id = gid and pos = i;
      elsif old_user is distinct from u then
        insert into private.ref_slots (spiel_id, pos, user_id) values (gid, i, u)
          on conflict (spiel_id, pos) do update set user_id = excluded.user_id, answer = null, answered_at = null, pushed_at = null;
      elsif moved or at_old <> at_new then
        update private.ref_slots set answer = null, answered_at = null, pushed_at = null where spiel_id = gid and pos = i;
      end if;
    end loop;
  end loop;

  -- Push-Nachrichten, nur zu dem, was neu ist oder sich geändert hat. Wer sich selbst einteilt, bekommt keine.
  titel := 'Ref-Einsatz' || case when r.title <> '' then ': ' || r.title else '' end;
  for who in
    select s.user_id, string_agg(private.ref_pos(s.pos) || ' ' || to_char(x.at, 'HH24:MI'), ', ' order by x.at, s.pos) as was
    from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id
    where x.einsatz_id = r.id and s.pushed_at is null and s.answer is null and s.user_id <> auth.uid()
    group by s.user_id
  loop
    perform private.ref_push(who.user_id, titel, 'Du pfeifst am ' || private.ref_tag(r.day) || ': ' || who.was || '. Sag bitte in der App zu oder ab.');
  end loop;
  update private.ref_slots s set pushed_at = now() from private.ref_spiele x where x.id = s.spiel_id and x.einsatz_id = r.id and s.pushed_at is null;
  foreach uw in array vorher loop
    if uw <> auth.uid() and not exists (select 1 from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.user_id = uw) then
      perform private.ref_push(uw, titel, 'Du bist am ' || private.ref_tag(r.day) || ' nicht mehr eingeteilt. Du musst nicht pfeifen.');
    end if;
  end loop;
  return json_build_object('r', 'ok', 'id', r.id);
end $$;

-- ---- Archiv und Präsenz: Ref-Einsätze wie Trainings. Coaches für ihre Teams, Admins für alle. ----
create or replace function private.archive_ok(p_type text, p_id bigint) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin()
     or (p_type = 't' and exists (select 1 from public.trainings where id = p_id and teams && coalesce(private.coach_teams(), '{}')))
     or (p_type = 'r' and exists (select 1 from private.ref_einsaetze where id = p_id and team = any (coalesce(private.coach_teams(), '{}')))) $$;

create or replace function public.archive_team(p_team text, how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, t.teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      t.checked_at is not null as checked, (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes
    from public.trainings t where t.ends_at <= now() and p_team = any (t.teams)
    union all
    select 'r', r.id, r.team, array[r.team], case when r.title <> '' then 'Ref-Einsatz: ' || r.title else 'Ref-Einsatz' end, r.place,
      ((r.day + coalesce((select min(x.at) from private.ref_spiele x where x.einsatz_id = r.id), time '00:00')) at time zone 'Europe/Zurich'), null::date, false,
      r.checked_at is not null,
      case when r.checked_at is not null then (select count(*) from private.ref_da d where d.einsatz_id = r.id)
        else (select count(distinct s.user_id) from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id where x.einsatz_id = r.id and s.answer is distinct from false) end
    from private.ref_einsaetze r where r.team = p_team and private.ref_vorbei(r.id))
  select case when private.own_team(p_team) then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 3), 1), 400)) x)) end
$$;

-- Wer bei einem Eintrag dabei war. Ref-Einsatz: vor dem Bestätigen alle, die eingeteilt waren und nicht abgesagt hatten.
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
    where private.invited(x.teams, p) or v.coming), '[]') end
$$;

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
  elsif p_type = 'r' then delete from private.ref_einsaetze where id = p_id and private.ref_vorbei(p_id);
  else delete from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e); end if;
  return case when found then 'ok' else 'event_weg' end;
end $$;

-- Präsenz: dazu pro Person die bestätigten Ref-Einsätze des Teams im gewählten Zeitraum, und wie viele noch nicht bestätigt sind
create or replace function public.team_stats(p_team text, p_since date) returns json
language sql stable security definer set search_path = '' as $$
  with ok as (select private.own_team(p_team) and p_since is not null as ok),
    t as (select id, starts_at, checked_at is not null as checked from public.trainings, ok
      where ok.ok and p_team = any (teams) and ends_at <= now() and decision is distinct from 'abgesagt'
        and starts_at >= greatest(p_since, (now() - interval '2 years')::date) at time zone 'Europe/Zurich'),
    rf as (select e.id, e.checked_at is not null as checked from private.ref_einsaetze e, ok
      where ok.ok and e.team = p_team and private.ref_vorbei(e.id) and e.day >= greatest(p_since, (now() - interval '2 years')::date)),
    p as (select id, name, number, photo, created_at from public.profiles, ok where ok.ok and blocked_at is null and p_team = any (coalesce(teams, array[team]))),
    x as (select p.id, t.starts_at, coalesce(v.coming, false) as da from p join t on t.checked left join public.votes v on v.training_id = t.id and v.user_id = p.id),
    s as (select p.id, p.name, p.number, p.photo,
        count(x.starts_at) filter (where x.starts_at >= least(p.created_at, (select min(y.starts_at) from x y where y.id = p.id and y.da))) as total,
        count(x.starts_at) filter (where x.da) as there,
        (select count(*) from private.ref_da d join rf on rf.id = d.einsatz_id where rf.checked and d.user_id = p.id) as refs
      from p left join x on x.id = p.id group by p.id, p.name, p.number, p.photo, p.created_at)
  select case when (select ok from ok) then json_build_object(
    'checked', (select count(*) from t where checked), 'open', (select count(*) from t where not checked), 'ref_open', (select count(*) from rf where not checked),
    'people', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'number', number, 'photo', photo, 'there', there, 'total', total, 'refs', refs)
      order by case when total > 0 then there::numeric / total end desc nulls last, there desc, lower(name)), '[]') from s)) end
$$;

revoke all on function private.ref_frei(text, int), private.ref_vorbei(bigint) from public, anon, authenticated;

-- ---- Die App erkennt an der Zahl, dass es Junioren, Liga und die Auswertung gibt ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 19)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
notify pgrst, 'reload schema';

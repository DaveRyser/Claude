-- Blackbucks, Schritt 18: Ref-Einsätze. Coaches planen, wer an welchem Spiel welche Position pfeift. Das Team sieht die Einsätze auf der Startseite,
-- wer eingeteilt ist, sagt zu oder ab. Eingeteilte bekommen eine Push-Nachricht, der Coach eine bei einer Absage.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Danach die Funktion «kalender» mit ihrem neuen Text nochmals einfügen und «Deploy» drücken. Dann stehen die eigenen Einsätze auch im Kalender-Abo.

do $$ begin
  if to_regprocedure('private.abo_feed(text)') is null then
    raise exception 'Zuerst den Text von Schritt 17 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Die Einsätze. Nur über die Funktionen unten erreichbar, nie direkt. ----
-- Ein Einsatz gehört einem Team und hat ein Datum. Wird das Team gelöscht, sind auch seine Einsätze weg.
create table if not exists private.ref_einsaetze (
  id bigint generated always as identity primary key,
  team text not null references public.teams (key) on delete cascade,
  day date not null,
  title text not null default '' check (char_length(title) <= 40),
  place text not null default '' check (char_length(place) <= 80),
  edited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ref_einsaetze_day on private.ref_einsaetze (day);
-- Die Spiele eines Einsatzes, jedes mit seiner Zeit
create table if not exists private.ref_spiele (
  id bigint generated always as identity primary key,
  einsatz_id bigint not null references private.ref_einsaetze (id) on delete cascade,
  at time not null,
  name text not null default '' check (char_length(name) <= 60)
);
create index if not exists ref_spiele_einsatz on private.ref_spiele (einsatz_id);
-- Drei Monate nach dem Datum löscht die App einen Einsatz beim nächsten Speichern.
-- Wer pfeift: pro Spiel vier Positionen, 1 Head Ref, 2 Down Judge, 3 Line Judge, 4 Field Judge.
-- answer: leer = noch keine Antwort, true = zugesagt, false = abgesagt. Wird eine Person gelöscht, ist auch ihre Einteilung weg.
create table if not exists private.ref_slots (
  spiel_id bigint not null references private.ref_spiele (id) on delete cascade,
  pos smallint not null check (pos between 1 and 4),
  user_id uuid not null references public.profiles (id) on delete cascade,
  answer boolean,
  answered_at timestamptz,
  pushed_at timestamptz,
  primary key (spiel_id, pos)
);
create index if not exists ref_slots_user on private.ref_slots (user_id);
alter table private.ref_einsaetze enable row level security;
alter table private.ref_spiele enable row level security;
alter table private.ref_slots enable row level security;
revoke all on private.ref_einsaetze, private.ref_spiele, private.ref_slots from public, anon, authenticated;

-- ---- Helfer ----
-- Sa 16.1.
create or replace function private.ref_tag(d date) returns text
language sql immutable set search_path = '' as $$
  select (array['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'])[extract(dow from d)::int + 1] || ' ' || extract(day from d)::int || '.' || extract(month from d)::int || '.' $$;
create or replace function private.ref_pos(p int) returns text
language sql immutable set search_path = '' as $$ select (array['Head Ref', 'Down Judge', 'Line Judge', 'Field Judge'])[p] $$;
-- Planen: Coaches und Admins (mit Code), wie bei den Trainings ab Schritt 13 für alle Teams
create or replace function private.ref_can(p_team text) returns boolean
language sql stable security definer set search_path = '' as $$ select p_team is not null and private.can_train(array[p_team]) $$;
-- Push an eine Person, nur wenn sie Push-Nachrichten eingeschaltet hat. Dieselbe Nachricht höchstens einmal in 10 Minuten.
create or replace function private.ref_push(p_user uuid, p_title text, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (user_id, title, body)
  select p_user, left(p_title, 80), left(p_body, 300)
  where exists (select 1 from private.push_subs s where s.user_id = p_user)
    and not exists (select 1 from private.push_queue q where q.user_id = p_user and q.title = left(p_title, 80) and q.body = left(p_body, 300) and q.created_at > now() - interval '10 minutes')
$$;

-- ---- Für die App: die Einsätze ab heute ----
-- Mitglieder sehen die Einsätze ihrer Teams und die, bei denen sie eingeteilt sind. Coaches und Admins dazu die des Teams, das sie oben wählen.
-- Bei jeder Position: Name, Nummer, Antwort. Die Kennung der Person nur für die, die planen.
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
      'games', (select coalesce(json_agg(json_build_object('id', g.id, 'at', to_char(g.at, 'HH24:MI'), 'name', g.name, 'starts_at', ((r.day + g.at) at time zone 'Europe/Zurich'),
          'slots', (select json_agg(case when p.id is not null then json_build_object('name', p.name, 'number', p.number, 'answer', s.answer,
                'mine', s.user_id = auth.uid(), 'uid', case when r.can then s.user_id end) end order by n.pos)
            from generate_series(1, 4) n(pos) left join private.ref_slots s on s.spiel_id = g.id and s.pos = n.pos
              left join public.profiles p on p.id = s.user_id and p.blocked_at is null)) order by g.at, g.id), '[]')
        from private.ref_spiele g where g.einsatz_id = r.id)) order by r.day, r.id), '[]')
  from r, me
$$;

-- Wen der Coach einteilen kann: alle im Team, ohne Gesperrte
create or replace function public.ref_leute(p_team text) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ref_can(p_team) then (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number) order by lower(p.name), p.id), '[]')
    from public.profiles p where p.blocked_at is null and p_team = any (coalesce(p.teams, array[p.team]))) end
$$;

-- Einsatz speichern, neu (p_id leer) oder ändern, mit allen Spielen auf einmal:
-- p_games = [{"id": 12 oder null, "at": "10:00", "name": "Seagulls – Lions", "slots": [Kennung oder null, × 4]}]
-- Neu eingeteilt: Antwort leer, Push an die Person. Neues Datum oder neue Zeit: die Antworten dazu sind wieder offen, mit Push.
-- Wer nicht mehr eingeteilt ist und nicht abgesagt hatte, bekommt auch eine Push-Nachricht. Das Team eines Einsatzes bleibt immer gleich.
create or replace function public.ref_save(p_id bigint, p_team text, p_day date, p_title text, p_place text, p_games jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  r private.ref_einsaetze; ti text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')); pl text := btrim(regexp_replace(coalesce(p_place, ''), '\s+', ' ', 'g'));
  g jsonb; gid bigint; at_new time; at_old time; i int; u uuid; old_user uuid; moved boolean := false; v_team text; vorher uuid[]; who record; uw uuid;
  titel text;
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
    if jsonb_typeof(g -> 'id') not in ('number', 'null') and g ? 'id' then return json_build_object('r', 'ref_weg'); end if;
    if jsonb_typeof(g -> 'id') = 'number' and (p_id is null or not exists (select 1 from private.ref_spiele x where x.id = (g ->> 'id')::bigint and x.einsatz_id = p_id)) then
      return json_build_object('r', 'ref_weg'); end if;
    if jsonb_typeof(g -> 'slots') is distinct from 'array' or jsonb_array_length(g -> 'slots') <> 4 then return json_build_object('r', 'ref_person'); end if;
    for i in 0..3 loop
      if jsonb_typeof(g -> 'slots' -> i) not in ('null', 'string') then return json_build_object('r', 'ref_person'); end if;
      if jsonb_typeof(g -> 'slots' -> i) = 'string' then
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

  -- Einsätze, die mehr als drei Monate vorbei sind, braucht niemand mehr
  delete from private.ref_einsaetze where day < private.today() - 90;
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
    if jsonb_typeof(g -> 'id') = 'number' then
      gid := (g ->> 'id')::bigint;
      select x.at into at_old from private.ref_spiele x where x.id = gid;
      update private.ref_spiele set at = at_new, name = btrim(regexp_replace(coalesce(g ->> 'name', ''), '\s+', ' ', 'g')) where id = gid;
    else
      insert into private.ref_spiele (einsatz_id, at, name) values (r.id, at_new, btrim(regexp_replace(coalesce(g ->> 'name', ''), '\s+', ' ', 'g'))) returning id into gid;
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

-- Einsatz löschen. Wer eingeteilt war und nicht abgesagt hatte, bekommt eine Push-Nachricht.
create or replace function public.ref_remove(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare r private.ref_einsaetze; uw uuid;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into r from private.ref_einsaetze where id = p_id for update;
  if r.id is null or not private.ref_can(r.team) then return 'ref_weg'; end if;
  if r.day >= private.today() then
    for uw in select distinct s.user_id from private.ref_slots s join private.ref_spiele x on x.id = s.spiel_id
        where x.einsatz_id = r.id and s.answer is distinct from false and s.user_id <> auth.uid() loop
      perform private.ref_push(uw, 'Ref-Einsatz' || case when r.title <> '' then ': ' || r.title else '' end,
        'Der Ref-Einsatz am ' || private.ref_tag(r.day) || ' ist gestrichen. Du musst nicht pfeifen.');
    end loop;
  end if;
  delete from private.ref_einsaetze where id = r.id;
  return 'ok';
end $$;

-- Zusagen oder absagen, nur für die eigene Position und nur bis das Spiel beginnt. Bei einer Absage bekommt der Coach eine Push-Nachricht.
create or replace function public.ref_answer(p_spiel bigint, p_pos int, p_yes boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare s private.ref_slots; x private.ref_spiele; r private.ref_einsaetze; me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and blocked_at is null;
  if me.id is null then return 'kein_profil'; end if;
  select * into s from private.ref_slots where spiel_id = p_spiel and pos = p_pos and user_id = auth.uid() for update;
  if s.spiel_id is null or p_yes is null then return 'ref_weg'; end if;
  select * into x from private.ref_spiele where id = s.spiel_id;
  select * into r from private.ref_einsaetze where id = x.einsatz_id;
  if ((r.day + x.at) at time zone 'Europe/Zurich') <= now() then return 'vorbei'; end if;
  update private.ref_slots set answer = p_yes, answered_at = now() where spiel_id = s.spiel_id and pos = s.pos;
  if not p_yes and s.answer is distinct from false and r.edited_by is not null and r.edited_by <> auth.uid() then
    perform private.ref_push(r.edited_by, 'Ref-Einsatz: Absage',
      me.name || ' kann am ' || private.ref_tag(r.day) || ' nicht pfeifen (' || private.ref_pos(s.pos) || ', ' || to_char(x.at, 'HH24:MI') || '). Teil jemand anderen ein.');
  end if;
  return 'ok';
end $$;

-- ---- Die Startseite und der Reiter Training bekommen die Einsätze mit den übrigen Daten ----
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and teams && p_teams),
    'trainings', private.cards(p_teams, how_many),
    'events', private.events_json(),
    'refs', private.refs_json(p_teams),
    'coaches', private.coaches(),
    'contacts', private.contacts(),
    'jobs', private.jobs_json(),
    'notices', private.notices_json())
$$;

-- ---- Kalender-Abo: dazu die eigenen Einsätze, ohne die abgesagten. Keine Namen anderer Personen. ----
create or replace function private.abo_feed(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  with a as (select p.id, coalesce(p.teams, array_remove(array[p.team], null)) as teams from private.abos a join public.profiles p on p.id = a.user_id
             where a.token = p_token and p_token ~ '^[0-9a-f]{64}$' and p.blocked_at is null)
  select json_build_object(
    'teams', (select coalesce(json_object_agg(k.key, k.name), '{}') from public.teams k),
    'trainings', (select coalesce(json_agg(json_build_object('id', x.id, 'teams', coalesce(x.teams, array[x.team]), 'place', x.place, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'closes_at', private.closes_at(x.starts_at), 'cancelled', x.decision is not distinct from 'abgesagt') order by x.starts_at, x.id), '[]')
      from public.trainings x where coalesce(x.teams, array[x.team]) && a.teams and x.starts_at > now() - interval '60 days' and x.starts_at < now() + interval '400 days'),
    'events', (select coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'place', e.place, 'starts_at', e.starts_at, 'last_day', e.last_day, 'about', e.about,
        'cancelled', e.cancelled) order by e.starts_at, e.id), '[]')
      from public.events e where e.kind <> 'ref' and (e.teams is null or e.teams && a.teams)
        and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date - 60 and e.starts_at < now() + interval '400 days'),
    'refs', (select coalesce(json_agg(json_build_object('id', r.id, 'title', r.title, 'place', r.place,
        'starts_at', ((r.day + m.first) at time zone 'Europe/Zurich'), 'ends_at', ((r.day + m.last) at time zone 'Europe/Zurich') + interval '1 hour', 'games', m.games)
        order by r.day, r.id), '[]')
      from private.ref_einsaetze r join lateral (select min(x.at) as first, max(x.at) as last,
          json_agg(json_build_object('at', to_char(x.at, 'HH24:MI'), 'name', x.name, 'pos', s.pos, 'answer', s.answer) order by x.at, s.pos) as games
        from private.ref_spiele x join private.ref_slots s on s.spiel_id = x.id where x.einsatz_id = r.id and s.user_id = a.id and s.answer is distinct from false) m on m.first is not null
      where r.day >= private.today() - 60 and r.day < private.today() + 400))
  from a
$$;

revoke all on function private.ref_tag(date), private.ref_pos(int), private.ref_can(text), private.ref_push(uuid, text, text), private.refs_json(text[]),
  public.ref_leute(text), public.ref_save(bigint, text, date, text, text, jsonb), public.ref_remove(bigint), public.ref_answer(bigint, int, boolean),
  private.abo_feed(text) from public, anon, authenticated;
grant execute on function private.refs_json(text[]), public.ref_leute(text), public.ref_save(bigint, text, date, text, text, jsonb), public.ref_remove(bigint),
  public.ref_answer(bigint, int, boolean) to authenticated;

-- ---- Die App erkennt an der Zahl, dass es die Ref-Einsätze gibt ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 18)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
notify pgrst, 'reload schema';

-- Blackbucks, Schritt 26: den Globaladmin an jemand anderen übergeben, und bei den Teams auf der eigenen Seite mehr Spiele.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 25 ausführen, dann diesen.'; end if;
  if private.stand() < 25 then raise exception 'Zuerst den Text von Schritt 25 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 26 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 26 $$;

-- Hat jemand den Code aus der Authenticator-App in den letzten 10 Minuten eingegeben? Sonst gilt er 12 Stunden (private.aal2).
create or replace function private.code_frisch() returns boolean
language sql stable set search_path = '' as $$
  select private.aal2() and coalesce((
    select max((m ->> 'timestamp')::numeric) > extract(epoch from now()) - 600
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) m
    where jsonb_typeof(m) = 'object' and m ->> 'method' = 'totp' and m ->> 'timestamp' ~ '^[0-9]{1,12}$'), true)
$$;

-- ---- Globaladmin übergeben ----
-- Nur an einen Admin, der seine Authenticator-App eingerichtet hat. Ohne die käme er nicht in den Bereich, und dann hätte ihn niemand mehr.
-- Wer übergibt, bleibt Admin. Zurückgeben kann die Rolle nur, wer sie danach hat.
create or replace function public.hand_over(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ich public.profiles; t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  if p_id = auth.uid() then return 'selbst'; end if;
  -- Beide Zeilen sperren und erst danach prüfen: Zweimal gleichzeitig angetippt, gibt es trotzdem nur einen Nachfolger.
  perform 1 from public.profiles where id in (auth.uid(), p_id) order by id for update;
  select * into ich from public.profiles where id = auth.uid();
  select * into t from public.profiles where id = p_id;
  if ich.role is distinct from 'globaladmin' or ich.blocked_at is not null then return 'kein_globaladmin'; end if;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if t.role = 'globaladmin' then return 'schon_global'; end if;
  if t.role <> 'admin' then return 'kein_ziel'; end if;
  if private.has_2fa(t.id) is not true then return 'kein_2fa'; end if;
  -- Das Tutorial für Admins hat für den Globaladmin eine Folie mehr, darum kommt die Karte dafür nochmals.
  update public.profiles set role = 'globaladmin', done = array_remove(done, 'tutadmin') where id = t.id;
  update public.profiles set role = 'admin', roles = array(select distinct r from unnest(array_append(roles, 'admin')) r order by 1) where id = ich.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist jetzt Globaladmin', 'Die Rolle wurde dir übergeben. Unten im Reiter Admin steht ein neuer Bereich für dich.'
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return 'ok';
end $$;

-- ---- Die eigene Seite: Bei den Teams lassen sich die Spiele aufklappen, darum bekommt jedes Team seine eigenen 40 neusten statt alle zusammen 60 ----
create or replace function public.my_season() returns json
language sql stable security definer set search_path = '' as $$
  with ich as (select id, coalesce(teams, array_remove(array[team], null)) as teams from public.profiles where id = auth.uid() and blocked_at is null),
    j as (select extract(year from private.today())::int as jahr),
    e as (select v.id, v.teams, v.starts_at, extract(year from v.starts_at at time zone 'Europe/Zurich')::int as jahr, (v.starts_at at time zone 'Europe/Zurich')::date as tag, private.war_da(v, ich.id) as da
      from ich, public.events v where v.kind = 'gameday' and not v.cancelled and private.im_archiv(v)),
    g as (select s.id, s.nr, s.team, s.gegner, s.wir, s.sie, e.id as event_id, e.teams, e.starts_at, e.jahr, e.tag, e.da from private.spiele s join e on e.id = s.event_id),
    -- meine Spiele: bei einem Gameday mit mehreren Teams nur die meines Teams, oder wo ich Stats habe
    m as (select g.* from g, ich where g.wir is not null and g.da
      and (g.teams = array[g.team] or g.team = any (ich.teams) or exists (select 1 from private.spiel_stats x where x.spiel_id = g.id and x.user_id = ich.id))),
    r as (select extract(year from f.day)::int as jahr from ich join private.ref_da a on a.user_id = ich.id join private.ref_einsaetze f on f.id = a.einsatz_id
      where f.checked_at is not null and private.ref_vorbei(f.id)),
    st as (select x.* from ich join private.spiel_stats x on x.user_id = ich.id join g on g.id = x.spiel_id join j on j.jahr = g.jahr)
  select json_build_object('year', j.jahr,
    'me', json_build_object(
      'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from m where m.jahr = j.jahr),
      'days', (select count(*) from e where e.da and e.jahr = j.jahr),
      'days_all', (select count(*) from e where e.da) + coalesce((select f.gamedays from private.frueher f where f.user_id = ich.id), 0),
      'refs', (select count(*) from r where r.jahr = j.jahr),
      'refs_all', (select count(*) from r) + coalesce((select f.refs from private.frueher f where f.user_id = ich.id), 0),
      'stats', (select json_build_object('td', coalesce(sum(td), 0), 'xp1', coalesce(sum(xp1), 0), 'xp2', coalesce(sum(xp2), 0), 'int', coalesce(sum(ints), 0),
        'flag', coalesce(sum(flag), 0), 'sack', coalesce(sum(sack), 0), 'saf', coalesce(sum(saf), 0)) from st),
      'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie) order by x.starts_at desc, x.event_id, x.nr), '[]')
        from (select * from m order by m.starts_at desc, m.event_id, m.nr limit 60) x)),
    'teams', (select coalesce(json_agg(json_build_object('key', t.key,
        'rec', (select array[count(*) filter (where wir > sie), count(*) filter (where wir < sie), count(*) filter (where wir = sie)] from g where g.team = t.key and g.jahr = j.jahr),
        'form', (select coalesce(string_agg(case when x.wir > x.sie then 'S' when x.wir < x.sie then 'N' else 'U' end, '' order by x.starts_at, x.event_id, x.nr), '')
          from (select * from g where g.team = t.key and g.jahr = j.jahr and g.wir is not null order by g.starts_at desc, g.event_id desc, g.nr desc limit 5) x)) order by t.created_at, t.key), '[]') from public.teams t),
    'games', (select coalesce(json_agg(json_build_object('day', x.tag, 'team', x.team, 'vs', x.gegner, 'us', x.wir, 'them', x.sie) order by x.starts_at desc, x.event_id, x.nr), '[]')
      from (select g.*, row_number() over (partition by g.team order by g.starts_at desc, g.event_id, g.nr) as platz from g where g.wir is not null) x where x.platz <= 40))
  from ich, j
$$;

revoke all on function private.stand(), private.code_frisch(), public.hand_over(uuid), public.my_season() from public, anon, authenticated;
grant execute on function public.hand_over(uuid), public.my_season() to authenticated;

notify pgrst, 'reload schema';

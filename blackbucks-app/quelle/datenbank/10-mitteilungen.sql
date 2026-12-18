-- Blackbucks, Schritt 10: Mitteilungen auf der Startseite, Events für mehrere Teams, WhatsApp-Schalter, Teamfarbe Grau
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regclass('private.themen') is null then
    raise exception 'Zuerst den Text von Schritt 9 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Teams: vierte Farbe Grau ----
alter table public.teams drop constraint if exists teams_look_check;
alter table public.teams add constraint teams_look_check check (look in ('black', 'white', 'verein', 'grau'));
create or replace function public.save_team(p_key text, p_name text, p_look text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 30 then return 'teamname'; end if;
  if p_look is null or p_look not in ('black', 'white', 'verein', 'grau') then return 'farbe'; end if;
  if p_key is null then
    if (select count(*) from public.teams) >= 12 then return 'genug_teams'; end if;
    insert into public.teams (key, name, look) values ('t' || left(replace(gen_random_uuid()::text, '-', ''), 10), n, p_look);
  else
    update public.teams set name = n, look = p_look where key = p_key;
    if not found then return 'team_weg'; end if;
  end if;
  return 'ok';
exception when unique_violation then return 'team_gibt_es';
end $$;

-- ---- Events für mehrere Teams ----
-- teams: für welche Teams das Event ist, leer heisst ganzer Verein. team bleibt das erste davon, damit ältere Teile weiterlaufen.
alter table public.events add column if not exists teams text[];
create or replace function private.event_teams() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.teams = '{}' then new.teams := null; end if;
  if tg_op = 'UPDATE' and new.teams is not distinct from old.teams and new.team is distinct from old.team then
    new.teams := case when new.team is null then null else array[new.team] end;
  elsif new.teams is not null then new.team := new.teams[1];
  elsif tg_op = 'UPDATE' then new.team := null;
  elsif new.team is not null then new.teams := array[new.team];
  end if;
  return new;
end $$;
drop trigger if exists teams_mit on public.events;
create trigger teams_mit before insert or update on public.events for each row execute function private.event_teams();
update public.events set teams = array[team] where team is not null and teams is null;

-- Verwalten: Admins alles, Coaches nur, wenn alle Teams ihre sind. Sehen: wer in einem der Teams ist, bei Vereinsevents alle.
create or replace function private.can_teams(p_teams text[]) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or coalesce(cardinality(p_teams) > 0 and p_teams <@ private.coach_teams(), false) $$;
create or replace function private.sees_teams(p_teams text[]) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.my_teams() is not null and (p_teams is null or p_teams && private.my_teams() or private.is_admin()) $$;
create or replace function private.invited(p_teams text[], p public.profiles) returns boolean
language sql stable set search_path = '' as
$$ select p.blocked_at is null and (p_teams is null or p_teams && coalesce(p.teams, array[p.team])) $$;

create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, private.can_teams(e.teams) as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, n.no, n.wait
    from public.events e, lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;
create or replace function public.event_people(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by lower(p.name)), '[]')
  from public.events e join public.profiles p on private.invited(e.teams, p)
  left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
  where e.id = p_event and e.kind <> 'ref' and e.signup_until is not null and private.sees_teams(e.teams)
$$;
create or replace function public.vote_event(p_event bigint, is_coming boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event and kind <> 'ref' and signup_until is not null and private.my_teams() is not null and (teams is null or teams && private.my_teams());
  if e.id is null or is_coming is null then return 'event_weg'; end if;
  if e.cancelled then return 'event_abgesagt'; end if;
  if now() >= private.event_closes(e) then return 'zu_spaet'; end if;
  insert into public.event_votes (event_id, user_id, coming) values (p_event, auth.uid(), is_coming)
  on conflict (event_id, user_id) do update set coming = excluded.coming, updated_at = now();
  return 'ok';
end $$;

-- Ein Event erstellen (p_id leer) oder ändern, für ein Team, mehrere oder den ganzen Verein (p_teams leer).
-- Bei einem neuen Datum gelten die alten Antworten nicht mehr. Wer nach einer Änderung nicht mehr eingeladen ist, verliert seine Antwort.
create or replace function public.save_event_for(p_id bigint, p_kind text, p_teams text[], p_title text, p_place text, p_day date, p_time time, p_last date, p_until date, p_about text, p_photo text) returns json
language plpgsql security definer set search_path = '' as $$
declare e public.events; ti text := private.tidy(p_title); pl text := private.tidy(p_place); ab text := trim(coalesce(p_about, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich';
  la date := nullif(p_last, p_day); today date := (now() at time zone 'Europe/Zurich')::date; moved boolean; f uuid; r text;
  nt text[] := case when cardinality(p_teams) > 0 then array(select key from public.teams where key = any (p_teams) order by created_at) end;
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null then
    select * into e from public.events where id = p_id and kind <> 'ref';
    if e.id is null or not private.can_teams(e.teams) then return json_build_object('r', 'event_weg'); end if;
  end if;
  if not private.can_teams(nt) then return json_build_object('r', 'event_recht'); end if;
  if cardinality(nt) < (select count(distinct x) from unnest(p_teams) x) then return json_build_object('r', 'team_weg'); end if;
  r := case
    when p_kind is null or p_kind not in ('gameday', 'weekend', 'hv', 'event') or p_day is null or p_time is null then 'fehlt_event'
    when char_length(ti) not between 2 and 60 then 'titel'
    when char_length(pl) not between 2 and 80 then 'ort'
    when s <= now() and s is distinct from e.starts_at then 'vergangen'
    when p_day > today + 800 then 'zu_weit_event'
    when la < p_day or la > p_day + 30 then 'letzter_tag'
    when p_until > p_day then 'schluss_spaet'
    when p_until < today and p_until is distinct from e.signup_until then 'schluss_vorbei'
    when char_length(ab) > 1500 then 'text_lang'
    when p_photo <> '' and not private.is_photo(p_photo) then 'foto' end;
  if r is not null then return json_build_object('r', r); end if;
  if p_id is null then
    insert into public.events (kind, teams, team, title, place, starts_at, last_day, signup_until, about, created_by) values (p_kind, nt, nt[1], ti, pl, s, la, p_until, ab, auth.uid()) returning * into e;
  else
    moved := (e.starts_at at time zone 'Europe/Zurich')::date <> p_day;
    update public.events set kind = p_kind, teams = nt, team = nt[1], title = ti, place = pl, starts_at = s, last_day = la, signup_until = p_until, about = ab, cancelled = cancelled and not moved where id = p_id;
    if moved then delete from public.event_votes where event_id = p_id;
    elsif e.teams is distinct from nt then delete from public.event_votes v using public.profiles p where v.event_id = p_id and p.id = v.user_id and not private.invited(nt, p);
    end if;
  end if;
  if p_photo is not null then
    if p_photo <> '' then insert into private.photos (event_id, data) values (e.id, p_photo) returning id into f; end if;
    update public.events set photo = f where id = e.id;
    delete from private.photos where event_id = e.id and id is distinct from f;
  end if;
  return json_build_object('r', 'ok', 'id', e.id);
end $$;
-- Wie bisher, für eine ältere App auf einem Handy: ein Team. Beim Ändern bleiben die Teams, wie sie sind.
create or replace function public.save_event(p_id bigint, p_kind text, p_team text, p_title text, p_place text, p_day date, p_time time, p_last date, p_until date, p_about text, p_photo text) returns json
language sql security definer set search_path = '' as $$
  select public.save_event_for(p_id, p_kind, case when p_id is null then case when p_team is not null then array[p_team] end else (select teams from public.events where id = p_id) end,
    p_title, p_place, p_day, p_time, p_last, p_until, p_about, p_photo)
$$;
create or replace function public.cancel_event(p_id bigint, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id and kind <> 'ref';
  if e.id is null or not private.can_teams(e.teams) then return 'event_weg'; end if;
  update public.events set cancelled = coalesce(p_on, false) where id = p_id;
  return 'ok';
end $$;
create or replace function public.remove_event(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_id;
  if e.id is null or not private.can_teams(e.teams) then return 'event_weg'; end if;
  delete from public.events where id = p_id;
  return 'ok';
end $$;
-- Ein Team löschen: Events mehrerer Teams bleiben für die anderen. Events nur dieses Teams verschwinden wie seine Trainings.
create or replace function public.remove_team(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if not exists (select 1 from public.teams where key = p_key) then return 'team_weg'; end if;
  if (select count(*) from public.teams) < 2 then return 'letztes_team'; end if;
  update public.profiles p set teams = array_remove(coalesce(p.teams, array[p.team]), p_key),
    team = case when p.team = p_key then (array_remove(coalesce(p.teams, array[p.team]), p_key))[1] else p.team end
  where p_key = any (coalesce(p.teams, array[p.team]));
  update public.events set teams = array_remove(teams, p_key) where p_key = any (teams) and cardinality(teams) > 1;
  delete from public.teams where key = p_key;
  return 'ok';
end $$;
-- Eine Person speichern, wie bisher. Antworten bei Events fallen weg, wenn sie in keinem der Teams mehr ist.
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  if t.role = 'admin' and t.id = auth.uid() and not 'admin' = any (r) then return 'selbst'; end if;
  update public.profiles set
    teams = array(select key from public.teams where key = any (p_teams) order by created_at),
    team = case when t.team = any (p_teams) then t.team else (select key from public.teams where key = any (p_teams) order by created_at limit 1) end,
    roles = array(select distinct unnest(r) order by 1), in_contacts = coalesce(p_contacts, false),
    new_until = case when 'nicht_neu' = any (p_roles) then null when 'neu' = any (p_roles) and t.new_until >= private.today() then t.new_until when 'neu' = any (p_roles) then private.today() + 60 else t.new_until end,
    role = case when t.role = 'globaladmin' then 'globaladmin' when 'admin' = any (r) then 'admin' when 'coach' = any (r) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and x.team <> all (p_teams);
  delete from public.event_votes v using public.events x where v.user_id = person and x.id = v.event_id and x.starts_at > now() and x.teams is not null and not (x.teams && p_teams);
  return 'ok';
end $$;
-- Archiv: vergangene Trainings und Events, neu mit allen Teams eines Events
create or replace function public.archive(how_many int) returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select 't' as type, t.id, t.team, array[t.team] as teams, 'Training' as title, t.place, t.starts_at, null::date as last_day, coalesce(t.decision = 'abgesagt', false) as cancelled,
      (select count(*) from public.votes v where v.training_id = t.id and v.coming) as yes from public.trainings t where t.ends_at <= now()
    union all
    select 'e', e.id, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.cancelled,
      (select count(*) from public.event_votes v where v.event_id = e.id and v.coming) from public.events e where e.kind <> 'ref' and private.is_over(e))
  select case when private.is_admin() then json_build_object('total', (select count(*) from a),
    'items', (select coalesce(json_agg(x order by x.starts_at desc, x.type, x.id), '[]') from (select * from a order by starts_at desc, type, id limit least(greatest(coalesce(how_many, 10), 1), 400)) x)) end
$$;
create or replace function public.archive_people(p_type text, p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'there', coalesce(v.coming, false)) order by lower(p.name), p.number)
    from (select id, array[team] as teams from public.trainings where p_type = 't' and id = p_id and ends_at <= now()
      union all select e.id, e.teams from public.events e where p_type = 'e' and e.id = p_id and e.kind <> 'ref' and private.is_over(e)) x
    cross join public.profiles p
    left join lateral (select coming from public.votes where p_type = 't' and training_id = x.id and user_id = p.id union all select coming from public.event_votes where p_type = 'e' and event_id = x.id and user_id = p.id) v on true
    where private.invited(x.teams, p) or v.coming), '[]') end
$$;

-- ---- WhatsApp und Handynummer ----
-- wa: ob andere einem auf WhatsApp schreiben können. Ist er aus, gibt die Datenbank die Nummer dafür gar nicht heraus.
alter table private.phones add column if not exists wa boolean not null default true;
create or replace function private.person_json(p public.profiles) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'me', p.id = auth.uid(),
    'roles', private.shown_roles(p), 'teams', coalesce(p.teams, array_remove(array[p.team], null)),
    'look', coalesce((select look from public.teams where key = p.team), 'verein'),
    'wa', (select ltrim(phone, '+') from private.phones where user_id = p.id and wa), 'tel', (select phone from private.phones where user_id = p.id and shown))
$$;
create or replace function public.set_whatsapp(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then return 'person_weg'; end if;
  update private.phones set wa = coalesce(p_on, false) where user_id = auth.uid();
  return case when found then 'ok' else 'keine_nummer' end;
end $$;
-- Die Handynummer ganz löschen. Sie steht danach nirgends mehr.
create or replace function public.remove_phone() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then return 'person_weg'; end if;
  delete from private.phones where user_id = auth.uid();
  return 'ok';
end $$;

-- ---- Kontakte: Vorstand und Verantwortliche. Coaches und Spielervertretung stehen nur bei ihrem Team auf der Startseite. ----
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(private.person_json(p) order by lower(p.name)) from public.profiles p
    where p.blocked_at is null and exists (select 1 from unnest(private.shown_roles(p)) r where r not in ('coach', 'spielervertretung'))), '[]') end
$$;

-- ---- Mitteilungen: Admins schreiben, alle sehen sie auf der Startseite, bis sie sie wegklicken ----
create table if not exists private.notices (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 2 and 60),
  text text not null default '' check (char_length(text) <= 800),
  until date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists private.notice_seen (
  notice bigint not null references private.notices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (notice, user_id)
);
alter table private.notices enable row level security;
alter table private.notice_seen enable row level security;
revoke all on private.notices, private.notice_seen from public, anon, authenticated;

-- Für die Startseite: was noch gilt und man nicht weggeklickt hat
create or replace function private.notices_json() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(json_build_object('id', n.id, 'title', n.title, 'text', n.text, 'until', n.until, 'at', n.created_at) order by n.created_at desc, n.id desc)
    from (select * from private.notices n where coalesce(n.until >= private.today(), true)
      and not exists (select 1 from private.notice_seen s where s.notice = n.id and s.user_id = auth.uid()) order by n.created_at desc, n.id desc limit 5) n), '[]') end
$$;
create or replace function public.dismiss_notice(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  insert into private.notice_seen (notice, user_id) select id, auth.uid() from private.notices where id = p_id on conflict do nothing;
  return case when exists (select 1 from private.notices where id = p_id) then 'ok' else 'mitteilung_weg' end;
end $$;
-- Für Admins: alle Mitteilungen der letzten Zeit, und wie viele sie schon weggeklickt haben
create or replace function public.notices_admin() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then json_build_object(
    'people', (select count(*) from public.profiles where blocked_at is null),
    'items', coalesce((select json_agg(x order by x.at desc, x.id desc) from (select n.id, n.title, n.text, n.until, n.created_at as at, coalesce(n.until >= private.today(), true) as live,
      (select name from public.profiles where id = n.created_by) as by, (select count(*) from private.notice_seen s join public.profiles p on p.id = s.user_id where s.notice = n.id and p.blocked_at is null) as seen
      from private.notices n order by n.created_at desc, n.id desc limit 20) x), '[]')) end
$$;
create or replace function public.save_notice(p_title text, p_text text, p_until date) returns json
language plpgsql security definer set search_path = '' as $$
declare ti text := private.tidy(p_title); tx text := trim(coalesce(p_text, '')); k bigint;
begin
  if not private.is_admin() then return json_build_object('r', 'kein_admin'); end if;
  if char_length(ti) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if char_length(tx) > 800 then return json_build_object('r', 'text_lang'); end if;
  if p_until < private.today() then return json_build_object('r', 'bis_vorbei'); end if;
  if p_until > private.today() + 366 then return json_build_object('r', 'zu_weit'); end if;
  if (select count(*) from private.notices where coalesce(until >= private.today(), true)) >= 10 then return json_build_object('r', 'zu_viele'); end if;
  delete from private.notices where created_at < now() - interval '1 year' and coalesce(until < private.today(), true);
  insert into private.notices (title, text, until, created_by) values (ti, tx, p_until, auth.uid()) returning id into k;
  return json_build_object('r', 'ok', 'id', k);
end $$;
create or replace function public.remove_notice(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  delete from private.notices where id = p_id;
  return case when found then 'ok' else 'mitteilung_weg' end;
end $$;

-- ---- Die eigenen Angaben, neu mit dem WhatsApp-Schalter ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;
-- Alles für die App auf einmal, neu mit den Mitteilungen
create or replace function private.list_for(p_teams text[], how_many int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and team = any (p_teams)),
    'trainings', private.cards(p_teams, how_many),
    'events', private.events_json(),
    'coaches', private.coaches(),
    'contacts', private.contacts(),
    'jobs', private.jobs_json(),
    'notices', private.notices_json())
$$;

revoke all on function private.event_teams(), private.can_teams(text[]), private.sees_teams(text[]), private.invited(text[], public.profiles),
  public.save_event_for(bigint, text, text[], text, text, date, time, date, date, text, text), public.set_whatsapp(boolean), public.remove_phone(),
  private.notices_json(), public.dismiss_notice(bigint), public.notices_admin(), public.save_notice(text, text, date), public.remove_notice(bigint) from public, anon, authenticated;
grant execute on function public.save_event_for(bigint, text, text[], text, text, date, time, date, date, text, text), public.set_whatsapp(boolean), public.remove_phone(),
  private.notices_json(), public.dismiss_notice(bigint), public.notices_admin(), public.save_notice(text, text, date), public.remove_notice(bigint) to authenticated;
notify pgrst, 'reload schema';

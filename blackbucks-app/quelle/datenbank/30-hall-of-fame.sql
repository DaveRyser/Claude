-- Blackbucks, Schritt 30: Hall of Fame und Ehrenmitglieder, anmelden ohne Team, und Mitglieder sehen bei Trainings und Events nur noch, wer dabei ist.
-- Wer Sportverantwortlich ist, hat die gleichen Rechte wie ein Admin und bearbeitet dazu die alten Saisons. Spielervertreter sehen bei Kontakt alle anderen.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 29 ausführen, dann diesen.'; end if;
  if private.stand() < 29 then raise exception 'Zuerst den Text von Schritt 29 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 30 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 30 $$;

-- ---- Wer kommt? Mitglieder sehen nur, wer dabei ist ----
-- Wer abgesagt oder noch nicht geantwortet hat, sehen bei Trainings nur Coaches und Admins, bei Events dazu der Vorstand.
create or replace function private.alle_antworten() returns boolean
language sql stable security definer set search_path = '' as $$ select private.leitung() or private.coach_teams() is not null $$;
create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.teams, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.teams && private.my_teams() as member, k.kann as can,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id
         where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team]) and (v.coming or k.kann)) as people
    from public.trainings t cross join lateral (select private.can_train(t.teams) as kann) k where t.ends_at > now() and t.teams && p_teams and private.my_teams() is not null
      and (t.teams && private.my_teams() or private.is_admin() or private.coach_teams() is not null)
    order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;

create or replace function private.events_json() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.id), '[]') from (
    select e.id, e.kind, e.team, e.teams, e.title, e.place, e.starts_at, e.last_day, e.signup_until, e.about, e.photo, e.pic, e.cancelled,
      e.signup_until is not null and not e.cancelled and now() < private.event_closes(e) as open, now() < e.starts_at as before_start,
      (e.teams is null or e.teams && private.my_teams()) as member, k.kann as can,
      (select v.coming from public.event_votes v where v.event_id = e.id and v.user_id = auth.uid()) as mine, n.yes, case when a.alle then n.no end as no, case when a.alle then n.wait end as wait,
      case when k.kann then json_build_object('at', e.push_at, 'text', e.push_text, 'sent', e.push_sent_at) end as push,
      -- Resultate sehen alle, die den Gameday sehen. «res»: diese Person darf sie jetzt eintragen.
      (select json_agg(json_build_object('team', s.team, 'vs', s.gegner, 'us', s.wir, 'them', s.sie) order by s.nr) from private.spiele s where s.event_id = e.id) as games,
      coalesce(cardinality(private.spiel_teams(e.id)) > 0, false) as res,
      (select json_build_object('s', s.name, 'bis', w.bis, 'teams', (select coalesce(json_agg(json_build_object('key', x.team, 'done', x.fertig)), '[]') from private.mvp_stand(s.id, auth.uid()) x))
        from private.wahl() w join private.saisons s on s.id = w.saison_id where w.event_id = e.id and (e.teams is null or e.teams && private.my_teams())) as wahl,
      case when private.ist_hv(e) and not e.cancelled and private.is_admin() and e.starts_at > now() and e.starts_at < now() + interval '100 days' and private.saison_ab() < e.starts_at - interval '183 days'
        and not exists (select 1 from private.saisons s where s.ab > now() and s.ab < e.starts_at) then true end as neu
    from (select private.alle_antworten() as alle) a, public.events e cross join lateral (select private.can_plan(e) as kann) k,
      lateral (select count(*) filter (where v.coming) as yes, count(*) filter (where not v.coming) as no, count(*) filter (where v.coming is null) as wait
      from public.profiles p left join public.event_votes v on v.event_id = e.id and v.user_id = p.id where private.invited(e.teams, p)) n
    where e.kind <> 'ref' and private.sees_teams(e.teams) and coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) >= (now() at time zone 'Europe/Zurich')::date
    order by e.starts_at, e.id limit 60) x
$$;

create or replace function public.event_people(p_event bigint) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by lower(p.name)), '[]')
  from (select private.alle_antworten() as alle) a, public.events e join public.profiles p on private.invited(e.teams, p)
  left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
  where e.id = p_event and e.kind <> 'ref' and e.signup_until is not null and private.sees_teams(e.teams) and (v.coming or a.alle)
$$;

-- ---- Beitreten, ohne schon ein Team zu haben ----
alter table private.antraege alter column team drop not null;
create or replace function public.join_club(code text, my_name text, my_number int, my_team text) returns text
language plpgsql security definer set search_path = '' as $$
declare c private.club; n text := private.tidy(my_name); m text;
begin
  if auth.uid() is null then return 'kein_login'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then return 'ok'; end if;
  if exists (select 1 from private.antraege where user_id = auth.uid()) then return 'wartet'; end if;
  -- Das Konto gibt es nicht mehr, zum Beispiel nach einer Ablehnung. Der Ausweis gilt bei Supabase noch bis zu einer Stunde.
  if not exists (select 1 from auth.users where id = auth.uid()) then return 'konto_weg'; end if;
  if char_length(coalesce(n, '')) not between 2 and 40 then return 'name'; end if;
  if my_number not between 0 and 99 then return 'number'; end if;
  -- Versuche laufen nacheinander, auch wenn viele gleichzeitig kommen. Sonst zählt die Bremse falsch.
  perform pg_advisory_xact_lock(23, 1);
  m := private.mail_summe(auth.uid());
  delete from private.tries where at < now() - interval '1 day';
  if (select count(*) >= 200 or count(*) filter (where user_id = auth.uid() or mail = m) >= 5
      from private.tries where at > now() - interval '1 hour') then return 'zu_viele'; end if;
  select * into c from private.club;
  if c.hash is null or code is null or c.hash <> encode(sha256(convert_to(c.salt || trim(code), 'UTF8')), 'hex') then
    insert into private.tries (user_id, mail) values (auth.uid(), m);
    return 'falsch';
  end if;
  -- Ohne Team heisst «noch offen». Dann teilt ein Admin die Person später ein.
  if my_team is not null and not exists (select 1 from public.teams where key = my_team) then return 'team_weg'; end if;
  if (select count(*) >= 200 from private.antraege) then return 'voll'; end if;
  insert into private.antraege (user_id, name, number, team) values (auth.uid(), n, my_number, my_team) on conflict (user_id) do nothing;
  perform private.antrag_push();
  return 'wartet';
end $$;

-- ---- Sportverantwortlich: wie ein Admin, dazu die alten Saisons ----
-- In der Spalte «role» steht dafür «admin». Damit gelten alle Regeln für Admins, auch Zwei-Faktor. Einen der zwei Plätze für Admins braucht es dafür nicht.
create or replace function private.admin_platz(p public.profiles) returns boolean
language sql immutable set search_path = '' as $$ select p.role = 'admin' and ('admin' = any (p.roles) or not 'sport' = any (p.roles)) $$;
create or replace function private.plaetze(p_role text) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.profiles p where p.blocked_at is null and case when p_role = 'admin' then private.admin_platz(p) else p.role = p_role end $$;
-- Wer die Rolle schon hatte, bekommt jetzt die Rechte dazu
update public.profiles set role = 'admin' where 'sport' = any (roles) and role in ('mitglied', 'coach');

create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(27, 1); -- zwei Admins gleichzeitig: einer nach dem anderen, sonst wären es am Ende drei
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin', 'ordner_verwaltung'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
  if t.role = 'globaladmin' and t.id <> auth.uid() then return 'globaladmin'; end if;
  -- Diese Rolle gibt mehr Rechte als «Admin». Darum gibt und nimmt sie nur ein Globaladmin.
  if ('sport' = any (r)) <> ('sport' = any (t.roles)) and not private.is_global() then return 'kein_globaladmin'; end if;
  if private.admin_platz(t) and t.id = auth.uid() and not 'admin' = any (r) then return 'selbst'; end if;
  if 'admin' = any (r) and not private.admin_platz(t) and t.role <> 'globaladmin' and private.plaetze('admin') >= 2 then return 'admins_voll'; end if;
  update public.profiles set
    teams = array(select key from public.teams where key = any (p_teams) order by created_at),
    team = case when t.team = any (p_teams) then t.team else (select key from public.teams where key = any (p_teams) order by created_at limit 1) end,
    roles = array(select distinct unnest(r) order by 1), in_contacts = coalesce(p_contacts, false),
    new_until = case when 'nicht_neu' = any (p_roles) then null when 'neu' = any (p_roles) and t.new_until >= private.today() then t.new_until when 'neu' = any (p_roles) then private.today() + 60 else t.new_until end,
    role = case when t.role = 'globaladmin' then 'globaladmin' when r && array['admin', 'sport'] then 'admin' when 'coach' = any (r) then 'coach' else 'mitglied' end
  where id = person;
  delete from public.votes v using public.trainings x where v.user_id = person and x.id = v.training_id and x.starts_at > now() and not (x.teams && p_teams);
  delete from public.event_votes v using public.events x where v.user_id = person and x.id = v.event_id and x.starts_at > now() and x.teams is not null and not (x.teams && p_teams);
  return 'ok';
end $$;

create or replace function public.block_person(p_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(27, 1);
  select * into t from public.profiles where id = p_id;
  if t.id is null then return 'person_weg'; end if;
  if t.id = auth.uid() then return 'selbst'; end if;
  if t.role = 'globaladmin' then return 'globaladmin'; end if;
  if coalesce(p_on, false) then
    update public.profiles set blocked_at = coalesce(blocked_at, now()) where id = t.id;
    delete from public.votes v using public.trainings x where v.user_id = t.id and x.id = v.training_id and x.starts_at > now();
    delete from public.event_votes v using public.events x where v.user_id = t.id and x.id = v.event_id and x.starts_at > now();
  elsif t.blocked_at is not null and private.admin_platz(t) and private.plaetze('admin') >= 2 then
    -- Ein gesperrter Admin kommt zurück, aber beide Plätze sind inzwischen besetzt: dann ohne diese Rolle
    update public.profiles set blocked_at = null, roles = array_remove(roles, 'admin'), role = case when 'sport' = any (roles) then 'admin' when 'coach' = any (roles) then 'coach' else 'mitglied' end where id = t.id;
    return 'ok_ohne_admin';
  else
    update public.profiles set blocked_at = null where id = t.id;
  end if;
  return 'ok';
end $$;

create or replace function public.hand_over(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare ich public.profiles; t public.profiles;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  if p_id = auth.uid() then return 'selbst'; end if;
  perform pg_advisory_xact_lock(27, 1);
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
  -- Wer übergibt, wird Admin. Übernimmt ein Admin, wird sein Platz frei, bei Sportverantwortlichen nicht. Wer selbst Sportverantwortlich ist, braucht keinen Platz.
  if not private.admin_platz(t) and not 'sport' = any (ich.roles) and private.plaetze('admin') >= 2 then return 'admins_voll'; end if;
  -- Das Tutorial für Admins hat für den Globaladmin eine Folie mehr, darum kommt die Karte dafür nochmals.
  update public.profiles set role = 'globaladmin', done = array_remove(done, 'tutadmin') where id = t.id;
  update public.profiles set role = 'admin', roles = case when 'sport' = any (roles) then array_remove(roles, 'admin') else array(select distinct r from unnest(array_append(roles, 'admin')) r order by 1) end where id = ich.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist jetzt Globaladmin', 'Die Rolle wurde dir übergeben. Unten im Reiter Admin steht ein neuer Bereich für dich.'
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return 'ok';
end $$;

create or replace function public.drop_global(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; frei boolean; sport boolean;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  if not private.code_frisch() then return 'code_neu'; end if;
  if p_id = auth.uid() then return 'selbst'; end if;
  perform pg_advisory_xact_lock(27, 1);
  if not private.is_global() then return 'kein_globaladmin'; end if;
  select * into t from public.profiles where id = p_id for update;
  if t.id is null then return 'person_weg'; end if;
  if t.role <> 'globaladmin' then return 'nicht_global'; end if;
  sport := 'sport' = any (t.roles); -- bleibt Sportverantwortlich, mit den gleichen Rechten wie ein Admin
  frei := private.plaetze('admin') < 2;
  update public.profiles set role = case when frei or sport then 'admin' when 'coach' = any (roles) then 'coach' else 'mitglied' end,
    roles = case when frei and not sport then array(select distinct r from unnest(array_append(roles, 'admin')) r order by 1) else array_remove(roles, 'admin') end where id = t.id;
  insert into private.push_queue (user_id, title, body)
    select t.id, 'Du bist nicht mehr Globaladmin', case when frei or sport then 'Du bist weiterhin Admin.' else 'Auch die Rolle Admin hast du nicht mehr, beide Plätze sind besetzt.' end
    where exists (select 1 from private.push_subs s where s.user_id = t.id);
  return case when frei or sport then 'ok' else 'ok_ohne_admin' end;
end $$;

create or replace function public.admins_2fa() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_global() then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number, 'photo', p.photo, 'role', p.role,
    'look', coalesce((select look from public.teams where key = p.team), 'verein'), 'me', p.id = auth.uid(), 'mfa', private.has_2fa(p.id), 'spv', 'sport' = any (p.roles), 'platz', private.admin_platz(p))
    order by p.role = 'globaladmin' desc, lower(p.name)) from public.profiles p where p.role in ('admin', 'globaladmin') and p.blocked_at is null), '[]') end
$$;

-- Alte Saisons bearbeiten: Globaladmins und Sportverantwortliche. In den Funktionen von Schritt 29 ändert sich nur diese eine Frage.
create or replace function private.saison_chef() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_global() or (private.is_admin() and exists (select 1 from public.profiles where id = auth.uid() and 'sport' = any (roles))) $$;
do $$
declare f record; n int := 0;
begin
  for f in select pg_get_functiondef(p.oid) as text from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('save_season_team', 'drop_season_team', 'show_season_team', 'save_awards', 'save_season', 'remove_season', 'seasons', 'season') loop
    execute replace(f.text, 'private.is_global()', 'private.saison_chef()');
    n := n + 1;
  end loop;
  if n <> 8 then raise exception 'Bei den Saisons fehlt eine Funktion. Es ist nichts geändert. Schick mir diese Meldung.'; end if;
end $$;

-- ---- Kontakt: Spielervertreter aller Teams ----
-- Das sehen die Spielervertreter selbst und die Admins. Alle anderen sehen wie bisher auf der Startseite die ihres eigenen Teams.
create or replace function private.reps() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() or exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null and 'spielervertretung' = any (roles)) then coalesce((
    select json_agg(private.person_json(p) order by (select min(t.created_at) from public.teams t where t.key = any (coalesce(p.teams, array[p.team]))) nulls last, lower(p.name))
    from public.profiles p where p.blocked_at is null and 'spielervertretung' = any (p.roles)), '[]') end
$$;

-- ---- MVP der letzten Saison: steht klein über der eigenen Nummer ----
create or replace function private.war_mvp() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ehrungen e, lateral private.saison_liste(e.saison_id) l where e.user_id = auth.uid() and e.platz = 0 and l.key = e.team and not l.weg
    and e.saison_id = (select s.id from private.saisons s where s.ab < private.saison_ab() order by s.ab desc, s.id desc limit 1))
$$;

-- ---- Was die App beim Öffnen holt: neu die Spielervertreter, «mvp», und «offen»: Beitreten geht auch ohne Team ----
create or replace function private.list_for(p_keys text[], p_anzahl int) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'antrag', private.mein_antrag(),
    'offen', true,
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'mvp', private.war_mvp(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and teams && p_keys),
    'trainings', private.cards(p_keys, p_anzahl),
    'events', private.events_json(),
    'refs', private.refs_json(p_keys),
    'coaches', private.coaches(),
    'contacts', private.contacts(),
    'reps', private.reps(),
    'jobs', private.jobs_json(),
    'notices', private.notices_json())
$$;

-- ---- Hall of Fame und Ehrenmitglieder ----
-- Eintragen kann nur ein Globaladmin, sehen können es alle Mitglieder. Wer in der App ist, steht mit Name und Foto aus dem Profil da (user_id), alle anderen mit dem Namen, den der Globaladmin schreibt.
create table if not exists private.hall (
  id bigint generated always as identity primary key,
  art text not null check (art in ('fame', 'ehren')),
  user_id uuid references public.profiles (id) on delete cascade, -- wer sein Konto löscht, verschwindet auch hier
  name text check (char_length(name) between 2 and 40),
  jahr int check (jahr between 1950 and 2100),
  info text not null default '' check (char_length(info) <= 200),
  photo uuid references private.photos (id) on delete set null, -- eigenes Foto für hier, sonst das aus dem Profil
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (name is null)),
  unique (art, user_id)
);
alter table private.hall enable row level security;
revoke all on private.hall from public, anon, authenticated;

-- Das Foto gehört zum Eintrag. Verschwindet der, oder kommt ein neues, geht auch das alte weg.
create or replace function private.hall_foto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.photos where id = old.photo;
  return null;
end $$;
drop trigger if exists hall_foto_weg on private.hall;
create trigger hall_foto_weg after delete on private.hall for each row when (old.photo is not null) execute function private.hall_foto();
drop trigger if exists hall_foto_neu on private.hall;
create trigger hall_foto_neu after update of photo on private.hall for each row when (old.photo is not null and old.photo is distinct from new.photo) execute function private.hall_foto();

create or replace function public.hall_list() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then (select coalesce(json_agg(json_build_object('id', h.id, 'art', h.art, 'name', coalesce(p.name, h.name), 'number', p.number, 'jahr', h.jahr, 'info', h.info,
      'photo', coalesce(h.photo, p.photo), 'eigen', h.photo is not null, 'konto', h.user_id is not null, 'user', case when private.is_global() then h.user_id end) order by h.jahr desc nulls last, lower(coalesce(p.name, h.name)), h.id), '[]')
    from private.hall h left join public.profiles p on p.id = h.user_id where h.user_id is null or p.blocked_at is null) end
$$;

-- p_id leer: neu. p_user: ein Mitglied, sonst zählt p_name. p_photo: leer lassen heisst wie bisher, '' nimmt das Foto weg.
create or replace function public.save_hall(p_id bigint, p_art text, p_user uuid, p_name text, p_jahr int, p_info text, p_photo text) returns text
language plpgsql security definer set search_path = '' as $$
declare h private.hall; n text := private.tidy(p_name); i text := btrim(coalesce(p_info, '')); u uuid := p_user; f uuid;
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  perform pg_advisory_xact_lock(30, 1);
  if p_id is not null then
    select * into h from private.hall where id = p_id for update; -- löscht jemand den Eintrag gerade, warten wir das ab
    if h.id is null then return 'hall_weg'; end if;
    u := h.user_id; -- zu wem ein Eintrag gehört, lässt sich danach nicht ändern
  elsif (select count(*) >= 200 from private.hall) then return 'hall_voll'; end if;
  if p_art is null or p_art not in ('fame', 'ehren') then return 'ehrung_falsch'; end if;
  if u is not null then
    if p_id is null then
      perform 1 from public.profiles where id = u and blocked_at is null for key share; -- auch hier: Löscht die Person gerade ihr Konto, warten wir das ab
      if not found then return 'person_weg'; end if;
    end if;
    n := null;
  elsif char_length(coalesce(n, '')) not between 2 and 40 then return 'name'; end if;
  if p_jahr is not null and p_jahr not between 1950 and extract(year from private.today())::int + 1 then return 'hall_jahr'; end if;
  if char_length(i) > 200 then return 'text_lang'; end if;
  if p_photo <> '' and not private.is_photo(p_photo) then return 'foto'; end if;
  if exists (select 1 from private.hall x where x.art = p_art and x.id is distinct from p_id and (x.user_id = u or lower(x.name) = lower(n))) then return 'hall_schon'; end if;
  if p_photo <> '' then insert into private.photos (data) values (p_photo) returning id into f; end if;
  if p_id is null then
    insert into private.hall (art, user_id, name, jahr, info, photo) values (p_art, u, n, p_jahr, i, f);
  else
    update private.hall set art = p_art, name = n, jahr = p_jahr, info = i, photo = case when p_photo is null then photo else f end where id = p_id;
  end if;
  return 'ok';
end $$;

create or replace function public.remove_hall(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_global() then return 'kein_globaladmin'; end if;
  delete from private.hall where id = p_id;
  return case when found then 'ok' else 'hall_weg' end;
end $$;

-- ---- Wer was aufrufen darf ----
revoke all on function private.stand(), private.alle_antworten(), private.cards(text[], int), private.events_json(), private.admin_platz(public.profiles), private.plaetze(text), private.saison_chef(), private.reps(), private.war_mvp(), private.list_for(text[], int), private.hall_foto(),
  public.event_people(bigint), public.join_club(text, text, int, text), public.save_person(uuid, text[], text[], boolean), public.block_person(uuid, boolean), public.hand_over(uuid), public.drop_global(uuid), public.admins_2fa(),
  public.hall_list(), public.save_hall(bigint, text, uuid, text, int, text, text), public.remove_hall(bigint) from public, anon, authenticated;
grant execute on function private.cards(text[], int), private.events_json(), private.reps(), private.war_mvp(), private.list_for(text[], int),
  public.event_people(bigint), public.join_club(text, text, int, text), public.save_person(uuid, text[], text[], boolean), public.block_person(uuid, boolean), public.hand_over(uuid), public.drop_global(uuid), public.admins_2fa(),
  public.hall_list(), public.save_hall(bigint, text, uuid, text, int, text, text), public.remove_hall(bigint) to authenticated;

notify pgrst, 'reload schema';

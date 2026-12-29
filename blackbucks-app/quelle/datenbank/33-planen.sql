-- Blackbucks, Schritt 33: Planen. Ablauf und Abstimmung bei Events, «Be a Fan» mit den Gamedays aller Teams, Coaches laden andere Teams ein,
-- Trainings aus den Übungen zusammenstellen, der Reiter «Lernen» mit Filmstudy und Hudl, und in Info der Teil «Weiteres» mit Dokumenten.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 32 ausführen, dann diesen.'; end if;
  if private.stand() < 32 then raise exception 'Zuerst den Text von Schritt 32 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 33 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 33 $$;

-- ==== 1. Events: Ablauf, Abstimmung, andere Teams einladen ====
create table if not exists private.event_plan (
  event_id bigint primary key references public.events (id) on delete cascade,
  plan jsonb not null default '[]' check (jsonb_typeof(plan) = 'array'), -- [{"z": "07:45", "t": "Treffpunkt Bahnhof"}], nach der Zeit sortiert
  frage text check (char_length(frage) between 2 and 120),
  antworten text[] not null default '{}' check (cardinality(antworten) <= 6),
  bis date, -- leer: bis das Event beginnt
  namen boolean not null default false, -- ein: Alle Eingeladenen sehen, wer was gewählt hat. Sonst nur Coaches, Admins und Vorstand.
  edited_by uuid references public.profiles (id) on delete set null,
  edited_at timestamptz not null default now(),
  check ((frage is null) = (cardinality(antworten) = 0))
);
create table if not exists private.event_wahl (
  event_id bigint not null references private.event_plan (event_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  antwort smallint not null check (antwort between 1 and 6),
  at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_wahl_user on private.event_wahl (user_id);
alter table private.event_plan enable row level security;
alter table private.event_wahl enable row level security;
revoke all on private.event_plan, private.event_wahl from public, anon, authenticated;

-- Lädt ein Coach andere Teams ein, steht in «host», welches Team einlädt. Nur dessen Coaches ändern das Event. Leer: Es gelten alle Teams, wie bisher.
alter table public.events add column if not exists host text[];
alter table private.club add column if not exists weiteres_da boolean not null default false; -- der Vorschlag bei «Weiteres» kommt nur einmal

create or replace function private.can_plan(e public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_teams(e.teams) or coalesce(array(select x from unnest(e.host) x where x = any (e.teams)) && private.coach_teams(), false)
    or (private.is_vorstand() and not private.im_archiv(e)) $$;


-- Eine Filmstudy erkennt die App am Titel oder am Bild. Man muss sie darum nirgends ein zweites Mal eintragen.
create or replace function private.ist_film(e public.events) returns boolean
language sql immutable set search_path = '' as $$ select e.kind <> 'ref' and (e.pic is not distinct from 'film' or e.title ~* 'film') $$;
-- «Be a Fan» zeigt nur Events mit Gameday, Playoffs oder Bowl im Titel. Alle anderen bleiben weg, auch wenn sie als Gameday erstellt sind. Gleich in teile/fan.js.
create or replace function private.ist_gameday(e public.events) returns boolean
language sql immutable set search_path = '' as $$ select e.kind <> 'ref' and e.title ~* '(game[ -]?day|play[ -]?off|bowl(?!ing|en))' and not private.ist_film(e) $$;
create or replace function private.event_ende(e public.events) returns date
language sql immutable set search_path = '' as $$ select coalesce(e.last_day, (e.starts_at at time zone 'Europe/Zurich')::date) $$;
-- Abstimmen geht bis zum Ende des Tages, der eingetragen ist, und höchstens bis das Event beginnt
create or replace function private.frage_offen(e public.events, p_bis date) returns boolean
language sql stable set search_path = '' as $$ select not e.cancelled and now() < e.starts_at and private.today() <= coalesce(p_bis, private.event_ende(e)) $$;

create or replace function private.extra_json(e public.events) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('plan', x.plan, 'frage', x.frage, 'antworten', x.antworten, 'bis', x.bis, 'namen', x.namen,
    'offen', x.frage is not null and private.frage_offen(e, x.bis) and exists (select 1 from public.profiles p where p.id = auth.uid() and private.invited(e.teams, p)),
    'meine', (select w.antwort from private.event_wahl w where w.event_id = e.id and w.user_id = auth.uid()),
    'zahlen', (select json_agg((select count(*) from private.event_wahl w join public.profiles p on p.id = w.user_id left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
      where w.event_id = e.id and w.antwort = i and private.invited(e.teams, p) and v.coming is distinct from false) order by i) from generate_series(1, cardinality(x.antworten)) i))
  from private.event_plan x where x.event_id = e.id
$$;

create or replace function public.save_event_for(p_id bigint, p_kind text, p_teams text[], p_title text, p_place text, p_day date, p_time time, p_last date, p_until date, p_about text, p_photo text) returns json
language plpgsql security definer set search_path = '' as $$
declare e public.events; ho text[]; mein text[] := private.coach_teams(); ti text := private.tidy(p_title); pl text := private.tidy(p_place); ab text := trim(coalesce(p_about, '')); s timestamptz := (p_day + p_time) at time zone 'Europe/Zurich';
  la date := nullif(p_last, p_day); today date := (now() at time zone 'Europe/Zurich')::date; moved boolean; f uuid; r text;
  nt text[] := case when cardinality(p_teams) > 0 then array(select key from public.teams where key = any (p_teams) order by created_at) end;
begin
  if private.coach_teams() is null and not private.is_vorstand() then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null then
    select * into e from public.events where id = p_id and kind <> 'ref';
    if e.id is null or not private.can_plan(e) then return json_build_object('r', 'event_weg'); end if;
  end if;
  -- Coaches laden seit Schritt 33 auch andere Teams ein, das eigene ist immer dabei
  if not (private.can_teams(nt) or coalesce(nt && mein, false) or private.is_vorstand()) then return json_build_object('r', 'event_recht'); end if;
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
  ho := nullif(array(select x from unnest(e.host) x where x = any (nt)), '{}');
  if ho is null and nt is not null and not private.can_teams(nt) and nt && mein then ho := array(select x from unnest(nt) x where x = any (mein)); end if;
  if p_id is null then
    insert into public.events (kind, teams, team, title, place, starts_at, last_day, signup_until, about, created_by, host) values (p_kind, nt, nt[1], ti, pl, s, la, p_until, ab, auth.uid(), ho) returning * into e;
  else
    moved := (e.starts_at at time zone 'Europe/Zurich')::date <> p_day;
    update public.events set kind = p_kind, teams = nt, team = nt[1], title = ti, place = pl, starts_at = s, last_day = la, signup_until = p_until, about = ab, cancelled = cancelled and not moved, host = ho where id = p_id;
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
      -- Ablauf und Abstimmung. Gezählt wird nur, wer eingeladen ist und nicht abgesagt hat.
      private.extra_json(e) as extra, case when private.ist_film(e) then true end as film,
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

-- Ablauf und Abstimmung speichern, beides zusammen. Leer heisst: Es gibt keinen Ablauf oder keine Abstimmung.
create or replace function public.save_ablauf(p_id bigint, p_plan jsonb, p_frage text, p_antworten text[], p_bis date, p_namen boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; o private.event_plan; pl jsonb := coalesce(p_plan, '[]'); f text := nullif(private.tidy(p_frage), ''); an text[]; alt text[];
begin
  if private.coach_teams() is null and not private.is_vorstand() then return 'kein_coach'; end if;
  select * into e from public.events where id = p_id and kind <> 'ref' for update;
  if e.id is null or not private.can_plan(e) then return 'event_weg'; end if;
  if jsonb_typeof(pl) <> 'array' then return 'ablauf'; end if;
  if jsonb_array_length(pl) > 20 or exists (select 1 from jsonb_array_elements(pl) x where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'z', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or char_length(private.tidy(x ->> 't')) not between 1 and 80) then return 'ablauf'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('z', x ->> 'z', 't', private.tidy(x ->> 't')) order by x ->> 'z', n), '[]') into pl from jsonb_array_elements(pl) with ordinality y(x, n);
  an := array(select private.tidy(x) from unnest(coalesce(p_antworten, '{}')) with ordinality y(x, n) where private.tidy(x) <> '' order by n);
  if f is null then an := '{}';
  elsif char_length(f) not between 2 and 120 then return 'frage';
  elsif cardinality(an) not between 2 and 6 or exists (select 1 from unnest(an) x where char_length(x) > 40) or (select count(distinct lower(x)) from unnest(an) x) < cardinality(an) then return 'antworten';
  elsif p_bis > private.event_ende(e) then return 'schluss_spaet';
  end if;
  perform private.aufraeumen_33();
  select * into o from private.event_plan where event_id = p_id;
  if f is null and pl = '[]' then delete from private.event_plan where event_id = p_id; return 'ok'; end if;
  insert into private.event_plan (event_id, plan, frage, antworten, bis, namen, edited_by) values (p_id, pl, f, an, case when f is not null then p_bis end, f is not null and coalesce(p_namen, false), auth.uid())
    on conflict (event_id) do update set plan = excluded.plan, frage = excluded.frage, antworten = excluded.antworten, bis = excluded.bis, namen = excluded.namen, edited_by = excluded.edited_by, edited_at = now();
  -- Eine andere Frage beginnt von vorn. Sonst bleibt jede Stimme bei ihrer Antwort, auch wenn die Reihenfolge ändert oder eine Antwort neu formuliert ist.
  if o.frage is distinct from f then delete from private.event_wahl where event_id = p_id;
  elsif o.antworten is distinct from an then
    alt := o.antworten;
    with z as (select w.user_id, coalesce(array_position(an, alt[w.antwort]), case when cardinality(an) = cardinality(alt) and an[w.antwort] <> all (alt) then w.antwort end) as neu from private.event_wahl w where w.event_id = p_id),
      weg as (delete from private.event_wahl w using z where w.event_id = p_id and w.user_id = z.user_id and z.neu is null)
    update private.event_wahl w set antwort = z.neu from z where w.event_id = p_id and w.user_id = z.user_id and z.neu is not null and z.neu <> w.antwort;
  end if;
  return 'ok';
end $$;


-- Abstimmen: p_antwort ist die Nummer der Antwort, leer nimmt die Stimme zurück
create or replace function public.vote_frage(p_id bigint, p_antwort int) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; x private.event_plan;
begin
  select ev.* into e from public.events ev join public.profiles p on p.id = auth.uid() and private.invited(ev.teams, p) where ev.id = p_id and ev.kind <> 'ref';
  if e.id is null then return 'event_weg'; end if;
  select * into x from private.event_plan where event_id = p_id for share; -- ändert jemand gerade die Antworten: einer nach dem anderen
  if x.frage is null then return 'frage_weg'; end if;
  if not private.frage_offen(e, x.bis) then return 'frage_zu'; end if;
  perform private.aufraeumen_33();
  if p_antwort is null then delete from private.event_wahl where event_id = p_id and user_id = auth.uid(); return 'ok'; end if;
  if p_antwort not between 1 and cardinality(x.antworten) then return 'frage_weg'; end if;
  insert into private.event_wahl (event_id, user_id, antwort) values (p_id, auth.uid(), p_antwort) on conflict (event_id, user_id) do update set antwort = excluded.antwort, at = now();
  return 'ok';
end $$;

-- Wer was gewählt hat. Coaches, Admins und Vorstand sehen alle und wer noch fehlt. Mitglieder nur, wenn der Coach die Namen für alle eingeschaltet hat.
create or replace function public.frage_leute(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('alle', a.alle, 'leute', (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'a', w.antwort) order by lower(p.name), p.number), '[]')
      from public.profiles p left join private.event_wahl w on w.event_id = e.id and w.user_id = p.id left join public.event_votes v on v.event_id = e.id and v.user_id = p.id
      where private.invited(e.teams, p) and v.coming is distinct from false and (w.antwort is not null or a.alle)))
  from (select private.alle_antworten() as alle) a, public.events e join private.event_plan x on x.event_id = e.id
  where e.id = p_id and x.frage is not null and private.sees_teams(e.teams) and (a.alle or x.namen)
$$;

-- ==== 2. «Be a Fan»: die Gamedays aller Teams ====
create table if not exists private.fans (
  event_id bigint not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists fans_user on private.fans (user_id);
alter table private.fans enable row level security;
revoke all on private.fans from public, anon, authenticated;

-- Die letzten vier Resultate und die nächsten Gamedays, von allen Teams. Wer zuschauen kommt, zählt nur als Zahl, ohne Namen.
create or replace function public.fan_seite() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object(
    'letzte', coalesce((select json_agg(x) from (select s.team, s.gegner as vs, s.wir as us, s.sie as them, e.title, e.starts_at from private.spiele s join public.events e on e.id = s.event_id
      where s.wir is not null and not e.cancelled and e.starts_at <= now() and private.stats_an(s.team, e.starts_at) order by e.starts_at desc, s.nr desc limit 4) x), '[]'),
    'naechste', coalesce((select json_agg(x) from (select e.id, e.title, e.place, e.starts_at, e.last_day, e.teams, private.invited(e.teams, p) as dabei,
        (select count(*) from private.fans f join public.profiles fp on fp.id = f.user_id and fp.blocked_at is null where f.event_id = e.id) as fans, exists (select 1 from private.fans f where f.event_id = e.id and f.user_id = p.id) as fan
      from public.events e join public.profiles p on p.id = auth.uid()
      where private.ist_gameday(e) and not e.cancelled and private.event_ende(e) >= private.today() order by e.starts_at, e.id limit 40) x), '[]')) end
$$;

create or replace function public.fan(p_event bigint, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  if not exists (select 1 from public.events e where e.id = p_event and private.ist_gameday(e) and not e.cancelled and private.event_ende(e) >= private.today()) then return 'event_weg'; end if;
  perform private.aufraeumen_33();
  if coalesce(p_on, false) then insert into private.fans (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
  else delete from private.fans where event_id = p_event and user_id = auth.uid(); end if;
  return 'ok';
end $$;

-- ==== 3. Trainings zusammenstellen ====
create table if not exists private.plaene (
  id bigint generated always as identity primary key,
  titel text not null check (char_length(titel) between 2 and 60),
  vorlage boolean not null default false, -- eine Vorlage hat kein Datum
  training_id bigint references public.trainings (id) on delete set null,
  teams text[] not null default '{}', -- Teams und Zeit vom Training. Sie bleiben, auch wenn es das Training nicht mehr gibt.
  start timestamptz,
  ende timestamptz,
  teile jsonb not null default '[]' check (jsonb_typeof(teile) = 'array'), -- [{"u": Übung oder leer, "t": "Titel", "m": Minuten, "n": "Notiz"}]
  sterne smallint check (sterne between 0 and 5),
  created_by uuid references public.profiles (id) on delete set null,
  edited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  check (vorlage = (start is null))
);
create unique index if not exists plaene_training on private.plaene (training_id); -- pro Training ein Plan
create index if not exists plaene_start on private.plaene (start);
-- Mit wem ein Plan geteilt ist. Diese Personen sehen genau diesen Plan, auch ohne Zugang zum Trainingsordner.
create table if not exists private.plan_leute (
  plan_id bigint not null references private.plaene (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (plan_id, user_id)
);
create index if not exists plan_leute_user on private.plan_leute (user_id);
-- Für wen eine Übung im Reiter «Lernen» steht: alle, qb, receiver, defense. Leer: nur im Trainingsordner.
alter table private.eintraege add column if not exists lernen text[] not null default '{}';
alter table private.eintraege drop constraint if exists eintraege_lernen_check;
alter table private.eintraege add constraint eintraege_lernen_check check (lernen <@ array['alle', 'qb', 'receiver', 'defense'] and cardinality(lernen) <= 4);
alter table private.plaene enable row level security;
alter table private.plan_leute enable row level security;
revoke all on private.plaene, private.plan_leute from public, anon, authenticated;

-- Im Archiv stehen die laufende und die letzte Saison. Ältere sehen nur Admins.
create or replace function private.plan_ab() returns timestamptz
language sql stable security definer set search_path = '' as $$ select coalesce((select ab from private.saisons where ab <= now() order by ab desc, id desc offset 1 limit 1), '-infinity'::timestamptz) $$;
create or replace function private.plan_sicht(p private.plaene) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_teams() is not null and (p.vorlage or p.start >= private.plan_ab() or private.is_admin())
    and (private.coach_teams() is not null or (not p.vorlage and exists (select 1 from private.plan_leute l where l.plan_id = p.id and l.user_id = auth.uid()))) $$;
-- Was jemand auch ohne Zugang zum Ordner sehen darf: Übungen im Reiter «Lernen» und Übungen aus einem geteilten Training
create or replace function private.ueb_frei(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_teams() is not null and (exists (select 1 from private.eintraege e where e.id = p_id and e.approved_at is not null and cardinality(e.lernen) > 0)
    or exists (select 1 from private.plan_leute l join private.plaene p on p.id = l.plan_id where l.user_id = auth.uid() and private.plan_sicht(p) and p.teile @> jsonb_build_array(jsonb_build_object('u', p_id)))) $$;
create or replace function private.bild_frei(p_bild uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.eintraege e where e.bild = p_bild and private.ueb_frei(e.id)) $$;
create or replace function private.video_frei(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.eintraege e where e.video = p_name and private.ueb_frei(e.id)) $$;

-- Die Liste: geplante Trainings, Vorlagen und das Archiv. p_alle: auch ältere Saisons, nur für Admins. «mehr»: Es gibt solche.
create or replace function public.plaene(p_alle boolean) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object('edit', private.coach_teams() is not null,
    'mehr', private.is_admin() and exists (select 1 from private.plaene p where p.start < private.plan_ab()),
    -- für Coaches: die nächsten Trainings, die noch keinen Plan haben
    'frei', case when private.coach_teams() is not null then coalesce((select json_agg(x) from (select t.id, t.teams, t.starts_at, t.ends_at, t.place from public.trainings t
      where t.ends_at > now() and t.decision is distinct from 'abgesagt' and private.can_train(t.teams) and not exists (select 1 from private.plaene p where p.training_id = t.id) order by t.starts_at, t.id limit 60) x), '[]') end,
    'plaene', coalesce((select json_agg(json_build_object('id', p.id, 'titel', p.titel, 'vorlage', p.vorlage, 'training', p.training_id, 'teams', p.teams, 'start', p.start, 'ende', p.ende, 'sterne', p.sterne,
      'n', jsonb_array_length(p.teile), 'min', (select coalesce(sum((x ->> 'm')::int), 0) from jsonb_array_elements(p.teile) x), 'geteilt', (select count(*) from private.plan_leute l where l.plan_id = p.id),
      'alt', p.start < private.plan_ab(), 'saison', case when p.start < private.plan_ab() then (select s.name from private.saisons s where s.ab <= p.start order by s.ab desc, s.id desc limit 1) end) order by p.start, p.titel, p.id)
      from private.plaene p where private.plan_sicht(p) and (p.vorlage or p.start >= private.plan_ab() or coalesce(p_alle, false))), '[]')) end
$$;

-- Ein Plan mit seinen Übungen. «leute»: mit wem er geteilt ist, nur für Coaches.
create or replace function public.plan(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', p.id, 'titel', p.titel, 'vorlage', p.vorlage, 'training', p.training_id, 'teams', p.teams, 'start', p.start, 'ende', p.ende, 'sterne', p.sterne, 'edit', private.coach_teams() is not null,
    'place', (select t.place from public.trainings t where t.id = p.training_id),
    'teile', (select coalesce(json_agg(json_build_object('t', x ->> 't', 'm', (x ->> 'm')::int, 'n', x ->> 'n', 'u', case when e.id is not null then json_build_object('id', e.id, 'titel', e.titel, 'kurz', e.kurz,
      'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild) end) order by i), '[]')
      from jsonb_array_elements(p.teile) with ordinality y(x, i) left join private.eintraege e on e.id = (x ->> 'u')::bigint and e.approved_at is not null),
    'leute', case when private.coach_teams() is not null then (select coalesce(json_agg(json_build_object('id', q.id, 'name', q.name, 'number', q.number) order by lower(q.name), q.number), '[]')
      from private.plan_leute l join public.profiles q on q.id = l.user_id where l.plan_id = p.id) end)
  from private.plaene p where p.id = p_id and private.plan_sicht(p)
$$;

-- Alle Namen, um einen Plan zu teilen. Nur für Coaches und Admins.
create or replace function public.plan_namen() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.coach_teams() is not null then coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'number', p.number) order by lower(p.name), p.number) from public.profiles p where p.blocked_at is null), '[]') end
$$;

-- p_training leer: eine Vorlage. Ein Training hat höchstens einen Plan.
create or replace function public.save_plan(p_id bigint, p_titel text, p_training bigint, p_teile jsonb, p_leute uuid[]) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := private.tidy(p_titel); a private.plaene; t public.trainings; te jsonb := coalesce(p_teile, '[]'); k bigint; wer uuid[];
begin
  if private.coach_teams() is null then return json_build_object('r', 'kein_coach'); end if;
  if char_length(n) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if jsonb_typeof(te) <> 'array' then return json_build_object('r', 'teile'); end if;
  if jsonb_array_length(te) > 25 or exists (select 1 from jsonb_array_elements(te) x where jsonb_typeof(x) <> 'object' or char_length(private.tidy(x ->> 't')) not between 1 and 60
    or coalesce(x ->> 'm', '') !~ '^[1-9][0-9]{0,2}$' or char_length(coalesce(x ->> 'n', '')) > 300 or coalesce(x ->> 'u', '0') !~ '^[0-9]{1,15}$') then return json_build_object('r', 'teile'); end if;
  if exists (select 1 from jsonb_array_elements(te) x where (x ->> 'm')::int > 180) then return json_build_object('r', 'teile'); end if;
  -- Gibt es eine Übung nicht mehr, bleibt ihr Titel im Plan stehen
  select coalesce(jsonb_agg(jsonb_build_object('t', private.tidy(x ->> 't'), 'm', (x ->> 'm')::int, 'n', trim(coalesce(x ->> 'n', '')), 'u', (select e.id from private.eintraege e where e.id = (x ->> 'u')::bigint and e.approved_at is not null)) order by i), '[]')
    into te from jsonb_array_elements(te) with ordinality y(x, i);
  perform pg_advisory_xact_lock(33, 1); -- eines nach dem anderen, sonst hätte ein Training plötzlich zwei Pläne
  if p_id is not null then
    select * into a from private.plaene p where p.id = p_id and private.plan_sicht(p) for update;
    if a.id is null then return json_build_object('r', 'plan_weg'); end if;
  elsif (select count(*) from private.plaene) >= 5000 then return json_build_object('r', 'zu_viele'); end if;
  if p_training is not null then
    select * into t from public.trainings where id = p_training;
    if t.id is null or not private.can_train(t.teams) then return json_build_object('r', 'nicht_gefunden'); end if;
    if exists (select 1 from private.plaene p where p.training_id = p_training and p.id is distinct from p_id) then return json_build_object('r', 'plan_schon'); end if;
  end if;
  wer := case when p_training is null and a.start is null then '{}' else array(select p.id from public.profiles p where p.id = any (coalesce(p_leute, '{}')) and p.blocked_at is null) end;
  if cardinality(wer) > 30 then return json_build_object('r', 'zu_viele'); end if;
  if p_id is null then
    insert into private.plaene (titel, vorlage, training_id, teams, start, ende, teile, created_by, edited_by) values (n, t.id is null, t.id, coalesce(t.teams, '{}'), t.starts_at, t.ends_at, te, auth.uid(), auth.uid()) returning id into k;
  else
    k := p_id;
    -- Ist das Training gelöscht, behält der Plan sein Datum. Sonst macht «ohne Training» eine Vorlage daraus.
    update private.plaene set titel = n, teile = te, edited_by = auth.uid(), edited_at = now(), training_id = t.id,
      vorlage = case when t.id is not null then false when a.training_id is null then a.vorlage else true end,
      teams = case when t.id is not null then t.teams when a.training_id is null then a.teams else '{}' end,
      start = case when t.id is not null then t.starts_at when a.training_id is null then a.start end,
      ende = case when t.id is not null then t.ends_at when a.training_id is null then a.ende end where id = p_id;
    if exists (select 1 from private.plaene where id = p_id and vorlage) then wer := '{}'; end if;
  end if;
  delete from private.plan_leute where plan_id = k and user_id <> all (wer);
  insert into private.plan_leute (plan_id, user_id) select k, x from unnest(wer) x on conflict do nothing;
  return json_build_object('r', 'ok', 'id', k);
end $$;

create or replace function public.remove_plan(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  delete from private.plaene p where p.id = p_id and private.plan_sicht(p);
  return case when found then 'ok' else 'plan_weg' end;
end $$;

-- 0 bis 5 Sterne, sobald das Training begonnen hat. Leer nimmt sie zurück.
create or replace function public.rate_plan(p_id bigint, p_sterne int) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  if p_sterne not between 0 and 5 then return 'sterne'; end if;
  update private.plaene p set sterne = p_sterne where p.id = p_id and p.start <= now() and private.plan_sicht(p);
  return case when found then 'ok' else 'plan_weg' end;
end $$;

-- Ändert ein Training Zeit oder Teams, stimmt auch sein Plan wieder
create or replace function private.plan_mit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.plaene set teams = new.teams, start = new.starts_at, ende = new.ends_at where training_id = new.id and (teams, start, ende) is distinct from (new.teams, new.starts_at, new.ends_at);
  return null;
end $$;
drop trigger if exists plan_mit on public.trainings;
create trigger plan_mit after update on public.trainings for each row execute function private.plan_mit();


-- ==== 4. Der Reiter «Lernen»: Filmstudy, Hudl und Übungen für alle ====
-- Eine Filmstudy ist ein Event mit dem Bild «Film» oder mit «Film» im Titel. Link und Notizen kommen hier dazu: o Offense, d Defense, a alle.
create table if not exists private.filme (
  event_id bigint primary key references public.events (id) on delete cascade,
  link text check (link ~ '^https?://' and char_length(link) <= 500),
  notizen jsonb not null default '{}' check (jsonb_typeof(notizen) = 'object'), -- {"o": [{"z": "02:14", "t": "Notiz"}], "d": [], "a": []}
  edited_by uuid references public.profiles (id) on delete set null,
  edited_at timestamptz not null default now()
);
create table if not exists private.film_da (
  event_id bigint not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists film_da_user on private.film_da (user_id);
-- Pro Team der Link zum Team auf Hudl
create table if not exists private.hudl (
  team text primary key references public.teams (key) on delete cascade,
  link text not null check (link ~ '^https?://' and char_length(link) <= 500),
  edited_by uuid references public.profiles (id) on delete set null
);
-- Videos bei «Wie verwende ich Hudl?», für den Laptop und für das Handy. Die Dateien liegen im Speicher «kurs».
create table if not exists private.hudl_videos (
  id bigint generated always as identity primary key,
  art text not null check (art in ('laptop', 'handy')),
  titel text not null check (char_length(titel) between 2 and 60),
  video text not null unique check (video ~ '^[0-9a-f-]{36}\.(mp4|mov|m4v|webm)$'),
  dauer int check (dauer between 0 and 3600),
  bild uuid references private.photos (id) on delete set null,
  b int not null check (b between 1 and 10000),
  h int not null check (h between 1 and 10000),
  created_at timestamptz not null default now()
);
alter table private.filme enable row level security;
alter table private.film_da enable row level security;
alter table private.hudl enable row level security;
alter table private.hudl_videos enable row level security;
-- «Wie verwende ich Hudl?» ist eine Seite aus Bausteinen wie Info, für jedes Gerät eine
alter table public.pages drop constraint if exists pages_key_check;
alter table public.pages add constraint pages_key_check check (key in ('ref', 'js', 'info', 'verband', 'neu', 'hudl-laptop', 'hudl-handy'));
revoke all on private.filme, private.film_da, private.hudl, private.hudl_videos from public, anon, authenticated;

-- Eine Filmstudy vorbereiten: Admins und die Coaches aller eingeladenen Teams
create or replace function private.film_edit(e public.events) returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_admin() or coalesce(private.coach_teams() is not null and (e.teams is null or e.teams && private.coach_teams()), false) $$;

create or replace function public.lernen() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object('edit', private.ordner_edit(), 'seiten', private.leitung(),
    'uebungen', coalesce((select json_agg(json_build_object('id', e.id, 'titel', e.titel, 'kurz', e.kurz, 'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild,
      'fuer', e.lernen) order by lower(e.titel), e.id) from private.eintraege e where e.approved_at is not null and cardinality(e.lernen) > 0), '[]'),
    'filme', coalesce((select json_agg(x order by x.starts_at, x.id) from (select e.id, e.title, e.place, e.starts_at, e.last_day, e.teams, private.invited(e.teams, p) as member, k.kann as can, f.link, coalesce(f.notizen, '{}') as notizen,
        exists (select 1 from private.film_da d where d.event_id = e.id and d.user_id = p.id) as da,
        case when k.kann then (select count(*) from private.film_da d join public.profiles q on q.id = d.user_id and private.invited(e.teams, q) where d.event_id = e.id) end as n,
        case when k.kann then (select count(*) from public.profiles q where private.invited(e.teams, q)) end as von
      from public.events e join public.profiles p on p.id = auth.uid() cross join lateral (select private.film_edit(e) as kann) k left join private.filme f on f.event_id = e.id
      where private.ist_film(e) and not e.cancelled and e.starts_at > now() - interval '183 days' and (private.invited(e.teams, p) or k.kann) order by e.starts_at desc limit 80) x), '[]'),
    'hudl', coalesce((select json_object_agg(h.team, h.link) from private.hudl h), '{}'),
    'videos', coalesce((select json_agg(json_build_object('id', v.id, 'art', v.art, 'titel', v.titel, 'video', v.video, 'dauer', v.dauer, 'bild', v.bild, 'b', v.b, 'h', v.h) order by v.id) from private.hudl_videos v), '[]')) end
$$;

create or replace function public.save_film(p_event bigint, p_link text, p_notizen jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; li text := nullif(trim(coalesce(p_link, '')), ''); n jsonb := '{}'; k text; l jsonb;
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  select * into e from public.events where id = p_event;
  if e.id is null or not private.ist_film(e) or not private.film_edit(e) then return 'event_weg'; end if;
  if li !~ '^https?://[^\s<>"]+\.[^\s<>"]+$' or char_length(li) > 500 then return 'link'; end if;
  if jsonb_typeof(coalesce(p_notizen, '{}')) <> 'object' then return 'notizen'; end if;
  foreach k in array array['o', 'd', 'a'] loop
    l := coalesce(p_notizen -> k, '[]');
    if jsonb_typeof(l) <> 'array' then return 'notizen'; end if;
    if jsonb_array_length(l) > 40 or exists (select 1 from jsonb_array_elements(l) x where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'z', '') !~ '^(([0-9]{1,2}:)?[0-9]{1,2}:[0-5][0-9])?$'
      or char_length(trim(coalesce(x ->> 't', ''))) not between 1 and 300) then return 'notizen'; end if;
    n := n || jsonb_build_object(k, (select coalesce(jsonb_agg(jsonb_build_object('z', coalesce(x ->> 'z', ''), 't', trim(x ->> 't')) order by i), '[]') from jsonb_array_elements(l) with ordinality y(x, i)));
  end loop;
  insert into private.filme (event_id, link, notizen, edited_by) values (p_event, li, n, auth.uid()) on conflict (event_id) do update set link = excluded.link, notizen = excluded.notizen, edited_by = excluded.edited_by, edited_at = now();
  return 'ok';
end $$;

-- «Angeschaut» abhaken. Coaches sehen nur, wie viele es sind.
create or replace function public.film_gesehen(p_event bigint, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.events e join public.profiles p on p.id = auth.uid() and private.invited(e.teams, p) where e.id = p_event and private.ist_film(e) and not e.cancelled) then return 'event_weg'; end if;
  perform private.aufraeumen_33();
  if coalesce(p_on, false) then insert into private.film_da (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
  else delete from private.film_da where event_id = p_event and user_id = auth.uid(); end if;
  return 'ok';
end $$;

-- Der Link zum Team auf Hudl, leer entfernt ihn
create or replace function public.save_hudl(p_team text, p_link text) returns text
language plpgsql security definer set search_path = '' as $$
declare li text := nullif(trim(coalesce(p_link, '')), '');
begin
  if private.coach_teams() is null then return 'kein_coach'; end if;
  if not private.own_team(p_team) or not exists (select 1 from public.teams where key = p_team) then return 'team_weg'; end if;
  if li is null then delete from private.hudl where team = p_team; return 'ok'; end if;
  if li !~ '^https?://[^\s<>"]+\.[^\s<>"]+$' or char_length(li) > 500 then return 'link'; end if;
  insert into private.hudl (team, link, edited_by) values (p_team, li, auth.uid()) on conflict (team) do update set link = excluded.link, edited_by = excluded.edited_by;
  return 'ok';
end $$;

-- Mit p_id ändert nur der Titel. Sonst ein neues Video, das die App vorher in den Speicher «kurs» gelegt hat, p_data ist das Vorschaubild.
create or replace function public.save_hudl_video(p_id bigint, p_art text, p_titel text, p_video text, p_dauer int, p_data text, p_b int, p_h int) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := private.tidy(p_titel); f uuid; k bigint;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  if char_length(n) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if p_id is not null then
    update private.hudl_videos set titel = n where id = p_id;
    return json_build_object('r', case when found then 'ok' else 'medium_weg' end, 'id', p_id);
  end if;
  if p_art is null or p_art not in ('laptop', 'handy') or p_video is null or p_video !~ '^[0-9a-f-]{36}\.(mp4|mov|m4v|webm)$' or p_dauer not between 0 and 3600 then return json_build_object('r', 'video'); end if;
  if char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' or coalesce(p_b, 0) not between 1 and 10000 or coalesce(p_h, 0) not between 1 and 10000 then return json_build_object('r', 'foto'); end if;
  perform pg_advisory_xact_lock(33, 2);
  if (select count(*) >= 30 from private.hudl_videos) then return json_build_object('r', 'bilder_voll'); end if;
  if exists (select 1 from private.hudl_videos where video = p_video) or exists (select 1 from private.kurs_medien where video = p_video) then return json_build_object('r', 'video'); end if;
  if p_data is not null then insert into private.photos (kurs, data) values (true, p_data) returning id into f; end if;
  insert into private.hudl_videos (art, titel, video, dauer, bild, b, h) values (p_art, n, p_video, p_dauer, f, p_b, p_h) returning id into k;
  return json_build_object('r', 'ok', 'id', k);
end $$;

create or replace function public.remove_hudl_video(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.hudl_videos;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  delete from private.hudl_videos where id = p_id returning * into o;
  if o.id is null then return json_build_object('r', 'medium_weg'); end if;
  delete from private.photos where id = o.bild;
  return json_build_object('r', 'ok', 'weg', json_build_array(o.video));
end $$;

-- Eine Übung im Reiter «Lernen» zeigen, für alle oder nach Position. Eine leere Liste nimmt sie dort weg.
create or replace function public.set_lernen(p_id bigint, p_fuer text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare f text[] := array(select k from unnest(array['alle', 'qb', 'receiver', 'defense']) k where k = any (coalesce(p_fuer, '{}')));
begin
  if not private.ordner_edit() then return 'kein_coach'; end if;
  update private.eintraege set lernen = f where id = p_id and approved_at is not null;
  return case when found then 'ok' else 'eintrag_weg' end;
end $$;

-- Was nicht mehr gebraucht wird, löscht die App von selbst: Stimmen und Fans 30 Tage nach dem Event, wer eine Filmstudy angeschaut hat nach einem halben Jahr
create or replace function private.aufraeumen_33() returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.event_wahl w using public.events e where e.id = w.event_id and private.event_ende(e) < private.today() - 30;
  delete from private.fans f using public.events e where e.id = f.event_id and private.event_ende(e) < private.today() - 30;
  delete from private.film_da d using public.events e where e.id = d.event_id and private.event_ende(e) < private.today() - 183;
$$;

create or replace function private.kurs_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$ select not exists (select 1 from private.kurs_medien where video = p_name) and not exists (select 1 from private.hudl_videos where video = p_name) $$;

create or replace function public.ordner_thema(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_ok() then coalesce((select json_agg(json_build_object('id', e.id, 'thema', e.thema, 'titel', e.titel, 'kurz', e.kurz,
    'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild, 'lernen', e.lernen) order by e.pos, e.id)
    from private.eintraege e where e.thema = p_id and e.approved_at is not null), '[]') end
$$;

create or replace function public.photos(p_ids uuid[]) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce((select json_agg(json_build_object('id', id, 'data', data)) from (select id, data from private.photos
    where id = any (p_ids) and private.my_teams() is not null and (not ordner or private.ordner_ok() or private.bild_frei(id)) limit 60) x), '[]')
$$;

create or replace function public.save_page(p_key text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.leitung() then return 'kein_admin'; end if;
  if p_key is null or p_key not in ('ref', 'js', 'info', 'verband', 'neu', 'hudl-laptop', 'hudl-handy') or jsonb_typeof(p_data) is distinct from 'object' then return 'fehlt_event'; end if;
  if char_length(p_data::text) > 40000 then return 'text_lang'; end if;
  insert into public.pages (key, data) values (p_key, p_data) on conflict (key) do update set data = excluded.data, updated_at = now();
  perform private.drop_page_photos();
  return 'ok';
end $$;

create or replace function public.add_page_photo(p_key text, p_data text) returns json
language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if not private.leitung() then return json_build_object('r', 'kein_admin'); end if;
  if p_key is null or p_key not in ('ref', 'info', 'verband', 'neu', 'hudl-laptop', 'hudl-handy') then return json_build_object('r', 'fehlt_event'); end if;
  if p_data is null or char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' then return json_build_object('r', 'foto'); end if;
  insert into public.pages (key, data) values (p_key, '{}') on conflict (key) do nothing;
  insert into private.photos (page, data) values (p_key, p_data) returning id into f;
  return json_build_object('r', 'ok', 'id', f);
end $$;

create or replace function private.ordner_platz() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint else 0 end), 0) < 900 * 1024 * 1024
  from storage.objects o where o.bucket_id in ('ordner', 'kurs', 'dokumente')
$$;

create or replace function private.cards(p_teams text[], how_many int) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x order by x.starts_at, x.team), '[]') from (
    select t.id, t.team, t.teams, t.starts_at, t.ends_at, t.place, now() < private.closes_at(t.starts_at) as open, private.closes_at(t.starts_at) as closes_at,
      private.status(t.starts_at, t.decision, (select count(*) from public.votes v where v.training_id = t.id and v.coming), now()) as status,
      now() < t.starts_at as before_start, t.teams && private.my_teams() as member, k.kann as can,
      (select count(*) from public.trainings s where s.team = t.team and s.series = t.series and s.starts_at > t.starts_at) as later,
      (select coming from public.votes v where v.training_id = t.id and v.user_id = auth.uid()) as mine,
      -- der Plan dazu, für Coaches und für alle, mit denen er geteilt ist
      (select json_build_object('id', p.id, 'titel', p.titel) from private.plaene p where p.training_id = t.id and private.plan_sicht(p)) as plan,
      (select coalesce(json_agg(json_build_object('name', p.name, 'number', p.number, 'photo', p.photo, 'coming', v.coming) order by p.name), '[]')
         from public.profiles p left join public.votes v on v.user_id = p.id and v.training_id = t.id
         where p.blocked_at is null and t.teams && coalesce(p.teams, array[p.team]) and (v.coming or k.kann)) as people
    from public.trainings t cross join lateral (select private.can_train(t.teams) as kann) k where t.ends_at > now() and t.teams && p_teams and private.my_teams() is not null
      and (t.teams && private.my_teams() or private.is_admin() or private.coach_teams() is not null)
    order by t.starts_at, t.team limit least(greatest(coalesce(how_many, 5), 1), 60)) x
$$;

create or replace function private.me_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', case when private.aal2() then 'aal2' else 'aal1' end,
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(),
    'antraege', case when private.is_admin() then (select count(*) from private.antraege) end,
    'saison', (select json_build_object('id', s.id, 'name', s.name, 'ab', s.ab, 'phase', private.saison_phase(s)) from private.saisons s where s.id = private.saison_id()),
    'aktion', case when p.blocked_at is null then private.aktion_json() end,
    -- vier Tage vor und nach einer Filmstudy steht der Reiter «Lernen» auch da, wenn ihn jemand ausgeschaltet hat
    'film', exists (select 1 from public.events e where private.ist_film(e) and not e.cancelled and private.invited(e.teams, p) and private.today() between (e.starts_at at time zone 'Europe/Zurich')::date - 4 and private.event_ende(e) + 4),
    'plaene', case when p.blocked_at is null then (select count(*) from private.plan_leute l join private.plaene x on x.id = l.plan_id where l.user_id = p.id and x.start >= private.plan_ab()) end, 'db', private.stand())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- ==== 5. Info, «Weiteres»: Dokumente, Links und kurze Texte ====
create table if not exists private.dokumente (
  id bigint generated always as identity primary key,
  gruppe text not null default 'dok' check (gruppe in ('dok', 'info')), -- «Dokumente» oder «Gut zu wissen»
  titel text not null check (char_length(titel) between 2 and 60),
  info text not null default '' check (char_length(info) <= 120),
  art text not null check (art in ('pdf', 'link', 'text')),
  datei text unique check (datei ~ '^[0-9a-f-]{36}\.pdf$'), -- die Datei im Speicher «dokumente»
  link text check (link ~ '^https?://' and char_length(link) <= 500),
  text text not null default '' check (char_length(text) <= 6000),
  pos int not null default 0,
  edited_at timestamptz not null default now()
);
alter table private.dokumente enable row level security;
revoke all on private.dokumente from public, anon, authenticated;
-- Ein Vorschlag zum Ausfüllen, nur beim ersten Mal. Solange ein Eintrag leer ist, sehen ihn nur Admins und der Vorstand.
do $$ begin
  if exists (select 1 from private.dokumente) or exists (select 1 from private.club where weiteres_da) then return; end if;
  insert into private.dokumente (gruppe, titel, info, art, pos) values ('dok', 'Statuten', 'Die Regeln vom Verein', 'pdf', 1), ('dok', 'Protokoll der HV', 'Was wir beschlossen haben', 'pdf', 2),
    ('info', 'Mitgliederbeitrag', 'Wie viel, bis wann, Reduktion', 'text', 3), ('info', 'Versicherung', 'Was bei einem Unfall gilt', 'text', 4), ('info', 'Umgang und Fairplay', 'Was wir voneinander erwarten', 'text', 5),
    ('info', 'Anlaufstelle', 'Wenn etwas nicht gut läuft', 'text', 6);
  update private.club set weiteres_da = true;
end $$;
create or replace function private.dok_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$ select not exists (select 1 from private.dokumente where datei = p_name) $$;

create or replace function public.weiteres() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then json_build_object('edit', private.leitung(), 'liste', coalesce((select json_agg(json_build_object('id', d.id, 'gruppe', d.gruppe, 'titel', d.titel, 'info', d.info, 'art', d.art,
    'datei', d.datei, 'link', d.link, 'text', d.text, 'leer', v.leer) order by d.pos, d.id) from private.dokumente d cross join lateral (select case d.art when 'pdf' then d.datei is null when 'link' then d.link is null else d.text = '' end as leer) v
    where not v.leer or private.leitung()), '[]')) end
$$;

-- p_datei: der Name einer neuen Datei im Speicher, leer lässt die bisherige stehen. «weg»: Dateien, die die App danach löscht.
create or replace function public.save_dokument(p_id bigint, p_gruppe text, p_titel text, p_info text, p_art text, p_datei text, p_link text, p_text text) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.dokumente; n text := private.tidy(p_titel); i text := private.tidy(p_info); li text := nullif(trim(coalesce(p_link, '')), ''); tx text := trim(coalesce(p_text, '')); da text; k bigint;
begin
  if not private.leitung() then return json_build_object('r', 'kein_admin'); end if;
  if p_gruppe is null or p_gruppe not in ('dok', 'info') or p_art is null or p_art not in ('pdf', 'link', 'text') then return json_build_object('r', 'fehlt_event'); end if;
  if char_length(n) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if char_length(i) > 120 or char_length(tx) > 6000 then return json_build_object('r', 'text_lang'); end if;
  if p_datei !~ '^[0-9a-f-]{36}\.pdf$' or exists (select 1 from private.dokumente where datei = p_datei and id is distinct from p_id) then return json_build_object('r', 'pdf'); end if;
  if p_art = 'link' and li !~ '^https?://[^\s<>"]+\.[^\s<>"]+$' or char_length(li) > 500 then return json_build_object('r', 'link'); end if;
  perform pg_advisory_xact_lock(33, 3);
  if p_id is not null then
    select * into o from private.dokumente where id = p_id;
    if o.id is null then return json_build_object('r', 'dokument_weg'); end if;
  elsif (select count(*) >= 60 from private.dokumente) then return json_build_object('r', 'zu_viele'); end if;
  da := case when p_art = 'pdf' then coalesce(p_datei, o.datei) end;
  if p_id is null then
    insert into private.dokumente (gruppe, titel, info, art, datei, link, text, pos) values (p_gruppe, n, i, p_art, da, case when p_art = 'link' then li end, case when p_art = 'text' then tx else '' end,
      coalesce((select max(pos) from private.dokumente), 0) + 1) returning id into k;
  else
    k := p_id;
    update private.dokumente set gruppe = p_gruppe, titel = n, info = i, art = p_art, datei = da, link = case when p_art = 'link' then li end, text = case when p_art = 'text' then tx else '' end, edited_at = now() where id = p_id;
  end if;
  return json_build_object('r', 'ok', 'id', k, 'weg', case when o.datei is not null and o.datei is distinct from da then json_build_array(o.datei) else '[]'::json end);
end $$;

create or replace function public.remove_dokument(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.dokumente;
begin
  if not private.leitung() then return json_build_object('r', 'kein_admin'); end if;
  delete from private.dokumente where id = p_id returning * into o;
  if o.id is null then return json_build_object('r', 'dokument_weg'); end if;
  return json_build_object('r', 'ok', 'weg', case when o.datei is not null then json_build_array(o.datei) else '[]'::json end);
end $$;

-- Einen Eintrag innerhalb seiner Gruppe um einen Platz nach oben schieben
create or replace function public.move_dokument(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare o private.dokumente; v private.dokumente;
begin
  if not private.leitung() then return 'kein_admin'; end if;
  perform pg_advisory_xact_lock(33, 3);
  select * into o from private.dokumente where id = p_id;
  if o.id is null then return 'dokument_weg'; end if;
  select * into v from private.dokumente d where d.gruppe = o.gruppe and (d.pos, d.id) < (o.pos, o.id) order by d.pos desc, d.id desc limit 1;
  if v.id is null then return 'ok'; end if;
  update private.dokumente set pos = case when id = o.id then v.pos else o.pos end where id in (o.id, v.id);
  return 'ok';
end $$;


-- ==== 6. Wer was aufrufen darf ====
revoke all on function private.stand(), private.can_plan(public.events), private.ist_gameday(public.events), private.ist_film(public.events), private.event_ende(public.events), private.frage_offen(public.events, date), private.extra_json(public.events),
  private.aufraeumen_33(), private.plan_ab(), private.plan_sicht(private.plaene), private.ueb_frei(bigint), private.bild_frei(uuid), private.video_frei(text), private.plan_mit(), private.film_edit(public.events), private.kurs_free(text), private.dok_free(text), private.ordner_platz(),
  public.save_ablauf(bigint, jsonb, text, text[], date, boolean), public.vote_frage(bigint, int), public.frage_leute(bigint), public.fan_seite(), public.fan(bigint, boolean),
  public.plaene(boolean), public.plan(bigint), public.plan_namen(), public.save_plan(bigint, text, bigint, jsonb, uuid[]), public.remove_plan(bigint), public.rate_plan(bigint, int),
  public.lernen(), public.save_film(bigint, text, jsonb), public.film_gesehen(bigint, boolean), public.save_hudl(text, text), public.save_hudl_video(bigint, text, text, text, int, text, int, int), public.remove_hudl_video(bigint), public.set_lernen(bigint, text[]),
  public.weiteres(), public.save_dokument(bigint, text, text, text, text, text, text, text), public.remove_dokument(bigint), public.move_dokument(bigint) from public, anon, authenticated;
-- kurs_free, dok_free, video_frei und ordner_platz brauchen die Regeln im Speicher
grant execute on function private.kurs_free(text), private.dok_free(text), private.video_frei(text), private.ordner_platz(), private.leitung(),
  public.save_ablauf(bigint, jsonb, text, text[], date, boolean), public.vote_frage(bigint, int), public.frage_leute(bigint), public.fan_seite(), public.fan(bigint, boolean),
  public.plaene(boolean), public.plan(bigint), public.plan_namen(), public.save_plan(bigint, text, bigint, jsonb, uuid[]), public.remove_plan(bigint), public.rate_plan(bigint, int),
  public.lernen(), public.save_film(bigint, text, jsonb), public.film_gesehen(bigint, boolean), public.save_hudl(text, text), public.save_hudl_video(bigint, text, text, text, int, text, int, int), public.remove_hudl_video(bigint), public.set_lernen(bigint, text[]),
  public.weiteres(), public.save_dokument(bigint, text, text, text, text, text, text, text), public.remove_dokument(bigint), public.move_dokument(bigint) to authenticated;

-- ==== 7. Speicher: PDF-Dateien, privat, höchstens 20 MB pro Datei ====
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('dokumente', 'dokumente', false, 20971520, array['application/pdf'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists "Dokumente ansehen" on storage.objects;
  drop policy if exists "Dokumente hochladen" on storage.objects;
  drop policy if exists "Dokumente löschen" on storage.objects;
  drop policy if exists "Ordner freigegeben" on storage.objects;
  create policy "Dokumente ansehen" on storage.objects for select to authenticated using (bucket_id = 'dokumente' and (select private.kurs_ok()));
  create policy "Dokumente hochladen" on storage.objects for insert to authenticated with check (bucket_id = 'dokumente' and (select private.leitung()) and (select private.ordner_platz()));
  create policy "Dokumente löschen" on storage.objects for delete to authenticated using (bucket_id = 'dokumente' and (select private.leitung()) and private.dok_free(name));
  -- Videos von Übungen, die im Reiter «Lernen» stehen oder in einem geteilten Training vorkommen
  create policy "Ordner freigegeben" on storage.objects for select to authenticated using (bucket_id = 'ordner' and private.video_frei(name));
exception when others then raise warning 'Speicher für Dokumente konnte nicht eingerichtet werden: %', sqlerrm;
end $$;
notify pgrst, 'reload schema';

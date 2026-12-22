-- Blackbucks, Schritt 23: Neue Mitglieder brauchen eine Freigabe, Gesperrte bleiben draussen, und die kleinen Lücken sind zu.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Wer schon Mitglied ist, merkt davon nichts. Wer neu das Vereinspasswort eingibt, wartet, bis ein Admin in der App auf «Freigeben» tippt.

do $$ begin
  if to_regprocedure('public.kalender(text,text)') is null then
    raise exception 'Zuerst den Text von Schritt 22 ausführen, dann diesen.';
  end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if to_regprocedure('private.stand()') is not null then
    if private.stand() > 23 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
  end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 23 $$;

-- ---- 1. Neue Anmeldungen warten auf die Freigabe ----
-- Wer wartet, hat noch kein Profil. Darum gilt er überall als fremd und sieht nichts, was Mitglieder sehen.
create table if not exists private.antraege (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  number int check (number between 0 and 99),
  team text not null,
  created_at timestamptz not null default now()
);
alter table private.antraege enable row level security;
revoke all on private.antraege from public, anon, authenticated;

-- Fehlversuche beim Vereinspasswort zählen auch pro E-Mail-Adresse. So fängt niemand bei null an, der sein Konto löscht und neu erstellt.
-- Gespeichert ist nur eine Prüfsumme der Adresse, höchstens einen Tag.
alter table private.tries add column if not exists mail text;

create or replace function private.mail_summe(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(regexp_replace(lower(trim(email)), '\+[^@]*@', '@'), 'UTF8')), 'hex') from auth.users where id = p_id
$$;

-- Push an alle Admins, die Push-Nachrichten eingeschaltet haben, höchstens alle 10 Minuten
create or replace function private.antrag_push() returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (user_id, title, body)
  select p.id, 'Neue Anmeldung', 'Jemand möchte dem Verein beitreten. Schau in der App unter Admin nach.'
  from public.profiles p
  where p.role in ('admin', 'globaladmin') and p.blocked_at is null
    and exists (select 1 from private.push_subs s where s.user_id = p.id)
    and not exists (select 1 from private.push_queue q where q.user_id = p.id and q.title = 'Neue Anmeldung' and q.created_at > now() - interval '10 minutes')
$$;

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
  if not exists (select 1 from public.teams where key = my_team) then return 'team_weg'; end if;
  if (select count(*) >= 200 from private.antraege) then return 'voll'; end if;
  insert into private.antraege (user_id, name, number, team) values (auth.uid(), n, my_number, my_team) on conflict (user_id) do nothing;
  perform private.antrag_push();
  return 'wartet';
end $$;

-- Was die App wissen muss, solange jemand kein Profil hat: wartet (mit den eigenen Angaben), oder das Konto ist gelöscht
create or replace function private.mein_antrag() returns json
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid()) then null
    when not exists (select 1 from auth.users where id = auth.uid()) then json_build_object('weg', true)
    else (select json_build_object('name', a.name, 'number', a.number, 'team', a.team) from private.antraege a where a.user_id = auth.uid()) end
$$;

-- Aus einer Anmeldung wird ein Mitglied. Gibt es das Team nicht mehr, steht die Person ohne Team bei den Mitgliedern.
-- Nur für «join_accept» und für den SQL Editor, wenn es noch keinen Admin gibt.
create or replace function private.aufnehmen(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare a private.antraege; t text;
begin
  delete from private.antraege where user_id = p_id returning * into a;
  if a.user_id is null then return 'antrag_weg'; end if;
  select key into t from public.teams where key = a.team;
  insert into public.profiles (id, name, number, team, teams) values (a.user_id, a.name, a.number, t, array_remove(array[t], null)) on conflict (id) do nothing;
  return 'ok';
end $$;

-- Für Admins, mit dem Code aus der Authenticator-App: wer wartet, freigeben, ablehnen.
-- «wie» warnt, wenn eine gesperrte Person oder ein Mitglied gleich heisst.
create or replace function public.join_requests() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then coalesce((select json_agg(json_build_object('id', a.user_id, 'name', a.name, 'number', a.number, 'team', a.team, 'email', u.email, 'at', a.created_at,
      'wie', case when exists (select 1 from public.profiles p where p.blocked_at is not null and lower(p.name) = lower(a.name)) then 'gesperrt'
                  when exists (select 1 from public.profiles p where lower(p.name) = lower(a.name)) then 'mitglied' end) order by a.created_at, a.user_id)
    from private.antraege a join auth.users u on u.id = a.user_id), '[]') end
$$;

create or replace function public.join_accept(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  return private.aufnehmen(p_id);
end $$;

-- Ablehnen löscht das Konto mit allen Angaben. Nur wer wirklich wartet und kein Profil hat: So löscht hier niemand ein Mitglied.
create or replace function public.join_reject(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  begin
    delete from private.antraege where user_id = p_id;
    if not found or exists (select 1 from public.profiles where id = p_id) then return 'antrag_weg'; end if;
    delete from auth.users where id = p_id;
  exception when others then
    raise warning 'Anmeldung nicht gelöscht: %', sqlerrm;
    return 'nicht_geloescht';
  end;
  return 'ok';
end $$;

-- ---- 2. Gesperrte bleiben gesperrt ----
-- Das eigene Konto löschen geht nur, wenn man nicht gesperrt ist. Sonst wäre mit dem Konto auch die Sperre weg.
-- Gesperrte löscht der Globaladmin in der App. Fehlversuche bleiben gezählt.
drop function if exists public.delete_me();
create function public.delete_me() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return 'kein_login'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and blocked_at is not null) then return 'gesperrt'; end if;
  delete from auth.users where id = auth.uid();
  return 'ok';
end $$;

-- Gesperrte ändern auch an ihrem eigenen Profil nichts mehr. Die Handynummer dürfen sie weiterhin löschen.
create or replace function public.save_me(p_first text, p_last text, p_number int, p_phone text, p_show boolean, p_photo text) returns text
language plpgsql security definer set search_path = '' as $$
declare f text := private.tidy(p_first); n text := private.tidy(p_first || ' ' || coalesce(p_last, '')); t text := private.clean_phone(p_phone); new uuid;
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  if char_length(f) < 1 or char_length(n) not between 2 and 40 then return 'name'; end if;
  if p_number not between 0 and 99 then return 'number'; end if;
  if t = '?' then return 'telefon'; end if;
  if p_photo <> '' and not private.is_photo(p_photo) then return 'foto'; end if;
  update public.profiles set name = n, first_name = f, number = p_number where id = auth.uid();
  if t is null then delete from private.phones where user_id = auth.uid();
  else insert into private.phones (user_id, phone, shown) values (auth.uid(), t, coalesce(p_show, false)) on conflict (user_id) do update set phone = excluded.phone, shown = excluded.shown; end if;
  if p_photo is not null then
    if p_photo <> '' then insert into private.photos (owner, data) values (auth.uid(), p_photo) returning id into new; end if;
    update public.profiles set photo = new where id = auth.uid();
    delete from private.photos where owner = auth.uid() and id is distinct from new;
  end if;
  return 'ok';
end $$;

create or replace function public.update_me(my_name text, my_number int) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(my_name, ''), '\s+', ' ', 'g'));
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  if char_length(n) not between 2 and 40 then return 'name'; end if;
  if my_number not between 0 and 99 then return 'number'; end if;
  update public.profiles set name = n, number = my_number where id = auth.uid();
  return case when found then 'ok' else 'person_weg' end;
end $$;

create or replace function public.be_new(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  select * into t from public.profiles where id = auth.uid() and blocked_at is null;
  if t.id is null then return 'person_weg'; end if;
  if coalesce(p_on, false) and t.created_at < now() - interval '7 days' and coalesce(t.new_until < private.today(), true) then return 'nur_admin'; end if;
  update public.profiles set new_until = case when coalesce(p_on, false) then greatest(t.new_until, private.today() + 60) end where id = t.id;
  return 'ok';
end $$;

create or replace function public.tick_step(p_key text, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or p_key !~ '^[a-z0-9]{1,20}$' then return 'nicht_gefunden'; end if;
  update public.profiles set done = (case when coalesce(p_on, false) then array_append(array_remove(done, p_key), p_key) else array_remove(done, p_key) end)[1:100]
  where id = auth.uid() and blocked_at is null;
  return case when found then 'ok' else 'person_weg' end;
end $$;

create or replace function public.set_whatsapp(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  update private.phones set wa = coalesce(p_on, false) where user_id = auth.uid();
  return case when found then 'ok' else 'keine_nummer' end;
end $$;

-- ---- 3. Auch beim Code für den Trainingsordner laufen Versuche nacheinander ----
create or replace function public.open_ordner(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_teams() is null then return 'person_weg'; end if;
  if private.ordner_ok() then return 'ok'; end if;
  perform pg_advisory_xact_lock(23, hashtext(auth.uid()::text));
  if (select count(*) >= 5 from private.ordner_tries where user_id = auth.uid() and at > now() - interval '1 hour') then return 'zu_viele'; end if;
  if regexp_replace(coalesce(p_code, ''), '\s', '', 'g') is distinct from (select ordner_code from private.club) then
    insert into private.ordner_tries (user_id) values (auth.uid());
    delete from private.ordner_tries where at < now() - interval '1 day';
    return 'code_falsch';
  end if;
  update public.profiles set ordner_at = now() where id = auth.uid();
  return 'ok';
end $$;

-- ---- 4. Der Code aus der Authenticator-App gilt höchstens 12 Stunden ----
-- Im Ausweis von Supabase steht, wann der Code zuletzt bestätigt wurde. Fehlt diese Angabe, zählt nur die Stufe, damit sich niemand aussperrt.
create or replace function private.aal2() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and coalesce((
    select max((m ->> 'timestamp')::numeric) > extract(epoch from now()) - 43200
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) m
    where jsonb_typeof(m) = 'object' and m ->> 'method' = 'totp' and m ->> 'timestamp' ~ '^[0-9]{1,12}$'), true)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.aal2() and exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'globaladmin') and blocked_at is null)
$$;

create or replace function private.is_global() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.aal2() and exists (select 1 from public.profiles where id = auth.uid() and role = 'globaladmin' and blocked_at is null)
$$;

create or replace function private.coach_teams() returns text[]
language sql stable security definer set search_path = '' as $$
  select case when blocked_at is not null then null
     when role in ('admin', 'globaladmin') and private.aal2() then array(select key from public.teams order by created_at)
     when role = 'coach' then coalesce(teams, array_remove(array[team], null)) end
   from public.profiles where id = auth.uid()
$$;

-- ---- 5. Kleinigkeiten ----
-- Die App liest Profile und Antworten nur über ihre Funktionen. Der direkte Weg zu den Tabellen, auch zu technischen Feldern, ist zu.
revoke select on public.profiles, public.votes from authenticated;
drop function if exists private.list(int);

-- Zwei alte Funktionen, die die App seit langem nicht mehr braucht. Was niemand braucht, gehört weg.
drop function if exists public.add_trainings(date, time, time, text, date);
drop function if exists public.set_person(uuid, text[], text[]);
drop function if exists private.coach_team();

-- Videos im Trainingsordner: zusammen höchstens 900 MB, denn der Gratis-Plan von Supabase hat 1 GB für alles.
-- Mit einem grösseren Plan hier die Zahl erhöhen (in Bytes).
create or replace function private.ordner_platz() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint else 0 end), 0) < 900 * 1024 * 1024
  from storage.objects o where o.bucket_id = 'ordner'
$$;
revoke all on function private.ordner_platz() from public, anon, authenticated;
grant execute on function private.ordner_platz() to authenticated;
do $$ begin
  drop policy if exists "Ordner hochladen" on storage.objects;
  create policy "Ordner hochladen" on storage.objects for insert to authenticated
    with check (bucket_id = 'ordner' and (select private.ordner_edit()) and (select private.ordner_platz()));
exception when others then raise warning 'Speicher für Videos: Die Grenze liess sich nicht einrichten: %', sqlerrm;
end $$;

-- Text für den Kalender: auch ein einzelnes Zeichen «Wagenrücklauf» ist ein Zeilenumbruch und kommt nicht roh in die Datei.
create or replace function private.ics_txt(s text) returns text
language sql immutable set search_path = '' as $f$
  select replace(replace(replace(replace(replace(replace(coalesce(s, ''), '\', '\\'), E'\r\n', E'\n'), E'\r', E'\n'), E'\n', '\n'), ',', '\,'), ';', '\;')
$f$;

-- Eine Hilfsfunktion von Supabase selbst. Sie arbeitet weiter, von aussen aufrufen muss sie niemand.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
exception when others then raise warning 'rls_auto_enable bleibt, wie es ist: %', sqlerrm;
end $$;

-- ---- 6. Riegel gegen alte Texte, und was die App neu bekommt ----
-- Ein älterer Schritt, aus Versehen nochmals ausgeführt, würde Regeln von heute still durch alte ersetzen, zum Beispiel die Freigabe oder den Code der Admins.
-- Darum haben fünf Funktionen, von denen jeder alte Text mindestens eine neu erstellen will, jetzt eine andere Form. Postgres lehnt den ganzen alten Text
-- damit ab («cannot change …») und ändert nichts. Schritt 1: delete_me, 2: status, 3: check_training, 4 und 5: list_for, 6 bis 22: me_json.
drop function if exists private.status(timestamptz, text, bigint, timestamptz);
create function private.status(p_start timestamptz, p_entscheid text, p_ja bigint, p_jetzt timestamptz) returns text
language sql stable set search_path = '' as $$
  select case
     when p_entscheid = 'abgesagt' then 'abgesagt'
     when p_jetzt < private.closes_at(p_start) then 'offen'
     when p_entscheid = 'zugesagt' or p_ja >= 10 or p_jetzt >= private.closes_at(p_start) + interval '6 hours' then 'statt'
     else 'wartet' end
$$;

drop function if exists private.check_training(date, time, time, text);
create function private.check_training(p_tag date, p_von time, p_bis time, p_ort text) returns text
language sql stable set search_path = '' as $$
  select case
     when p_tag is null or p_von is null or p_bis is null then 'fehlt'
     when p_bis <= p_von then 'zeit'
     when char_length(trim(coalesce(p_ort, ''))) not between 2 and 80 then 'ort'
     when (p_tag + p_von) at time zone 'Europe/Zurich' <= now() then 'vergangen'
     when p_tag > current_date + 400 then 'zu_weit'
     else 'ok' end
$$;

-- «antraege»: für Admins, wie viele auf die Freigabe warten
drop function if exists private.me_json();
create function private.me_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', case when private.aal2() then 'aal2' else 'aal1' end,
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(),
    'antraege', case when private.is_admin() then (select count(*) from private.antraege) end, 'db', private.stand())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- «antrag»: der eigene Antrag, solange jemand wartet
drop function if exists private.list_for(text[], int);
create function private.list_for(p_keys text[], p_anzahl int) returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'me', private.me_json(),
    'antrag', private.mein_antrag(),
    'teams', (select json_agg(json_build_object('key', key, 'name', name, 'look', look) order by created_at) from public.teams),
    'manages', private.coach_teams(),
    'stats', private.my_stats(),
    'next', private.cards(private.my_teams(), 1) -> 0,
    'total', (select count(*) from public.trainings where ends_at > now() and teams && p_keys),
    'trainings', private.cards(p_keys, p_anzahl),
    'events', private.events_json(),
    'refs', private.refs_json(p_keys),
    'coaches', private.coaches(),
    'contacts', private.contacts(),
    'jobs', private.jobs_json(),
    'notices', private.notices_json())
$$;

-- ---- Wer was aufrufen darf ----
revoke all on function private.mail_summe(uuid), private.antrag_push(), private.mein_antrag(), private.aufnehmen(uuid), private.aal2(), private.stand(),
  private.status(timestamptz, text, bigint, timestamptz), private.check_training(date, time, time, text), private.me_json(), private.list_for(text[], int),
  public.join_club(text, text, int, text), public.join_requests(), public.join_accept(uuid), public.join_reject(uuid), public.delete_me() from public, anon, authenticated;
-- «list_for» läuft mit den Rechten der angemeldeten Person, darum darf sie die beiden inneren aufrufen. Von aussen ist «private» nicht erreichbar.
grant execute on function private.list_for(text[], int), private.me_json(), private.mein_antrag(),
  public.join_club(text, text, int, text), public.join_requests(), public.join_accept(uuid), public.join_reject(uuid), public.delete_me() to authenticated;

notify pgrst, 'reload schema';

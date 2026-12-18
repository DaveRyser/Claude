-- Blackbucks, Schritt 11: Übungen im Trainingsordner prüfen und freigeben, mit der neuen Rolle «Trainingsordner (Verwaltung)»
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regclass('private.notices') is null then
    raise exception 'Zuerst den Text von Schritt 10 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Freigabe ----
-- Übungen von Coaches erscheinen erst im Ordner, wenn jemand aus der Verwaltung sie freigibt.
-- Was schon im Ordner steht, gilt als freigegeben, auch was später ein Text wie «Ordner Basics» direkt einträgt.
-- Nur Übungen, die Coaches in der App erstellen, warten: Die App-Funktion setzt die Freigabe dort ausdrücklich leer.
alter table private.eintraege add column if not exists approved_at timestamptz default now();
alter table private.eintraege alter column approved_at set default now();
alter table private.eintraege add column if not exists approved_by uuid references public.profiles (id) on delete set null;
alter table private.eintraege add column if not exists created_by uuid references public.profiles (id) on delete set null;
alter table private.eintraege add column if not exists created_at timestamptz not null default now();
create index if not exists eintraege_offen on private.eintraege (created_at) where approved_at is null;

-- Verwaltung: wer die Rolle hat und nicht gesperrt ist. Das kann auch ein Mitglied ohne Coach-Rolle sein.
create or replace function private.ordner_chef() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null and 'ordner_verwaltung' = any (roles)) $$;
-- Beitragen: Coaches, Admins mit dem Code aus der Authenticator-App und die Verwaltung
create or replace function private.ordner_edit() returns boolean
language sql stable security definer set search_path = '' as
$$ select private.coach_teams() is not null or private.ordner_chef() $$;
-- Eine Datei im Speicher, die zu keiner Übung gehört. Nur solche darf die App löschen: alte Videos nach dem Ändern oder Löschen.
create or replace function private.ordner_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select not exists (select 1 from private.eintraege where video = p_name) $$;

-- Die Rolle steht nirgends: nicht bei den Kontakten, nicht auf der Startseite
create or replace function private.shown_roles(p public.profiles) returns text[]
language sql stable security definer set search_path = '' as $$
  select array(select r from unnest(p.roles) r where not (p.role = 'globaladmin' and r = 'admin') and r <> 'ordner_verwaltung'
    and (r !~ '^x[a-z0-9]{7}$' or exists (select 1 from private.roles x where x.key = r and x.contact)))
$$;
-- Eine Person speichern, wie bisher, neu mit der Rolle für den Ordner
create or replace function public.save_person(person uuid, p_teams text[], p_roles text[], p_contacts boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles; r text[] := array_remove(array_remove(p_roles, 'neu'), 'nicht_neu');
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  select * into t from public.profiles where id = person;
  if t.id is null then return 'person_weg'; end if;
  if t.blocked_at is not null then return 'gesperrt'; end if;
  if p_teams is null or not p_teams <@ array(select key from public.teams) then return 'team_weg'; end if;
  if r is null or not r <@ (array['coach', 'spielervertretung', 'vorstand', 'praesidium', 'co_praesidium', 'finanzen', 'sport', 'material', 'hudl', 'js', 'admin', 'ordner_verwaltung'] || array(select key from private.roles)) then return 'rolle_unbekannt'; end if;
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

-- ---- Lesen: im Ordner stehen nur freigegebene Übungen ----
-- offen: wie viele noch zu prüfen sind, für die Verwaltung alle, für Coaches ihre eigenen
create or replace function public.ordner() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_ok() then json_build_object('edit', private.ordner_edit(), 'chef', private.ordner_chef(),
    'code', case when private.ordner_edit() then (select ordner_code from private.club) end,
    'offen', (select count(*) from private.eintraege e where e.approved_at is null and (private.ordner_chef() or private.ordner_edit() and e.created_by = auth.uid())),
    'themen', coalesce((select json_agg(json_build_object('id', t.id, 'parent', t.parent, 'name', t.name, 'info', t.info,
      'n', (select count(*) from private.eintraege e where e.thema = t.id and e.approved_at is not null)) order by t.pos, t.id) from private.themen t), '[]')) end
$$;
create or replace function public.ordner_thema(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_ok() then coalesce((select json_agg(json_build_object('id', e.id, 'thema', e.thema, 'titel', e.titel, 'kurz', e.kurz,
    'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild) order by e.pos, e.id)
    from private.eintraege e where e.thema = p_id and e.approved_at is not null), '[]') end
$$;
-- Was noch geprüft wird: für die Verwaltung alles, für Coaches ihre eigenen
create or replace function public.ordner_offen() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_edit() then coalesce((select json_agg(json_build_object('id', e.id, 'thema', e.thema, 'titel', e.titel, 'kurz', e.kurz,
    'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild, 'am', e.created_at,
    'von', (select name from public.profiles where id = e.created_by), 'eigen', e.created_by = auth.uid()) order by e.created_at, e.id)
    from private.eintraege e where e.approved_at is null and (private.ordner_chef() or e.created_by = auth.uid())), '[]') end
$$;

-- ---- Themen: nur die Verwaltung ----
create or replace function public.save_thema(p_id bigint, p_parent bigint, p_name text, p_info text) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); i text := trim(coalesce(p_info, '')); k bigint;
begin
  if not private.ordner_chef() then return json_build_object('r', 'keine_verwaltung'); end if;
  if char_length(n) not between 2 and 60 then return json_build_object('r', 'name'); end if;
  if char_length(i) > 1500 then return json_build_object('r', 'text_lang'); end if;
  if p_parent is not null and not exists (select 1 from private.themen where id = p_parent and parent is null) then return json_build_object('r', 'thema_weg'); end if;
  if p_id is null then
    if (select count(*) from private.themen) >= 200 then return json_build_object('r', 'zu_viele'); end if;
    insert into private.themen (parent, name, info, pos)
    values (p_parent, n, i, coalesce((select max(pos) from private.themen where parent is not distinct from p_parent), 0) + 1) returning id into k;
  else
    if not exists (select 1 from private.themen where id = p_id) then return json_build_object('r', 'thema_weg'); end if;
    if p_parent = p_id or p_parent is not null and exists (select 1 from private.themen where parent = p_id) then return json_build_object('r', 'hat_kapitel'); end if;
    update private.themen set name = n, info = i, parent = p_parent,
      pos = case when parent is not distinct from p_parent then pos else coalesce((select max(pos) from private.themen where parent is not distinct from p_parent), 0) + 1 end
    where id = p_id;
    k := p_id;
  end if;
  return json_build_object('r', 'ok', 'id', k);
end $$;
create or replace function public.remove_thema(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if not private.ordner_chef() then return json_build_object('r', 'keine_verwaltung'); end if;
  select coalesce(array_agg(e.video) filter (where e.video !~ '^https://'), '{}') into v from private.eintraege e join private.themen t on t.id = e.thema where t.id = p_id or t.parent = p_id;
  delete from private.photos where id in (select e.bild from private.eintraege e join private.themen t on t.id = e.thema where t.id = p_id or t.parent = p_id);
  delete from private.themen where id = p_id;
  return json_build_object('r', case when found then 'ok' else 'thema_weg' end, 'weg', v);
end $$;

-- ---- Übungen ----
-- Erstellen dürfen alle, die beitragen. Von Coaches wartet sie auf die Prüfung, von der Verwaltung ist sie gleich freigegeben.
-- Ändern darf nur die Verwaltung, auch Übungen, die noch geprüft werden. Sie bleiben dabei, wie sie sind: offen oder freigegeben.
create or replace function public.save_eintrag(p_id bigint, p_thema bigint, p_titel text, p_kurz text, p_text text, p_schritte text[], p_material text[], p_video text, p_dauer int, p_bild uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_titel, ''), '\s+', ' ', 'g')); s text[]; m text[]; v text := nullif(trim(coalesce(p_video, '')), ''); o private.eintraege; k bigint; chef boolean := private.ordner_chef();
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  if p_id is not null and not chef then return json_build_object('r', 'keine_verwaltung'); end if;
  if char_length(n) not between 2 and 60 then return json_build_object('r', 'titel'); end if;
  if char_length(coalesce(p_kurz, '')) > 600 or char_length(coalesce(p_text, '')) > 3000 then return json_build_object('r', 'text_lang'); end if;
  s := array(select trim(x) from unnest(coalesce(p_schritte, '{}')) x where trim(x) <> '');
  m := array(select trim(x) from unnest(coalesce(p_material, '{}')) x where trim(x) <> '');
  if cardinality(s) > 30 or cardinality(m) > 20 or exists (select 1 from unnest(s) x where char_length(x) > 300) or exists (select 1 from unnest(m) x where char_length(x) > 60) then
    return json_build_object('r', 'zu_viel'); end if;
  if v is not null and (char_length(v) > 500 or v !~ '^([0-9a-f-]{36}\.(mp4|mov|m4v|webm)|https://[^\s"<>]{4,})$') then return json_build_object('r', 'video'); end if;
  if p_dauer is not null and p_dauer not between 0 and 3600 then return json_build_object('r', 'video'); end if;
  if not exists (select 1 from private.themen where id = p_thema) then return json_build_object('r', 'thema_weg'); end if;
  if p_bild is not null and not exists (select 1 from private.photos where id = p_bild and ordner) then return json_build_object('r', 'foto'); end if;
  if p_id is null then
    if (select count(*) from private.eintraege) >= 2000 then return json_build_object('r', 'zu_viele'); end if;
    if not chef and (select count(*) from private.eintraege where approved_at is null and created_by = auth.uid()) >= 30 then return json_build_object('r', 'zu_viele_offen'); end if;
    insert into private.eintraege (thema, titel, kurz, text, schritte, material, video, dauer, bild, pos, updated_by, created_by, approved_at, approved_by)
    values (p_thema, n, trim(coalesce(p_kurz, '')), trim(coalesce(p_text, '')), s, m, v, case when v is null then null else p_dauer end, p_bild,
      coalesce((select max(pos) from private.eintraege where thema = p_thema), 0) + 1, auth.uid(), auth.uid(), case when chef then now() end, case when chef then auth.uid() end) returning id into k;
    return json_build_object('r', 'ok', 'id', k, 'weg', '[]'::json, 'frei', chef);
  end if;
  select * into o from private.eintraege where id = p_id for update;
  if o.id is null then return json_build_object('r', 'eintrag_weg'); end if;
  update private.eintraege set thema = p_thema, titel = n, kurz = trim(coalesce(p_kurz, '')), text = trim(coalesce(p_text, '')), schritte = s, material = m,
    video = v, dauer = case when v is null then null else p_dauer end, bild = p_bild, updated_at = now(), updated_by = auth.uid(),
    pos = case when o.thema = p_thema then pos else coalesce((select max(pos) from private.eintraege where thema = p_thema), 0) + 1 end
  where id = p_id;
  if o.bild is distinct from p_bild then delete from private.photos where id = o.bild; end if;
  return json_build_object('r', 'ok', 'id', p_id, 'frei', o.approved_at is not null,
    'weg', case when o.video is distinct from v and o.video !~ '^https://' then json_build_array(o.video) else '[]'::json end);
end $$;
-- Löschen: die Verwaltung alles, Coaches nur ihre eigenen, die noch geprüft werden
create or replace function public.remove_eintrag(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.eintraege;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  select * into o from private.eintraege where id = p_id for update;
  if o.id is null then return json_build_object('r', 'eintrag_weg'); end if;
  if not private.ordner_chef() and (o.approved_at is not null or o.created_by is distinct from auth.uid()) then return json_build_object('r', 'keine_verwaltung'); end if;
  delete from private.eintraege where id = p_id;
  delete from private.photos where id = o.bild;
  return json_build_object('r', 'ok', 'weg', case when o.video !~ '^https://' then json_build_array(o.video) else '[]'::json end);
end $$;
-- Freigeben: danach steht die Übung im Ordner
create or replace function public.approve_eintrag(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.ordner_chef() then return 'keine_verwaltung'; end if;
  update private.eintraege set approved_at = coalesce(approved_at, now()), approved_by = coalesce(approved_by, auth.uid()) where id = p_id;
  return case when found then 'ok' else 'eintrag_weg' end;
end $$;

-- ---- Die eigenen Angaben, neu mit der Verwaltung des Ordners ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function private.ordner_chef(), private.ordner_free(text), public.ordner_offen(), public.approve_eintrag(bigint) from public, anon, authenticated;
grant execute on function private.ordner_free(text), public.ordner_offen(), public.approve_eintrag(bigint) to authenticated;

-- ---- Speicher: Videos löschen nur, wenn sie zu keiner Übung mehr gehören ----
-- So kann niemand am Ordner vorbei das Video einer Übung löschen, auch kein Coach.
do $$ begin
  drop policy if exists "Ordner löschen" on storage.objects;
  create policy "Ordner löschen" on storage.objects for delete to authenticated
    using (bucket_id = 'ordner' and (select private.ordner_edit()) and private.ordner_free(name));
exception when others then raise warning 'Speicher für Videos konnte nicht angepasst werden: %', sqlerrm;
end $$;
notify pgrst, 'reload schema';

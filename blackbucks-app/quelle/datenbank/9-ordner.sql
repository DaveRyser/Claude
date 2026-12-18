-- Blackbucks, Schritt 9: Trainingsordner, Farbe der Teams, Kontakte ohne Coaches
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'blocked_at') then
    raise exception 'Zuerst den Text von Schritt 8 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Teams: Farbe beim Erstellen wählen und später ändern ----
create or replace function public.save_team(p_key text, p_name text, p_look text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 30 then return 'teamname'; end if;
  if p_look is null or p_look not in ('black', 'white', 'verein') then return 'farbe'; end if;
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

-- ---- Kontakte: Vorstand und Verantwortliche. Coaches stehen nur bei ihrem Team auf der Startseite. ----
create or replace function private.contacts() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.my_teams() is not null then coalesce((select json_agg(private.person_json(p) order by lower(p.name)) from public.profiles p
    where p.blocked_at is null and cardinality(array_remove(private.shown_roles(p), 'coach')) > 0), '[]') end
$$;

-- ---- Trainingsordner ----
-- Wer ihn mit dem Code freigeschaltet hat. Coaches und Admins brauchen keinen.
alter table public.profiles add column if not exists ordner_at timestamptz;
-- Code für Mitglieder, sechs Ziffern. Coaches sehen ihn im Ordner und können einen neuen machen.
alter table private.club add column if not exists ordner_code text check (ordner_code ~ '^[0-9]{6}$');
create table if not exists private.ordner_tries (user_id uuid not null, at timestamptz not null default now());
alter table private.ordner_tries enable row level security;
-- Themen: Oberthemen (ohne parent) und ihre Kapitel (mit parent). Tiefer geht es nicht.
create table if not exists private.themen (
  id bigint generated always as identity primary key,
  parent bigint references private.themen (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  info text not null default '' check (char_length(info) <= 1500),
  pos int not null default 0,
  created_at timestamptz not null default now()
);
-- Fotos: auch Skizzen und Vorschaubilder aus dem Ordner. Die dürfen grösser sein als Porträts.
alter table private.photos add column if not exists ordner boolean not null default false;
alter table private.photos drop constraint if exists photos_data_check;
alter table private.photos add constraint photos_data_check
  check (char_length(data) <= case when page is null and not ordner then 120000 else 400000 end and data ~ '^/9j/[A-Za-z0-9+/]+={0,2}$');
-- Übungen und andere Einträge. Ein Video liegt im Speicher «ordner» oder ist ein Link, zum Beispiel zu Hudl.
create table if not exists private.eintraege (
  id bigint generated always as identity primary key,
  thema bigint not null references private.themen (id) on delete cascade,
  titel text not null check (char_length(titel) between 2 and 60),
  kurz text not null default '' check (char_length(kurz) <= 600),
  text text not null default '' check (char_length(text) <= 3000),
  schritte text[] not null default '{}' check (cardinality(schritte) <= 30),
  material text[] not null default '{}' check (cardinality(material) <= 20),
  video text check (char_length(video) <= 500 and video ~ '^([0-9a-f-]{36}\.(mp4|mov|m4v|webm)|https://[^\s"<>]{4,})$'),
  dauer int check (dauer between 0 and 3600),
  bild uuid references private.photos (id) on delete set null,
  pos int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists eintraege_thema on private.eintraege (thema);
alter table private.themen enable row level security;
alter table private.eintraege enable row level security;
revoke all on private.themen, private.eintraege, private.ordner_tries from public, anon, authenticated;

create or replace function private.new_code() returns text
language sql volatile set search_path = '' as
$$ select lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0') $$;
update private.club set ordner_code = private.new_code() where ordner_code is null;

-- Bearbeiten: Coaches und Admins mit dem Code aus der Authenticator-App. Lesen: dazu alle, die ihn freigeschaltet haben.
create or replace function private.ordner_edit() returns boolean
language sql stable security definer set search_path = '' as
$$ select private.coach_teams() is not null $$;
create or replace function private.ordner_ok() returns boolean
language sql stable security definer set search_path = '' as
$$ select private.ordner_edit() or exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null and ordner_at is not null) $$;

-- Inhaltsverzeichnis: alle Themen mit der Zahl ihrer Einträge
create or replace function public.ordner() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_ok() then json_build_object('edit', private.ordner_edit(),
    'code', case when private.ordner_edit() then (select ordner_code from private.club) end,
    'themen', coalesce((select json_agg(json_build_object('id', t.id, 'parent', t.parent, 'name', t.name, 'info', t.info,
      'n', (select count(*) from private.eintraege e where e.thema = t.id)) order by t.pos, t.id) from private.themen t), '[]')) end
$$;
-- Die Einträge eines Themas, ganz
create or replace function public.ordner_thema(p_id bigint) returns json
language sql stable security definer set search_path = '' as $$
  select case when private.ordner_ok() then coalesce((select json_agg(json_build_object('id', e.id, 'thema', e.thema, 'titel', e.titel, 'kurz', e.kurz,
    'text', e.text, 'schritte', e.schritte, 'material', e.material, 'video', e.video, 'dauer', e.dauer, 'bild', e.bild) order by e.pos, e.id)
    from private.eintraege e where e.thema = p_id), '[]') end
$$;

-- Thema erstellen oder ändern. Mit p_parent wird es ein Kapitel in diesem Oberthema.
create or replace function public.save_thema(p_id bigint, p_parent bigint, p_name text, p_info text) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); i text := trim(coalesce(p_info, '')); k bigint;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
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
-- Thema löschen, mit seinen Kapiteln und Einträgen. Die App löscht danach die Videos im Speicher.
create or replace function public.remove_thema(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  select coalesce(array_agg(e.video) filter (where e.video !~ '^https://'), '{}') into v from private.eintraege e join private.themen t on t.id = e.thema where t.id = p_id or t.parent = p_id;
  delete from private.photos where id in (select e.bild from private.eintraege e join private.themen t on t.id = e.thema where t.id = p_id or t.parent = p_id);
  delete from private.themen where id = p_id;
  return json_build_object('r', case when found then 'ok' else 'thema_weg' end, 'weg', v);
end $$;

-- Skizze, Foto oder Vorschaubild hochladen. Es gehört erst zum Eintrag, wenn dieser gespeichert ist.
create or replace function public.add_ordner_photo(p_data text) returns json
language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  if p_data is null or char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' then return json_build_object('r', 'foto'); end if;
  delete from private.photos f where f.ordner and f.created_at < now() - interval '1 day' and not exists (select 1 from private.eintraege e where e.bild = f.id);
  insert into private.photos (ordner, data) values (true, p_data) returning id into f;
  return json_build_object('r', 'ok', 'id', f);
end $$;

-- Eintrag erstellen oder ändern. Zurück kommt ein altes Video, das die App aus dem Speicher löscht.
create or replace function public.save_eintrag(p_id bigint, p_thema bigint, p_titel text, p_kurz text, p_text text, p_schritte text[], p_material text[], p_video text, p_dauer int, p_bild uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_titel, ''), '\s+', ' ', 'g')); s text[]; m text[]; v text := nullif(trim(coalesce(p_video, '')), ''); o private.eintraege; k bigint;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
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
    insert into private.eintraege (thema, titel, kurz, text, schritte, material, video, dauer, bild, pos, updated_by)
    values (p_thema, n, trim(coalesce(p_kurz, '')), trim(coalesce(p_text, '')), s, m, v, case when v is null then null else p_dauer end, p_bild,
      coalesce((select max(pos) from private.eintraege where thema = p_thema), 0) + 1, auth.uid()) returning id into k;
    return json_build_object('r', 'ok', 'id', k, 'weg', '[]'::json);
  end if;
  select * into o from private.eintraege where id = p_id for update;
  if o.id is null then return json_build_object('r', 'eintrag_weg'); end if;
  update private.eintraege set thema = p_thema, titel = n, kurz = trim(coalesce(p_kurz, '')), text = trim(coalesce(p_text, '')), schritte = s, material = m,
    video = v, dauer = case when v is null then null else p_dauer end, bild = p_bild, updated_at = now(), updated_by = auth.uid(),
    pos = case when o.thema = p_thema then pos else coalesce((select max(pos) from private.eintraege where thema = p_thema), 0) + 1 end
  where id = p_id;
  if o.bild is distinct from p_bild then delete from private.photos where id = o.bild; end if;
  return json_build_object('r', 'ok', 'id', p_id, 'weg', case when o.video is distinct from v and o.video !~ '^https://' then json_build_array(o.video) else '[]'::json end);
end $$;
create or replace function public.remove_eintrag(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.eintraege;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  delete from private.eintraege where id = p_id returning * into o;
  if o.id is null then return json_build_object('r', 'eintrag_weg'); end if;
  delete from private.photos where id = o.bild;
  return json_build_object('r', 'ok', 'weg', case when o.video !~ '^https://' then json_build_array(o.video) else '[]'::json end);
end $$;

-- Code für Mitglieder: einen neuen machen, und damit den Ordner freischalten. Höchstens 5 falsche Versuche pro Stunde.
create or replace function public.new_ordner_code() returns text
language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code();
begin
  if not private.ordner_edit() then return null; end if;
  update private.club set ordner_code = c;
  return c;
end $$;
create or replace function public.open_ordner(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and blocked_at is null) then return 'person_weg'; end if;
  if private.ordner_ok() then return 'ok'; end if;
  if (select count(*) >= 5 from private.ordner_tries where user_id = auth.uid() and at > now() - interval '1 hour') then return 'zu_viele'; end if;
  if regexp_replace(coalesce(p_code, ''), '\s', '', 'g') is distinct from (select ordner_code from private.club) then
    insert into private.ordner_tries (user_id) values (auth.uid());
    delete from private.ordner_tries where at < now() - interval '1 day';
    return 'code_falsch';
  end if;
  update public.profiles set ordner_at = now() where id = auth.uid();
  return 'ok';
end $$;

-- Fotos aus dem Ordner nur für die, die ihn sehen dürfen
create or replace function public.photos(p_ids uuid[]) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce((select json_agg(json_build_object('id', id, 'data', data)) from (select id, data from private.photos
    where id = any (p_ids) and private.my_teams() is not null and (not ordner or private.ordner_ok()) limit 60) x), '[]')
$$;
-- Die eigenen Angaben, dazu ob man den Ordner sieht und bearbeitet
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

revoke all on function public.save_team(text, text, text), private.new_code(), private.ordner_edit(), private.ordner_ok(), public.ordner(), public.ordner_thema(bigint),
  public.save_thema(bigint, bigint, text, text), public.remove_thema(bigint), public.add_ordner_photo(text),
  public.save_eintrag(bigint, bigint, text, text, text, text[], text[], text, int, uuid), public.remove_eintrag(bigint), public.new_ordner_code(), public.open_ordner(text) from public, anon, authenticated;
-- ordner_ok und ordner_edit brauchen die Regeln im Speicher
grant execute on function private.ordner_edit(), private.ordner_ok(), public.save_team(text, text, text), public.ordner(), public.ordner_thema(bigint),
  public.save_thema(bigint, bigint, text, text), public.remove_thema(bigint), public.add_ordner_photo(text),
  public.save_eintrag(bigint, bigint, text, text, text, text[], text[], text, int, uuid), public.remove_eintrag(bigint), public.new_ordner_code(), public.open_ordner(text) to authenticated;

-- ---- Speicher für Videos: privat, höchstens 50 MB pro Datei ----
-- Ansehen dürfen alle mit Zugang zum Ordner, hochladen und löschen nur Coaches und Admins.
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('ordner', 'ordner', false, 52428800, array['video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists "Ordner ansehen" on storage.objects;
  drop policy if exists "Ordner hochladen" on storage.objects;
  drop policy if exists "Ordner löschen" on storage.objects;
  create policy "Ordner ansehen" on storage.objects for select to authenticated using (bucket_id = 'ordner' and (select private.ordner_ok()));
  create policy "Ordner hochladen" on storage.objects for insert to authenticated with check (bucket_id = 'ordner' and (select private.ordner_edit()));
  create policy "Ordner löschen" on storage.objects for delete to authenticated using (bucket_id = 'ordner' and (select private.ordner_edit()));
exception when others then raise warning 'Speicher für Videos konnte nicht eingerichtet werden: %', sqlerrm;
end $$;
notify pgrst, 'reload schema';

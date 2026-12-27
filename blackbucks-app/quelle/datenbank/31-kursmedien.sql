-- Blackbucks, Schritt 31: Videos und Bilder im Grundkurs. Bei «Technik» gehört zu jedem Oberpunkt ein Video, bei «Material» gehören dazu Bilder.
-- Hochladen und löschen dürfen Coaches, Admins und die Verwaltung des Ordners, ansehen alle Mitglieder.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 30 ausführen, dann diesen.'; end if;
  if private.stand() < 30 then raise exception 'Zuerst den Text von Schritt 30 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 31 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 31 $$;

-- ---- Bilder: Im Grundkurs dürfen sie so gross sein wie im Ordner, grösser als Porträts. Sehen dürfen sie alle Mitglieder (public.photos). ----
alter table private.photos add column if not exists kurs boolean not null default false;
alter table private.photos drop constraint if exists photos_data_check;
alter table private.photos add constraint photos_data_check
  check (char_length(data) <= case when page is null and not ordner and not kurs then 120000 else 400000 end and data ~ '^/9j/[A-Za-z0-9+/]+={0,2}$');

-- ---- Was zu welchem Oberpunkt gehört. «punkt» ist der Schlüssel der Karte in der App, zum Beispiel technik-flagge. ----
create table if not exists private.kurs_medien (
  id bigint generated always as identity primary key,
  punkt text not null check (punkt ~ '^(technik|material)-[a-z]{2,20}$'),
  video text unique check (video ~ '^[0-9a-f-]{36}\.(mp4|mov|m4v|webm)$'), -- die Datei im Speicher «kurs», leer bei einem Bild
  dauer int check (dauer between 0 and 3600),
  bild uuid references private.photos (id) on delete cascade, -- das Bild, beim Video das Vorschaubild
  b int not null check (b between 1 and 10000), -- Breite und Höhe: So hält die App den Platz frei, bis das Bild da ist
  h int not null check (h between 1 and 10000),
  created_at timestamptz not null default now(),
  check (video is not null or bild is not null)
);
-- Bei «Technik» ein Video pro Oberpunkt, ein neues ersetzt das alte
create unique index if not exists kurs_medien_video on private.kurs_medien (punkt) where video is not null;
alter table private.kurs_medien enable row level security;
revoke all on private.kurs_medien from public, anon, authenticated;

-- Wer die Videos im Speicher ansehen darf: alle Mitglieder, die nicht gesperrt sind
create or replace function private.kurs_ok() returns boolean
language sql stable security definer set search_path = '' as $$ select private.my_teams() is not null $$;
-- Eine Datei im Speicher, die zu keinem Oberpunkt mehr gehört. Nur solche darf die App löschen.
create or replace function private.kurs_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$ select not exists (select 1 from private.kurs_medien where video = p_name) $$;

-- Alles auf einmal, es sind wenige. «edit»: Diese Person darf hochladen und löschen.
create or replace function public.kurs_medien() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.kurs_ok() then json_build_object('edit', private.ordner_edit(), 'medien', coalesce((select json_agg(json_build_object(
    'id', m.id, 'punkt', m.punkt, 'video', m.video, 'dauer', m.dauer, 'bild', m.bild, 'b', m.b, 'h', m.h) order by m.id) from private.kurs_medien m), '[]')) end
$$;

-- Mit p_video: ein Video, das die App vorher in den Speicher gelegt hat, p_data ist das Vorschaubild. Es ersetzt das bisherige Video,
-- zurück kommt dessen Name, damit die App die alte Datei löscht. Ohne p_video ist p_data ein Bild, höchstens 6 pro Oberpunkt.
create or replace function public.save_kurs_medium(p_punkt text, p_video text, p_dauer int, p_data text, p_b int, p_h int) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.kurs_medien; f uuid; k bigint;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  if p_punkt is null or p_punkt !~ '^(technik|material)-[a-z]{2,20}$' then return json_build_object('r', 'punkt_weg'); end if;
  if p_video !~ '^[0-9a-f-]{36}\.(mp4|mov|m4v|webm)$' or p_dauer not between 0 and 3600 then return json_build_object('r', 'video'); end if;
  if p_video is null and p_data is null or char_length(p_data) > 400000 or p_data !~ '^/9j/[A-Za-z0-9+/]+={0,2}$'
    or coalesce(p_b, 0) not between 1 and 10000 or coalesce(p_h, 0) not between 1 and 10000 then return json_build_object('r', 'foto'); end if;
  perform pg_advisory_xact_lock(31, 1); -- eines nach dem anderen, sonst zählt die Grenze falsch
  if (select count(*) >= 200 from private.kurs_medien) or p_video is null and (select count(*) >= 6 from private.kurs_medien where punkt = p_punkt and video is null) then
    return json_build_object('r', 'bilder_voll'); end if;
  if exists (select 1 from private.kurs_medien where video = p_video) then return json_build_object('r', 'video'); end if;
  if p_video is not null then
    delete from private.kurs_medien where punkt = p_punkt and video is not null returning * into o;
    delete from private.photos where id = o.bild;
  end if;
  if p_data is not null then insert into private.photos (kurs, data) values (true, p_data) returning id into f; end if;
  insert into private.kurs_medien (punkt, video, dauer, bild, b, h) values (p_punkt, p_video, case when p_video is not null then p_dauer end, f, p_b, p_h) returning id into k;
  return json_build_object('r', 'ok', 'id', k, 'weg', case when o.video is not null then json_build_array(o.video) else '[]'::json end);
end $$;

create or replace function public.remove_kurs_medium(p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare o private.kurs_medien;
begin
  if not private.ordner_edit() then return json_build_object('r', 'kein_coach'); end if;
  delete from private.kurs_medien where id = p_id returning * into o;
  if o.id is null then return json_build_object('r', 'medium_weg'); end if;
  delete from private.photos where id = o.bild;
  return json_build_object('r', 'ok', 'weg', case when o.video is not null then json_build_array(o.video) else '[]'::json end);
end $$;

-- Videos im Ordner und im Grundkurs: zusammen höchstens 900 MB, denn der Gratis-Plan von Supabase hat 1 GB für alles.
-- Mit einem grösseren Plan hier die Zahl erhöhen (in Bytes).
create or replace function private.ordner_platz() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint else 0 end), 0) < 900 * 1024 * 1024
  from storage.objects o where o.bucket_id in ('ordner', 'kurs')
$$;

revoke all on function private.stand(), private.kurs_ok(), private.kurs_free(text), private.ordner_platz(),
  public.kurs_medien(), public.save_kurs_medium(text, text, int, text, int, int), public.remove_kurs_medium(bigint) from public, anon, authenticated;
-- kurs_ok, kurs_free und ordner_platz brauchen die Regeln im Speicher
grant execute on function private.kurs_ok(), private.kurs_free(text), private.ordner_platz(),
  public.kurs_medien(), public.save_kurs_medium(text, text, int, text, int, int), public.remove_kurs_medium(bigint) to authenticated;

-- ---- Speicher für Videos: privat, höchstens 50 MB pro Datei ----
-- Löschen lässt sich nur, was zu keinem Oberpunkt mehr gehört. So verschwindet kein Video, das im Kurs noch steht.
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('kurs', 'kurs', false, 52428800, array['video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists "Kurs ansehen" on storage.objects;
  drop policy if exists "Kurs hochladen" on storage.objects;
  drop policy if exists "Kurs löschen" on storage.objects;
  create policy "Kurs ansehen" on storage.objects for select to authenticated using (bucket_id = 'kurs' and (select private.kurs_ok()));
  create policy "Kurs hochladen" on storage.objects for insert to authenticated
    with check (bucket_id = 'kurs' and (select private.ordner_edit()) and (select private.ordner_platz()));
  create policy "Kurs löschen" on storage.objects for delete to authenticated
    using (bucket_id = 'kurs' and (select private.ordner_edit()) and private.kurs_free(name));
exception when others then raise warning 'Speicher für Videos im Grundkurs konnte nicht eingerichtet werden: %', sqlerrm;
end $$;
notify pgrst, 'reload schema';

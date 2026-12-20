-- Blackbucks, Schritt 16: Termine auf dem iPhone in den Apple Kalender
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.push_claim(text)') is null
     or position('Meld dich an!' in pg_get_functiondef(to_regprocedure('private.push_claim(text)'))) = 0 then
    raise exception 'Zuerst den Text von Schritt 15 ausführen, dann diesen.';
  end if;
end $$;

-- ---- Speicher «kalender» ----
-- Das iPhone übernimmt Termine nur aus einer Datei, die es aus dem Internet lädt. Darum legt die App die Kalender-Datei
-- kurz hier ab und öffnet sie über einen Link, der 10 Minuten gilt. Beim nächsten Mal löscht die App die alte Datei.
-- Jede Person hat einen eigenen Ordner (ihre Kennung) und kommt nur an diesen. Nur Kalender-Dateien, höchstens 256 KB,
-- höchstens 10 Dateien pro Person. Gesperrte und Personen ohne Profil legen nichts ab.
create or replace function private.kalender_ok(p_name text) returns boolean
language sql stable set search_path = '' as $$
  select auth.uid() is not null and private.my_teams() is not null
    and p_name ~ ('^' || auth.uid()::text || '/[a-z0-9-]{8,40}\.ics$')
    and (select count(*) from storage.objects o where o.bucket_id = 'kalender' and split_part(o.name, '/', 1) = auth.uid()::text) < 10
$$;
revoke all on function private.kalender_ok(text) from public, anon, authenticated;
-- die Regel im Speicher prüft das als die Person selbst, darum braucht sie das Recht dazu
grant execute on function private.kalender_ok(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kalender', 'kalender', false, 262144, array['text/calendar'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Kalender ansehen" on storage.objects;
drop policy if exists "Kalender ablegen" on storage.objects;
drop policy if exists "Kalender löschen" on storage.objects;
create policy "Kalender ansehen" on storage.objects for select to authenticated
  using (bucket_id = 'kalender' and split_part(name, '/', 1) = (select auth.uid()::text));
create policy "Kalender ablegen" on storage.objects for insert to authenticated
  with check (bucket_id = 'kalender' and private.kalender_ok(name));
create policy "Kalender löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'kalender' and split_part(name, '/', 1) = (select auth.uid()::text));

-- ---- Die App erkennt an der Zahl, dass es den Speicher gibt ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 16)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;


notify pgrst, 'reload schema';

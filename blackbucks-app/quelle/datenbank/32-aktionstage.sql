-- Blackbucks, Schritt 32: Aktionstage. An Tagen wie dem Weltkrebstag hat die Startseite eine andere Farbe, und unter dem Teamnamen steht, was für ein Tag es ist.
-- Fünf Tage sind schon eingetragen. Admins ändern, ergänzen, löschen und testen sie im Reiter Admin und schalten dort alle zusammen aus.
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.

do $$ begin
  if to_regprocedure('private.stand()') is null then raise exception 'Zuerst den Text von Schritt 31 ausführen, dann diesen.'; end if;
  if private.stand() < 31 then raise exception 'Zuerst den Text von Schritt 31 ausführen, dann diesen.'; end if;
  -- Kommt einmal ein neuerer Schritt, lässt sich dieser hier nicht mehr aus Versehen ausführen.
  if private.stand() > 32 then raise exception 'Deine Datenbank ist schon weiter als dieser Text. Es ist nichts geändert.'; end if;
end $$;
create or replace function private.stand() returns int language sql immutable set search_path = '' as $$ select 32 $$;

-- ---- Die Tage. Die ersten fünf kommen nur beim ersten Mal dazu: Was ein Admin danach ändert oder löscht, bleibt so, auch wenn dieser Text nochmals läuft. ----
do $$ begin
  if to_regclass('private.aktionstage') is not null then return; end if;
  create table private.aktionstage (
    id bigint generated always as identity primary key,
    monat int not null check (monat between 1 and 12), -- jedes Jahr am gleichen Datum
    tag int not null check (tag between 1 and 31),
    name text not null check (char_length(name) between 2 and 40),
    farbe text not null check (farbe ~ '^(#[0-9A-F]{6}|regenbogen)$'),
    worum text not null default '' check (char_length(worum) <= 600), -- «Worum geht es?»
    warum text not null default '' check (char_length(warum) <= 600), -- «Warum dieses Datum?»
    hilft text not null default '' check (char_length(hilft) <= 600), -- «Was hilft?»
    link text check (link ~ '^https?://' and char_length(link) <= 500),
    an boolean not null default true,
    created_at timestamptz not null default now(),
    unique (monat, tag)
  );
  insert into private.aktionstage (monat, tag, name, farbe, worum, warum, hilft, link) values
  (2, 4, 'Weltkrebstag', '#7E57C2',
    'Der Tag macht auf Krebs aufmerksam: auf Vorsorge, Früherkennung und Behandlung. Und er zeigt allen, die betroffen sind, dass sie nicht allein sind.',
    'Am 4. Februar 2000 wurde an einem Gipfel in Paris eine Charta gegen den Krebs unterschrieben. Sie hat dieses Datum festgelegt.',
    'Nachfragen und zuhören, wenn jemand betroffen ist. Veränderungen am Körper, die bleiben, ärztlich anschauen lassen. Fragen beantwortet die Krebsliga kostenlos unter 0800 11 88 11, Montag bis Freitag.',
    'https://www.krebsliga.ch/krebsinfo'),
  (3, 8, 'Internationaler Frauentag', '#8E24AA',
    'Der Tag steht für gleiche Rechte und gleiche Chancen. Er zeigt, was Frauen schon erreicht haben und wo es noch Unterschiede gibt, zum Beispiel im Beruf und im Sport.',
    'Den Frauentag gibt es seit 1911, auch in der Schweiz, damals noch am 19. März. Seit 1921 ist er am 8. März. Lila steht für Würde und Gerechtigkeit.',
    'Allen gleich gut zuhören, alle gleich oft ins Spiel holen und gute Leistungen bei allen gleich feiern.',
    'https://www.ebg.admin.ch'),
  (3, 21, 'Tag gegen Rassismus', '#FB8C00',
    'Der Tag erinnert daran, dass alle Menschen gleich viel wert sind, egal woher sie kommen, wie sie aussehen oder was sie glauben.',
    'Am 21. März 1960 demonstrierten Menschen in Sharpeville in Südafrika friedlich gegen die Apartheid. Die Polizei schoss, 69 Menschen starben. Seit 1966 ist es ein Tag der UNO. Bern organisiert rund um dieses Datum eine Aktionswoche.',
    'Neugierig sein und nachfragen, statt etwas anzunehmen. Ruhig etwas sagen, wenn ein Spruch verletzt. Wer selbst betroffen ist, findet beim Beratungsnetz für Rassismusopfer eine Stelle in der Nähe.',
    'https://www.network-racism.ch'),
  (5, 17, 'Tag gegen Homo- und Transphobie', 'regenbogen',
    'Der Tag steht dafür, dass alle so leben können, wie sie sind, egal wen sie lieben und welches Geschlecht sie haben. International heisst er IDAHOBIT.',
    'Am 17. Mai 1990 hat die Weltgesundheitsorganisation entschieden, dass Homosexualität keine Krankheit ist. Den Aktionstag gibt es seit 2005.',
    'Niemanden nach dem Aussehen einordnen. Zuhören, wenn jemand etwas erzählt, und es nicht weitersagen. Die LGBTIQ-Helpline berät kostenlos unter 0800 133 133.',
    'https://www.lgbtiq-helpline.ch'),
  (10, 10, 'Tag der psychischen Gesundheit', '#43A047',
    'Die Psyche gehört zur Gesundheit wie der Körper. Der Tag hilft, offen darüber zu reden, auch im Team.',
    'Den Tag gibt es seit 1992. Angestossen hat ihn die World Federation for Mental Health, ein weltweiter Verband für psychische Gesundheit.',
    'Einander fragen, wie es geht, und sich Zeit für die Antwort nehmen. Wer jemanden zum Reden braucht, erreicht unter 143 Tag und Nacht einen Menschen, Kinder und Jugendliche unter 147.',
    'https://www.wie-gehts-dir.ch');
end $$;
alter table private.aktionstage enable row level security;
revoke all on private.aktionstage from public, anon, authenticated;
-- Der Schalter für alle, im Reiter Admin. Ausserdem schaltet jede Person die Aktionstage im Profil für sich aus («austage» in profiles.done).
alter table private.club add column if not exists aktionstage boolean not null default true;

-- Was die App beim Öffnen holt: ob der Verein die Aktionstage zeigt, und der Tag, falls heute einer ist
create or replace function private.aktion_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('an', c.aktionstage, 'heute', (select json_build_object('id', a.id, 'monat', a.monat, 'tag', a.tag, 'name', a.name, 'farbe', a.farbe, 'worum', a.worum, 'warum', a.warum, 'hilft', a.hilft, 'link', a.link)
    from private.aktionstage a where c.aktionstage and a.an and a.monat = extract(month from private.today()) and a.tag = extract(day from private.today())))
  from private.club c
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
    'aktion', case when p.blocked_at is null then private.aktion_json() end, 'db', private.stand())
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

-- ---- Für Admins: alle Tage, ändern, löschen, für alle ein- und ausschalten ----
create or replace function public.aktionstage() returns json
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then json_build_object('an', (select aktionstage from private.club), 'tage', coalesce((select json_agg(json_build_object(
    'id', a.id, 'monat', a.monat, 'tag', a.tag, 'name', a.name, 'farbe', a.farbe, 'worum', a.worum, 'warum', a.warum, 'hilft', a.hilft, 'link', a.link, 'an', a.an) order by a.monat, a.tag) from private.aktionstage a), '[]')) end
$$;

create or replace function public.set_aktionstage(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  update private.club set aktionstage = coalesce(p_on, false);
  return 'ok';
end $$;

-- p_id leer: ein neuer Tag. Pro Datum gibt es höchstens einen, sonst wäre nicht klar, welche Farbe gilt.
create or replace function public.save_aktionstag(p_id bigint, p_monat int, p_tag int, p_name text, p_farbe text, p_worum text, p_warum text, p_hilft text, p_link text, p_an boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := private.tidy(p_name); f text := case when p_farbe = 'regenbogen' then p_farbe else upper(coalesce(p_farbe, '')) end; li text := nullif(trim(coalesce(p_link, '')), '');
  x text := trim(coalesce(p_worum, '')); y text := trim(coalesce(p_warum, '')); z text := trim(coalesce(p_hilft, ''));
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  if char_length(n) not between 2 and 40 then return 'tag_name'; end if;
  -- der 29. Februar zählt auch, dann eben nur in Schaltjahren
  if coalesce(p_monat, 0) not between 1 and 12 or coalesce(p_tag, 0) < 1 or p_tag > extract(day from make_date(2024, p_monat, 1) + interval '1 month - 1 day') then return 'tag_datum'; end if;
  if f !~ '^(#[0-9A-F]{6}|regenbogen)$' then return 'farbe'; end if;
  if greatest(char_length(x), char_length(y), char_length(z)) > 600 then return 'text_lang'; end if;
  if li !~ '^https?://[^\s<>"]+\.[^\s<>"]+$' or char_length(li) > 500 then return 'link'; end if;
  perform pg_advisory_xact_lock(32, 1); -- eines nach dem anderen
  if exists (select 1 from private.aktionstage where monat = p_monat and tag = p_tag and id is distinct from p_id) then return 'tag_schon'; end if;
  if p_id is null then
    if (select count(*) >= 60 from private.aktionstage) then return 'tag_voll'; end if;
    insert into private.aktionstage (monat, tag, name, farbe, worum, warum, hilft, link, an) values (p_monat, p_tag, n, f, x, y, z, li, coalesce(p_an, true));
  else
    update private.aktionstage set monat = p_monat, tag = p_tag, name = n, farbe = f, worum = x, warum = y, hilft = z, link = li, an = coalesce(p_an, true) where id = p_id;
    if not found then return 'tag_weg'; end if;
  end if;
  return 'ok';
end $$;

create or replace function public.remove_aktionstag(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return 'kein_admin'; end if;
  delete from private.aktionstage where id = p_id;
  return case when found then 'ok' else 'tag_weg' end;
end $$;

-- Wer private.me_json() aufrufen darf, bleibt, wie es seit Schritt 23 ist.
revoke all on function private.stand(), private.aktion_json(),
  public.aktionstage(), public.set_aktionstage(boolean), public.save_aktionstag(bigint, int, int, text, text, text, text, text, text, boolean), public.remove_aktionstag(bigint) from public, anon, authenticated;
grant execute on function public.aktionstage(), public.set_aktionstage(boolean), public.save_aktionstag(bigint, int, int, text, text, text, text, text, text, boolean), public.remove_aktionstag(bigint) to authenticated;
notify pgrst, 'reload schema';

-- Blackbucks, Schritt 22: Das Kalender-Abo kommt direkt aus der Datenbank, ohne die Funktion «kalender».
-- In Supabase im «SQL Editor» eine neue, leere Abfrage öffnen, alles einfügen, «Run» drücken. Du musst nichts ändern.
-- Warum: Supabase liess den Kalender bei der Funktion «kalender» nicht durch (401), obwohl «Verify JWT» aus war.
-- Neu holt der Kalender die Termine über die Datenbank-Schnittstelle: …/rest/v1/rpc/kalender?t=<geheimer Link>&apikey=<öffentlicher Schlüssel>.
-- Der öffentliche Schlüssel steht sowieso in der App. Ohne gültigen geheimen Link gibt es nichts.

do $$ begin
  if to_regprocedure('private.im_archiv(public.events)') is null then
    raise exception 'Zuerst den Text von Schritt 21 ausführen, dann diesen.';
  end if;
end $$;

-- Damit die Schnittstelle (PostgREST) die Kalender-Datei so herausgibt, wie sie ist, und nicht als JSON.
do $$ begin
  if to_regtype('public."*/*"') is null then create domain public."*/*" as bytea; end if;
end $$;

-- ---- Bausteine für die Kalender-Datei, genau wie bisher in der Funktion «kalender» (supabase/kalender.ts) ----
create or replace function private.ics_utc(t timestamptz) returns text
language sql immutable set search_path = '' as $f$ select to_char(t at time zone 'UTC', 'YYYYMMDD"T"HH24MI"00Z"') $f$;

create or replace function private.ics_hm(t timestamptz) returns text
language sql stable set search_path = '' as $f$ select to_char(t at time zone 'Europe/Zurich', 'HH24:MI') $f$;

-- «Mo 21. Dez, 12:00»
create or replace function private.ics_kurz(t timestamptz) returns text
language sql stable set search_path = '' as $f$
  select (array['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'])[extract(dow from t at time zone 'Europe/Zurich')::int + 1] || ' '
    || extract(day from t at time zone 'Europe/Zurich')::int || '. '
    || (array['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'])[extract(month from t at time zone 'Europe/Zurich')::int]
    || ', ' || private.ics_hm(t)
$f$;

-- Text für den Kalender: Backslash, Zeilenumbruch, Komma und Strichpunkt werden geschützt.
create or replace function private.ics_txt(s text) returns text
language sql immutable set search_path = '' as $f$
  select replace(replace(replace(replace(replace(coalesce(s, ''), '\', '\\'), E'\r\n', E'\n'), E'\n', '\n'), ',', '\,'), ';', '\;')
$f$;

-- höchstens 75 Bytes pro Zeile, länger wird umgebrochen
create or replace function private.ics_fold(l text) returns text
language plpgsql immutable set search_path = '' as $f$
declare out text := ''; cur text := ''; n int := 0; b int; ch text; erst boolean := true;
begin
  if octet_length(l) <= 75 then return l; end if;
  for i in 1 .. char_length(l) loop
    ch := substr(l, i, 1); b := octet_length(ch);
    if n + b > (case when erst then 75 else 74 end) then
      out := out || (case when erst then '' else E'\r\n ' end) || cur; erst := false; cur := ''; n := 0;
    end if;
    cur := cur || ch; n := n + b;
  end loop;
  return out || (case when erst then '' else E'\r\n ' end) || cur;
end $f$;

-- Teamnamen: «Team Black und White»
create or replace function private.ics_names(keys text[], teams json) returns text
language plpgsql immutable set search_path = '' as $f$
declare n text[] := '{}'; k text; alle boolean := true; c int;
begin
  foreach k in array coalesce(keys, '{}') loop n := n || coalesce(nullif(teams ->> k, ''), k); end loop;
  c := coalesce(array_length(n, 1), 0);
  if c > 1 then
    foreach k in array n loop if not starts_with(k, 'Team ') then alle := false; end if; end loop;
    if alle then for i in 2 .. c loop n[i] := substr(n[i], 6); end loop; end if;
  end if;
  if c < 2 then return coalesce(n[1], ''); end if;
  return array_to_string(n[1:c - 1], ', ') || ' und ' || n[c];
end $f$;

create or replace function private.ics_ev(uid text, title text, place text, note text, cancelled boolean, stamp text, wann text[]) returns text[]
language sql immutable set search_path = '' as $f$
  select array['BEGIN:VEVENT', 'UID:' || uid || '@blackbucks-app', 'DTSTAMP:' || stamp] || wann
    || array['SUMMARY:' || private.ics_txt(case when cancelled then 'Abgesagt: ' || coalesce(title, '') else title end)]
    || case when coalesce(place, '') <> '' then array['LOCATION:' || private.ics_txt(place)] else '{}'::text[] end
    || case when coalesce(note, '') <> '' then array['DESCRIPTION:' || private.ics_txt(note)] else '{}'::text[] end
    || array['STATUS:' || case when cancelled then 'CANCELLED' else 'CONFIRMED' end, 'END:VEVENT']
$f$;

-- Die ganze Kalender-Datei zu den Terminen aus private.abo_feed (Trainings, Events, ab Schritt 18 die eigenen Ref-Einsätze).
create or replace function private.abo_ics(f json) returns text
language plpgsql stable set search_path = '' as $f$
declare
  zeilen text[] := array['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Blackbucks Uni Bern//Blackbucks App//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Blackbucks', 'X-WR-TIMEZONE:Europe/Zurich', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  stamp text := private.ics_utc(now());
  pos text[] := array['Head Ref', 'Down Judge', 'Line Judge', 'Field Judge'];
  x json; s timestamptz; a date; zeit boolean; ganz boolean; aus boolean; note text;
begin
  for x in select v from json_array_elements(coalesce(f -> 'trainings', '[]')) with ordinality j(v, i) order by i loop
    aus := coalesce((x ->> 'cancelled')::boolean, false);
    zeilen := zeilen || private.ics_ev('t' || (x ->> 'id'),
      btrim('Training ' || private.ics_names(array(select json_array_elements_text(coalesce(x -> 'teams', '[]'))), f -> 'teams')), x ->> 'place',
      case when aus then 'Dieses Training ist abgesagt.' else 'An- und abmelden in der Blackbucks App bis ' || private.ics_kurz((x ->> 'closes_at')::timestamptz) || '.' end, aus, stamp,
      array['DTSTART:' || private.ics_utc((x ->> 'starts_at')::timestamptz), 'DTEND:' || private.ics_utc((x ->> 'ends_at')::timestamptz)]);
  end loop;
  -- Events ohne Zeit (00:00) und solche über mehrere Tage stehen ganztägig im Kalender. Ohne Endzeit gelten 2 Stunden.
  for x in select v from json_array_elements(coalesce(f -> 'events', '[]')) with ordinality j(v, i) order by i loop
    s := (x ->> 'starts_at')::timestamptz; a := (s at time zone 'Europe/Zurich')::date;
    zeit := private.ics_hm(s) <> '00:00'; ganz := not zeit or (x ->> 'last_day') is not null;
    note := array_to_string(array_remove(array[case when ganz and zeit then 'Beginn: ' || private.ics_hm(s) else '' end, coalesce(x ->> 'about', ''), 'Anmelden in der Blackbucks App.'], ''), E'\n');
    zeilen := zeilen || private.ics_ev('e' || (x ->> 'id'), x ->> 'title', x ->> 'place', note, coalesce((x ->> 'cancelled')::boolean, false), stamp,
      case when ganz then array['DTSTART;VALUE=DATE:' || to_char(a, 'YYYYMMDD'), 'DTEND;VALUE=DATE:' || to_char(coalesce((x ->> 'last_day')::date, a) + 1, 'YYYYMMDD')]
        else array['DTSTART:' || private.ics_utc(s), 'DTEND:' || private.ics_utc(s + interval '2 hours')] end);
  end loop;
  -- Ref-Einsätze: ein Termin pro Einsatz, vom ersten bis eine Stunde nach dem letzten eigenen Spiel. Abgesagte Plätze fehlen schon.
  for x in select v from json_array_elements(coalesce(f -> 'refs', '[]')) with ordinality j(v, i) order by i loop
    note := array_to_string(array(select coalesce(g ->> 'at', '') || ' ' || coalesce(pos[(g ->> 'pos')::int], 'Ref')
        || case when coalesce(g ->> 'name', '') <> '' then ' (' || (g ->> 'name') || ')' else '' end
        || case when (g ->> 'answer') = 'true' then ', zugesagt' else '' end
      from json_array_elements(coalesce(x -> 'games', '[]')) with ordinality k(g, i) order by i) || 'Zu- oder absagen in der Blackbucks App.'::text, E'\n');
    zeilen := zeilen || private.ics_ev('r' || (x ->> 'id'), case when coalesce(x ->> 'title', '') <> '' then 'Ref-Einsatz: ' || (x ->> 'title') else 'Ref-Einsatz' end,
      x ->> 'place', note, false, stamp,
      array['DTSTART:' || private.ics_utc((x ->> 'starts_at')::timestamptz), 'DTEND:' || private.ics_utc((x ->> 'ends_at')::timestamptz)]);
  end loop;
  zeilen := zeilen || 'END:VCALENDAR'::text;
  return array_to_string(array(select private.ics_fold(u.z) from unnest(zeilen) with ordinality u(z, n) order by u.n), E'\r\n') || E'\r\n';
end $f$;

-- ---- Das Abo selbst: der Kalender ruft das ohne Anmeldung auf, nur mit dem geheimen Link (t). ----
-- «apikey» kommt mit dem Link mit und wird nicht gebraucht. Falscher, alter oder gesperrter Link: 404, nichts.
create or replace function public.kalender(t text, apikey text default null) returns public."*/*"
language plpgsql stable security definer set search_path = '' as $f$
declare f json;
begin
  f := private.abo_feed(t);
  if f is null then raise sqlstate 'PT404' using message = 'nicht gefunden'; end if;
  perform set_config('response.headers',
    '[{"Content-Type": "text/calendar; charset=utf-8"}, {"Cache-Control": "private, max-age=300"}, {"Content-Disposition": "inline; filename=\"Blackbucks.ics\""}]', true);
  return convert_to(private.abo_ics(f), 'UTF8');
end $f$;

revoke all on function private.ics_utc(timestamptz), private.ics_hm(timestamptz), private.ics_kurz(timestamptz), private.ics_txt(text), private.ics_fold(text),
  private.ics_names(text[], json), private.ics_ev(text, text, text, text, boolean, text, text[]), private.abo_ics(json) from public, anon, authenticated;
revoke all on function public.kalender(text, text) from public, anon, authenticated;
grant execute on function public.kalender(text, text) to anon, authenticated;

-- ---- Die App erkennt an der Zahl, dass es den neuen Abo-Link gibt ----
create or replace function private.me_json() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'first_name', case when starts_with(p.name || ' ', p.first_name || ' ') then p.first_name end, 'number', p.number, 'team', p.team, 'role', p.role, 'roles', p.roles,
    'teams', coalesce(p.teams, array_remove(array[p.team], null)), 'photo', p.photo, 'phone', t.phone, 'show_phone', coalesce(t.shown, false), 'wa_on', coalesce(t.wa, true),
    'new_days', case when p.new_until >= private.today() then p.new_until - private.today() end, 'done', p.done, 'fresh', p.created_at >= now() - interval '7 days',
    'blocked', p.blocked_at is not null, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa', case when p.role in ('admin', 'globaladmin') then private.has_2fa(p.id) end,
    'code_age', case when p.role = 'globaladmin' then (select private.today() - (set_at at time zone 'Europe/Zurich')::date from private.club) end,
    'ordner', private.ordner_ok(), 'ordner_edit', private.ordner_edit(), 'ordner_chef', private.ordner_chef(), 'db', 22)
  from public.profiles p left join private.phones t on t.user_id = p.id where p.id = auth.uid()
$$;

notify pgrst, 'reload schema';

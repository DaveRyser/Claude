#!/bin/bash
# Prüft die App mit einer eigenen Testdatenbank auf Weltzeit, wie bei Supabase. Die echte Datenbank wird nie berührt.
# Braucht root, Postgres 16, Google Chrome, Python mit playwright und Pillow. Vorher einmal «npm ci».
set -euo pipefail
cd "$(dirname "$0")/.."; BIN=${PGBIN:-/usr/lib/postgresql/16/bin}; export PGPORT=${PGPORT:-5545} PORT=${PORT:-8124}
export W=$(mktemp -d); export WWW=$W/www; mkdir "$WWW" "$W/db"; chmod 755 "$W"; chown postgres "$W/db"
sql(){ su postgres -c "psql -X -q -h 127.0.0.1 -p $PGPORT -v ON_ERROR_STOP=1 $1"; }
trap 'kill ${SRV:-} 2>/dev/null || true; su postgres -c "$BIN/pg_ctl -D $W/db stop -m fast" >/dev/null || true; rm -rf "$W"' EXIT
su postgres -c "$BIN/initdb -D $W/db -A trust -U postgres" >/dev/null
su postgres -c "$BIN/pg_ctl -D $W/db -l $W/db/log -o '-p $PGPORT -c timezone=UTC -c client_min_messages=warning' -w start" >/dev/null
sed "s/:= 'HIER-AENDERN'/:= 'nur-fuer-den-test'/" datenbank/1-grundlage.sql > "$W/1.sql"; cp datenbank/[2-9]-*.sql datenbank/1[0-9]-*.sql datenbank/2[0-9]-*.sql datenbank/3[0-9]-*.sql test/auth.sql test/regeln.sql "$W/"
# das nächste Training liegt für die Tests im Fenster nach Anmeldeschluss, egal wann sie laufen
cat > "$W/fenster.sql" <<'SQL'
create or replace function private.closes_at(starts timestamptz) returns timestamptz language sql stable set search_path = '' as $$ select starts - interval '7.5 hours' $$;
update public.trainings set starts_at = now() + interval '3 hours', ends_at = now() + interval '4.5 hours' where id in (1, 2);
SQL
# Teil 1 erstellt auch ein Training für heute 19:30. Laufen die Tests später am Abend, liegt es sonst schon hinter uns. Darum rückt es auf morgen.
echo "update public.trainings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where starts_at <= now();" > "$W/uhrzeit.sql"
chmod 644 "$W"/*.sql
sql "-c 'create role anon' -c 'create role authenticated'"; sql "-f $W/auth.sql" >/dev/null
neu(){ sql "-c 'drop schema if exists private cascade' -c 'drop schema public cascade' -c 'create schema public' -c 'grant usage on schema public to anon, authenticated' -c 'delete from auth.users' -f $W/1.sql -f $W/uhrzeit.sql"; }
# jeder Schritt muss sich zweimal ausführen lassen
neu; for f in 2-coach 2-coach 3-trainings 3-trainings 4-rollen 4-rollen 5-teams 5-teams 6-kalender 6-kalender 7-verein 7-verein 8-sicherheit 8-sicherheit 9-ordner 9-ordner 10-mitteilungen 10-mitteilungen 11-pruefung 11-pruefung 12-gemeinsam 12-gemeinsam 13-auswertung 13-auswertung 14-push 14-push 15-kontakt 15-kontakt 16-kalender 16-kalender 17-abo 17-abo 18-ref 18-ref 19-refauswertung 19-refauswertung 20-gamedays 20-gamedays 21-gameday-start 21-gameday-start 22-abo-direkt 22-abo-direkt 23-freigabe 23-freigabe 24-anmeldung-push 24-anmeldung-push 25-resultate 25-resultate 26-uebergeben 26-uebergeben 27-saison 27-saison 28-saisonjahr 28-saisonjahr 29-alte-saisons 29-alte-saisons 30-hall-of-fame 30-hall-of-fame 31-kursmedien 31-kursmedien 32-aktionstage 32-aktionstage 33-planen 33-planen 34-tempo 34-tempo; do sql "-f $W/$f.sql" >/dev/null; done; sql "-At -f $W/regeln.sql" | grep .
# Einen älteren Text aus Versehen nochmals ausführen ändert nichts, Postgres lehnt ihn als Ganzes ab. Das prüft test/riegel.py.
sql "-At -c \"select 'danach 34: ' || (public.overview()->>'events' is not null) || ' ' || (pg_get_functiondef('private.is_admin()'::regprocedure) like '%aal2%') || ' ' || (pg_get_functiondef('private.me_json()'::regprocedure) like '%ordner_chef%') || ' ' || (pg_get_functiondef('private.list_for(text[],int)'::regprocedure) like '%notices%') || ' ' || (pg_get_functiondef('public.ordner_thema(bigint)'::regprocedure) like '%approved_at%') || ' ' || (pg_get_functiondef('private.shown_roles(public.profiles)'::regprocedure) like '%ordner_verwaltung%') || ' ' || (pg_get_functiondef('private.me_json()'::regprocedure) like '%private.stand()%') || ' ' || (pg_get_functiondef('private.cards(text[],int)'::regprocedure) like '%teams && p_teams%') || ' ' || (pg_get_functiondef('private.cards(text[],int)'::regprocedure) like '%can_train%') || ' ' || (pg_get_functiondef('private.events_json()'::regprocedure) like '%push_text%') || ' ' || (pg_get_functiondef('private.contacts()'::regprocedure) like '%globaladmin%') || ' ' || (select count(*) = 3 from pg_policies where schemaname = 'storage' and policyname like 'Kalender %') || ' ' || (to_regprocedure('private.abo_feed(text)') is not null) || ' ' || (private.stand() = 34) || ' ' || (pg_get_functiondef('private.list_for(text[],int)'::regprocedure) like '%refs_json%') || ' ' || (pg_get_functiondef('private.abo_feed(text)'::regprocedure) like '%ref_einsaetze%') || ' ' || (pg_get_functiondef('private.refs_json(text[])'::regprocedure) like '%''art''%') || ' ' || (pg_get_functiondef('public.archive_team(text,int)'::regprocedure) like '%ref_einsaetze%') || ' ' || (pg_get_functiondef('public.team_stats(text,date)'::regprocedure) like '%ref_open%') || ' ' || (pg_get_functiondef('public.ref_save(bigint,text,date,text,text,jsonb)'::regprocedure) like '%2 years%') || ' ' || (pg_get_functiondef('public.archive_team(text,int)'::regprocedure) like '%gameday%') || ' ' || (pg_get_functiondef('private.ref_can(text)'::regprocedure) like '%own_team%') || ' ' || (pg_get_functiondef('private.push_claim(text)'::regprocedure) like '%2 hours%') || ' ' || (pg_get_functiondef('public.archive_team(text,int)'::regprocedure) like '%im_archiv%') || ' ' || (pg_get_functiondef('public.team_stats(text,date)'::regprocedure) like '%im_archiv%') || ' ' || has_function_privilege('anon', 'public.kalender(text,text)', 'execute') || ' ' || (select count(*) = 1 from pg_type where typname = '*/*') || ' ' || (pg_get_functiondef('public.join_club(text,text,int,text)'::regprocedure) like '%antraege%') || ' ' || (to_regprocedure('public.add_trainings(date,time,time,text,date)') is null) || ' ' || (not has_table_privilege('authenticated', 'public.profiles', 'select')) || ' ' || (pg_get_functiondef('public.save_me(text,text,int,text,boolean,text)'::regprocedure) like '%my_teams() is null%') || ' ' || (pg_get_functiondef('public.delete_me()'::regprocedure) like '%gesperrt%') || ' ' || (pg_get_functiondef('private.push_claim(text)'::regprocedure) like '%advisory%') || ' ' || (to_regclass('private.spiel_stats') is not null and to_regprocedure('public.my_season()') is not null) || ' ' || (pg_get_functiondef('private.events_json()'::regprocedure) like '%can_plan%') || ' ' || (pg_get_functiondef('public.hand_over(uuid)'::regprocedure) like '%27, 1%') || ' ' || (pg_get_functiondef('private.sees_teams(text[])'::regprocedure) like '%leitung%') || ' ' || (to_regprocedure('public.kurs_medien()') is not null) || ' ' || (select count(*) = 3 from pg_policies where schemaname = 'storage' and policyname like 'Kurs %') || ' ' || (pg_get_functiondef('private.ordner_platz()'::regprocedure) like '%kurs%')\""
[ -n "${1:-}" ] || node test/stats.mjs
[[ -n "${1:-}" && " $1 " != *" kurs "* ]] || node test/kursdaten.mjs
[[ -n "${1:-}" && " $1 " != *" sprachen "* ]] || node test/sprachen.mjs
mkdir "$WWW/blackbucks-app"; ln -s "$PWD/../../blackbucks" "$WWW/blackbucks"; echo "{\"url\":\"http://127.0.0.1:$PORT\",\"key\":\"test\",\"idle\":3600000,\"takt\":[7000,7000]}" > "$W/test.json"; CFG=$W/test.json node build.mjs "$WWW/blackbucks-app"
node test/server.mjs & SRV=$!; sleep 1.5; kill -0 $SRV; T=$PWD/test; cd "$W"
# alle, oder nur einzelne: bash test/start.sh trainings, oder mehrere: bash test/start.sh "grund coach". Mit MIT7=1 folgt auf Schritt 6 immer Schritt 7, ohne laufen die älteren Tests mit der Datenbank davor.
# Mit MIT8=1 folgt auch auf Schritt 7 immer Schritt 8, und alle Anmeldungen gelten als mit dem Code der Authenticator-App bestätigt.
# Mit AB=name beginnt der erste Durchgang erst bei diesem Test. Ein Fehler hält den Lauf nicht an, am Ende steht, was fehlte.
KETTE=(6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons 30-hall-of-fame 31-kursmedien 32-aktionstage 33-planen 34-tempo)
# Nach einem Schritt gleich die weiteren, solange MIT7, MIT8 … gesetzt sind. Jeder Schritt läuft pro Test nur einmal, denn ab Schritt 23 lehnt die Datenbank ältere Texte ab.
weiter(){ local f=$1 i m; for ((i=0;i<${#KETTE[@]}-1;i++)); do [[ $f == "${KETTE[i]}" ]] || continue; m=MIT$((i+7)); [[ -n ${!m:-} ]] || return 0; f=${KETTE[i+1]}; sql "-f $W/$f.sql" >/dev/null; gemacht+="$f "; done; }
mit(){ local i m o=; for ((i=7;i<=34;i++)); do m=MIT$i; [[ -z ${!m:-} ]] || o=$i; done; echo "${o:+mit den Schritten bis $o}"; }
lauf(){ [[ -n ${NUR:-} && " $NUR " != *" $1 "* ]] && return 0; if [[ -n ${AB:-} ]]; then [[ $1 == "$AB" ]] || return 0; AB=; fi; local n=$1 gemacht=" "; shift; neu; curl -s --noproxy '*' "http://127.0.0.1:$PORT/test/aal2?on=${MIT8:+1}" >/dev/null
  for f in "$@"; do [[ $gemacht != *" $f "* ]] || continue; sql "-f $W/$f.sql" >/dev/null; gemacht+="$f "; weiter "$f"; done
  # Fällt der Tag der Tests auf einen Aktionstag, sähe die Startseite anders aus. Dieser eine ist darum aus, test/aktionstage.py stellt sich seine Tage selbst ein.
  [[ $gemacht != *" 32-aktionstage "* ]] || sql "-c 'update private.aktionstage set an = false where (monat, tag) = (extract(month from private.today()), extract(day from private.today()))'"
  echo "== $n $(mit)"; python3 "$T/$n.py" || { echo "FEHLT: $n $(mit)"; FEHLER=1; }; }
NUR=${1:-}
lauf grund 2-coach 3-trainings 4-rollen 5-teams 6-kalender fenster
lauf coach fenster
lauf trainings 2-coach
lauf rollen 2-coach 3-trainings 4-rollen
lauf reiter 2-coach 3-trainings 4-rollen 5-teams 6-kalender
lauf profil 2-coach 3-trainings 4-rollen 5-teams 6-kalender
lauf kalender 2-coach 3-trainings 4-rollen 5-teams
lauf passwort 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
lauf neu 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
lauf archiv 2-coach 3-trainings 4-rollen 5-teams 6-kalender
lauf seiten 2-coach 3-trainings 4-rollen 5-teams 6-kalender
lauf zweifaktor 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
lauf global 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit
lauf ordner 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner
lauf zehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen
lauf elf 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung
lauf zwoelf 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung
lauf pushfunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push
lauf tutorialcoach 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push
lauf fuenfzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt
lauf kalenderdatei 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo
lauf zwanzig 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo
lauf abo 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo
lauf refapp 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo
lauf ref 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref
lauf ref 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung
lauf refauswertung 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf abo 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf ref 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf refauswertung 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf tutorialcoach 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf rechte 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons 30-hall-of-fame 31-kursmedien 32-aktionstage 33-planen 34-tempo
lauf riegel 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons 30-hall-of-fame 31-kursmedien 32-aktionstage 33-planen 34-tempo
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf schutz 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf abo 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf ref 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe
lauf pushfunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
# die App mit der Datenbank davor: ohne Schritt 25 gibt es keine Buttons und keine eigene Seite
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf ref 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf pushfunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf tutorialcoach 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf schutz 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf uebergeben 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf uebergeben 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
# neue Saison, Vorstand, zwei Admins und zwei Globaladmins, Leader. Zuerst die App mit der Datenbank davor.
lauf vorstand 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf neuesaison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf globaladmins 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben
lauf vorstand 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf neuesaison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf globaladmins 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf refauswertung 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf pushfunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf abofunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
# Saison mit Abschnitten, Übersicht pro Jahr und die Wahl des MVP. Zuerst die App mit der Datenbank davor.
lauf saisonjahr 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison
lauf saisonjahr 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf mvpwahl 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf vorstand 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf globaladmins 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf refauswertung 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf pushfunk 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf vierzehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
# Alte Saisons bearbeiten, Schalter pro Team, MVP-Wahl als Auswahlliste (Schritt 29)
lauf altesaison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf altesaison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr
lauf saisonjahr 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf mvpwahl 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf saison 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf vorstand 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf globaladmins 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf tutorials 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf leiste 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf spiele 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf gamedays 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf dreizehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf freigabe 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
lauf aufgeraeumt 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner 10-mitteilungen 11-pruefung 12-gemeinsam 13-auswertung 14-push 15-kontakt 16-kalender 17-abo 18-ref 19-refauswertung 20-gamedays 21-gameday-start 22-abo-direkt 23-freigabe 24-anmeldung-push 25-resultate 26-uebergeben 27-saison 28-saisonjahr 29-alte-saisons
# Wer dabei ist, beitreten ohne Team, Hall of Fame, Sportverantwortliche und Spielervertretung, Ref-App für alle (Schritt 30). Die ersten drei beginnen mit der Datenbank davor und holen den Schritt selbst nach.
bis(){ echo 2-coach 3-trainings 4-rollen 5-teams; local s; for s in "${KETTE[@]}"; do echo "$s"; [[ $s != "$1"-* ]] || break; done; }
lauf dabei $(bis 29); lauf halle $(bis 29); lauf spv $(bis 29); lauf refalle $(bis 34)
for t in altesaison saisonjahr mvpwahl saison vorstand globaladmins tutorials leiste spiele gamedays refauswertung dreizehn freigabe aufgeraeumt vierzehn schutz tutorialcoach; do lauf $t $(bis 34); done
# Startseite für Coaches: «Anwesenheit kontrollieren». Das braucht keinen eigenen Schritt und geht mit jeder Datenbank ab Schritt 13.
for s in 13 19 22 29 34; do lauf kontrolle $(bis $s); done
# Der Grundkurs in «Neu» und «Info»: Vor Schritt 7 gibt es ihn ohne Fortschritt, danach merkt sich die Datenbank, was erledigt ist. Videos und Bilder darin gibt es ab Schritt 31, und ab Schritt 33 steht er statt in «Info» im Reiter «Lernen».
for s in 6 7 23 30 32 34; do lauf kurs $(bis $s); done
# Videos und Bilder hochladen: Beginnt mit der Datenbank davor und holt den Schritt selbst nach.
lauf kursmedien $(bis 30)
# Aktionstage: auch das mit der Datenbank davor.
lauf aktionstage $(bis 31)
# Roter Punkt bei Neuem auf der Startseite: braucht keinen eigenen Schritt und geht mit jeder Datenbank, die Ref-Einsätze kennt.
for s in 18 22 26 30 34; do lauf neues $(bis $s); done
# Planen (Schritt 33): Events mit Ablauf und Abstimmung, «Be a Fan», Trainings zusammenstellen, «Lernen» mit Filmstudy, «Weiteres». Mit der Datenbank davor sieht die App aus wie bisher.
for s in 32 34; do lauf planen $(bis $s); done
lauf trainingsplan $(bis 34); lauf lernen $(bis 34); lauf allein $(bis 34)
# Bild und Video einer Übung zum Wischen: im Ordner, bei «Lernen», im geteilten Training und auf dem Feld
lauf schau $(bis 34)
lauf takt $(bis 34)
lauf stimme $(bis 34)
# «Einfache Sprache» braucht keinen eigenen Schritt
for s in 13 32 34; do lauf einfach $(bis $s); done
# Deutsch, Englisch und Französisch: jede Seite der Mitglieder in allen Sprachen
lauf sprachen $(bis 34)
# Die Leiste mit «Mehr» und die Reihenfolge brauchen auch keinen Schritt
for s in 13 34; do lauf mehr $(bis $s); done
# die älteren Tests nochmals, diesmal von Anfang an mit Schritt 7
if [ -z "$NUR" ]; then
  export MIT7=1
  lauf grund 2-coach 3-trainings 4-rollen 5-teams 6-kalender fenster
  lauf rollen 2-coach 3-trainings 4-rollen
  lauf reiter 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf profil 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf kalender 2-coach 3-trainings 4-rollen 5-teams
  # und mit Schritt 8 und 9: Admins mit bestätigtem Code dürfen alles wie bisher
  export MIT8=1 MIT9=1
  lauf grund 2-coach 3-trainings 4-rollen 5-teams 6-kalender fenster
  lauf rollen 2-coach 3-trainings 4-rollen
  lauf reiter 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf profil 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf kalender 2-coach 3-trainings 4-rollen 5-teams
  lauf passwort 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  lauf neu 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  # diese beiden prüfen zuerst den Stand vor Schritt 7 und holen ihn während des Tests nach, Schritt 8 kommt dann gleich mit
  ( unset MIT7; lauf archiv 2-coach 3-trainings 4-rollen 5-teams 6-kalender; lauf seiten 2-coach 3-trainings 4-rollen 5-teams 6-kalender )
  # und mit Schritt 10: was vorher ging, geht weiter
  export MIT10=1
  lauf grund 2-coach 3-trainings 4-rollen 5-teams 6-kalender fenster
  lauf rollen 2-coach 3-trainings 4-rollen
  lauf reiter 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf profil 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf kalender 2-coach 3-trainings 4-rollen 5-teams
  lauf passwort 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  lauf neu 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  ( unset MIT7; lauf archiv 2-coach 3-trainings 4-rollen 5-teams 6-kalender; lauf seiten 2-coach 3-trainings 4-rollen 5-teams 6-kalender )
  # und mit Schritt 11 und 12: was vorher ging, geht weiter. Im Ordner haben Coach und Admin dann auch die Verwaltung, sonst warten ihre Übungen.
  export MIT11=1 MIT12=1 MIT13=1 MIT14=1 MIT15=1 MIT16=1 MIT17=1 MIT18=1 MIT19=1 MIT20=1 MIT21=1 MIT22=1 MIT23=1 MIT24=1 MIT25=1 MIT26=1 MIT27=1 MIT28=1 MIT29=1 MIT30=1 MIT31=1 MIT32=1 MIT33=1 MIT34=1
  lauf grund 2-coach 3-trainings 4-rollen 5-teams 6-kalender fenster
  lauf rollen 2-coach 3-trainings 4-rollen
  lauf reiter 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf profil 2-coach 3-trainings 4-rollen 5-teams 6-kalender
  lauf kalender 2-coach 3-trainings 4-rollen 5-teams
  lauf passwort 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  lauf neu 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein
  lauf global 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit
  lauf ordner 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner
  lauf zehn 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner
  lauf elf 2-coach 3-trainings 4-rollen 5-teams 6-kalender 7-verein 8-sicherheit 9-ordner
  ( unset MIT7; lauf archiv 2-coach 3-trainings 4-rollen 5-teams 6-kalender; lauf seiten 2-coach 3-trainings 4-rollen 5-teams 6-kalender )
  unset MIT8 MIT9 MIT10 MIT11 MIT12 MIT13 MIT14 MIT15 MIT16 MIT17 MIT18 MIT19 MIT20 MIT21 MIT22 MIT23 MIT24 MIT25 MIT26 MIT27 MIT28 MIT29 MIT30 MIT31 MIT32 MIT33 MIT34; curl -s --noproxy '*' "http://127.0.0.1:$PORT/test/aal2?on=" >/dev/null
fi
[ -z "${BILDER:-}" ] || cp "$W"/*.png "$BILDER"/
exit ${FEHLER:-0}

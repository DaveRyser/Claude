#!/bin/bash
# Prüft die App mit einer eigenen Testdatenbank auf Weltzeit, wie bei Supabase. Die echte Datenbank wird nie berührt.
# Braucht root, Postgres 16, Google Chrome, Python mit playwright und Pillow. Vorher einmal «npm ci».
set -euo pipefail
cd "$(dirname "$0")/.."; BIN=${PGBIN:-/usr/lib/postgresql/16/bin}; export PGPORT=${PGPORT:-5545}
W=$(mktemp -d); export WWW=$W/www STEP=$W/2.sql; mkdir "$WWW" "$W/db"; chmod 755 "$W"; chown postgres "$W/db"
sql(){ su postgres -c "psql -X -q -h 127.0.0.1 -p $PGPORT -v ON_ERROR_STOP=1 $1"; }
trap 'kill ${SRV:-} 2>/dev/null || true; su postgres -c "$BIN/pg_ctl -D $W/db stop -m fast" >/dev/null || true; rm -rf "$W"' EXIT
su postgres -c "$BIN/initdb -D $W/db -A trust -U postgres" >/dev/null
su postgres -c "$BIN/pg_ctl -D $W/db -l $W/db/log -o '-p $PGPORT -c timezone=UTC -c client_min_messages=warning' -w start" >/dev/null
sed "s/:= 'HIER-AENDERN'/:= 'nur-fuer-den-test'/" datenbank/1-grundlage.sql > "$W/1.sql"; cp datenbank/2-coach.sql datenbank/3-trainings.sql datenbank/4-rollen.sql test/auth.sql test/regeln.sql "$W/"
# das nächste Training liegt für die Tests im Fenster nach Anmeldeschluss, egal wann sie laufen
cat > "$W/fenster.sql" <<'SQL'
create or replace function private.closes_at(starts timestamptz) returns timestamptz language sql stable set search_path = '' as $$ select starts - interval '7.5 hours' $$;
update public.trainings set starts_at = now() + interval '3 hours', ends_at = now() + interval '4.5 hours' where id in (1, 2);
SQL
cat "$W/2-coach.sql" "$W/3-trainings.sql" "$W/4-rollen.sql" "$W/fenster.sql" > "$STEP"; echo "update public.profiles set role = 'coach' where name = 'Mara Test';" >> "$STEP"
chmod 644 "$W"/*.sql
sql "-c 'create role anon' -c 'create role authenticated'"; sql "-f $W/auth.sql" >/dev/null
neu(){ sql "-c 'drop schema if exists private cascade' -c 'drop schema public cascade' -c 'create schema public' -c 'grant usage on schema public to anon, authenticated' -c 'delete from auth.users' -f $W/1.sql"; }
# jeder Schritt muss sich zweimal ausführen lassen
neu; for f in 2-coach 2-coach 3-trainings 3-trainings 4-rollen 4-rollen; do sql "-f $W/$f.sql" >/dev/null; done; sql "-At -f $W/regeln.sql" | grep .
# aus Versehen einen älteren Text nochmals ausgeführt: die App muss weiterlaufen, der neueste Text stellt alles wieder her
for f in 1 2-coach 3-trainings; do sql "-f $W/$f.sql" >/dev/null; sql "-At -c \"select 'nach $f nochmals: ' || json_typeof(public.overview())\""; done; sql "-f $W/4-rollen.sql" >/dev/null; sql "-At -c \"select 'danach 4: ' || (public.overview()->>'total' is not null)\""
mkdir "$WWW/blackbucks-app"; ln -s "$PWD/../../blackbucks" "$WWW/blackbucks"; echo '{"url":"http://127.0.0.1:8124","key":"test"}' > "$W/test.json"; CFG=$W/test.json node build.mjs "$WWW/blackbucks-app"
node test/server.mjs & SRV=$!; sleep 1.5; kill -0 $SRV; T=$PWD/test; cd "$W"
# alle, oder nur einer: bash test/start.sh trainings
[[ ${1:-e2e} != e2e ]] || { neu; sql "-f $W/2-coach.sql -f $W/3-trainings.sql -f $W/4-rollen.sql -f $W/fenster.sql" >/dev/null; python3 "$T/e2e.py"; }
[[ ${1:-coach} != coach ]] || { neu; sql "-f $W/fenster.sql"; python3 "$T/coach.py"; }
[[ ${1:-trainings} != trainings ]] || { neu; sql "-f $W/2-coach.sql"; STEP=$W/3-trainings.sql python3 "$T/trainings.py"; }
[[ ${1:-rollen} != rollen ]] || { neu; sql "-f $W/2-coach.sql -f $W/3-trainings.sql" >/dev/null; STEP=$W/4-rollen.sql python3 "$T/rollen.py"; }
[ -z "${BILDER:-}" ] || cp "$W"/*.png "$BILDER"/

# Riegel gegen alte Texte (ab Schritt 23): Wer aus Versehen einen älteren Schritt nochmals ausführt, ändert nichts. Der SQL Editor führt einen Text als Ganzes aus, darum hier auch.
from gemeinsam import *
import glob,re
ABDRUCK="""select md5(string_agg(x, '|' order by x)) from (
  select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') as x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'policy ' || tablename || policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') from pg_policies
  union all select 'tabelle ' || c.oid::regclass || coalesce(c.relacl::text, '') || c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private')
  union all select 'spalte ' || table_name || column_name || data_type || is_nullable || coalesce(column_default, '') from information_schema.columns where table_schema in ('public', 'private')
  union all select 'regel ' || conrelid::regclass || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace, 'private'::regnamespace)
  union all select 'trigger ' || tgrelid::regclass || tgname || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal) y"""
def versuch(text): # als Ganzes, wie im SQL Editor: ganz oder gar nicht. Gibt die Fehlermeldung zurück, oder None.
    r=subprocess.run(['su','postgres','-c',f'psql -X -q -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -1 -f -'],input=text,capture_output=True,text=True); return None if r.returncode==0 else (re.findall(r'ERROR:\s+(.*)',r.stderr) or [r.stderr])[0]
W_=os.environ['W']; alle=sorted((os.path.basename(f)[:-4] for f in glob.glob(W_+'/*.sql') if re.match(r'\d+(-|\.)',os.path.basename(f))),key=lambda x:int(re.match(r'\d+',x).group())); neu=alle[-1]
sql("insert into auth.users (id,email) values ('50000000-0000-4000-8000-000000000001','a@x.ch') on conflict do nothing; insert into public.profiles (id,name,number,team,teams) values ('50000000-0000-4000-8000-000000000001','Dave Test',29,'black','{black}') on conflict do nothing")
vorher=sql(ABDRUCK); ok('alle Schritte sind da',len(alle)==int(neu.split('-')[0]),alle)
for f in alle[:-1]:
    e=versuch(open(f'{W_}/{f}.sql').read()); ok(f'Schritt {f}: abgelehnt, nichts geändert',e is not None and e.startswith('cannot change' if int(re.match(r'\d+',f).group())<23 else 'Deine Datenbank ist schon weiter als dieser Text') and sql(ABDRUCK)==vorher,e)
ok(f'der neueste, {neu}, läuft beliebig oft und ändert dabei nichts',versuch(open(f'{W_}/{neu}.sql').read()) is None and sql(ABDRUCK)==vorher and versuch(open(f'{W_}/{neu}.sql').read()) is None and sql(ABDRUCK)==vorher)
# Kommt einmal ein noch neuerer Schritt, sagt dieser hier verständlich, dass er zu alt ist
n=int(neu.split('-')[0]); sql(f'create or replace function private.stand() returns int language sql immutable set search_path = \'\' as $$ select {n+1} $$'); weiter=sql(ABDRUCK)
e=versuch(open(f'{W_}/{neu}.sql').read()); ok('nach einem neueren Schritt: verständlich abgelehnt',e is not None and 'schon weiter als dieser Text' in e and sql(ABDRUCK)==weiter,e)
sql(f'create or replace function private.stand() returns int language sql immutable set search_path = \'\' as $$ select {n} $$'); ok('wieder wie vorher',sql(ABDRUCK)==vorher)
sql('drop function private.stand()'); e=versuch(open(f'{W_}/{neu}.sql').read()); ok('ohne den Schritt davor: sagt, welcher fehlt',e is not None and f'Zuerst den Text von Schritt {n-1}' in e,e)

# Wer darf was? Jede Funktion der Datenbank, mit gültigen Werten, in jeder Rolle (ab Schritt 27 auch im Vorstand, ab Schritt 30 auch als Sportverantwortliche), auch gesperrt, ohne Code und wartend (ab Schritt 23).
# Geprüft wird nicht nur die Antwort, sondern ob sich in der Datenbank etwas geändert hat, bei anderen und bei einem selbst. Jeder Aufruf wird danach zurückgenommen.
import json,sys
from gemeinsam import sql,ok,D,T0,dt
ROLLEN=['konto','wartet','mitglied','white','coach','ordner','vorstand','admin1','admin_alt','admin','sport1','sport','global1','global','g_mitglied','g_coach','g_ordner','g_vorstand','g_admin','g_sport','g_global']
WER={r:i+1 for i,r in enumerate(['konto','wartet','mitglied','white','coach','ordner','admin','global','g_mitglied','g_coach','g_ordner','g_admin','g_global','zugast','vorstand','g_vorstand','sport','g_sport'])}
U=lambda r:"20000000-0000-4000-8000-0000000000%02d"%WER[{'admin1':'admin','admin_alt':'admin','sport1':'sport','global1':'global'}.get(r,r)]
q=lambda r:f"'{U(r)}'::uuid"
AKTIV=['mitglied','white','coach','ordner','vorstand','admin1','admin_alt','admin','sport1','sport','global1','global']; ZU=['g_mitglied','g_coach','g_ordner','g_vorstand','g_admin','g_sport','g_global']
CO=['coach','admin','sport','global']; AD=['admin','sport','global']; VO=['vorstand','admin','sport','global']; CV=['coach','vorstand','admin','sport','global']; GL=['global']; SA=['sport','global']; CH=['ordner']; OE=['coach','ordner','admin','sport','global']; B=[r for r in AKTIV if r!='white']
JAHR=(lambda d:d.year+(d.month>=6))(T0+dt.timedelta(20)); TAG=f"'{D(20)}'::date"; JPG="'/9j/AAAA'"; EP="'https://fcm.googleapis.com/fcm/send/%s'"

SP='50000000-0000-4000-8000-%012d' # Spiele: 1 von Black, 2 von White
KV='60000000-0000-4000-8000-%012d.mp4' # Videos im Grundkurs: 1 steht in einer Karte, 2 nicht mehr, 5 bei «Wie verwende ich Hudl?»
OV='70000000-0000-4000-8000-%012d.mp4' # Videos im Ordner: 1 im Reiter «Lernen», 2 in einem geteilten Training
DK='80000000-0000-4000-8000-%012d.pdf' # Dokumente: 1 steht in der Liste, 2 nicht mehr
FO='30000000-0000-4000-8000-%012d'
WELT=f"""
create role pruefer; create schema pruef;
insert into auth.users (id,email) values {','.join(f"({q(r)},'{r}@x.ch')" for r in WER)};
insert into public.profiles (id,name,first_name,number,team,teams,role,roles,blocked_at) values
 ({q('mitglied')},'Mia Weiss','Mia',1,'black','{{black}}','mitglied','{{spielervertretung}}',null),({q('white')},'Ole Probe','Ole',2,'white','{{white}}','mitglied','{{}}',null),
 ({q('coach')},'Ben Coach','Ben',3,'black','{{black}}','coach','{{coach}}',null),({q('ordner')},'Ordnerin','Ordnerin',4,'black','{{black}}','mitglied','{{ordner_verwaltung}}',null),
 ({q('admin')},'Lea Muster','Lea',5,'black','{{black}}','admin','{{admin}}',null),({q('global')},'Nico Beispiel','Nico',6,'black','{{black}}','globaladmin','{{admin}}',null),
 ({q('g_mitglied')},'Zu Mitglied','Zu',7,'black','{{black}}','mitglied','{{}}',now()),({q('g_coach')},'Zu Coach','Zu',8,'black','{{black}}','coach','{{coach}}',now()),
 ({q('g_ordner')},'Zu Ordner','Zu',9,'black','{{black}}','mitglied','{{ordner_verwaltung}}',now()),({q('g_admin')},'Zu Admin','Zu',10,'black','{{black}}','admin','{{admin}}',now()),
 ({q('g_global')},'Zu Global','Zu',11,'black','{{black}}','globaladmin','{{admin}}',now()),({q('vorstand')},'Vera Vorstand','Vera',13,'black','{{black}}','mitglied','{{vorstand}}',null),({q('g_vorstand')},'Zu Vorstand','Zu',14,'black','{{black}}','mitglied','{{vorstand}}',now()),
 ({q('sport')},'Sina Sport','Sina',15,'black','{{black}}','admin','{{sport}}',null),({q('g_sport')},'Zu Sport','Zu',16,'black','{{black}}','admin','{{sport}}',now());
delete from private.saisons; insert into private.saisons (id,name,ab,created_at) overriding system value values (901,'2020','2020-01-01','2020-01-01'),(902,'Zwei',now()-interval '30 days',now()-interval '30 days'),(903,'2090','2090-01-01',now()),(904,'2018','2017-12-01',now());
update private.saisons set mvp_zu='2020-07-01' where id=904; -- die Wahl von damals ist längst ausgezählt
insert into private.saison_teams (saison_id,team,weg) values (901,'white',true);
insert into private.antraege (user_id,name,number,team) values ({q('wartet')},'Nora Neu',12,'black');
insert into private.phones (user_id,phone,shown) select id,'+4179555'||lpad(number::text,4,'0'),true from public.profiles;
insert into private.push_subs (user_id,endpoint,p256dh,auth) select id,'https://fcm.googleapis.com/fcm/send/'||id,'B'||repeat('A',86),repeat('A',22) from public.profiles;
insert into auth.mfa_factors (id,user_id,friendly_name,status,secret) select gen_random_uuid(),id,'x','verified','x' from public.profiles where role in ('admin','globaladmin');
delete from public.trainings;
insert into public.trainings (id,team,teams,starts_at,ends_at,place) overriding system value values (101,'black','{{black}}',now()+interval '3 days',now()+interval '3 days 2 hours','Ort'),(102,'white','{{white}}',now()+interval '4 days',now()+interval '4 days 2 hours','Ort'),
 (103,'black','{{black}}',now()-interval '3 days',now()-interval '3 days' + interval '2 hours','Ort'),(104,'white','{{white}}',now()-interval '4 days',now()-interval '4 days' + interval '2 hours','Ort');
insert into public.events (id,kind,teams,title,place,starts_at,signup_until,about,link) overriding system value values (201,'event','{{white}}','Nur White','Ort',now()+interval '9 days',private.today()+5,'',null),
 (202,'event',null,'Verein','Ort',now()+interval '9 days',private.today()+5,'',null),(203,'gameday','{{black}}','Spiel','Ort',now()-interval '9 days',private.today()-10,'',null),
 (204,'ref',null,'Refkurs','Ort',now()+interval '9 days',null,'','https://a.ch'),(205,'event','{{black}}','Nur Black','Ort',now()+interval '9 days',private.today()+5,'',null),(206,'gameday','{{white}}','Spiel','Ort',now()-interval '9 days',private.today()-10,'',null),(207,'hv',null,'HV','Ort',now()+interval '9 days',null,'',null),(208,'event',null,'Nur Absagen','Ort',now()+interval '9 days',private.today()+5,'',null);
insert into public.votes (training_id,user_id,coming) values (101,{q('ordner')},false); insert into public.event_votes (event_id,user_id,coming) values (201,{q('white')},true),(202,{q('white')},true),(205,{q('ordner')},true),(208,{q('ordner')},false);
insert into private.spiele (id,event_id,team,gegner,wir,sie) values ('{SP%1}',203,'black','Lions',20,12),('{SP%2}',206,'white','Hawks',6,13);
insert into private.spiel_stats (spiel_id,user_id,td) values ('{SP%1}',{q('mitglied')},2),('{SP%2}',{q('white')},1);
insert into private.ref_einsaetze (id,team,day,title,place,edited_by) overriding system value values (301,'black',private.today()+9,'','',{q('coach')}),(302,'black',private.today()-9,'','',{q('coach')}),(303,'white',private.today()+9,'','',null);
insert into private.ref_spiele (id,einsatz_id,at,name,art) overriding system value values (311,301,'10:00','','normal'),(312,302,'10:00','','normal'),(313,303,'10:00','','normal');
insert into private.ref_slots (spiel_id,pos,user_id) values (311,1,{q('mitglied')}),(311,2,{q('g_mitglied')}),(312,1,{q('mitglied')});
insert into private.themen (id,parent,name,info,pos) overriding system value values (401,null,'Thema','',1);
insert into private.eintraege (id,thema,titel,pos,created_by,approved_at) overriding system value values (501,401,'Frei',1,null,now()),(502,401,'Wartet',2,{q('coach')},null);
insert into private.notices (id,title,text) overriding system value values (601,'Titel','Text');
insert into private.roles (key,name,contact) values ('xabcdefg','Rolle',true);
insert into private.photos (id,owner,data) values ('30000000-0000-4000-8000-000000000001',{q('mitglied')},{JPG}); update public.profiles set photo='30000000-0000-4000-8000-000000000001' where id={q('mitglied')};
insert into private.photos (id,ordner,data) values ('30000000-0000-4000-8000-000000000002',true,{JPG}); update private.eintraege set bild='30000000-0000-4000-8000-000000000002' where id=501;
insert into private.photos (id,data) values ('30000000-0000-4000-8000-000000000003',{JPG}); insert into private.hall (id,art,name,jahr,photo) overriding system value values (701,'fame','Max Alt',2001,'30000000-0000-4000-8000-000000000003'); insert into private.hall (id,art,user_id) overriding system value values (702,'ehren',{q('white')});
insert into public.pages (key,data) values ('info','{{}}') on conflict do nothing; update private.club set ordner_code='123456';
insert into storage.objects (bucket_id,name,metadata) values ('ordner','{'0'*8}-0000-4000-8000-000000000001.mp4','{{"size":1000}}'),('kalender',{q('mitglied')}::text||'/abcdefgh1.ics','{{"size":10}}');
select setval(pg_get_serial_sequence(t,'id'),9000) from unnest(array['public.trainings','public.events','private.ref_einsaetze','private.ref_spiele','private.themen','private.eintraege','private.notices','private.push_queue','private.push_subs','private.saisons','private.hall']) t;
insert into private.photos (id,kurs,data) values ('30000000-0000-4000-8000-000000000004',true,{JPG}),('30000000-0000-4000-8000-000000000005',true,{JPG});
insert into private.kurs_medien (id,punkt,video,dauer,bild,b,h) overriding system value values (801,'technik-flagge','{KV%1}',9,'30000000-0000-4000-8000-000000000004',16,9),(802,'material-weg',null,null,'30000000-0000-4000-8000-000000000005',4,3); select setval(pg_get_serial_sequence('private.kurs_medien','id'),9000);
delete from private.aktionstage where (monat,tag)=(extract(month from private.today()),extract(day from private.today())) or (monat,tag) in ((6,1),(7,1),(7,2)); update private.aktionstage set an=true;
insert into private.aktionstage (id,monat,tag,name,farbe) overriding system value values (901,7,1,'Probetag','#112233'); insert into private.aktionstage (id,monat,tag,name,farbe) overriding system value select 902,extract(month from private.today()),extract(day from private.today()),'Heute','#445566' where not exists (select 1 from private.aktionstage where (monat,tag)=(extract(month from private.today()),extract(day from private.today()))); select setval(pg_get_serial_sequence('private.aktionstage','id'),9000);
insert into storage.objects (bucket_id,name,metadata) values ('kurs','{KV%1}','{{"size":1000}}'),('kurs','{KV%2}','{{"size":1000}}'),('kurs','{KV%5}','{{"size":1000}}'),('ordner','{OV%1}','{{"size":1000}}'),('ordner','{OV%2}','{{"size":1000}}'),('dokumente','{DK%1}','{{"size":1000}}'),('dokumente','{DK%2}','{{"size":1000}}');
-- Schritt 33: Abstimmungen (205 ohne Namen, 201 und 202 mit), ein Gameday von White, je eine Filmstudy, drei Pläne (901 geteilt mit einem Mitglied), Hudl und Dokumente
insert into public.events (id,kind,teams,title,place,starts_at,signup_until,about,pic) overriding system value values (209,'gameday','{{white}}','Gameday 9','Ort',now()+interval '12 days',private.today()+5,'',null),(210,'event','{{black}}','Filmstudy','Ort',now()+interval '5 days',private.today()+4,'','film'),(211,'event','{{white}}','Filmstudy','Ort',now()+interval '6 days',private.today()+4,'','film');
insert into private.event_plan (event_id,plan,frage,antworten,namen) values (201,'[]','Bus?','{{Ja,Nein}}',true),(202,'[]','Bus?','{{Ja,Nein}}',true),(205,'[{{"z":"08:00","t":"Treffpunkt"}}]','Bus?','{{Ja,Nein}}',false);
insert into private.event_wahl (event_id,user_id,antwort) values (201,{q('white')},2),(202,{q('white')},2),(205,{q('ordner')},2);
insert into private.photos (id,ordner,data) values ('{FO%6}',true,{JPG}),('{FO%7}',true,{JPG});
insert into private.eintraege (id,thema,titel,pos,approved_at,bild,video,lernen) overriding system value values (503,401,'Für alle',3,now(),'{FO%6}','{OV%1}','{{alle}}'),(504,401,'Im Plan',4,now(),'{FO%7}','{OV%2}','{{}}');
insert into private.plaene (id,titel,vorlage,training_id,teams,start,ende,teile) overriding system value select 901,'Geteilt',false,id,teams,starts_at,ends_at,'[{{"u":504,"t":"Im Plan","m":10,"n":""}}]' from public.trainings where id=101;
insert into private.plaene (id,titel,vorlage,teile) overriding system value values (902,'Vorlage',true,'[]'); insert into private.plaene (id,titel,vorlage,training_id,teams,start,ende) overriding system value select 903,'Vorbei',false,id,teams,starts_at,ends_at from public.trainings where id=103;
insert into private.plan_leute (plan_id,user_id) values (901,{q('mitglied')}),(901,{q('g_mitglied')});
insert into private.hudl (team,link) values ('black','https://www.hudl.com/1'); insert into private.hudl_videos (id,art,titel,video,dauer,b,h) overriding system value values (851,'laptop','Erstes Mal','{KV%5}',9,16,9);
delete from private.dokumente; insert into private.dokumente (id,gruppe,titel,art,datei,text,pos) overriding system value values (861,'dok','Statuten','pdf','{DK%1}','',1),(862,'dok','Text','text',null,'Hallo',2),(863,'info','Noch leer','text',null,'',3);
select setval(pg_get_serial_sequence(t,'id'),9000) from unnest(array['public.events','private.eintraege','private.plaene','private.hudl_videos','private.dokumente']) t;
-- Fingerabdruck aller Tabellen: alles, und alles ohne die eigenen Zeilen
create function pruef.fp(p_ich uuid) returns text[] language plpgsql as $$
declare t record; r text[] := array['','']; a text; f text; begin
  for t in select n.nspname s, c.relname r from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and (n.nspname in ('public','private') or n.nspname||'.'||c.relname in ('auth.users','auth.mfa_factors','auth.sessions','storage.objects','storage.buckets')) order by 1, 2 loop
    execute format('select md5(coalesce(string_agg(j::text, ''|'' order by j::text), '''')), md5(coalesce(string_agg(j::text, ''|'' order by j::text) filter (where coalesce(j->>''user_id'', j->>''owner'', case when %L in (''public.profiles'',''auth.users'') then j->>''id'' end, '''') <> $1::text), '''')) from (select to_jsonb(x) j from %I.%I x) y', t.s||'.'||t.r, t.s, t.r) into a, f using coalesce(p_ich::text, '-');
    r[1] := r[1] || a; r[2] := r[2] || f;
  end loop; return array[md5(r[1]), md5(r[2])]; end $$;
create function pruef.als(p_ich uuid, p_aal text, p_alt int, q text) returns text language plpgsql as $$
declare r text; a text[]; b text[]; begin
  a := pruef.fp(p_ich);
  begin
    perform set_config('request.jwt.claim.sub', coalesce(p_ich::text, ''), true);
    perform set_config('request.jwt.claims', case when p_ich is null then '' else json_build_object('sub', p_ich, 'role', 'authenticated', 'aal', p_aal, 'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - p_alt)))::text end, true);
    execute 'set local role ' || case when p_ich is null then 'anon' else 'authenticated' end;
    execute q into r; execute 'reset role'; b := pruef.fp(p_ich);
    raise exception using errcode = 'P0R01', message = json_build_object('r', left(r, 300), 'alles', a[1] <> b[1], 'fremd', a[2] <> b[2])::text;
  exception when sqlstate 'P0R01' then execute 'reset role'; return sqlerrm;
    when others then execute 'reset role'; return json_build_object('fehler', sqlerrm, 'code', sqlstate)::text; end; end $$;
"""
sql(WELT)

ev=lambda ts,i='null',k='event':f"{i},'{k}',{ts},'Titel','Ort',{TAG},'10:00'::time,null,({TAG}-1),'',null"
spiel=lambda r:"'[{\"at\":\"11:00\",\"name\":\"\",\"slots\":[\"%s\",null,null,null]}]'::jsonb"%U(r)
# Funktion mit gültigen Werten: (Aufruf, wer damit etwas ändern darf, das nicht nur ihm gehört, wer am eigenen Eintrag etwas ändert, wer Daten bekommt)
F=[('abo_link(true)',[],AKTIV,AKTIV),(f'add_ordner_photo({JPG})',OE,OE,0),(f"add_page_photo('info',{JPG})",VO,VO,0),("add_team('Neues Team')",AD,AD,0),
 (f"add_trainings_for('black',{TAG},'19:00','20:00','Ort')",CO,CO,0),(f"add_trainings_for('white',{TAG},'19:00','20:00','Ort')",CO,CO,0),(f"add_trainings_teams('{{black}}',{TAG},'19:00','20:00','Ort')",CO,CO,0),('admins_2fa()',[],[],GL),
 ('approve_eintrag(502)',CH,CH,0),('archive(5)',[],[],AD),("archive_people('t',103)",[],[],CO),("archive_people('t',104)",[],[],AD),("archive_people('e',203)",[],[],CO),("archive_people('e',206)",[],[],AD),("archive_people('r',302)",[],[],CO),
 ("archive_team('black',5)",[],[],CO),("archive_team('white',5)",[],[],AD),('be_new(true)',[],AKTIV,0),('block_list()',[],[],GL),(f"block_person({q('white')},true)",GL,GL,0),(f"block_person({q('g_mitglied')},false)",GL,GL,0),
 ('cancel_event(205,true)',CV,CV,0),('cancel_event(201,true)',VO,VO,0),('cancel_event(202,true)',VO,VO,0),('cancel_event(203,true)',CO,CO,0),('cancel_event(206,true)',AD,AD,0),('club_numbers()',[],[],VO),(f"change_training(101,{TAG},'19:00','20:00','Ort')",CO,CO,0),(f"change_training_for(101,'{{black}}',{TAG},'19:00','20:00','Ort')",CO,CO,0),
 ('courses()',[],[],AKTIV),("decide(101,'abgesagt')",CO,CO,0),('delete_me()',None,AKTIV+['konto','wartet'],0),(f"delete_person({q('g_mitglied')})",GL,GL,0),(f"delete_person({q('mitglied')})",[],[],0),
 (f"delete_push({EP%U('mitglied')})",[],['mitglied'],0),('dismiss_notice(601)',[],AKTIV,0),('event_people(202)',[],[],AKTIV),('event_people(201)',[],[],['white','vorstand','admin','sport','global']),('event_people(205)',[],[],B),('event_people(208)',[],[],CV),("overview()->'trainings'->0->'people'",[],[],CO),("overview()->'reps'",[],[],['mitglied']+AD),
 (f"hand_over({q('admin')})",GL,GL,0),(f"hand_over({q('mitglied')})",[],[],0),(f"hand_over({q('g_admin')})",[],[],0),(f"hand_over({q('global')})",[],[],0),(f"make_global({q('admin')})",GL,GL,0),(f"make_global({q('mitglied')})",[],[],0),(f"make_global({q('g_admin')})",[],[],0),(f"drop_global({q('g_global')})",GL,GL,0),(f"drop_global({q('global')})",[],[],0),(f"drop_global({q('admin')})",[],[],0),(f"hand_over({q('sport')})",GL,GL,0),(f"make_global({q('sport')})",GL,GL,0),
 # Hall of Fame: sehen alle, eintragen nur ein Globaladmin
 ('hall_list()',[],[],AKTIV),("save_hall(null,'fame',null,'Vera Vorbild',2019,'','')",GL,GL,0),(f"save_hall(null,'fame',{q('mitglied')},null,null,'',{JPG})",GL,GL,0),("save_hall(701,'ehren',null,'Max Alt',null,'','')",GL,GL,0),('remove_hall(702)',GL,GL,0),("photos(array['30000000-0000-4000-8000-000000000003']::uuid[])",[],[],AKTIV),
 # Videos und Bilder im Grundkurs (ab Schritt 31): sehen alle, ändern dürfen die gleichen wie im Ordner
 ('kurs_medien()',[],[],AKTIV),(f"save_kurs_medium('technik-flagge','{KV%3}',12,{JPG},16,9)",OE,OE,0),(f"save_kurs_medium('technik-fangen','{KV%3}',null,null,16,9)",OE,OE,0),(f"save_kurs_medium('material-weg',null,null,{JPG},16,9)",OE,OE,0),('remove_kurs_medium(801)',OE,OE,0),('remove_kurs_medium(802)',OE,OE,0),("photos(array['30000000-0000-4000-8000-000000000004']::uuid[])",[],[],AKTIV),
 # Aktionstage (ab Schritt 32): Die Liste sehen und ändern nur Admins. Der heutige Tag kommt bei allen mit der Übersicht.
 ('aktionstage()',[],[],AD),('set_aktionstage(false)',AD,AD,0),("save_aktionstag(null,6,1,'Neuer Tag','#112233','A','B','C',null,true)",AD,AD,0),("save_aktionstag(901,7,2,'Anderer Name','regenbogen','','','','https://a.ch',false)",AD,AD,0),('remove_aktionstag(901)',AD,AD,0),("overview()->'me'->'aktion'->'heute'",[],[],AKTIV),
 # Planen (ab Schritt 33): Ablauf und Abstimmung bei Events, «Be a Fan», Trainings zusammenstellen, Filmstudy und Hudl, Dokumente
 *[(f"save_ablauf({i},'[{{\"z\":\"09:00\",\"t\":\"Neu\"}}]'::jsonb,'Bus?',array['Ja','Nein'],null,false)",w,w,0) for i,w in ((205,CV),(201,VO),(202,VO))],
 ('vote_frage(205,1)',[],B,0),('vote_frage(201,1)',[],['white'],0),('vote_frage(202,1)',[],AKTIV,0),('frage_leute(205)',[],[],CV),('frage_leute(201)',[],[],['white','vorstand','admin','sport','global']),('frage_leute(202)',[],[],AKTIV),
 ('fan_seite()',[],[],AKTIV),('fan(209,true)',[],AKTIV,0),('fan(205,true)',[],[],0),
 ('plaene(false)',[],[],AKTIV),("plaene(true)->'plaene'",[],[],CO+['mitglied']),("plaene(false)->'frei'",[],[],CO),('plan(901)',[],[],CO+['mitglied']),("plan(901)->'leute'",[],[],CO),('plan(902)',[],[],CO),('plan(903)',[],[],CO),('plan_namen()',[],[],CO),
 ("save_plan(null,'Neu',null,'[]'::jsonb,null)",CO,CO,0),("save_plan(null,'Neu',102,'[]'::jsonb,null)",CO,CO,0),(f"save_plan(901,'Anders',101,'[]'::jsonb,array[{q('white')}])",CO,CO,0),('remove_plan(901)',CO,CO,0),('rate_plan(903,4)',CO,CO,0),('rate_plan(901,4)',[],[],0),
 ('lernen()',[],[],AKTIV),("lernen()->'uebungen'",[],[],AKTIV),("lernen()->'filme'->0->>'n'",[],[],CO),("save_film(210,'https://www.hudl.com/2','{}'::jsonb)",CO,CO,0),("save_film(211,'https://www.hudl.com/2','{}'::jsonb)",AD,AD,0),
 ('film_gesehen(210,true)',[],B,0),('film_gesehen(211,true)',[],['white'],0),("save_hudl('black','https://www.hudl.com/3')",CO,CO,0),("save_hudl('white','https://www.hudl.com/3')",AD,AD,0),("set_lernen(501,'{qb}')",OE,OE,0),
 (f"save_hudl_video(null,'handy','Neu','{KV%6}',9,{JPG},16,9)",OE,OE,0),("save_hudl_video(851,null,'Anders',null,null,null,null,null)",OE,OE,0),('remove_hudl_video(851)',OE,OE,0),("save_page('hudl-laptop','{\"text\":\"x\"}')",VO,VO,0),(f"add_page_photo('hudl-handy',{JPG})",VO,VO,0),
 ('weiteres()',[],[],AKTIV),("weiteres()->'liste'->2",[],[],VO),("save_dokument(null,'dok','Neu','','text',null,null,'Text')",VO,VO,0),("save_dokument(862,'info','Anders','','link',null,'https://a.ch','')",VO,VO,0),('remove_dokument(861)',VO,VO,0),('move_dokument(862)',VO,VO,0),
 (f"photos(array['{FO%6}']::uuid[])",[],[],AKTIV),(f"photos(array['{FO%7}']::uuid[])",[],[],OE+['mitglied']),
 # Saison und MVP: Die laufende und die nächste tragen Admins ein, was vorbei ist, nur ein Globaladmin (ab Schritt 29) oder Sportverantwortliche (ab Schritt 30). Ansehen alle. Wählen darf, wer im Team ist, auch ein Admin ohne Code, aber niemand sich selbst. Während der Wahl trägt niemand einen MVP von Hand ein.
 ("save_season(901,'2020','2020-01-02',null,null,null,null,null)",SA,SA,0),("save_season(null,'2019','2018-12-01',null,null,null,null,null)",SA,SA,0),('remove_season(904)',SA,SA,0),("save_season_team(901,'black','Team Nacht','grau',5,2,0)",SA,SA,0),("save_season_team(901,null,'Team Früher','grau',null,null,null)",SA,SA,0),("save_season_team(902,'black','Team Nacht','grau',5,2,0)",[],[],0),
 ("drop_season_team(901,'black',true)",SA,SA,0),("drop_season_team(901,'white',false)",SA,SA,0),("show_season_team(901,'black','stats',false)",SA,SA,0),("show_season_team(902,'black','beste',false)",SA,SA,0),("show_season_team(903,'black','beste',false)",[],[],0),
 (f"save_season(null,'{JAHR}',{TAG},{TAG}+10,null,null,null,null)",AD,AD,0),(f"save_season(902,'Zwei','{D(-25)}',null,null,null,null,null)",AD,AD,0),('remove_season(903)',AD,AD,0),('remove_season(902)',[],[],0),('seasons()',[],[],AKTIV),('season(901)',[],[],AKTIV),('season(902)',[],[],AKTIV),('season(903)',[],[],0),
 (f"save_awards(901,'black','[{{\"platz\":1,\"id\":\"{U('mitglied')}\"}}]')",SA,SA,0),(f"save_awards(901,'black','[{{\"platz\":0,\"id\":\"{U('mitglied')}\"}}]')",[],[],0),(f"save_awards(902,'black','[{{\"platz\":1,\"id\":\"{U('mitglied')}\"}}]')",[],[],0),
 ('mvp_ballot()',[],[],AKTIV),(f"vote_mvp('black',{q('mitglied')})",[r for r in B if r!='mitglied'],[r for r in B if r!='mitglied'],0),(f"vote_mvp('white',{q('white')})",[],[],0),(f"vote_mvp('black',{q('white')})",[],[],0),
 (f"join_accept({q('wartet')})",AD,AD,0),(f"join_reject({q('wartet')})",AD,AD,0),(f"join_reject({q('mitglied')})",[],[],0),('join_requests()',[],[],AD),("join_club('nur-fuer-den-test','Neu Person',9,'black')",['konto'],['konto'],0),("join_club('falsch','Neu Person',9,'black')",[],['konto'],0),("join_club('nur-fuer-den-test','Neu Person',9,null)",['konto'],['konto'],0),("join_club('nur-fuer-den-test','Neu Person',9,'nix')",[],[],0),
 ('new_ordner_code()',OE,OE,OE),('notices_admin()',[],[],VO),("open_ordner('123456')",[],[r for r in AKTIV if r not in OE],0),('ordner()',[],[],OE),('ordner_offen()',[],[],['coach','ordner']),('ordner_thema(401)',[],[],OE),
 ("overview()->'trainings'",[],[],AKTIV),("overview_more(9)->'contacts'",[],[],AKTIV),("overview_team('white',9)->'trainings'",[],[],AKTIV),("overview()->'coaches'",[],[],B),("overview()->'notices'",[],[],AKTIV),('people()',[],[],AD),
 ("photos(array['30000000-0000-4000-8000-000000000001']::uuid[])",[],[],AKTIV),("photos(array['30000000-0000-4000-8000-000000000002']::uuid[])",[],[],OE),('push_test()',[],AKTIV,0),
 ('ref_answer(311,1,true)',[],['mitglied'],0),('ref_answer(311,2,true)',[],[],0),("ref_leute('black')",[],[],CO),("ref_leute('white')",[],[],AD),('ref_remove(301)',CO,CO,0),('ref_remove(303)',AD,AD,0),
 (f"ref_save(null,'black',{TAG},'','',{spiel('mitglied')})",CO,CO,0),(f"ref_save(null,'white',{TAG},'','',{spiel('white')})",AD,AD,0),(f"ref_save(301,'black',{TAG},'','',{spiel('mitglied')})",CO,CO,0),
 ('remove_eintrag(501)',CH,CH,0),('remove_eintrag(502)',['coach','ordner'],['coach','ordner'],0),('remove_event(205)',CV,CV,0),('remove_event(201)',VO,VO,0),('remove_event(202)',VO,VO,0),('remove_event(203)',CO,CO,0),('remove_event(204)',VO,VO,0),('remove_event(206)',AD,AD,0),('remove_notice(601)',VO,VO,0),
 ("remove_past('t',103)",CO,CO,0),("remove_past('t',104)",AD,AD,0),("remove_past('e',203)",CO,CO,0),("remove_past('e',206)",AD,AD,0),("remove_past('r',302)",CO,CO,0),('remove_phone()',[],AKTIV+ZU,0),("remove_role('xabcdefg')",GL,GL,0),("remove_team('white')",AD,AD,0),('remove_thema(401)',CH,CH,0),
 ('remove_training(101,false)',CO,CO,0),('remove_training(102,false)',CO,CO,0),(f"reset_2fa({q('admin')})",GL,GL,0),(f"save_archive('t',103,array[{q('mitglied')}])",CO,CO,0),(f"save_archive('t',104,array[{q('white')}])",AD,AD,0),(f"save_archive('e',203,array[{q('mitglied')}])",CO,CO,0),
 (f"save_archive('r',302,array[{q('mitglied')}])",CO,CO,0),(f"save_course(null,'Titel','Ort',{TAG},'10:00','https://a.ch')",VO,VO,0),("save_eintrag(null,401,'Titel','','','{}','{}',null,null,null)",OE,OE,0),("save_eintrag(501,401,'Titel','','','{}','{}',null,null,null)",CH,CH,0),
 (f"save_event(null,'event','black','Titel','Ort',{TAG},'10:00',null,({TAG}-1),'',null)",CV,CV,0),(f"save_event(null,'event','white','Titel','Ort',{TAG},'10:00',null,({TAG}-1),'',null)",VO,VO,0),
 *[(f"save_event_for({ev(ts,i)})",w,w,0) for ts,i,w in (("'{black}'",'null',CV),("'{white}'",'null',VO),('null','null',VO),("'{black}'",205,CV),("'{white}'",201,VO),("'{black}'",201,VO),("'{black}'",203,CO),("'{white}'",206,AD))],
 (f"save_event_pic({ev(chr(39)+'{black}'+chr(39))},'event-black')",CV,CV,0),(f"save_event_pic({ev(chr(39)+'{white}'+chr(39))},'event-white')",VO,VO,0),
 ("save_event_push(205,true,now()+interval '2 hours','Text')",CV,CV,0),("save_event_push(201,true,now()+interval '2 hours','Text')",VO,VO,0),(f"save_me('Neuer','Name',9,'079 555 11 22',true,{JPG})",[],AKTIV,0),("save_notice('Titel','Text',null)",VO,VO,0),
 ("save_page('info','{\"text\":\"x\"}')",VO,VO,0),(f"save_person({q('mitglied')},'{{white}}','{{coach}}',false)",AD,AD,0),(f"save_person({q('mitglied')},'{{black}}','{{admin}}',false)",AD,AD,0),(f"save_person({q('vorstand')},'{{black}}','{{admin,vorstand}}',false)",AD,AD,0),(f"save_person({q('global')},'{{white}}','{{}}',false)",[],GL,0),(f"save_person({q('mitglied')},'{{black}}','{{sport}}',false)",GL,GL,0),(f"save_person({q('sport')},'{{black}}','{{}}',false)",GL,GL,0),(f"save_person({q('sport')},'{{white}}','{{sport}}',false)",['admin','global'],AD,0),(f"block_person({q('sport')},true)",GL,GL,0),(f"reset_2fa({q('sport')})",GL,GL,0),
 (f"save_push({EP%'neu'},'B'||repeat('A',86),repeat('A',22))",[],AKTIV,0),("save_role(null,'Neue Rolle',true)",GL,GL,0),("save_team(null,'Neu','verein')",AD,AD,0),("save_team('black','Schwarz','grau')",AD,AD,0),("save_thema(null,null,'Neues Thema','')",CH,CH,0),
 ("set_club_code('Neues-Passwort-1')",GL,GL,0),('set_whatsapp(false)',[],AKTIV,0),("team_stats('black',"+f"'{D(-90)}'::date"+")",[],[],CO),("team_stats('white',"+f"'{D(-90)}'::date"+")",[],[],AD),("tick_step('abc',true)",[],AKTIV,0),("update_me('Neuer Name',9)",[],AKTIV,0),
 ('event_games(203)',[],[],CO),('event_games(206)',[],[],AD),('my_season()',[],[],AKTIV),*[(f"save_games({e},'{t}','[{{\"id\":\"{SP%i}\",\"vs\":\"Neu\",\"us\":1,\"them\":0}}]'::jsonb,array['{SP%w}']::uuid[])",x,x,0) for e,t,i,w,x in ((203,'black',9,1,CO),(206,'white',9,2,AD),(203,'black',1,9,CO))],
 *[(f"save_game_stats('{SP%i}','[{{\"id\":\"{U(p)}\",\"sack\":3}}]'::jsonb,5,6)",x,x,0) for i,p,x in ((1,'mitglied',CO),(2,'white',AD))],
 ('vote(101,true)',[],B,0),('vote(102,true)',[],['white'],0),('vote_event(202,true)',[],AKTIV,0),('vote_event(201,true)',[],['white'],0),('vote_event(205,true)',[],B,0)]
# Den Kalender-Link und die eigenen Push-Geräte prüft test/abofunk.py und test/pushfunk.py
EXTRA={'kalender','push_state','overview_more','overview_team'}

namen=set(sql("select string_agg(distinct p.proname,',') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('authenticated',p.oid,'execute')").split(','))
drin={f.split('(')[0] for f,*_ in F}|EXTRA
ok('jede aufrufbare Funktion kommt vor',namen==drin,sorted(namen^drin))
art={'admin1':('aal1',0),'sport1':('aal1',0),'global1':('aal1',0),'admin_alt':('aal2',13*3600)}
teile=[(i,r) for i in range(len(F)) for r in ROLLEN+['ohne']]
erg={}
aus=sql('\\set ON_ERROR_STOP 0\n'+'\n'.join("select %d||'~%s~'||replace(pruef.als(%s,'%s',%d,$q$select (%s)::text$q$),E'\\n',' ');"%(i,r,'null' if r=='ohne' else q(r),*art.get(r,('aal2',0)),'public.'+F[i][0]) for i,r in teile))
for z in aus.split('\n'):
    i,r,j=z.split('~',2); erg[int(i),r]=json.loads(j)
schlecht=[]; LEER={None,'','[]','{}','null'}
zeig=lambda i,r:f"{r}: {erg[i,r]}"
for i,(f,fremd,eigen,liest) in enumerate(F):
    e={r:erg[i,r] for r in ROLLEN}
    if any('fehler' in x for x in e.values()): schlecht.append((f,'Fehler',[zeig(i,r) for r in ROLLEN if 'fehler' in e[r]][:2]))
    ist=[r for r in ROLLEN if e[r].get('fremd')]
    if fremd is not None and ist!=[r for r in ROLLEN if r in fremd]: schlecht.append((f,'ändert bei anderen',{'ist':ist,'soll':fremd,'zuviel':[zeig(i,r) for r in ist if r not in fremd][:2],'fehlt':[zeig(i,r) for r in fremd if r not in ist][:2]}))
    ist=[r for r in ROLLEN if e[r].get('alles')]
    if ist!=[r for r in ROLLEN if r in eigen]: schlecht.append((f,'ändert überhaupt',{'ist':ist,'soll':eigen,'zuviel':[zeig(i,r) for r in ist if r not in eigen][:2],'fehlt':[zeig(i,r) for r in eigen if r not in ist][:2]}))
    if liest!=0:
        ist=[r for r in ROLLEN if e[r].get('r') not in LEER]
        if ist!=[r for r in ROLLEN if r in liest]: schlecht.append((f,'bekommt Daten',{'ist':ist,'soll':liest,'zuviel':[zeig(i,r) for r in ist if r not in liest][:2],'fehlt':[zeig(i,r) for r in liest if r not in ist][:2]}))
    if erg[i,'ohne'].get('code')!='42501': schlecht.append((f,'ohne Anmeldung nicht verboten',erg[i,'ohne']))
for s in schlecht: print('  ',*s)
ok(f'{len(F)} Aufrufe in {len(ROLLEN)} Rollen und ohne Anmeldung: genau die richtigen dürfen',not schlecht,len(schlecht))

# Dateien im Speicher und die Tabellen direkt, am Weg der Funktionen vorbei
ich="(select auth.uid()::text)"; V='11111111-0000-4000-8000-000000000001.mp4'
S=[('Video hochladen',f"with x as (insert into storage.objects (bucket_id,name) values ('ordner','{V}') returning 1) select count(*) from x",OE,1),('Videos ansehen',"select count(*) from storage.objects where bucket_id='ordner' and name like '0%'",OE,0),('Video einer Übung im Reiter «Lernen»',f"select count(*) from storage.objects where name='{OV%1}'",AKTIV,0),('Video aus einem geteilten Training',f"select count(*) from storage.objects where name='{OV%2}'",OE+['mitglied'],0),
 ('Video löschen, das zu keiner Übung gehört',"with x as (delete from storage.objects where bucket_id='ordner' and name like '0%' returning 1) select count(*) from x",OE,1),('Video löschen, das zu einer Übung gehört',f"with x as (delete from storage.objects where name='{OV%1}' returning 1) select count(*) from x",[],1),
 ('Video löschen, das bei Hudl steht',f"with x as (delete from storage.objects where name='{KV%5}' returning 1) select count(*) from x",[],1),
 ('Dokument hochladen',f"with x as (insert into storage.objects (bucket_id,name) values ('dokumente','{DK%3}') returning 1) select count(*) from x",VO,1),('Dokumente ansehen',"select count(*) from storage.objects where bucket_id='dokumente'",AKTIV,0),
 ('Dokument löschen, das in der Liste steht',f"with x as (delete from storage.objects where name='{DK%1}' returning 1) select count(*) from x",[],1),('Dokument löschen, das nicht mehr in der Liste steht',f"with x as (delete from storage.objects where name='{DK%2}' returning 1) select count(*) from x",VO,1),
 ('Video in den Grundkurs hochladen',f"with x as (insert into storage.objects (bucket_id,name) values ('kurs','{V}') returning 1) select count(*) from x",OE,1),('Videos im Grundkurs ansehen',"select count(*) from storage.objects where bucket_id='kurs'",AKTIV,0),
 ('Video löschen, das im Grundkurs steht',f"with x as (delete from storage.objects where name='{KV%1}' returning 1) select count(*) from x",[],1),('Video löschen, das nicht mehr im Grundkurs steht',f"with x as (delete from storage.objects where name='{KV%2}' returning 1) select count(*) from x",OE,1),
 ('Kalender-Datei in den eigenen Ordner',f"with x as (insert into storage.objects (bucket_id,name) values ('kalender',{ich}||'/abcdefgh2.ics') returning 1) select count(*) from x",AKTIV,1),
 ('Kalender-Datei in einen fremden Ordner',f"with x as (insert into storage.objects (bucket_id,name) values ('kalender','{U('konto')}/abcdefgh2.ics') returning 1) select count(*) from x",[],1),
 ('andere Datei in den eigenen Ordner',f"with x as (insert into storage.objects (bucket_id,name) values ('kalender',{ich}||'/seite.html') returning 1) select count(*) from x",[],1),
 ('fremde Kalender-Dateien ansehen',"select count(*) from storage.objects where bucket_id='kalender'",['mitglied'],0),('fremde Kalender-Dateien löschen',"with x as (delete from storage.objects where bucket_id='kalender' returning 1) select count(*) from x",['mitglied'],1),
 ('Dateien umhängen',"with x as (update storage.objects set name='weg' returning 1) select count(*) from x",[],1),
 ('Trainings direkt',"select count(*) from public.trainings where team='white'",['white','coach','admin','sport','global'],0),('Teamnamen direkt',"select count(*) from public.teams",ROLLEN,0)]
tab=sql("select string_agg(n.nspname||'.'||c.relname,',' order by 1) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind in ('r','v','m') and n.nspname||'.'||c.relname not in ('public.trainings','public.teams')").split(',')
S+=[(f'{t} direkt lesen',f'select count(*) from {t}',[],0) for t in tab]+[(f'{t} direkt ändern',f'with x as (delete from {t} returning 1) select count(*) from x',[],1) for t in tab+['public.trainings','public.teams']]
aus=sql('\n'.join("select %d||'~%s~'||replace(pruef.als(%s,'%s',%d,$q$%s$q$),E'\\n',' ');"%(i,r,'null' if r=='ohne' else q(r),*art.get(r,('aal2',0)),x[1]) for i,x in enumerate(S) for r in ROLLEN+['ohne']))
schlecht=[]
for z in aus.split('\n'):
    i,r,j=z.split('~',2); e=json.loads(j); n,_,wer,schreibt=S[int(i)]; darf=e.get('alles',False) if schreibt else e.get('r','0')!='0'
    if 'fehler' in e and e['code']!='42501': schlecht.append((n,r,e))
    if darf!=(r in wer): schlecht.append((n,r,'darf' if darf else 'darf nicht',e))
for x in schlecht[:20]: print('  ',*x)
ok(f'{len(S)} direkte Zugriffe auf Speicher und Tabellen in {len(ROLLEN)+1} Rollen: genau die richtigen dürfen',not schlecht,len(schlecht))

# Die Wahl ist geheim. Zwei Welten, in denen gleich viele gewählt haben, aber jemand anderen: Dann muss jede Antwort in jeder Rolle gleich sein.
# Was auch ohne Unterschied jedes Mal anders ist (neue Links, neue Codes), zählt dabei nicht.
def antworten(kandidat):
    sql(f"delete from private.mvp_da; delete from private.mvp_stimmen; select pruef.als({q('coach')},'aal2',0,'select 1'); set role authenticated; select set_config('request.jwt.claim.sub','{U('coach')}',false); select public.vote_mvp('black',{q(kandidat)}); reset role")
    assert sql(f"select string_agg(kandidat::text,',') from private.mvp_stimmen where n>0")==U(kandidat)
    return sql('\\set ON_ERROR_STOP 0\n'+'\n'.join("select %d||'~%s~'||replace(pruef.als(%s,'%s',%d,$q$select (%s)::text$q$),E'\\n',' ');"%(i,r,'null' if r=='ohne' else q(r),*art.get(r,('aal2',0)),'public.'+F[i][0]) for i,r in teile)).split('\n')
eins,nochmals,zwei=antworten('mitglied'),antworten('mitglied'),antworten('ordner')
anders=[(a[:200],c[:200]) for a,b,c in zip(eins,nochmals,zwei) if a==b and a!=c]
ok(f'die Wahl ist geheim: {len(eins)} Antworten sind gleich, egal wen jemand gewählt hat',len(eins)==len(nochmals)==len(zwei)==len(teile) and not anders,anders[:4])

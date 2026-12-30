# Drei Sprachen: Deutsch ist der Anfang, gewechselt wird beim Anmelden oder im Profil, und das Handy merkt es sich. Danach öffnet der Test jede Seite der Mitglieder auf Englisch und auf Französisch und sucht nach deutschen Resten.
# Trainingsordner, Admin, Vorstand und alles für Coaches bleibt deutsch. Was der Verein selbst schreibt, beginnt hier überall mit § und bleibt, wie es ist. Die Listen prüft test/sprachen.mjs.
from gemeinsam import *
TEXTE='''()=>{const aus=[],sicht=e=>{for(;e&&e!==document.body;e=e.parentElement){const s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden')return false;}return true;};
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,p=n.parentElement;if(!n.data.trim()||p.closest('script,style,template,[lang=de]')||!sicht(p))continue;aus.push(n.data);}
 for(const e of document.querySelectorAll('body [aria-label],body [placeholder],body [alt],body [title]'))if(!e.closest('template')&&sicht(e))for(const a of ['aria-label','placeholder','alt','title'])if(e.getAttribute(a))aus.push(e.getAttribute(a));
 return aus.map(t=>t.replace(/\\u00ad/g,'').replace(/\\s+/g,' ').trim())}'''
DE=re.compile(r"[äöüÄÖÜß]|\b(der|die|das|und|oder|nicht|ein|eine|einen|ist|sind|mit|für|von|vom|zum|zur|auf|im|am|bis|ab|noch|kein|keine|dein|deine|du|dich|dir|wird|werden|hat|haben|Uhr|Spiel|Spiele|Training|Trainings|alle|Alle|Woche|Tag|Tage|wer|wie|was|wann|hier|Hier|bei|nach|dabei|Dabei|Neu|Neue|weitere|anzeigen|Verein|Mitglieder|Saison|Punkte|Reiter|Start|Kalender|Kontakt|Vorstand|Ordner|Lernen|Mehr|gegen|Gegen|Sieg|Niederlage|offen|Schritt|Januar|Februar|März|Dezember|Mo|Di|Mi|Do|Fr|Sa|So|heute|morgen|Heute|Morgen)\b")
AUCH={'en':r'\b(was|Start|Do)\b','fr':r'\b([Ss]aison|du)\b'} # diese Wörter gibt es in beiden Sprachen
gesehen={}; gibtsnicht=[]
def lies(g,wo): g.wait_for_timeout(300); [gesehen.setdefault(re.sub(r'§\S*','§',t),wo) for t in g.evaluate(TEXTE)]
def geh(g,q,wo=None,n=0): # antippen und lesen. Was es nicht gibt, meldet der Test am Schluss, sonst ginge eine Seite unbemerkt vergessen.
    try: g.locator(q).nth(n).click(timeout=5000); g.wait_for_timeout(350)
    except Exception: gibtsnicht.append(f'{q} {n} ({wo})'); return
    if wo: lies(g,wo)
def reste(sprache,name):
    l=[f'{t[:80]} ‹{w}›' for t,w in gesehen.items() if DE.search(re.sub(AUCH[sprache],'',t))]
    ok(f'{name}: {len(gesehen)} Texte gelesen, nichts Deutsches übrig',not l and len(gesehen)>60,l[:12]); gesehen.clear(); ok(f'{name}: Jede Seite liess sich öffnen',not gibtsnicht,gibtsnicht)
spr=lambda g:g.evaluate("[document.documentElement.lang,localStorage.getItem('bb-sprache')]")
def stell(g,s): g.evaluate("s=>localStorage.setItem('bb-sprache',s)",s); g.reload(); g.wait_for_timeout(600)
breit=lambda g:g.evaluate('document.documentElement.scrollWidth<=innerWidth')
with sync_playwright() as p:
    b=browser(p)
    # ---- Wählen beim Anmelden ----
    e=b.new_context(viewport={'width':390,'height':844},has_touch=True,locale='en-US',timezone_id='Europe/Zurich').new_page(); e.goto(B+'blackbucks-app/'); e.wait_for_selector('#email')
    ok('Ohne Wahl ist alles deutsch, auch auf einem englischen Handy',e.inner_text('h1')=='Anmelden' and spr(e)==['de-CH',None] and e.locator('[data-sp][aria-pressed=true]').inner_text()=='DE'); e.context.close()
    a=phone(b); ok('Buttons für die Sprache sind gross genug und heissen für Vorleser richtig',not small(a) and a.locator('[data-sp]').evaluate_all('l=>l.map(x=>x.getAttribute("aria-label")||x.innerText)')==['Deutsch','English','Français'],small(a))
    a.evaluate('window.gleich=1'); a.fill('#email','wer@x.ch'); a.click('[data-sp=en]'); ok('Der Wechsel geht ohne Neustart, und die E-Mail bleibt stehen',a.evaluate('window.gleich')==1 and a.input_value('#email')=='wer@x.ch'); a.wait_for_function("document.querySelector('h1')?.innerText==='Sign in'"); ok('Englisch: Die Seite wechselt gleich, und eine Meldung sagt es',toast(a)=='The app is now in English.' and spr(a)==['en-GB','en'])
    a.reload(); a.wait_for_selector('#email'); a.wait_for_timeout(500); ok('Das Handy merkt es sich, die Meldung kommt nur einmal',a.inner_text('h1')=='Sign in' and a.locator('#toast').is_hidden())
    # ---- Neu dabei, auf Englisch: Konto, Meldungen, beitreten, warten, Tutorial ----
    lies(a,'anmelden'); geh(a,'#anmelde-info','so funktioniert die Anmeldung'); geh(a,'[data-close]'); geh(a,'#to-forgot','vergessen'); geh(a,'[type=submit]','vergessen ohne E-Mail'); geh(a,'#to-login')
    a.fill('#email','niemand@x.ch'); a.fill('#pw','falsch-12345'); geh(a,'[type=submit]','falsches Passwort'); geh(a,'#to-signup','Konto'); a.fill('#email','x@x'); a.fill('#pw','kurz'); geh(a,'[type=submit]','Konto mit Fehler')
    a.fill('#email','lea@x.ch'); a.fill('#pw','sicher-12345'); a.click('#ds-ok + i'); a.wait_for_selector('#ds-weiter'); t=a.inner_text('.sheet'); ok('Der Datenschutz bleibt deutsch, oben steht das auf Englisch','only available in German' in t and 'Datenschutz' in t,t[:160]); gelesen(a); a.click('[type=submit]'); a.wait_for_selector('#code')
    lies(a,'beitreten'); geh(a,'[type=submit]','beitreten ohne Angaben'); a.fill('#code','nur-fuer-den-test'); a.fill('#name','Lea Muster'); a.fill('#number','12'); a.locator('label:has(input[value="black"])').click(); a.click('[type=submit]'); a.wait_for_selector('#w-weg'); lies(a,'warten'); geh(a,'#w-weg','Anfrage zurückziehen'); reste('en','Anmelden, beitreten und warten auf Englisch')
    sql('select private.aufnehmen(user_id) from private.antraege'); a.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); a.wait_for_selector('#tut-weg'); ok('Das Tutorial beginnt auf Englisch',a.inner_text('h1').startswith('Welcome')); skip(a)
    c=phone(b); reg(c,'ben@x.ch','Ben Coach','7'); g=phone(b); aal2(g,True); reg(g,'gina@x.ch','Gina Global','29'); w=phone(b); reg(w,'ole@x.ch','Ole Probe','8','white')
    # ---- Beispiele: was der Verein schreibt, beginnt mit § ----
    sql("update public.profiles set role='globaladmin',roles='{praesidium,vorstand}' where number=29; update public.profiles set role='coach',roles='{coach,spielervertretung}' where number=7; insert into private.phones(user_id,phone,shown,wa) select id,'+41795550007',true,true from public.profiles where number=7; update public.profiles set created_at=now()-interval '200 days',new_until=null,done='{tutcoach,tutadmin,saison,tutref}' where number<>12; update public.profiles set created_at=now()-interval '200 days',done='{tutref}' where number=12; delete from public.trainings; delete from public.events; delete from private.dokumente"); saison_weit()
    ZEIT=lambda n,z:f"(private.today()+{n}+time '{z}') at time zone 'Europe/Zurich'"
    for n in (2,7,9,-3,-10,-17): sql(f"insert into public.trainings(team,teams,starts_at,ends_at,place,checked_at) values('black','{{black}}',{ZEIT(n,'19:30')},{ZEIT(n,'21:00')},'§Neufeld',{'now()' if n<-3 else 'null'})")
    sql("insert into public.trainings(team,teams,starts_at,ends_at,place) values('black','{black}',now()-interval '6 hours',now()-interval '4.5 hours','§Neufeld')")
    sql("insert into public.votes(training_id,user_id,coming) select t.id,p.id,p.number<>7 from public.trainings t,public.profiles p where 'black'=any(p.teams) and t.starts_at<now()")
    E=lambda art,titel,n,z,teams,bis,about='':sql(f"insert into public.events(kind,title,place,starts_at,team,teams,signup_until,about) values('{art}','{titel}','§Allmend',{ZEIT(n,z)},{'null' if not teams else chr(39)+teams[0]+chr(39)},{'null' if not teams else chr(39)+'{'+','.join(teams)+'}'+chr(39)},{'null' if bis is None else f'private.today()+{bis}'},'{about}') returning id").split('\n')[0]
    film=E('event','§Film',3,'19:00',['black'],2,'§Clubraum'); gd=E('gameday','§Luzern',11,'09:30',['black'],9,'§Wasser'); E('event','§HV',18,'19:00',None,15); E('event','§Fondue',24,'18:30',None,None); E('gameday','§Basel',25,'10:00',['white'],20); ab=E('event','§Essen',28,'18:30',['black'],26); sql(f"update public.events set cancelled=true where id={ab}")
    sql(f"""insert into private.event_plan(event_id,plan,frage,antworten,bis) values({gd},'[{{"z":"07:45","t":"§Bahnhof"}},{{"z":"09:30","t":"§Einlaufen"}}]','§Bus?','{{§A,§B}}',private.today()+9); insert into private.filme(event_id,link,notizen) values({film},'https://www.hudl.com/video/1','{{"o":[{{"z":"02:14","t":"§Safety"}}],"d":[{{"z":"03:20","t":"§CB"}}],"a":[{{"z":"","t":"§Achtung"}}]}}'); insert into private.hudl(team,link) values('black','https://www.hudl.com/team/1') on conflict do nothing""")
    v=E('gameday','§Bern',-20,'10:00',['black'],None); sql(f"update public.events set checked_at=now(),signup_until=private.today()-22 where id={v}; insert into public.event_votes(event_id,user_id,coming) select {v},id,true from public.profiles where 'black'=any(teams)")
    for gegner,wir,sie in (('§Lions',20,12),('§Hawks',6,18),('§Bears',7,7)):
        s=sql(f"insert into private.spiele(id,event_id,team,gegner,wir,sie) values(gen_random_uuid(),{v},'black','{gegner}',{wir},{sie}) returning id").split('\n')[0]; sql(f"insert into private.spiel_stats(spiel_id,user_id,td,xp1,xp2,ints,flag,sack,saf) select '{s}',id,1+number%3,1,1,1,2,1,1 from public.profiles where 'black'=any(teams)")
    r=sql("insert into private.ref_einsaetze(team,title,day,place) values('black','§Turnier',private.today()+5,'§Allmend') returning id").split('\n')[0]
    for zeit,name,art,pos,ant in (('10:00','§A','spiel',1,'null'),('11:15','§B','liga',2,'true')):
        s=sql(f"insert into private.ref_spiele(einsatz_id,at,name{',art' if art=='liga' else ''}) values({r},'{zeit}','{name}'{',chr(108)||chr(105)||chr(103)||chr(97)' if art=='liga' else ''}) returning id").split('\n')[0]; sql(f"insert into private.ref_slots(spiel_id,pos,user_id,answer) select {s},{pos},id,{ant} from public.profiles where number=12")
    sql("insert into private.notices(title,text) values('§Eins','§eins'),('§Zwei','§zwei'),('§Drei','§drei'); insert into private.hall(art,name,jahr,info) values('fame','§Max',2019,'§zehn'),('ehren','§Vera',2021,'§mit'); insert into private.dokumente(gruppe,titel,info,art,link,pos) values('dok','§Statuten','§2024','link','https://www.beispiel.ch/a',1); insert into private.dokumente(gruppe,titel,info,art,text,pos) values('info','§Versicherung','','text','§Text',2)")
    th=sql("insert into private.themen(name,info,pos) values('§Fangen','§alles',1) returning id").split('\n')[0]; sql(f"insert into private.eintraege(thema,titel,kurz,schritte,material,pos,approved_at,lernen) values({th},'§Lauf','§kurz',array['§eins','§zwei'],array['§Ball'],1,now(),'{{alle}}')")
    # ---- Jede Seite der Mitglieder, auf Englisch und auf Französisch ----
    HALLO={'en':'Hey Lea','fr':'Salut Lea'}; TITEL={'en':['Practice','Calendar','Info','Contact','Profile'],'fr':['Entraînement','Agenda','Infos','Contact','Profil']}
    for s,name in (('en','Englisch'),('fr','Französisch')):
        stell(a,s); a.wait_for_selector('#nav:not([hidden])'); tab(a,'start'); a.wait_for_timeout(500); ok(f'{name}: Begrüssung und Tage wie in dieser Sprache üblich',main(a) and HALLO[s] in a.inner_text('#app header') and a.evaluate("s=>document.querySelector('#app [data-tr]').innerText.toLowerCase().includes(new Date(Date.now()+2*864e5).toLocaleDateString(s==='en'?'en-GB':'fr-CH',{weekday:'short'}).toLowerCase())",s),main(a)[:200])
        lies(a,'Start'); geh(a,'#m-alle','Mitteilungen'); geh(a,'#app [data-ev]','Event auf der Startseite'); geh(a,'#app [data-rfk], #app [data-rf]','Ref-Einsatz'); geh(a,'#app [data-tr]','Training auf der Startseite'); geh(a,'#app [data-who]','wer kommt'); geh(a,'#tacho','Saison'); geh(a,'#sa-teams','Saison Teams')
        for i in range(a.locator('#app [data-jt]').count()): geh(a,'#app [data-jt]',f'Team {i}',i)
        for i in range(7): geh(a,'#app [data-jk]',f'Bestenliste {i}',i)
        kopf=lambda:a.inner_text('#app header h1').replace('\xad','').strip(); titel=[]
        tab(a,'training'); titel.append(kopf()); lies(a,'Training'); geh(a,'#app [data-tr]','Training offen',1)
        tab(a,'kalender'); titel.append(kopf()); lies(a,'Kalender')
        for i in range(a.locator('#app [data-ev]').count()): geh(a,'#app [data-ev]',f'Event {i}',i)
        geh(a,'#app [data-ev]',None); geh(a,'#app [data-ical]','in den Kalender'); geh(a,'#seg-fan','Be a Fan'); geh(a,'#seg-kurse','Kurse')
        for k in ('#go-ref','#go-js'): geh(a,k,'Kurse '+k); geh(a,'#back')
        geh(a,'#seg-download','Download'); geh(a,'#abo-go','Abo'); geh(a,'[data-close]'); geh(a,'#dl-go','laden')
        tab(a,'info'); titel.append(kopf()); lies(a,'Info'); geh(a,'#seg-verband','Verband'); geh(a,'#seg-weiteres','Dokumente')
        tab(a,'kontakt'); titel.append(kopf()); lies(a,'Kontakt'); a.fill('#ocode','12'); geh(a,'#oc [type=submit]','falscher Code')
        tab(a,'profil'); titel.append(kopf()); lies(a,'Profil')
        for k in ('tel','reiter','stats','push','refqr','konto'): geh(a,'#kl-'+k,'Profil '+k)
        geh(a,'#del','Konto löschen'); geh(a,'#no-del'); ok(f'{name}: Die Reiter heissen {", ".join(TITEL[s])}',titel==TITEL[s],titel)
        geh(a,'#n-mehr','Mehr'); geh(a,'#mr-lernen','Lernen') if a.locator('#mr-lernen').count() else (a.keyboard.press('Escape'),geh(a,'#n-lernen','Lernen'))
        ok(f'{name}: Vorleser wissen, dass «Lernen» englisch ist',(a.get_attribute('#app','lang') or spr(a)[0])=='en-GB'); ok(f'{name}: Bei «Lernen» steht '+('kein Hinweis' if s=='en' else 'oben, dass es das nur auf Englisch gibt'),('Cette partie est en anglais' in main(a))==(s=='fr'),main(a)[:160])
        # «Meine Position» und «Allein trainieren»: jede Position, jeder Bereich, die ersten Übungen, ein Training
        geh(a,'#le-mo'); a.wait_for_selector('[data-moposi],#mo-wechsel'); geh(a,'#mo-wechsel') if a.locator('#mo-wechsel').count() else None; lies(a,'Lernen, Position wählen'); geh(a,'#mw-qb')
        for q in ('qb','c','wr','rb','cb','s','lb','r'):
            geh(a,'#mo-wechsel'); geh(a,'#mw-'+q,'Lernen, '+q)
            for i in (0,3,7): geh(a,'[data-moueb]',f'Lernen, {q} Übung {i}',i); geh(a,'#back')
        geh(a,'#back'); geh(a,'#le-al','Lernen, allein')
        for q in ('gym','plyo','speed','agil','ausdauer'):
            geh(a,'#mk-'+q,'Lernen, '+q); geh(a,'[data-moueb]',f'Lernen, {q} Übung'); a.locator('#mo-in').count() and geh(a,'#mo-in',f'Lernen, {q} dazu'); a.locator('#mo-in').count() and geh(a,'#mo-in',f'Lernen, {q} weg'); geh(a,'#back'); geh(a,'#ml-'+q,f'Lernen, {q} Training'); geh(a,'#back'); geh(a,'#back')
        geh(a,'#mk-gym'); geh(a,'#mp-goblet','Lernen, dazu'); geh(a,'#ml-mein','Lernen, mein Training'); geh(a,'#mo-los','Lernen, Training läuft'); geh(a,'#mo-tun','Lernen, Pause'); geh(a,'#close','Lernen, angehalten'); a.wait_for_timeout(200); geh(a,'#back'); geh(a,'#back','Lernen, weitermachen'); geh(a,'#mo-weiter'); geh(a,'#mo-vor','Lernen, fertig'); geh(a,'#mo-ende'); geh(a,'#mk-gym'); geh(a,'#mp-goblet'); geh(a,'#back'); geh(a,'#back')
        ok(f'{name}: Bei jeder Übung ist die Seite englisch, auch für Vorleser',(a.get_attribute('#app','lang') or spr(a)[0])=='en-GB'); reste(s,f'Seiten auf {name}') if s=='en' else None
        if s=='fr':
            l=[t for t,wo in gesehen.items() if wo.startswith('Lernen') and re.search(r'[äöüÄÖÜß]|\b(und|die|der|das|nicht|mit|Übung)\b',t)]; ok('Französisch: «Lernen» ist ganz englisch, nichts Deutsches',not l,l[:8])
            [gesehen.pop(t) for t,wo in list(gesehen.items()) if wo.startswith('Lernen')]; reste(s,f'Seiten auf {name}')
        # das ganze Tutorial, dann die einfache Sprache mit ihrem Tutorial
        tab(a,'profil'); falte(a,'konto'); a.click('#tut'); lies(a,'Tutorial'); geh(a,'#tw-lang','Tutorial lang')
        for i in range(12):
            if not a.locator('#tut-go').count(): break
            a.click('#tut-go'); a.wait_for_timeout(300)
            if a.locator('.buehne').count(): lies(a,f'Folie {i+1}'); f=bildfehler(a); ok(f'{name}: Folie {i+1}, Bild passt',not f and breit(a),f)
        ok(f'{name}: eine Seite zum Anfang und acht Folien',i==9,i); a.wait_for_selector('#nav:not([hidden]):not([inert])')
        tab(a,'profil'); a.locator('#p-ei + i').click(); a.wait_for_timeout(1900); lies(a,'einfach: Profil')
        for k in ('start','training','kalender','kontakt'): tab(a,k); lies(a,'einfach: '+k)
        tab(a,'profil'); falte(a,'konto'); a.click('#tut'); lies(a,'einfach: Tutorial')
        while a.locator('#tut-go').count(): a.click('#tut-go'); a.wait_for_timeout(300); a.locator('.buehne').count() and lies(a,'einfach: Folie')
        reste(s,f'Tutorials und einfache Sprache auf {name}'); a.wait_for_selector('#nav:not([hidden]):not([inert])'); tab(a,'profil'); a.locator('#p-ei + i').click(); a.wait_for_timeout(1900)
    # ---- Im Profil wechseln: ohne Neustart, und danach steht überall genau das Gleiche wie nach einem Neustart ----
    def alles():
        aus={}
        for k in ('start','training','kalender','info','kontakt','profil'): tab(a,k); a.wait_for_timeout(250); aus[k]=a.evaluate(TEXTE)
        a.evaluate("document.querySelector('#mr-lernen,#n-lernen')?0:document.querySelector('#n-mehr').click()"); a.locator('#mr-lernen,#n-lernen').first.click(); a.wait_for_timeout(300); aus['lernen']=a.evaluate(TEXTE)
        a.locator('#app [data-le=kurs]').first.click(); a.wait_for_timeout(300)
        for l in ('begriffe','film','zonen'): a.locator(f'#app [data-ku={l}]').first.click(); a.wait_for_timeout(300); aus[l]=a.evaluate(TEXTE); a.click('#back'); a.wait_for_timeout(200)
        a.click('#back'); a.click('#le-al'); a.wait_for_selector('#mk-gym'); a.wait_for_timeout(200); aus['allein']=a.evaluate(TEXTE); a.click('#mk-gym'); a.wait_for_timeout(200); aus['gym']=a.evaluate(TEXTE); a.click('#back'); a.click('#back')
        return aus
    soll={}
    for s in ('de','en','fr'): stell(a,s); a.wait_for_selector('#nav:not([hidden])'); a.wait_for_timeout(700); soll[s]=alles()
    a.evaluate('window.gleich=1')
    for s in ('en','de','fr','en','fr','de','fr'):
        tab(a,'profil'); falte(a,'konto'); a.locator('#sp-'+s).scroll_into_view_if_needed(); y=a.locator('#sp-'+s).bounding_box()['y']; a.click('#sp-'+s); n=a.locator('#sp-'+s).bounding_box()['y']
        ok(f'{s}: ohne Neustart, die Seite springt nicht, der Balken bleibt offen',a.evaluate('window.gleich')==1 and abs(y-n)<24 and a.get_attribute('#kl-konto','aria-expanded')=='true' and a.get_attribute('#sp-'+s,'aria-pressed')=='true',[y,n]); a.evaluate("document.querySelector('#toast').hidden=true"); ist=alles()
        ok(f'{s}: jede Seite wie nach einem Neustart',ist==soll[s],[(k,[x for x in zip(ist[k],soll[s][k]) if x[0]!=x[1]][:3]) for k in ist if ist[k]!=soll[s][k]])
    tab(a,'start'); a.click('#me'); a.fill('#pfirst','Leandra'); a.click('#sp-de'); ok('Ist im Profil etwas nicht gespeichert, wechselt die Sprache nicht','Enregistre d’abord' in toast(a) and a.input_value('#pfirst')=='Leandra' and spr(a)[1]=='fr',a.inner_text('#toast'))
    a.fill('#pfirst','Lea'); a.click('#sp-de'); a.wait_for_function("document.documentElement.lang==='de-CH'"); a.wait_for_selector('#nav:not([hidden])'); ok('Zurück auf Deutsch, die Person bleibt angemeldet','auf Deutsch' in toast(a) and spr(a)==['de-CH','de']); lies(a,'deutsch'); ok('Auf Deutsch steht kein englischer Text',not [t for t in gesehen if re.search(r'\b(the|your|you|with)\b',t)]); gesehen.clear(); out(a); a.wait_for_timeout(300); ok('Nach dem Abmelden gilt die Sprache weiter',spr(a)[1]=='de')
    # ---- Coach mit Englisch: Was für Coaches ist, bleibt deutsch ----
    ENGL=r'\b(the|your|you|with|by|Practice|Team sees|coming|Sign)\b'; stell(c,'en'); c.wait_for_selector('#kontrolle'); t=c.inner_text('#kontrolle'); wann=c.evaluate("[...document.querySelectorAll('#kontrolle article')].length"); tag=sql("select to_char((now()-interval '6 hours') at time zone 'Europe/Zurich','ID')"); ok('Startseite: «Anwesenheit kontrollieren» ist ganz deutsch, auch der Tag',wann==1 and 'Noch nicht bestätigt' in t and WD[int(tag)-1][:2] in t and not re.search(ENGL,t),t)
    tab(c,'training'); c.click('#seg-aus'); c.wait_for_timeout(700); t=main(c); ok('Auswertung ist deutsch, die Leiste unten englisch','Präsenz' in t and 'Letzte 4 Wochen' in t and 'Practice' in unten(c) and not re.search(ENGL,t),t[:200])
    c.click('#seg-list'); c.click('#plus'); c.wait_for_timeout(500); t=c.inner_text('#app'); ok('Das Formular für ein Training ist deutsch','Datum' in t and not re.search(ENGL,t),t[:200]); c.click('#close')
    tab(c,'kalender'); c.click(f'#e{gd}'); c.wait_for_timeout(300); t=c.inner_text(f'article:has(#e{gd})'); ok('Karte eines Events: Buttons für Coaches deutsch, der Rest englisch','Ändern' in t and 'Event absagen' in t and "Who's coming?" in t,t)
    c.click(f'#wat{gd}'); c.wait_for_timeout(400); t=c.input_value('#wa-text'); monat=c.evaluate("new Date(Date.now()+11*864e5).toLocaleDateString('de-CH',{month:'long'})"); ok('Die Nachricht für die Gruppe ist deutsch, auch das Datum',monat in t and not re.search(ENGL,t),t); c.click('[data-close]')
    tab(c,'ordner'); c.wait_for_timeout(700); t=main(c); ok('Der Trainingsordner ist deutsch','§Fangen' in t and not re.search(ENGL,t),t[:200])
    # ---- Admin mit Französisch ----
    stell(g,'fr'); g.wait_for_selector('#nav:not([hidden])'); tab(g,'admin'); g.wait_for_timeout(500); t=main(g); ok('Admin ist deutsch, auch für Vorleser, die Leiste französisch',g.get_attribute('#app','lang')=='de-CH' and 'Mitglieder' in t and 'Accueil' in unten(g) and not re.search(r'\b(les|tes|avec|membres)\b',t),t[:200]); ok('Nach dem Admin ist die Startseite wieder französisch',(tab(g,'start'),'Salut Gina' in g.inner_text('#app header') and g.get_attribute('#app','lang') is None)[1])
    # ---- Schmale Handys: nichts ragt hinaus, und in der Leiste hat jedes Wort Platz ----
    for wb,hb in ((360,740),(320,568)):
        for s in ('en','fr'):
            k=phone(b,wb,hb); stell(k,s); ok(f'{wb} breit, {s}: Anmelden hat Platz',breit(k) and not small(k),small(k)); login(k,'lea@x.ch'); k.wait_for_timeout(500); schlecht=[]
            for r_ in ('start','training','kalender','info','kontakt','profil'):
                tab(k,r_); k.wait_for_timeout(250)
                if not breit(k): schlecht.append(r_)
                schlecht+=k.evaluate("()=>[...document.querySelectorAll('#nav button,.seg button')].filter(x=>x.offsetParent&&x.scrollWidth>x.clientWidth+1).map(x=>x.innerText)")
            ok(f'{wb} breit, {s}: jede Seite passt',not schlecht,schlecht); k.context.close()
    # ---- Die Ref-App für alle bleibt deutsch und trägt keine Übersetzungen mit ----
    t=a.evaluate("async()=>await (await fetch('/ref-app/')).text()"); ok('Ref-App für alle: ohne Wörterbuch',len(t)>1e4 and 'Entraînement' not in t and 'bb-sprache' not in t)
    ok('keine Fehler in der App',not errs,errs)

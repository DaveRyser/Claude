# Version 27: Im Profil blendet man die Reiter Ref-App, Trainingsordner und «Neu» unten aus und wieder ein. Das gilt auf jedem Handy.
# «Ref-App öffnen» bei einem Ref-Einsatz holt den ausgeblendeten Reiter zurück, bis der Tag vorbei ist. Der Rest vom Profil steht in Balken zum Aufklappen.
from gemeinsam import *
import json
drin=lambda g:g.wait_for_selector('#nav:not([hidden]):not([inert])')
def profil(g,k=None): tab(g,'kontakt'); g.click('#profil'); g.wait_for_selector('#kl-konto'); falte(g,k) if k else None
def zu(g): g.click('#close'); drin(g); g.wait_for_timeout(200)
an=lambda g,k:g.is_checked('#rt-'+k)
sub=lambda g,k:g.inner_text(f'label:has(#rt-{k}) small')
def tipp(g,k): g.wait_for_selector(f'#rt-{k}:not([disabled])',state='attached'); g.locator(f'label:has(#rt-{k})').click()
rows=lambda g:g.evaluate("[...document.querySelectorAll('[data-rt]')].map(x=>x.dataset.rt).join()")
done=lambda n:sql(f"select array_to_string(done,',') from public.profiles where name='{n}'").split(',')
offen=lambda g:g.evaluate("[...document.querySelectorAll('[data-klapp]')].filter(x=>x.getAttribute('aria-expanded')==='true').map(x=>x.dataset.klapp).join()")
gestern=lambda g:g.evaluate("(()=>{const [d,u]=localStorage.getItem('bb-ref-heute').split(' '),t=new Date(d+'T12:00Z');t.setUTCDate(t.getUTCDate()-1);localStorage.setItem('bb-ref-heute',t.toISOString().slice(0,10)+' '+u)})()")
NEU=schritt33(); L=',lernen' if NEU else ''; KURS='Lernen' if NEU else 'Info' # ab Schritt 33 gibt es den Reiter «Lernen», auch er lässt sich ausblenden
MITGLIED=['Start','Training','Kalender','Ref',*(['Lernen'] if NEU else []),'Info','Kontakt']; OHNE=[x for x in MITGLIED if x!='Ref']
with sync_playwright() as p:
    b=browser(p)
    c=phone(b); reg(c,'coach@x.ch','Ben Coach','29'); sql("update public.profiles set role='coach', roles='{coach}' where name='Ben Coach'")
    m=phone(b); reg(m,'lea@x.ch','Lea Muster','12'); c.reload(); drin(c)
    # ---- Das Profil: oben Foto, Name und Nummern, der Rest zum Aufklappen ----
    ok('am Anfang sind alle Reiter da',tabs(m)==MITGLIED,tabs(m)); profil(m)
    titel=m.locator('.klapp').all_inner_texts(); ok('fünf Balken, alle zu',[t.strip().replace('\xad','') for t in titel]==['Anrufe und WhatsApp','Reiter unten','Benachrichtigungen','Ref-App für alle','Dein Konto'] and offen(m)=='' and m.evaluate("[...document.querySelectorAll('[data-klapp]')].every(x=>document.getElementById(x.getAttribute('aria-controls')).hidden)"),titel)
    ok('Name und Nummern stehen ohne Aufklappen da',all(m.locator(x).is_visible() for x in ('#own','#pfirst','#plast','#pnumber','#pphone','form [type=submit]'))); snap(m,'ln_zu',True)
    m.fill('#pfirst','Leonie'); falte(m,'tel'); ok('aufgeklappt',offen(m)=='tel' and m.locator('label:has(#pshow)').is_visible()); falte(m,'konto'); ok('immer nur einer offen, wie im Admin',offen(m)=='konto' and m.locator('label:has(#pshow)').is_hidden())
    ok('Dein Konto: alles ist da',all(x in m.inner_text('#p-konto') for x in ('Tutorial ansehen','Datenschutz','Passwort zurücksetzen','Abmelden','Konto löschen',VERSION)))
    ok('was schon eingetippt ist, bleibt',m.input_value('#pfirst')=='Leonie'); m.focus('#kl-konto'); m.keyboard.press('Enter'); ok('mit der Tastatur wieder zu',offen(m)==''); ok('gross genug zum Antippen',small(m)==[],small(m))
    # Beim Wechsel klappt der offene Balken darüber zu: der angetippte bleibt trotzdem unter dem Finger
    falte(m,'tel'); y=m.evaluate("(()=>{const b=document.querySelector('#kl-konto'),y=()=>b.getBoundingClientRect().top;scrollTo(0,9999);const a=y();b.click();return [scrollY,a,y()]})()"); ok('der angetippte Balken springt nicht weg',abs(y[1]-y[2])<=1 or y[0]==0,y); m.wait_for_timeout(500); m.click('#kl-konto')
    m.fill('#pphone','079 555 01 12'); falte(m,'tel'); m.locator('label:has(#pshow)').click(); m.click('#kl-tel'); m.click('form [type=submit]'); drin(m); m.wait_for_timeout(500)
    ok('Schalter in einem zugeklappten Balken werden mitgespeichert',sql("select x.name||' '||p.phone||' '||p.shown from private.phones p join public.profiles x on x.id=p.user_id where x.number=12")=='Leonie Muster +41795550112 false',sql("select x.name||' '||p.phone||' '||p.shown from private.phones p join public.profiles x on x.id=p.user_id where x.number=12"))
    sql("update public.profiles set name='Lea Muster',first_name='Lea' where number=12"); tick(m)
    # ---- Ref-App ausblenden ----
    profil(m,'reiter'); ok('Mitglied ohne Ordner: nur die Ref-App, ab Schritt 33 auch «Lernen»',rows(m)=='ref'+L and an(m,'ref') and sub(m,'ref')=='Ein: Unten gibt es den Reiter «Ref».',(rows(m),sub(m,'ref')))
    tipp(m,'ref'); ok('Reiter ist sofort weg',tabs(m)==OHNE and not an(m,'ref') and m.is_disabled('#rt-ref'),tabs(m)); m.wait_for_timeout(500)
    ok('Erklärung passt sofort',sub(m,'ref')=='Aus: Tippst du bei einem Ref-Einsatz auf «Ref-App öffnen», ist der Reiter an diesem Tag wieder da.',sub(m,'ref')); ok('bei der Person gemerkt','ausref' in done('Lea Muster'),done('Lea Muster')); snap(m,'ln_aus')
    ok('die längere Erklärung steckt nicht unter «Speichern»',m.evaluate("document.querySelector('label:has(#rt-ref) small').getBoundingClientRect().bottom<=document.querySelector('.cta').getBoundingClientRect().top"))
    m.locator('label:has(#rt-ref)').click(force=True); m.wait_for_timeout(200); ok('doppeltes Tippen schaltet nicht zurück',not an(m,'ref')); zu(m); ok('auch nach dem Schliessen weg',tabs(m)==OHNE)
    m.reload(); drin(m); ok('und nach dem Neuladen',tabs(m)==OHNE,tabs(m))
    m2=phone(b); login(m2,'lea@x.ch'); m2.wait_for_timeout(300); ok('auf einem zweiten Handy auch',tabs(m2)==OHNE,tabs(m2)); ok('andere merken nichts davon','Ref' in tabs(c))
    profil(m2,'reiter'); ok('zweites Handy: Schalter steht auf Aus',not an(m2,'ref')); tipp(m2,'ref'); ok('wieder eingeschaltet, am gleichen Platz',tabs(m2)==MITGLIED); m2.wait_for_timeout(500); ok('Merker ist weg','ausref' not in done('Lea Muster')); zu(m2); tick(m); ok('das erste Handy zieht nach',tabs(m)==MITGLIED,tabs(m)); m2.context.close()
    # ohne Verbindung: alles bleibt, wie es war
    profil(m,'reiter'); m.route('**/rpc/tick_step',lambda r:r.abort()); tipp(m,'ref'); t=toast(m); ok('ohne Netz: Meldung, Schalter und Reiter wie vorher','Verbindung' in t and an(m,'ref') and tabs(m)==MITGLIED and sub(m,'ref').startswith('Ein:'),(t,tabs(m))); m.unroute('**/rpc/tick_step')
    m.wait_for_timeout(1600); tipp(m,'ref'); m.wait_for_timeout(600); ok('danach geht es',tabs(m)==OHNE and 'ausref' in done('Lea Muster')); zu(m)
    # ---- Ref-Einsatz: «Ref-App öffnen» holt den Reiter für diesen Tag zurück ----
    uid=sql("select id from public.profiles where name='Lea Muster'"); r=call(c,'ref_save',p_id=None,p_team='black',p_day=D(1),p_title='Heimrunde',p_place='Bern',p_games=[{'id':None,'at':'10:00','name':'Seagulls – Lions','slots':[uid,None,None,None],**({'art':'normal'} if sql("select count(*) from information_schema.columns where table_schema='public' and column_name='art'")!='0' else {})}]); ok('Ref-Einsatz geplant',r.get('r')=='ok',r)
    def einsatz(g): tab(g,'start'); g.wait_for_selector('[data-rf]'); (g.click('[data-rf]') if g.locator('[data-rapp]').count()==0 else None); g.wait_for_selector('[data-rapp]')
    tab(m,'start'); tick(m); ok('nur der Einsatz bringt den Reiter noch nicht zurück',tabs(m)==OHNE); einsatz(m); m.click('[data-rapp]'); m.wait_for_selector('#tut-weg'); ok('beim ersten Mal das Tutorial, der Reiter leuchtet schon',tabs(m)==MITGLIED and m.locator('#n-ref[aria-current]').count()==1,tabs(m)); m.click('#tut-weg'); m.wait_for_selector('.ra-tabs')
    ok('Ref-App offen, Reiter ist da',tabs(m)==MITGLIED and m.locator('#n-ref[aria-current]').count()==1); snap(m,'ln_ref'); tab(m,'start'); ok('bleibt auf den anderen Seiten',tabs(m)==MITGLIED); tab(m,'ref'); m.wait_for_selector('.ra-tabs'); tab(m,'start')
    m.reload(); drin(m); m.wait_for_timeout(300); ok('bleibt nach dem Neuladen',tabs(m)==MITGLIED,tabs(m)); profil(m,'reiter'); ok('der Schalter steht weiter auf Aus',not an(m,'ref') and 'ausref' in done('Lea Muster')); zu(m); tab(m,'start')
    gestern(m); tick(m); ok('Tag vorbei: verschwindet von selbst, ohne Tippen',tabs(m)==OHNE and m.locator('#n-start[aria-current]').count()==1,tabs(m))
    einsatz(m); m.click('[data-rapp]'); m.wait_for_selector('.ra-tabs'); gestern(m); tick(m); ok('mitten in der Ref-App bleibt sie offen',m.locator('.ra-tabs').count()==1 and tabs(m)==MITGLIED,tabs(m)); tab(m,'info'); ok('nach dem Verlassen weg',tabs(m)==OHNE,tabs(m))
    einsatz(m); m.click('[data-rapp]'); m.wait_for_selector('.ra-tabs'); profil(m,'reiter'); tipp(m,'ref'); m.wait_for_timeout(1700); ok('ganz einschalten',tabs(m)==MITGLIED and an(m,'ref')); tipp(m,'ref'); ok('am gleichen Tag ausschalten: sofort weg',tabs(m)==OHNE,tabs(m)); m.wait_for_timeout(600); zu(m); m.reload(); drin(m); ok('und bleibt weg',tabs(m)==OHNE)
    # auf dem gleichen Handy meldet sich jemand anderes an: der Tag gilt nur für die Person, die getippt hat
    einsatz(m); m.click('[data-rapp]'); m.wait_for_selector('.ra-tabs'); out(m); sql("update public.profiles set done=array_append(done,'ausref') where name='Ben Coach'"); login(m,'coach@x.ch'); m.wait_for_timeout(400); ok('gilt nur für diese Person','Ref' not in tabs(m),tabs(m)); out(m); login(m,'lea@x.ch'); m.wait_for_timeout(400); ok('Lea sieht ihn heute noch',tabs(m)==MITGLIED); gestern(m); sql("update public.profiles set done=array_remove(done,'ausref') where name='Ben Coach'")
    # ---- Trainingsordner ----
    c.reload(); drin(c); profil(c,'reiter'); ok('Coach: Ref-App und Trainingsordner',rows(c)=='ref,ordner'+L and sub(c,'ordner')=='Ein: Unten gibt es den Reiter «Ordner».',rows(c)); tipp(c,'ordner'); c.wait_for_timeout(500); ok('Ordner ausgeblendet','Ordner' not in tabs(c) and 'ausordner' in done('Ben Coach') and 'Die Übungen bleiben da' in sub(c,'ordner'),tabs(c)); zu(c)
    sql("insert into public.pages(key,data) values('info','"+json.dumps({'blocks':[{'id':'x1','t':'link','a':'Zum Ordner','b':'Alle Übungen','url':'app:ordner'}]})+"') on conflict(key) do update set data=excluded.data"); c.reload(); drin(c); tab(c,'info'); c.wait_for_selector('[data-app="ordner"]'); c.click('[data-app="ordner"]'); c.wait_for_timeout(500)
    ok('ein Link in der App führt trotzdem hin','Trainingsordner' in head(c) and 'Ordner' in tabs(c),head(c)); tab(c,'start'); ok('nachher wieder weg','Ordner' not in tabs(c),tabs(c))
    code=sql('select ordner_code from private.club'); tab(m,'kontakt'); m.fill('#ocode',code); m.click('#oc [type=submit]'); m.wait_for_timeout(1200); ok('Mitglied schaltet den Ordner frei','Ordner' in tabs(m) and 'Trainingsordner' in head(m),tabs(m))
    profil(m,'reiter'); ok('jetzt auch ein Schalter für den Ordner',rows(m)=='ref,ordner'+L); tipp(m,'ordner'); m.wait_for_timeout(600); zu(m); ok('ausgeblendet','Ordner' not in tabs(m)); sql("update public.profiles set ordner_at=null where name='Lea Muster'"); tick(m)
    profil(m,'reiter'); ok('ohne Zugang kein Schalter',rows(m)=='ref'+L,rows(m)); zu(m); m.fill('#ocode',code); m.click('#oc [type=submit]'); m.wait_for_timeout(1500); tab(m,'start'); ok('neuer Code: der Reiter ist wieder da, und bleibt','Ordner' in tabs(m) and 'ausordner' not in done('Lea Muster'),tabs(m))
    # ---- «Neu» gibt es nur, solange jemand neu ist ----
    sql("update public.profiles set new_until=private.today()+50 where name='Lea Muster'"); tick(m); ok('neu im Team: Reiter ist da','Neu' in tabs(m)); profil(m,'reiter'); ok('mit Schalter',rows(m)=='ref,ordner'+L+',neu' and sub(m,'neu')=='Ein: Unten gibt es den Reiter «Neu», noch 50 Tage lang.',sub(m,'neu')); snap(m,'ln_drei')
    tipp(m,'neu'); m.wait_for_timeout(600); ok('ausgeblendet','Neu' not in tabs(m) and sub(m,'neu')=='Aus: Du kannst ihn noch 50 Tage lang wieder einschalten. Den Grundkurs findest du auch unter «'+KURS+'».' and 'ausneu' in done('Lea Muster'),sub(m,'neu')); zu(m)
    for n,t in ((1,'noch 1 Tag lang'),(0,'nur noch heute')): sql(f"update public.profiles set new_until=private.today()+{n} where name='Lea Muster'"); m.reload(); drin(m); profil(m,'reiter'); ok(f'noch {n} Tage',sub(m,'neu')==f'Aus: Du kannst ihn {t} wieder einschalten. Den Grundkurs findest du auch unter «{KURS}».',sub(m,'neu')); zu(m)
    # in der ersten Woche kreuzt man «neu» im Tutorial selbst an: dann will man den Reiter auch sehen
    sql("update public.profiles set new_until=null where name='Lea Muster'"); m.reload(); drin(m); profil(m,'konto'); m.click('#tut'); m.wait_for_selector('#bin-neu'); m.click('#bin-neu'); m.click('#tut-weg'); drin(m); m.wait_for_timeout(600); tab(m,'start'); ok('selbst als neu eingetragen: Reiter ist da','Neu' in tabs(m) and 'ausneu' not in done('Lea Muster'),tabs(m))
    # ---- Abhaken der ersten Schritte und Ausblenden kommen sich nicht in die Quere ----
    tab(m,'neu'); m.locator('[data-schritt]').first.click(); m.wait_for_timeout(500); d=done('Lea Muster'); ok('Schritt abgehakt, ausgeblendete Reiter bleiben',len([x for x in d if x!='tutref'])==2 and 'ausref' in d,d); profil(m,'reiter'); tipp(m,'ref'); m.wait_for_timeout(600); ok('umgekehrt auch',len([x for x in done('Lea Muster') if x!='tutref'])==1); zu(m); tab(m,'neu'); ok('Häkchen ist noch da',m.locator('[data-schritt][aria-checked="true"]').count()==1,m.locator('[data-schritt]').first.evaluate('x=>x.outerHTML.slice(0,200)'))
    # ---- Konto löschen steht bei «Dein Konto» ----
    profil(m,'konto'); m.click('#del'); m.wait_for_timeout(300); ok('Rückfrage, ganz zu sehen',m.evaluate("(()=>{const r=document.querySelector('#sure').getBoundingClientRect();return document.activeElement.id==='no-del'&&r.top>=0&&r.bottom<=document.querySelector('.cta').getBoundingClientRect().top})()")); snap(m,'ln_loeschen'); m.click('#no-del'); ok('Abbrechen',m.locator('#sure').is_hidden() and m.locator('#del').is_visible()); zu(m)
    # ---- alle Breiten ----
    sql("update public.profiles set new_until=private.today()+50,role='globaladmin',roles='{coach,admin}' where name='Ben Coach'"); aal2(c,True)
    for w,h in ((320,568),(360,740),(390,844)):
        s=phone(b,w,h); login(s,'coach@x.ch'); s.wait_for_timeout(300); profil(s)
        for k in ('tel','reiter','push','konto'): falte(s,k); ok(f'{w}: {k} passt',s.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.klapp>span')].every(x=>x.scrollWidth<=x.clientWidth)")); r=s.evaluate(f"(()=>{{const b=document.querySelector('#kl-{k}').getBoundingClientRect();return [b.top>=0,b.bottom<=document.querySelector('.cta').getBoundingClientRect().top]}})()"); ok(f'{w}: Balken {k} bleibt im Bild',all(r),r); snap(s,f'ln_{w}_{k}')
        zu(s); voll=len(tabs(s))
        if w==320:
            profil(s,'reiter')
            for k in ('ref','ordner',*(['lernen'] if NEU else []),'neu'): (tipp(s,k) if an(s,k) else None); s.wait_for_timeout(400)
            ok('alle aus: noch sechs Reiter',tabs(s)==['Start','Training','Kalender','Info','Kontakt','Admin'],(voll,tabs(s))); snap(s,'ln_320_sechs'); zu(s)
        s.context.close()
    ok('keine Fehler in der Konsole',not errs,errs[:5]); b.close()

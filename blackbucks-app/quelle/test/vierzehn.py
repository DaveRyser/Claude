# Schritt 14: Push-Nachrichten in der App. Einschalten im Profil und auf der Startseite, Testnachricht, Push beim Event,
# Anzeige durch den Hintergrund-Teil (sw.js), Abmelden entfernt das Handy. Die Funktion «push» läuft mit Deno, die Push-Dienste ersetzt test/pushdienst.mjs.
from gemeinsam import *
import json,time,urllib.request,urllib.error,signal
Q=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PP=int(os.environ.get('PORT','8124'))+40; DP=PP+1; ORIGIN=B.split('/blackbucks')[0].rstrip('/') if '/blackbucks' in B else B.rstrip('/')
env={**os.environ,'NO_PROXY':'127.0.0.1','no_proxy':'127.0.0.1'}
plog=lambda:json.load(urllib.request.urlopen(f'http://127.0.0.1:{PP}/log'))
def fire():
    q=urllib.request.Request(f'http://127.0.0.1:{DP}/',data=b'{}',method='POST',headers={'x-push-key':sql("select cron_key from private.push_config"),'content-type':'application/json'})
    return json.load(urllib.request.urlopen(q,timeout=60))
# Ersetzt im Browser die Erlaubnis und das Abo beim Push-Dienst. Das Abo kommt vom Ersatz-Dienst, mit echten Schlüsseln.
STUB="""(()=>{const L=localStorage,D='%s';let perm=L.getItem('t-perm')||'default';
 Object.defineProperty(Notification,'permission',{get:()=>perm,configurable:true});
 Notification.requestPermission=async()=>{perm=L.getItem('t-answer')||'granted';L.setItem('t-perm',perm);return perm;};
 const mk=x=>({endpoint:x.endpoint,options:{applicationServerKey:new Uint8Array(x.key).buffer},toJSON:()=>({endpoint:x.endpoint,keys:x.keys}),unsubscribe:async()=>{L.removeItem('t-sub');return true;}});
 PushManager.prototype.subscribe=async function(o){const d=await window.neuesAbo(D+'-'+Date.now());const x={endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth},key:[...new Uint8Array(o.applicationServerKey)]};L.setItem('t-sub',JSON.stringify(x));return mk(x);};
 PushManager.prototype.getSubscription=async function(){const s=L.getItem('t-sub');return s?mk(JSON.parse(s)):null;};})();"""
# Beim echten Handy holt der Browser das Abo selbst, nicht die Seite. Die Seite dürfte den Dienst gar nicht erreichen (Schutznetz), darum holt es hier der Test.
def stub(g,dev): g.context.expose_function('neuesAbo',lambda n:json.load(urllib.request.urlopen(f'http://127.0.0.1:{PP}/neu/{n}'))); g.context.add_init_script(STUB%dev); g.context.grant_permissions(['notifications'],origin=ORIGIN); g.reload(); g.wait_for_selector('#nav:not([hidden])')
dienst=subprocess.Popen(['node',Q+'/test/pushdienst.mjs'],env={**env,'PUSHPORT':str(PP)})
deno=subprocess.Popen([Q+'/node_modules/.bin/deno','run','--node-modules-dir=none','--allow-net','--allow-env','--allow-read','--allow-sys','--no-prompt',Q+'/supabase/push.ts'],
    env={**env,'SUPABASE_DB_URL':f'postgres://postgres@127.0.0.1:{os.environ["PGPORT"]}/postgres','DENO_SERVE_ADDRESS':f'tcp:127.0.0.1:{DP}','DENO_NO_UPDATE_CHECK':'1',
         'DENO_DIR':'/tmp/deno-blackbucks','DENO_CERT':os.path.expanduser('~/.ccr/ca-bundle.crt')})
try:
  with sync_playwright() as p:
    b=browser(p); send=lambda g:g.click('form [type=submit]'); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); k=phone(b); reg(k,'k@x.ch','Kim Coach','11'); m=phone(b); reg(m,'m@x.ch','Peter Test','7')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29; update public.profiles set role='coach',roles='{coach}',done='{tutcoach}' where number=11")
    sql(f"update private.push_config set test_prefix='http://127.0.0.1:{PP}/'")
    sql("update public.trainings set decision = 'abgesagt' where starts_at < now() + interval '2 days'") # sonst käme zwischen 11 und 12 Uhr eine echte Erinnerung dazu
    for g,dev in ((a,'a'),(k,'k'),(m,'m')): stub(g,dev)
    ok('Hintergrund-Teil ist da',m.evaluate("navigator.serviceWorker.ready.then(r=>r.active.scriptURL)").endswith('/sw.js'))
    # ---- noch nicht eingerichtet: kein Hinweis, im Profil steht es ----
    ok('ohne Schlüssel: kein Hinweis auf der Startseite',m.locator('#h-push').count()==0)
    tab(m,'kontakt'); m.click('#profil'); falte(m,'push'); m.wait_for_timeout(800)
    ok('Profil: noch nicht eingerichtet','noch nicht eingerichtet' in m.inner_text('#p-push') and m.locator('#push-sw').is_hidden()); m.click('#close'); drin(m)
    for _ in range(90):
        try: fire(); break
        except Exception: time.sleep(1)
    ok('die Funktion legt die Schlüssel an',len(sql("select coalesce(vapid_public,'') from private.push_config"))==87)
    # ---- Startseite: einmal fragen ----
    for g in (k,m): g.reload(); drin(g); tab(g,'start'); g.wait_for_timeout(900)
    ok('Hinweis auf der Startseite',m.locator('#h-push').count()==1 and 'Kein Training mehr vergessen' in main(m)); snap(m,'vz_start',True)
    m.click('#hp-x'); ok('Später: weg',m.locator('#h-push').count()==0); m.reload(); drin(m); tab(m,'start'); m.wait_for_timeout(900); ok('und bleibt weg',m.locator('#h-push').count()==0)
    k.click('#hp-on'); k.wait_for_timeout(1200); ok('Coach schaltet ein',k.locator('#h-push').count()==0 and 'eingeschaltet' in toast(k))
    kid=sql("select id from public.profiles where number=11"); mid=sql("select id from public.profiles where number=7")
    ok('Handy des Coachs gespeichert',sql(f"select count(*) from private.push_subs where user_id='{kid}'")=='1')
    # ---- Profil: einschalten, Testnachricht ----
    tab(m,'kontakt'); m.click('#profil'); m.wait_for_timeout(500); ok('«Aus» steht schon auf dem zugeklappten Balken',m.inner_text('#kn-push')=='Aus'); falte(m,'push'); m.wait_for_selector('#push-sw:not([hidden])'); ok('Profil: Schalter aus',not m.is_checked('#push-on') and 'Aus:' in m.inner_text('#push-sw'))
    m.locator('label:has(#push-on)').click(); m.wait_for_timeout(1500)
    ok('eingeschaltet, mit Erklärung',m.is_checked('#push-on') and f'Um {push_uhr()} erinnert dich die App' in m.inner_text('#push-sw') and 'Dazu kommen Nachrichten zu Events' in m.inner_text('#push-sw') and 'Als Admin' not in m.inner_text('#push-sw') and sql(f"select count(*) from private.push_subs where user_id='{mid}'")=='1')
    ok('auf dem Balken steht jetzt «Ein»',m.inner_text('#kn-push')=='Ein'); m.click('#push-test'); ok('Testnachricht unterwegs','etwa einer Minute' in toast(m)); m.click('#push-test'); ok('nicht zweimal in einer Minute','Warte eine Minute' in toast(m)); snap(m,'vz_profil',True)
    r=fire(); got=[e for e in plog() if e.get('inhalt')]
    ok('Peter bekommt die Testnachricht, richtig verschlüsselt',r['sent']==1 and len(got)==1 and (got[0]['inhalt']['body'].startswith('Push-Nachrichten sind eingeschaltet') or got[0]['inhalt']['title']=='Push-Nachrichten sind eingeschaltet'),(r,got))
    # ---- Anzeige: der Hintergrund-Teil zeigt die Nachricht mit Titel, Text und App-Bild ----
    cdp=m.context.new_cdp_session(m); regs=[]; cdp.on('ServiceWorker.workerRegistrationUpdated',lambda e:regs.extend(e['registrations'])); cdp.send('ServiceWorker.enable'); m.wait_for_timeout(800)
    rid=[x['registrationId'] for x in regs if x['scopeURL'].endswith('/blackbucks-app/')][0]
    cdp.send('ServiceWorker.deliverPushMessage',{'origin':ORIGIN,'registrationId':rid,'data':json.dumps({'title':'Blackbucks App | meld dich an!','body':'Hey Peter, melde dich noch für das Training an! Mir fröiie üs uf di!','tag':'t1'})}); m.wait_for_timeout(1200)
    n=m.evaluate("navigator.serviceWorker.ready.then(r=>r.getNotifications()).then(l=>l.map(x=>({t:x.title,b:x.body,i:x.icon,g:x.badge})))")
    ok('Nachricht erscheint mit App-Bild',len(n)==1 and n[0]['t']=='Blackbucks App | meld dich an!' and 'Mir fröiie üs uf di!' in n[0]['b'] and n[0]['i'].endswith('/icon-192.png') and n[0]['g'].endswith('/badge-96.png'),n)
    m.click('#close'); drin(m)
    # ---- Event mit Push-Nachricht ----
    tab(k,'kalender'); k.click('#plus'); k.click('[data-neu=event]'); k.wait_for_selector('#pon',state='attached')
    k.fill('#title','Grillabend'); k.fill('#day',D(6)); k.fill('#time','18:00'); k.fill('#place','Neufeld')
    k.locator('label:has(#pon)').click(); k.wait_for_timeout(200)
    ok('Push: Vortag 11:00, Text vorgeschlagen',k.input_value('#pday')==D(5) and k.input_value('#ptime')=='11:00' and k.input_value('#ptext').startswith('Nicht vergessen: Grillabend') and 'Kommt am' in k.inner_text('#ph-when'))
    k.fill('#ptext','Bring Grillgut mit!'); k.fill('#pday',D(7)); k.wait_for_timeout(100); ok('nach dem Event: Hinweis','nach dem Event' in k.inner_text('#ph-when'))
    send(k); k.wait_for_timeout(500); ok('und speichert nicht','spätestens' in k.inner_text('form'))
    k.fill('#pday',D(5)); snap(k,'vz_event',True); send(k); k.wait_for_selector('form',state='detached'); k.wait_for_timeout(500)
    ok('Event mit Push gespeichert',sql("select push_text||' '||to_char(push_at at time zone 'Europe/Zurich','HH24:MI') from public.events where title='Grillabend'")=='Bring Grillgut mit! 11:00')
    eid=sql("select id from public.events where title='Grillabend'")
    def aendern(): tab(k,'kalender'); k.wait_for_timeout(1500); k.locator(f'[data-ev="{eid}"]').first.click(); k.click(f'#ea{eid}'); k.wait_for_selector('form')
    aendern(); ok('Ändern: die geplante Nachricht steht drin',k.is_checked('#pon') and [k.input_value(x) for x in ('#pday','#ptime','#ptext')]==[D(5),'11:00','Bring Grillgut mit!']); k.click('#close'); drin(k)
    sql("update public.events set push_at=now()-interval '1 minute' where title='Grillabend'"); urllib.request.urlopen(f'http://127.0.0.1:{PP}/leer')
    r=fire(); got=sorted(e['inhalt']['title']+'/'+e['inhalt']['body'] for e in plog() if e.get('inhalt'))
    ok('verschickt an Coach und Peter (beide in Black, beide mit Push)',r['sent']==2 and got in (['Blackbucks App | Grillabend/Bring Grillgut mit!']*2,['Grillabend/Bring Grillgut mit!']*2),(r,got))
    aendern(); ok('danach: nur noch wann und was',k.locator('#pon').count()==0 and 'Push-Nachricht verschickt' in k.inner_text('form') and 'Bring Grillgut mit!' in k.inner_text('form')); snap(k,'vz_verschickt',True); k.click('#close'); drin(k)
    # ---- Admins erfahren, wenn sich jemand neu anmeldet (ab Schritt 23, ab Schritt 24 bei jeder Person) ----
    ADM='Als Admin erfährst du auch, wenn sich jemand neu anmeldet.'; sql("update public.profiles set done=array_append(done,'tutadmin') where number=29"); a.reload(); drin(a); tab(a,'start'); a.wait_for_selector('#h-push')
    ok('Karte am Start: Admins lesen es dort',(ADM in a.inner_text('#h-push'))==schritt23(),a.inner_text('#h-push')); snap(a,'vz_admin_karte',True); a.click('#hp-on'); a.wait_for_timeout(1200)
    tab(a,'kontakt'); a.click('#profil'); falte(a,'push'); a.wait_for_selector('#push-sw:not([hidden])'); ok('und im Profil',a.is_checked('#push-on') and (ADM in a.inner_text('#push-sw'))==schritt23(),a.inner_text('#push-sw')); snap(a,'vz_admin_profil',True); a.click('#close'); drin(a)
    if schritt23():
        def neu(mail,name):
            n=phone(b); signup(n,mail); n.fill('#code','nur-fuer-den-test'); n.fill('#name',name); n.locator('label:has(input[value="black"])').click(); n.click('[type=submit]'); n.wait_for_selector('#w-weg'); n.context.close()
            urllib.request.urlopen(f'http://127.0.0.1:{PP}/leer'); r=fire(); return r['sent'],[(e['id'][0],e['inhalt']['title'],e['inhalt']['body']) for e in plog() if e.get('inhalt')]
        r=neu('n1@x.ch','Nina Neu'); ok('erste neue Person: Nachricht nur auf dem Handy des Admins',r==(1,[('a','Neue Anmeldung','Jemand möchte dem Verein beitreten. Schau in der App unter Admin nach.')]),r)
        r=neu('n2@x.ch','Nico Beispiel'); ok('zweite kurz danach',r==((1,[('a','Neue Anmeldung','2 Personen warten auf deine Freigabe. Schau in der App unter Admin nach.')]) if schritt24() else (0,[])),r)
        # Nach 10 Minuten ohne Tippen meldet sich die App selbst ab. Die Nachrichten kommen trotzdem, erst «Abmelden» beendet sie.
        a.evaluate("localStorage.setItem('bb-zuletzt',String(Date.now()-3*36e5));document.dispatchEvent(new Event('visibilitychange'))"); a.wait_for_selector('#to-signup')
        if not schritt24(): sql("update private.push_queue set created_at=now()-interval '11 minutes'")
        r=neu('n3@x.ch','Rita Probe'); ok('von selbst abgemeldet: die Nachricht kommt trotzdem',r[0]==1 and [x[:2] for x in r[1]]==[('a','Neue Anmeldung')],r)
    # ---- Ausschalten und Abmelden ----
    tab(m,'kontakt'); m.click('#profil'); falte(m,'push'); m.wait_for_selector('#push-sw:not([hidden])'); m.locator('label:has(#push-on)').click(); m.wait_for_timeout(1200)
    ok('ausgeschaltet: Handy weg',not m.is_checked('#push-on') and sql(f"select count(*) from private.push_subs where user_id='{mid}'")=='0'); m.click('#close'); drin(m)
    tab(k,'kontakt'); k.click('#profil'); falte(k,'konto'); k.click('#out'); k.wait_for_selector('#to-signup')
    ok('Abmelden: das Handy bekommt nichts mehr für dieses Konto',sql(f"select count(*) from private.push_subs where user_id='{kid}'")=='0')
    login(k,'k@x.ch'); k.wait_for_timeout(1500); ok('wieder angemeldet: Push geht von selbst wieder',sql(f"select count(*) from private.push_subs where user_id='{kid}'")=='1')
    # ---- iPhone im Browser statt vom Home-Bildschirm ----
    c=b.new_context(viewport={'width':390,'height':844},user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',locale='de-CH')
    c.add_init_script("delete window.PushManager;"); i=c.new_page(); i.on('pageerror',lambda e:errs.append(str(e))); i.goto(B+'blackbucks-app/'); login(i,'m@x.ch')
    tab(i,'kontakt'); i.click('#profil'); falte(i,'push'); i.wait_for_timeout(800); ok('iPhone: nur vom Home-Bildschirm','Home-Bildschirm' in i.inner_text('#p-push') and i.locator('#push-sw').is_hidden())
    ok('Datenschutz nennt die Push-Dienste','Push-Dienste' in i.evaluate("document.querySelector('#tpl-ds')?.innerHTML||document.body.innerHTML"))
    ok('keine Fehler im Browser',not errs,errs)
finally:
    for pr in (deno,dienst): pr.send_signal(signal.SIGTERM)

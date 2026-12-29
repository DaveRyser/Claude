# Wie oft die App von selbst nachlädt: alle 20 Sekunden, solange jemand sie braucht, und einmal pro Minute, wenn zwei Minuten niemand getippt hat.
# Was jemand selbst tut und das Öffnen der App laden sofort. Die anderen Tests bauen die App mit kürzeren Zeiten, dieser hier mit denen, die online gelten. Die Uhr läuft dafür schneller.
from gemeinsam import *
HIER=os.path.dirname(os.path.abspath(__file__)); cfg=os.environ['W']+'/takt.json'; json.dump({'url':B.rstrip('/'),'key':'test','idle':3600000},open(cfg,'w'))
subprocess.run(['node','build.mjs',os.environ['WWW']+'/takt'],check=True,cwd=HIER+'/..',env={**os.environ,'CFG':cfg})
sql("delete from public.trainings where starts_at<now()+interval '26 hours'") # damit die Anmeldung zum nächsten Training offen ist, egal um welche Zeit der Test läuft
with sync_playwright() as p:
    b=browser(p); m=phone(b); reg(m,'lea@x.ch','Lea Muster','12'); w=phone(b); signup(w,'nina@x.ch'); w.fill('#code','nur-fuer-den-test'); w.fill('#name','Nina Neu'); w.fill('#number','44'); w.locator('label:has(input[value="black"])').click(); w.click('[type=submit]'); w.wait_for_selector('#w-weg')
    def oeffne(mail,bis):
        g=b.new_context(viewport={'width':390,'height':844},has_touch=True,locale='de-CH',timezone_id='Europe/Zurich').new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.n=0
        def zaehl(r): g.n+='/rpc/overview' in r.url
        g.on('request',zaehl); g.clock.install(); g.goto(B+'takt/'); g.fill('#email',mail); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector(bis); g.wait_for_timeout(600); return g
    def zeiten(g,sek): # nach wie vielen Sekunden lädt sie jeweils?
        l=[]
        for s in range(1,sek+1):
            n=g.n; g.clock.run_for(1000)
            if s%5==0: g.wait_for_timeout(15)
            if g.n>n: l.append(s)
        return l
    ab=lambda l:[y-x for x,y in zip(l,l[1:])]
    nah=lambda l,soll:bool(l) and all(abs(x-soll)<=1 for x in l)
    g=oeffne('lea@x.ch','#nav:not([hidden])'); g.touchscreen.tap(195,5); l=zeiten(g,118); ok('solange jemand die App braucht: alle 20 Sekunden',len(l) in (5,6) and nah(ab(l),20),l)
    zeiten(g,60); l=zeiten(g,240); ok('zwei Minuten ohne Tippen: nur noch jede Minute',len(l) in (4,5) and nah(ab(l),60),l)
    g.clock.run_for(30000); n=g.n; g.touchscreen.tap(195,5); g.clock.run_for(1200); g.wait_for_timeout(150); ok('beim nächsten Tippen lädt sie gleich',g.n==n+1,(n,g.n)); l=zeiten(g,62); ok('und dann wieder alle 20 Sekunden',len(l)==3 and nah(ab(l),20),l)
    n=g.n; g.locator('main article button[aria-label="Dabei"]').first.click(); g.wait_for_timeout(500); ok('wer antwortet, sieht es sofort',g.n==n+1 and g.locator('main article button[aria-label="Dabei"][aria-pressed=true]').count()==1,(n,g.n))
    zeiten(g,200); n=g.n; g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(300); ok('beim Öffnen lädt sie sofort',g.n>=n+1,(n,g.n)); l=zeiten(g,45); ok('und das Öffnen zählt wie Tippen',len(l)==2 and nah(ab(l),20),l)
    # Wer auf die Freigabe wartet, tippt nicht. Auch dort geht es von selbst weiter.
    w=oeffne('nina@x.ch','#w-weg'); zeiten(w,130); sql('select private.aufnehmen(user_id) from private.antraege'); zeiten(w,62); w.wait_for_selector('#nav:not([hidden])'); ok('nach der Freigabe geht es spätestens nach einer Minute weiter',True)
    ok('keine Fehler im Browser',errs==[],errs); b.close()

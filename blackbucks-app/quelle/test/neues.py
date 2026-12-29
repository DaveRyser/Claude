# Roter Punkt bei allem, was auf der Startseite neu ist (teile/neues.js): Mitteilungen, das nächste Training, Events und Ref-Einsätze. Einmal angesehen ist er weg.
# Braucht keinen eigenen Schritt. Läuft mit jeder Datenbank ab Schritt 18.
from gemeinsam import *
P=lambda g:[x.get_attribute('data-rp') for x in g.locator('#app [data-rp]').all()]
start=lambda g:'neues' in (g.get_attribute('#n-start','class') or '')
def neu(g): g.reload(); g.wait_for_selector('#nav:not([hidden])'); g.wait_for_timeout(500)
def ev(titel,tage,**k):
    o=dict(kind='event',team='black',teams='{black}',place='Clubhaus'); o.update(k)
    return int(sql(f"insert into public.events (title,starts_at,signup_until,{','.join(o)}) values ('{titel}',(private.today()+{tage}+time '19:00') at time zone 'Europe/Zurich',private.today()+{tage},{','.join(repr(v) for v in o.values())}) returning id").split('\n')[0])
def tr(tage,ort='Neufeld'): return int(sql(f"insert into public.trainings (team,teams,starts_at,ends_at,place) values ('black','{{black}}',(private.today()+{tage}+time '19:30') at time zone 'Europe/Zurich',(private.today()+{tage}+time '21:00') at time zone 'Europe/Zurich','{ort}') returning id").split('\n')[0])
def mt(titel): return int(sql(f"insert into private.notices (title,text) values ('{titel}','Text') returning id").split('\n')[0])
def zeig(g,q): g.locator(q).first.evaluate("e=>e.scrollIntoView({block:'center'})"); g.wait_for_timeout(1400) # im Bild, länger als eine Sekunde
def weg(g): g.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
def da(g): g.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
with sync_playwright() as p:
    saison_weit(); b=browser(p); a=phone(b); aal2(a,True); reg(a,'a@x.ch','Gina Global','29'); m=phone(b); reg(m,'m@x.ch','Lea Muster','12'); n=phone(b); reg(n,'n@x.ch','Nico Beispiel','21')
    sql("update public.profiles set role='globaladmin' where number=29; update public.profiles set created_at=now()-interval '90 days', done='{tutcoach,tutadmin,saison,tutref}'; delete from public.trainings; delete from public.events; delete from private.notices")
    t1=tr(5); t2=tr(8); e1=ev('Fondue',10); e2=ev('Kino',20); e3=ev('Bowling',30); m1=mt('Alt')
    for g in (a,m,n): g.evaluate("localStorage.removeItem('bb-gesehen')"); neu(g)
    # ---- Das erste Mal: alles gilt als bekannt ----
    ok('am Anfang kein einziger Punkt',all(P(g)==[] and not start(g) for g in (a,m,n)))
    k=m.evaluate("JSON.parse(localStorage.getItem('bb-gesehen'))"); ok('gemerkt sind nur Kennungen und Prüfsummen, kein Text',set(k)=={'wer','k'} and {f'm{m1}',f't{t1}',f't{t2}',f'e{e1}'}<=set(k['k']) and all(re.fullmatch('[0-9a-z]{1,8}',v) for v in k['k'].values()),k)
    # ---- Neues kommt dazu: ohne Neuladen, jedes an seinem Ort ----
    m2=mt('Halle offen'); t0=tr(2); e0=ev('Teamessen',6); e9=ev('Gameday Basel',90,kind='gameday'); tick(m); m.wait_for_timeout(200)
    ok('Punkte bei Mitteilung, Training und Event',P(m)==[f'm{m2}',f't{t0}',f'e{e0}'],P(m)); ok('das weit entfernte Event: eine Zeile zum Kalender',m.inner_text('#ev-neu').strip()=='Neu im Kalender: Gameday Basel',main(m)[:600]); ok('auf der Startseite selbst hat der Reiter keinen Punkt',not start(m)); snap(m,'np_start',True)
    ok('für Screenreader steht «Neu» dabei',m.locator('#app [data-rp][aria-label=Neu]').count()==3 and m.locator('#app [data-rp][role=img]').count()==3); klein=m.evaluate("[...document.querySelectorAll('#ev-neu')].map(b=>b.getBoundingClientRect().height)"); ok('gross genug zum Tippen',klein[0]>=44,klein)
    # ---- Angesehen heisst: eine Sekunde lang im Bild ----
    m.evaluate('scrollTo(0,0)'); m.wait_for_timeout(1500); m.click('#n-info'); m.wait_for_timeout(300); ok('auf einem anderen Reiter: ein Punkt bei «Start», weil unten noch Neues steht',start(m) and m.get_attribute('#n-start','aria-label')=='Start, es gibt Neues'); snap(m,'np_leiste')
    m.click('#n-start'); m.wait_for_timeout(300); x=P(m); ok('die Mitteilung oben ist gesehen, das Event weiter unten noch nicht',f'm{m2}' not in x and f'e{e0}' in x,x)
    zeig(m,f'#e{e0}'); ok('beim Anschauen bleibt der Punkt stehen',f'e{e0}' in P(m)); neu(m); x=P(m); ok('beim nächsten Öffnen ist er weg',f'e{e0}' not in x and f'm{m2}' not in x and m.locator('#ev-neu').count()==1,x)
    zeig(m,f'#tr{t0}'); m.click('#n-info'); m.click('#n-start'); m.wait_for_timeout(300); ok('Training auch gesehen, nur die Zeile zum Kalender bleibt',P(m)==[] and m.locator('#ev-neu').count()==1,P(m))
    m.click('#ev-neu'); m.wait_for_timeout(300); r=m.evaluate(f"(()=>{{const r=document.getElementById('e{e9}').getBoundingClientRect();return [r.top,r.bottom,innerHeight]}})()"); ok('die Zeile führt zum neuen Event, dort ist der Punkt',m.inner_text('h1')=='Kalender' and 0<=r[0]<r[1]<=r[2] and P(m)==[f'e{e9}'],(r,P(m))); snap(m,'np_kalender'); m.wait_for_timeout(1300)
    ok('gesehen, also auch kein Punkt mehr bei «Start»',not start(m)); m.click('#n-start'); m.wait_for_timeout(300); ok('und die Zeile ist weg',P(m)==[] and m.locator('#ev-neu').count()==0)
    # ---- Etwas ändert: neuer Punkt bei Zeit, Ort und Absage, nicht beim Text ----
    sql(f"update public.events set about='Bring etwas mit.' where id={e0}"); tick(m); ok('neuer Text: kein Punkt',P(m)==[],P(m)); sql(f"update public.events set starts_at=starts_at+interval '1 hour' where id={e0}"); tick(m); ok('neue Zeit: Punkt',P(m)==[f'e{e0}'],P(m))
    zeig(m,f'#e{e0}'); neu(m); sql(f"update public.events set cancelled=true where id={e0}; update public.trainings set place='Allmend' where id={t0}"); tick(m); ok('abgesagt, und das Training an einem anderen Ort: zwei Punkte',P(m)==[f't{t0}',f'e{e0}'],P(m))
    # ---- Antippen: gleich weg ----
    m.click(f'#e{e0}'); m.wait_for_timeout(200); ok('aufgeklappt: kein Punkt mehr',P(m)==[f't{t0}'] and m.get_attribute(f'#e{e0}','aria-expanded')=='true',P(m)); m.click(f'#v{t0}-1'); m.wait_for_timeout(900); ok('zugesagt: auch beim Training weg',P(m)==[],P(m)); neu(m); ok('und bleibt weg',P(m)==[])
    # ---- Das nächste Training rückt nach: nichts Neues. Ausser es hat geändert. ----
    sql(f"delete from public.trainings where id={t0}"); tick(m); ok('das nächste rückt nach, ohne Punkt',m.locator(f'#tr{t1}').count()==1 and P(m)==[],P(m)); sql(f"update public.trainings set starts_at=starts_at+interval '30 minutes' where id={t2}; delete from public.trainings where id={t1}"); tick(m); ok('dieses hat eine neue Zeit: mit Punkt',P(m)==[f't{t2}'],P(m)); zeig(m,f'#tr{t2}')
    # ---- App zu und wieder offen: Gesehenes ist weg, ohne dass die Seite neu lädt ----
    ok('noch da',P(m)==[f't{t2}']); weg(m); da(m); m.wait_for_timeout(500); ok('nach dem Zurückkommen weg',P(m)==[],P(m))
    m5=mt('Kurz gesehen'); m.click('#n-info'); tick(m); ok('neue Mitteilung, während ein anderer Reiter offen ist: Punkt bei «Start»',start(m)); m.click('#n-start'); m.wait_for_timeout(250); weg(m); m.wait_for_timeout(1300); da(m); m.wait_for_timeout(200); ok('was keine Sekunde im Bild war, bleibt neu',P(m)==[f'm{m5}'] and f'm{m5}' not in m.evaluate("Object.keys(JSON.parse(localStorage.getItem('bb-gesehen')).k)"),P(m)); m.wait_for_timeout(1300); weg(m); da(m); m.wait_for_timeout(200); ok('nach dem Zurückkommen eine Sekunde im Bild: gesehen, ohne dass die Seite neu lädt',P(m)==[],P(m)); neu(m); ok('und bleibt weg',P(m)==[])
    # ---- Mehrere Mitteilungen: Der Punkt steht auch vor «weitere Mitteilungen» ----
    neu(n); n.evaluate('scrollTo(0,0)'); n.wait_for_timeout(1400); neu(n); m6=mt('Eins'); m7=mt('Zwei'); tick(n); ok('oben die neueste mit Punkt, darunter ein Punkt vor «weitere Mitteilungen»',P(n)[:1]==[f'm{m7}'] and n.locator('#m-alle .rp').count()==1,P(n)); snap(n,'np_stapel')
    n.wait_for_timeout(1400); neu(n); ok('die obere ist gesehen, die zweite noch nicht',f'm{m7}' not in P(n) and n.locator('#m-alle .rp').count()==1); n.click('#m-alle'); n.wait_for_timeout(200); ok('aufgeklappt hat sie den Punkt',f'm{m6}' in P(n),P(n)); zeig(n,f'#mx-{m6}'); neu(n); ok('danach nichts mehr',not [x for x in P(n) if x[0]=='m'] and n.locator('#m-alle .rp').count()==0,P(n))
    n.evaluate('scrollTo(0,document.body.scrollHeight)'); n.wait_for_timeout(1500); neu(n); n.wait_for_timeout(1300); neu(n); zeig(n,'#ev-neu') if n.locator('#ev-neu').count() else None; n.click('#n-kalender'); [zeig(n,f'[data-rp="{x}"]') for x in P(n)]; n.wait_for_timeout(300); ok('alles angesehen: kein Punkt bei «Start»',not start(n))
    m8=mt('Weg damit'); tick(n); ok('neue Mitteilung: Punkt bei «Start»',start(n)); sql(f"delete from private.notices where id={m8}"); tick(n); ok('gelöscht: der Punkt ist auch weg',not start(n))
    # ---- Was jemand selbst erstellt oder ändert, ist für ihn nicht neu, für alle anderen schon ----
    m.click('#n-start'); neu(a); vor=P(a); tab(a,'admin',zu=True); a.click('#b-notes'); a.wait_for_selector('#ntitel'); a.fill('#ntitel','Von Gina'); a.click('#new-note [type=submit]'); a.wait_for_timeout(1300); a.click('#n-start'); a.wait_for_timeout(500)
    ok('Gina sieht bei ihrer eigenen Mitteilung keinen Punkt','Von Gina' in main(a) and P(a)==vor,(vor,P(a))); tick(m); ok('Lea schon','Von Gina' in main(m) and P(m)[0][0]=='m',P(m)); m.wait_for_timeout(1200); neu(m); ok('Lea hat sie gesehen',P(m)==[],P(m))
    # ---- Ein Ref-Einsatz: neu eingeteilt gibt einen Punkt, eine Antwort von jemand anderem nicht ----
    ID=lambda s:int(sql(s).split('\n')[0]); r1=ID("insert into private.ref_einsaetze (team,title,day,place) values ('black','Turnier',private.today()+4,'Hardhof') returning id"); s1=ID(f"insert into private.ref_spiele (einsatz_id,at,name) values ({r1},'10:00','Spiel 1') returning id")
    sql(f"insert into private.ref_slots (spiel_id,pos,user_id) select {s1},case number when 12 then 1 else 2 end,id from public.profiles where number in (12,21)"); tick(m); ok('neuer Ref-Einsatz: Punkt',P(m)==[f'r{r1}'],P(m)); zeig(m,f'#rf{r1}'); snap(m,'np_ref'); neu(m); ok('gesehen',P(m)==[])
    sql(f"update private.ref_slots set answer=true,answered_at=now() where spiel_id={s1} and pos=2"); tick(m); ok('Nico sagt zu: für Lea nichts Neues',P(m)==[],P(m)); sql(f"update private.ref_spiele set at='11:30' where id={s1}"); tick(m); ok('ihr Spiel beginnt später: Punkt',P(m)==[f'r{r1}'],P(m)); zeig(m,f'#rf{r1}'); neu(m)
    # ---- Ein anderes Konto auf dem gleichen Handy: beginnt ohne Punkte, vom ersten bleibt nichts liegen ----
    mt('Für alle'); out(m); login(m,'n@x.ch'); m.wait_for_timeout(700); ok('Nico auf dem Handy von Lea: keine Punkte',P(m)==[]); k=m.evaluate("JSON.parse(localStorage.getItem('bb-gesehen'))"); ok('gespeichert ist nur noch sein Konto',k['wer']==sql("select id from public.profiles where number=21"))
    # ---- Kein Speicher im Browser: Die App läuft, einfach ohne Punkte beim Öffnen ----
    z=b.new_context(viewport={'width':390,'height':844},locale='de-CH',timezone_id='Europe/Zurich').new_page(); z.on('pageerror',lambda e:errs.append(str(e))); z.add_init_script("const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='bb-gesehen')throw new Error('voll');return s.call(this,k,v)}"); z.goto(B+'blackbucks-app/'); login(z,'m@x.ch'); z.wait_for_timeout(900); ok('Speicher voll: keine Punkte, kein Fehler',P(z)==[]); m9=mt('Doch noch'); tick(z); ok('Neues in dieser Zeit hat trotzdem einen Punkt',P(z)==[f'm{m9}'],P(z)); z.wait_for_timeout(1300); z.click('#n-info'); z.click('#n-start'); z.wait_for_timeout(300); ok('und verschwindet auch',P(z)==[],P(z))
    ok('keine Fehler im Browser',not errs,errs)

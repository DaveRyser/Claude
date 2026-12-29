# Der Grundkurs (teile/kurs.js, teile/brett.js): in «Neu» unter dem zweiten Button und für alle unter «Info».
# Läuft mit jeder Datenbank ab Schritt 6. Vor Schritt 7 merkt sie sich nichts und es gibt kein «Neu», dann gibt es den Kurs ohne Fortschritt.
# Ob Texte und Spielzüge in sich stimmen, prüft test/kursdaten.mjs. Videos und Bilder hochladen prüft test/kursmedien.py.
import subprocess
from gemeinsam import *
Q=lambda name:json.loads(subprocess.check_output(['node','--input-type=module','-e',f"const m=await import(process.argv[1]);console.log(JSON.stringify(m.{name}))",'file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','teile','kursdaten.js')],text=True))
LEKTIONEN,BEGRIFFE,OFFENSE,DEFENSE,ROUTEN,ZONEN,FILM,SPIELZUEGE=[Q(x) for x in ('LEKTIONEN','BEGRIFFE','OFFENSE','DEFENSE','ROUTEN','ZONEN','FILM','SPIELZUEGE')]; KEYS=[l[0] for l in LEKTIONEN]; NAMEN=[l[1] for l in LEKTIONEN]; ZUEGE=[p for g in SPIELZUEGE for p in g[2]]
N=len(KEYS); VON=f'von {N} Lektionen erledigt'; KACHELN=['Routen','Offense','Defense','Spielzüge','Zonen']
mit7=sql("select count(*) from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='done'")=='1'
h1=lambda g:g.inner_text('h1').replace('\n',' '); fokus=lambda g:g.evaluate('document.activeElement.id'); an=lambda g:g.evaluate("document.querySelector('#nav [aria-current]')?.id"); druck=lambda g,q:g.get_attribute(q,'aria-pressed')=='true'; segs=lambda g:g.locator('main .seg button').all_inner_texts()
erledigt=lambda:sql("select array_to_string(done,',') from public.profiles where name='Nora Neu'").split(','); fertig=lambda:sorted(x[4:] for x in erledigt() if x.startswith('kurs'))
wo=lambda g:g.evaluate("Object.fromEntries([...document.querySelectorAll('[data-kf]')].map(e=>[e.dataset.kf,e.getAttribute('transform')]))"); satz=lambda g:g.inner_text('.ku-satz'); play=lambda g:g.inner_text('#ku-play')
# Wer schaut wohin? Anfang und Ende der blauen Linie, als Name der Figur oder «ball»
BLICK="""()=>{const z=s=>s.match(/-?[\\d.]+/g).map(Number),d=z(document.querySelector('.ku-linie').getAttribute('d')),o=[...document.querySelectorAll('[data-kf]')].map(g=>[g.dataset.kf,...z(g.getAttribute('transform'))]);o.push(['ball',...z(document.querySelector('.ku-ball').getAttribute('transform'))]);const bei=(x,y)=>o.find(e=>Math.hypot(e[1]-x,e[2]-y)<.3)?.[0];return [bei(d[0],d[1]),bei(d[2],d[3])]}"""
# Steht auf jeder Figur ihr Name, schwarz auf Gold oder Weiss?
FELD='.ku-brett:not(.ku-zk)' # das Spielfeld, nicht die Karte der Zonen darüber
SCHRIFT="[...document.querySelectorAll('.ku-brett [data-kf] text')].every(t=>t.textContent&&getComputedStyle(t).fill==='rgb(0, 0, 0)'&&t.getBoundingClientRect().width>4)"
glatt=lambda t:t.replace('\xa0',' ') # zwischen Zahl und Einheit bricht die Zeile nicht
NEU=schritt33(); KURS='Lernen' if NEU else 'Info' # Ab Schritt 33 steht der Kurs im Reiter «Lernen», davor in Info. Bei «Neu» bleibt er.
def kurs(g,k='info'): (tab(g,'lernen'),g.click('#le-kurs')) if k=='info' and NEU else (tab(g,k),g.click('#seg-kurs')); g.wait_for_timeout(100)
def neu_zeichnen(g): # die Datenbank ändert etwas (jedes Mal eine andere Nummer), die App holt es im Hintergrund und zeichnet «Neu» neu. «Info» zeichnet sie nie von selbst neu.
    g.evaluate("document.querySelector('#app main').dataset.alt=1"); sql("update public.profiles set number=number+1 where name='Nora Neu'"); g.wait_for_function("!document.querySelector('#app main').dataset.alt",timeout=20000); g.wait_for_timeout(150)
def ganz_da(g): r=g.locator(FELD).bounding_box(); return r['y']>=-1 and r['y']+r['height']<=g.locator('#nav').bounding_box()['y']+1
def pruefe(g,z,i): # ein Spielzug oder eine Coverage: jeder Schritt, jede Position, wohin sie schaut, und die Figuren sind antippbar
    fehl=[]; R=list(z['rolle'])
    if not druck(g,'#kr-'+z['start']) or g.locator(FELD+' rect').count()!={0:0,1:1,2:4,3:4}[z.get('zonen',0)]: fehl.append(('Position oder Räume',i))
    for j,ph in enumerate(z['ph']):
        g.click(f'#kp-{j}')
        if satz(g)!=ph[2] or not druck(g,f'#kp-{j}') or play(g) not in ('Abspielen','Nochmals abspielen') or not g.evaluate(SCHRIFT): fehl.append(('Schritt',i,j,satz(g)))
        for k in R:
            g.click('#kr-'+k); soll=[e for e in z['blick'][k] if e[0]<=ph[1]+.001][-1][1]
            if g.evaluate(BLICK)!=[k,soll] or not all(t in glatt(g.inner_text('#ku-karte')) for t in z['rolle'][k]): fehl.append(('Blick',i,j,k,g.evaluate(BLICK),soll))
    g.click('#kp-0'); g.locator(f'[data-kf="{R[-1]}"]').click()
    if not druck(g,'#kr-'+R[-1]) or z['rolle'][R[-1]][0]!=g.inner_text('#ku-karte h3'): fehl.append(('Figur antippen',i))
    return fehl
with sync_playwright() as p:
    b=browser(p); a=phone(b); aal2(a,True); reg(a,'a@x.ch','Gina Global','29'); m=phone(b); reg(m,'m@x.ch','Lea Muster','12'); n=phone(b); reg(n,'n@x.ch','Nora Neu','40'); sql("update public.profiles set role='globaladmin',roles='{}' where number=29"); W0='neu' if mit7 else 'info'
    if mit7: sql("update public.profiles set done='{tutcoach,tutadmin}' where number=29; update public.profiles set new_until=(now() at time zone 'Europe/Zurich')::date+60 where name='Nora Neu'"); n.reload(); n.wait_for_selector('#n-neu')
    # ---- «Neu»: zwei Buttons, zuerst die ersten Schritte wie bisher ----
    if mit7:
        tab(n,'neu'); ok('«Neu» beginnt mit «Erste Schritte», daneben der Grundkurs',segs(n)==['Erste Schritte','Grundkurs'] and druck(n,'#seg-start') and not druck(n,'#seg-kurs') and n.locator('[data-schritt]').count()==5 and 'Tage bleibt dieser Reiter noch da' in main(n)); snap(n,'ku_neu',True)
        n.click('#ku-los'); ok('die goldene Karte ganz unten führt in den Kurs',druck(n,'#seg-kurs') and fokus(n)=='seg-kurs' and n.evaluate('scrollY')==0 and main(n).split('\n')[2:]!=[] and VON in main(n) and n.inner_text('#ku-weiter')=='Kurs beginnen')
        ok('und sagt, wo er später steht',f'Nach den 60 Tagen findest du ihn unter «{KURS}».' in main(n)); n.click('#seg-start'); ok('zurück zu den ersten Schritten',druck(n,'#seg-start') and n.locator('[data-schritt]').count()==5); n.click('#seg-kurs')
    else: kurs(n); ok('vor Schritt 7: Kurs ohne Fortschritt',n.locator('#ku-weiter').count()==0 and 'erledigt' not in main(n))
    ok('Übersicht: fünf Kacheln und vierzehn Zeilen, ein Quiz gibt es nicht mehr',n.locator('.ku-drei button').all_inner_texts()==KACHELN and len(KEYS)==14 and 'Quiz' not in main(n) and [x.get_attribute('data-ku') for x in n.locator('[id^=ku-][data-ku]:not(#ku-weiter)').all()]==KEYS); snap(n,'ku_start',True); ok('alles gross genug zum Tippen',not small(n),small(n))
    # ---- der Reihe nach durch alle Lektionen ----
    n.click('#ku-weiter' if mit7 else '#ku-spiel'); s=[]
    for i in range(N):
        q='#ku-next' if i<N-1 else '#ku-alle'; s.append((h1(n),head(n).split(' | ')[-1],n.inner_text(q),n.locator('#ku-ok').count(),small(n),n.evaluate('scrollY'))); snap(n,f'ku_{i+1}',True); n.click(q); n.wait_for_timeout(60)
    ok('vierzehn Lektionen der Reihe nach, jede beginnt oben',[x[0] for x in s]==NAMEN and [x[1] for x in s]==[f'Grundkurs, Lektion {i} von {N}' for i in range(1,N+1)] and all(x[5]==0 for x in s),s); ok('darunter immer der Weg zur nächsten, am Schluss zu allen Lektionen',[x[2] for x in s]==['Nächste Lektion: '+t for t in NAMEN[1:]]+['Alle Lektionen'] and n.locator('.ku-drei').count()==1 and n.evaluate('scrollY')==0 and fokus(n)=='seg-kurs',[x[2] for x in s]); ok('abhaken kann man jede, auch Spielzüge und Begriffe, sobald sich die Datenbank etwas merkt',{x[3] for x in s}=={1 if mit7 else 0}); ok('alles gross genug zum Tippen',not any(x[4] for x in s),[x[4] for x in s])
    n.click('#ku-regeln'); n.click('#back'); ok('zurück führt in die Übersicht',h1(n)==('Neu im Team' if mit7 else 'Info') and druck(n,'#seg-kurs'))
    n.click('#ku-material'); x=main(n); li=' '.join(n.locator('main li').all_inner_texts()); ok('Material: Flaggengurt und Mundschutz nimmt der Verein mit, sie stehen auf keiner Liste',x.count('Flaggengurt und Mundschutz nehmen wir vom Verein mit.')==2 and 'gurt' not in li.lower() and 'Mundschutz' not in li,x); n.click('#back')
    n.click('#ku-gameday'); x=main(n); ok('Gameday: nichts von Flaggengurt, Mundschutz und Lizenz, im Huddle spricht der QB oder der Defense Captain',not any(w in x for w in ('gurt','Mundschutz','Lizenz')) and 'Im Huddle spricht nur der QB oder der Defense Captain.' in x,x); n.click('#back')
    # ---- Routen: neun Wege, ein Punkt läuft ab ----
    PUNKT="(t=>t.match(/[\\d.]+/g).map(Number))(document.querySelector('.ku-brett circle').getAttribute('transform'))"; ZIEL=lambda i:[ROUTEN[i][3][-1][0]*10,245-ROUTEN[i][3][-1][1]*11]
    n.click('#kd-routen'); ok('Routen: neun zur Wahl, die Slant ist schon fertig gezeichnet',n.locator('[data-kw]').all_inner_texts()==[r[0] for r in ROUTEN] and druck(n,'#kw-1') and n.evaluate(PUNKT)==ZIEL(1) and segs(n)==['Routen','Offense','Defense'],n.evaluate(PUNKT))
    n.click('#kw-7'); x=n.evaluate(PUNKT); n.wait_for_timeout(400); y=n.evaluate(PUNKT); ok('antippen: läuft gleich los',n.inner_text('.ku-kopf h2')=='Post' and druck(n,'#kw-7') and x!=y and fokus(n)=='kw-7',(x,y)); n.wait_for_timeout(2600); e=n.evaluate(PUNKT); ok('und endet am richtigen Ort',all(abs(u-v)<.2 for u,v in zip(e,ZIEL(7))),(e,ZIEL(7))); r=n.locator('.ku-brett').bounding_box(); ok('das ganze Feld ist im Bild',r['y']>=0 and r['y']+r['height']<=n.locator('#nav').bounding_box()['y']+1,r); n.click('#ku-play'); n.wait_for_timeout(250); ok('nochmals zeigen',n.evaluate(PUNKT)!=e)
    # ---- Offense und Defense: jeder Spielzug, jeder Schritt, jede Position ----
    for art,L in (('offense',OFFENSE),('defense',DEFENSE)):
        n.evaluate('scrollTo(0,0)'); n.click('#ks-'+art); ok(f'{art}: vier zur Wahl, der Fokus bleibt auf dem Wechsel',h1(n)==art.capitalize() and fokus(n)=='ks-'+art and n.locator('[data-kw]').all_inner_texts()==[x['n'] for x in L]); fehl=[]
        for i,z in enumerate(L):
            n.click(f'#kw-{i}'); n.wait_for_timeout(120)
            if play(n)!='Anhalten' or glatt(n.inner_text('.ku-kopf h2'))!=f"{z['n']}: {z['u']}": fehl.append(('läuft nicht los, oder falscher Titel',i))
            fehl+=pruefe(n,z,i)
        ok(f'{art}: alle Schritte, Blicke und Aufgaben stimmen, die Namen stehen auf den Figuren',not fehl,fehl)
    # ---- Abspielen, anhalten, Zeitlupe ----
    n.evaluate('scrollTo(0,0)'); n.click('#ks-offense'); ok('gewechselt: wieder von vorne, steht still',druck(n,'#kw-0') and play(n)=='Abspielen' and druck(n,'#kr-QB')); n.click('#ku-play'); n.wait_for_timeout(300); x=wo(n); n.wait_for_timeout(1500); y=wo(n); ok('läuft',play(n)=='Anhalten' and x!=y); n.click('#ku-play'); x=wo(n); n.wait_for_timeout(400); ok('angehalten',play(n)=='Abspielen' and wo(n)==x)
    n.click('#kp-3'); n.click('#ku-play'); n.wait_for_function("document.querySelector('#ku-play').textContent==='Nochmals abspielen'",timeout=8000); n.click('#ku-play'); n.wait_for_timeout(200); ok('am Schluss beginnt es wieder von vorne',play(n)=='Anhalten' and druck(n,'#kp-0'))
    def dauer(): n.click('#kp-1'); t=dt.datetime.now(); n.click('#ku-play'); n.wait_for_function("document.querySelector('#kp-2').getAttribute('aria-pressed')==='true'",timeout=20000); n.click('#ku-play'); return (dt.datetime.now()-t).total_seconds()
    x=dauer(); n.click('#ku-lang'); y=dauer(); ok('Zeitlupe ist deutlich langsamer',druck(n,'#ku-lang') and y>x*1.5,(x,y))
    # ---- Zeichnet die App im Hintergrund neu, bleibt alles, wie es war ----
    n.click('#kw-1'); n.click('#kp-2'); n.click('#kr-S'); n.click('#kl-ku1'); ok('Balken klappt auf',n.is_visible('#kb-ku1') and 'Gegen Cover 3' in glatt(n.inner_text('#kb-ku1'))); x=(wo(n),satz(n),n.inner_text('#ku-karte'),n.inner_text('#kb-ku1')); mit7 and neu_zeichnen(n); ok('Spielzug, Schritt, Position, Zeitlupe und offener Balken bleiben',(wo(n),satz(n),n.inner_text('#ku-karte'),n.inner_text('#kb-ku1'))==x and druck(n,'#kw-1') and druck(n,'#kp-2') and druck(n,'#kr-S') and druck(n,'#ku-lang') and n.is_visible('#kb-ku1')); n.click('#kl-ku0'); ok('immer nur ein Balken ist offen',n.is_visible('#kb-ku0') and not n.is_visible('#kb-ku1'))
    if mit7: n.click('#kp-0'); n.click('#ku-play'); neu_zeichnen(n); x=wo(n); n.wait_for_timeout(700); ok('läuft gerade etwas, läuft es weiter',play(n)=='Anhalten' and wo(n)!=x and not druck(n,'#kp-3')); n.click('#ku-play');
    # ---- weniger Bewegung ----
    m.emulate_media(reduced_motion='reduce'); kurs(m); m.click('#kd-defense'); m.click('#kw-2'); ok('weniger Bewegung eingestellt: Standbild statt Film',play(m)=='Abspielen' and druck(m,'#kp-1')); m.evaluate('scrollTo(0,0)'); m.click('#ks-routen'); m.click('#kw-8'); ok('auch bei den Routen',m.evaluate(PUNKT)==ZIEL(8),m.evaluate(PUNKT)); m.emulate_media(reduced_motion='no-preference')
    # ---- Zonen: Karte, fünf Zonen, und zu jedem Schritt wo und wie man hinschaut ----
    kurs(n,W0); n.click('#kd-defense'); n.click('#ku-zonen'); ok('von Defense geht es weiter zu den Zonen',h1(n)=='Zonen' and fokus(n)=='back' and n.locator('.ku-wahl [data-kw]').all_inner_texts()==[f"{i+1}\n{z['n']}" for i,z in enumerate(ZONEN)] or n.locator('.ku-wahl [data-kw]').all_inner_texts()==[f"{i+1}{z['n']}" for i,z in enumerate(ZONEN)],n.locator('.ku-wahl [data-kw]').all_inner_texts()); fehl=[]
    HELL="[...document.querySelectorAll('.ku-zk g[data-kw]')].filter(g=>!g.querySelector('rect').hasAttribute('opacity')).map(g=>g.querySelector('text').textContent)"; QBLICK="""()=>{const d=document.querySelector('.ku-qb').getAttribute('d');if(!d)return null;const z=s=>s.match(/-?[\\d.]+/g).map(Number),e=z(d);return [...document.querySelectorAll('[data-kf]')].find(g=>{const [x,y]=z(g.getAttribute('transform'));return Math.hypot(x-e[2],y-e[3])<.3;})?.dataset.kf}"""
    for i,z in enumerate(ZONEN):
        n.click(f'#kw-{i}'); n.wait_for_timeout(120)
        if play(n)!='Anhalten' or glatt(n.inner_text('.ku-kopf h2'))!=f"{z['n']}: {z['u']}" or set(n.evaluate(HELL))!={str(i+1)} or n.locator(FELD+' rect[opacity="0.42"]').count()!=1 or 'Deine Zone' not in n.locator(FELD+' svg').text_content() or not all(t in glatt(main(n)) for _,t in z['karte']): fehl.append(('Kopf, Karte oder Raum',i,n.evaluate(HELL)))
        for j,ph in enumerate(z['ph']):
            n.click(f'#kp-{j}'); soll=[e for e in z['blick'][z['start']] if e[0]<=ph[1]+.001][-1][1]; qb=[e for e in z['qb'] if e[0]<=ph[1]+.001][-1][1] if ph[1]<z['wurf'][1] else None
            if satz(n)!=ph[2] or n.inner_text('.ku-blick')!='Blick: '+ph[3] or [druck(n,f'#kz-{k}') for k in range(5)]!=[k==j for k in range(5)] or n.evaluate(BLICK)!=[z['start'],soll] or n.evaluate(QBLICK)!=qb or not n.evaluate(SCHRIFT): fehl.append(('Schritt',i,j,satz(n),n.evaluate(BLICK),soll,n.evaluate(QBLICK),qb))
            if not all(t in glatt(n.inner_text(f'#kz-{j}')) for t in ph[3:]): fehl.append(('Tabelle',i,j,n.inner_text(f'#kz-{j}')))
    ok('Zonen: jeder Schritt mit Ort und Anleitung, der eigene Raum ist hell, auch auf der Karte',not fehl,fehl); snap(n,'ku_zonen',True)
    n.locator('.ku-zk [data-kw="2"]').first.click(); n.wait_for_timeout(900); ok('Zone auf der Karte antippen',druck(n,'#kw-2') and fokus(n)=='kw-2' and play(n)=='Anhalten' and ganz_da(n)); n.locator('#kz-4').scroll_into_view_if_needed(); n.click('#kz-3'); n.wait_for_timeout(900); ok('Schritt in der Tabelle antippen: das Feld kommt ins Bild und zeigt ihn',druck(n,'#kp-3') and play(n)=='Abspielen' and ganz_da(n) and satz(n)==ZONEN[2]['ph'][3][2])
    x=(wo(n),satz(n)); mit7 and neu_zeichnen(n); ok('bleibt beim Neuzeichnen',(wo(n),satz(n))==x and druck(n,'#kw-2') and druck(n,'#kz-3'))
    # ---- Film: dreimal der gleiche Spielzug. Zuerst ist alles hell und der Ball im Ring, dann nur eine Person, dann nur die Defense ----
    n.evaluate('scrollTo(0,0)'); n.click('#back'); n.click('#ku-film'); ok('Film: beginnt still vor dem Snap, drei Durchgänge mit Nummer, keine Wege',h1(n)=='Film schauen' and play(n)=='Abspielen' and druck(n,'#kp-0') and [x.replace('\n','') for x in n.locator('.ku-wahl [data-kw]').all_inner_texts()]==[f"{i+1}{z['n']}" for i,z in enumerate(FILM)] and n.locator(FELD+' path[stroke-dasharray]').count()==0); fehl=[]
    BLASS="[...document.querySelectorAll('.ku-brett [data-kf][opacity]')].map(g=>g.dataset.kf).sort().join()"; RING="(()=>{const r=document.querySelector('.ku-ring');if(!r)return null;const z=e=>e.getAttribute('transform').match(/-?[\\d.]+/g).map(Number).slice(0,2).join(),o=[...document.querySelectorAll('[data-kf]')].find(g=>z(g)===z(r));return z(document.querySelector('.ku-ball'))===z(r)?'ball':o?.dataset.kf})()"
    for i,z in enumerate(FILM):
        n.click(f'#kw-{i}'); n.wait_for_timeout(120); alles='ball' in z['fokus']
        if play(n)!='Anhalten' or glatt(n.inner_text('.ku-kopf h2'))!=f"{z['n']}: {z['u']}": fehl.append(('Kopf',i))
        for j,ph in enumerate(z['ph']):
            n.click(f'#kp-{j}'); soll=','.join(sorted(k for k in z['f'] if not alles and k not in z['fokus'])); r=n.evaluate(RING)
            if satz(n)!=ph[2] or n.evaluate(BLASS)!=soll or r!=(z['fokus'][0] if len(z['fokus'])==1 else None) or (n.locator('.ku-ball[opacity]').count()==0)!=alles: fehl.append(('Schritt',i,j,satz(n),n.evaluate(BLASS),soll,r))
    ok('Film: jeder Schritt mit Satz, und hell ist nur, worauf man schaut',not fehl,fehl); n.click('#kl-ku2'); ok('darunter, worauf man auf jeder Position achtet','Hüfte vom Verteidiger' in n.inner_text('#kb-ku2')); snap(n,'ku_film',True); n.evaluate('scrollTo(0,0)')
    # ---- Spielzüge: Liste mit Bildern, jeder läuft gleich los ----
    n.click('#back'); n.click('#kd-offense'); n.click('#ku-spielzuege'); ok('von Offense geht es weiter zu den Spielzügen: fünfzehn, in sechs Gruppen, jeder mit Bild',h1(n)=='Spielzüge' and n.locator('main h2').all_inner_texts()==[g[0] for g in SPIELZUEGE] and [glatt(x) for x in n.locator('[data-zug]').all_inner_texts()]==[f"{z['n']}\n{z['k']}" for z in ZUEGE] and n.locator('[data-zug] svg').count()>=30 and len(ZUEGE)==15 and 'Trips und Bunch' in main(n),n.locator('[data-zug]').all_inner_texts()); snap(n,'ku_zuege',True); n.click('#kg-0'); fehl=[]
    for i,z in enumerate(ZUEGE):
        n.wait_for_timeout(120)
        if h1(n)!=z['n'] or glatt(head(n)).split(' | ')[-1]!='Spielzug '+z['u'] or play(n)!='Anhalten' or z['d'] not in glatt(main(n)) or n.evaluate('scrollY') or fokus(n)!='back': fehl.append(('Kopf',i,h1(n),head(n),play(n)))
        fehl+=pruefe(n,z,i); snap(n,f'ku_zug_{i}',True)
        if i<len(ZUEGE)-1:
            if n.inner_text('#ku-zug-next')!='Nächster Spielzug: '+ZUEGE[i+1]['n']: fehl.append(('Weiter',i))
            n.click('#ku-zug-next')
    ok('alle fünfzehn Spielzüge: Schritte, Positionen, Blicke und Aufgaben stimmen',not fehl,fehl); n.click('#ku-zug-alle'); ok('am Schluss zurück zur Liste',h1(n)=='Spielzüge')
    zug=lambda t:next(i for i,z in enumerate(ZUEGE) if z['n']==t); LAUF=f"kg-{zug('Lauf mit Motion')}"; n.locator('#'+LAUF).scroll_into_view_if_needed(); n.wait_for_timeout(100); y=n.evaluate('scrollY'); n.click('#'+LAUF); n.click('#kp-2'); x=(h1(n),wo(n)); mit7 and neu_zeichnen(n); ok('ein Spielzug bleibt beim Neuzeichnen offen',(h1(n),wo(n))==x and x[0]=='Lauf mit Motion' and druck(n,'#kp-2')); n.click('#back'); ok('zurück: in der Liste am gleichen Ort',h1(n)=='Spielzüge' and y>0 and abs(n.evaluate('scrollY')-y)<=2 and fokus(n)==LAUF,(y,n.evaluate('scrollY'),fokus(n))); n.click('#back'); ok('nochmals zurück: Übersicht',druck(n,'#seg-kurs') and fokus(n)=='kd-offense',fokus(n))
    m.emulate_media(reduced_motion='reduce'); kurs(m); m.click('#kd-spielzuege'); m.click(f"#kg-{zug('Reverse')}"); ok('weniger Bewegung eingestellt: auch hier zuerst das Standbild',h1(m)=='Reverse' and play(m)=='Abspielen' and druck(m,'#kp-1')); m.emulate_media(reduced_motion='no-preference')
    # ---- Begriffe mit Suche ----
    kurs(n,W0); n.click('#ku-begriffe'); gl=lambda:n.locator('#ku-gl dt').all_inner_texts(); ok('alle Begriffe',gl()==[x[0] for x in BEGRIFFE]); n.fill('#ku-find','FLAG'); ok('Suche in Name und Text, gross oder klein',gl()==[x[0] for x in BEGRIFFE if 'flag' in ' '.join(x).lower()] and 'Sack' in gl(),gl()); n.fill('#ku-find','<b>xy</b>'); ok('nichts gefunden, und der Text ist harmlos',gl()==[] and '«<b>xy</b>» gibt es hier nicht' in main(n) and n.locator('#ku-gl b').count()==0); n.fill('#ku-find','cover'); mit7 and neu_zeichnen(n); ok('die Suche bleibt beim Neuzeichnen',n.input_value('#ku-find')=='cover' and gl()==[x[0] for x in BEGRIFFE if 'cover' in ' '.join(x).lower()]); snap(n,'ku_begriffe'); n.fill('#ku-find',''); ok('leer: wieder alle',len(gl())==len(BEGRIFFE));
    # ---- abhaken: gespeichert bei der Person, neben den ersten Schritten ----
    if mit7:
        tab(n,'neu'); n.locator('[data-schritt]').first.click(); n.wait_for_timeout(400); x=erledigt(); n.click('#seg-kurs'); n.click('#ku-weiter'); n.click('#ku-ok'); n.wait_for_timeout(400); ok('Lektion erledigt: gespeichert, der erste Schritt auch',len(x)==1 and erledigt()==x+['kursspiel'] and druck(n,'#ku-ok') and n.inner_text('#ku-ok')=='Erledigt' and fokus(n)=='ku-ok',fertig())
        n.click('#back'); ok('Übersicht: eine erledigt, weiter mit Material','1\n'+VON in main(n) and n.inner_text('#ku-weiter')=='Weiter mit Material' and 'Erledigt: ' in n.locator('#ku-spiel').text_content() and 'Erledigt: ' not in n.locator('#ku-material').text_content()); n.click('#ku-weiter'); ok('und dorthin geht es',h1(n)=='Material')
        unter=lambda g:(tab(g,'start'),g.wait_for_timeout(150),g.evaluate("document.querySelector('#app h1').nextElementSibling.textContent"))[2]
        for k in KEYS[1:-1]: n.click('#ku-ok'); n.wait_for_timeout(250); n.click('#ku-next'); n.wait_for_timeout(60)
        ok('dreizehn von vierzehn: noch nicht Pro',fertig()==sorted(KEYS[:-1]) and h1(n)=='Begriffe' and unter(n)=='',(fertig(),unter(n))); kurs(n,'neu'); ok('es fehlen die Begriffe',f'{N-1}\n'+VON in main(n) and n.inner_text('#ku-weiter')=='Weiter mit den Begriffen' and 'steht auf der Startseite «Pro»' in main(n)); n.click('#ku-weiter'); n.click('#ku-ok'); n.wait_for_function("document.querySelector('#toast').textContent.includes('«Pro»')",timeout=5000)
        ok('alle vierzehn: die App sagt es gleich',fertig()==sorted(KEYS) and '«Pro»' in n.inner_text('#toast'),(fertig(),n.inner_text('#toast'))); n.click('#ku-alle'); ok('in der Übersicht steht es auch, dafür kein Weiter mehr',f'{N}\n'+VON in main(n) and 'Du bist Pro' in n.inner_text('#ku-pro') and n.locator('#ku-weiter').count()==0 and n.evaluate('scrollY')==0); snap(n,'ku_fertig',True)
        ok('Startseite: «Pro» unter dem Namen',unter(n)=='Pro',unter(n)); snap(n,'ku_name'); ALLE='{'+','.join('kurs'+k for k in KEYS)+',tutcoach,tutadmin}'
        for ro,rollen_,soll in (('globaladmin','{}','Globaladmin Pro'),('coach','{coach}','Coach Pro'),('coach','{coach,vorstand}','Coach Pro, Vorstand')): sql(f"update public.profiles set role='{ro}',roles='{rollen_}',done='{ALLE}' where number=29"); a.reload(); a.wait_for_selector('#nav:not([hidden])'); a.wait_for_timeout(300); x=unter(a); ok(f'mit Bezeichnung: {soll}',x==soll,x); snap(a,'ku_name_'+ro)
        sql("update public.profiles set role='globaladmin',roles='{}',done='{tutcoach,tutadmin}' where number=29"); a.reload(); a.wait_for_selector('#nav:not([hidden])'); a.wait_for_timeout(300); ok('ohne den Kurs bleibt nur die Bezeichnung',unter(a)=='Globaladmin',unter(a)); kurs(n,'neu')
        z=phone(b,360); login(z,'n@x.ch'); kurs(z,'neu'); ok('steht auch auf einem anderen Gerät',f'{N}\n'+VON in main(z)); z.click('#ku-strafen'); z.click('#ku-ok'); z.wait_for_timeout(500); ok('doch nicht erledigt: wieder weg',fertig()==sorted(set(KEYS)-{'strafen'}) and not druck(z,'#ku-ok') and z.inner_text('#ku-ok')=='Lektion erledigt'); z.close(); n.wait_for_function("document.querySelector('#app main').innerText.startsWith('Erste Schritte\\nGrundkurs\\n13\\n')",timeout=20000); ok('das andere Handy merkt es von selbst',n.inner_text('#ku-weiter')=='Weiter mit Strafen' and n.locator('#ku-pro').count()==0); ok('und ist nicht mehr Pro',unter(n)=='',unter(n)); kurs(n,'neu')
        n.click('#ku-strafen'); n.route('**/rpc/**',lambda r:r.abort()); n.click('#ku-ok'); n.wait_for_timeout(700); ok('ohne Netz: Haken springt zurück','Verbindung' in n.inner_text('#toast') and not druck(n,'#ku-ok') and 'strafen' not in fertig()); n.unroute('**/rpc/**'); n.click('#back'); ok('der Kurs selber geht auch ohne Netz',h1(n)=='Neu im Team')
        tab(n,'start'); tab(n,'neu'); ok('von einem anderen Reiter zurück: wieder bei «Erste Schritte»',druck(n,'#seg-start') and n.locator('[data-schritt][aria-checked=true]').count()==1)
    # ---- «Info»: für alle, auch ohne «Neu» ----
    tab(m,'info'); ok('Info: drei Buttons',segs(m)==['Verein','Verband','Weiteres' if NEU else 'Grundkurs'] and 'Neu' not in tabs(m)); kurs(m); ok('Grundkurs ohne den Hinweis auf die 60 Tage',(NEU or druck(m,'#seg-kurs')) and '60 Tagen' not in main(m) and m.locator('.ku-drei button').count()==5 and (not mit7 or '0\n'+VON in main(m))); m.locator('#ku-gameday').scroll_into_view_if_needed(); m.wait_for_timeout(100); y=m.evaluate('scrollY'); m.click('#ku-gameday'); ok('Lektion beginnt oben, der Reiter bleibt',m.evaluate('scrollY')==0 and an(m)==('n-lernen' if NEU else 'n-info') and h1(m)=='Gameday'); m.click('#back'); ok('zurück: wieder dort, wo man war',y>0 and abs(m.evaluate('scrollY')-y)<=2 and fokus(m)=='ku-gameday',(y,m.evaluate('scrollY'))); m.click('#ku-gameday'); m.locator('[data-app=ref]').click(); m.wait_for_timeout(300); ok('Verweis zu den Refkursen',h1(m)=='Refkurse')
    tab(a,'info'); a.wait_for_timeout(300); x=a.locator('#stift').count(); kurs(a); ok('Admins: der Stift ist beim Verein, nicht beim Kurs',x==(1 if mit7 else 0) and a.locator('#stift').count()==0)
    # ---- nach den 60 Tagen: «Neu» ist weg, der Kurs und der Fortschritt bleiben ----
    if mit7:
        kurs(n,'neu'); n.click('#ku-regeln'); sql("update public.profiles set new_until=(now() at time zone 'Europe/Zurich')::date-1 where name='Nora Neu'"); n.wait_for_selector('#n-neu',state='detached',timeout=20000); n.wait_for_timeout(200); ok('mitten in einer Lektion: weiter geht es auf Start',an(n)=='n-start' and 'Hey Nora' in head(n)); kurs(n); ok(f'in «{KURS}» steht alles noch da','13\n'+VON in main(n) and n.inner_text('#ku-weiter')=='Weiter mit Strafen' and '60 Tagen' not in main(n))
        out(n); login(n,'m@x.ch'); kurs(n); ok('andere Person am gleichen Handy: eigener Fortschritt','0\n'+VON in main(n))
    # ---- schmale Handys, auch mit allen Reitern ----
    if mit7: sql("update public.profiles set new_until=(now() at time zone 'Europe/Zurich')::date+30 where number=29")
    for w,h in ((320,568),(360,740)):
        g=phone(b,w,h); login(g,'a@x.ch'); g.wait_for_timeout(300); kurs(g,W0); snap(g,f'ku_{w}',True); eng=[('Übersicht',x) for x in small(g)]
        for k in KEYS:
            g.click('#ku-'+k); snap(g,f'ku_{w}_{k}',True); eng+=[(k,x) for x in small(g)+g.evaluate("[...document.querySelectorAll('#app button')].filter(b=>b.offsetParent&&b.scrollWidth>b.clientWidth+1).map(b=>'abgeschnitten: '+b.innerText)")]; g.evaluate('scrollTo(0,0)')
            for i in (6,9,10,14) if k=='spielzuege' else (): g.click(f'#kg-{i}'); snap(g,f'ku_{w}_zug{i}',True); eng+=[(ZUEGE[i]['n'],x) for x in small(g)]; g.evaluate('scrollTo(0,0)'); g.click('#back'); g.evaluate('scrollTo(0,0)')
            g.click('#back')
        tab(g,'info'); r=[x.bounding_box() for x in g.locator('main .seg button').all()]; ok(f'Breite {w}: alles passt, gross genug und nichts abgeschnitten, «Info» hat drei Buttons in einer Reihe',not eng and len({x['y'] for x in r})==1 and len(r)==3,eng or r); g.close()
    ok('keine Fehler in der App',not errs,errs)

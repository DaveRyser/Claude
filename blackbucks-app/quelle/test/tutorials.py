# Version 28: vier Tutorials (alle, Coach, Admin, Ref-App). Keines kommt einem anderen in die Quere, jede Person sieht jedes von selbst nur einmal, auf allen Handys zusammen.
from gemeinsam import *
drin=lambda g:g.wait_for_selector('#nav:not([hidden]):not([inert])')
DONE=lambda n:sql(f"select array_to_string(done,',') from public.profiles where number={n}").split(',')
karten=lambda g:g.evaluate("['h-coach','h-admin','h-push'].filter(i=>document.getElementById(i)).join()")
an=lambda g:g.inner_text('#nav [aria-current]').strip()
def konto(g): tab(g,'kontakt'); g.click('#profil'); falte(g,'konto')
def frisch(g): g.reload(); drin(g); g.wait_for_timeout(600)
# Zu Beginn wählt man kurz oder lang. Vorgewählt ist kurz.
# Vor Schritt 23 fehlt Admins die Folie zu neuen Leuten, dann sind es im kurzen nur zwei.
WENIG=lambda name:2 if re.search('Admin|Globaladmin',name) and not schritt23() else 3
def wahl(g,name,N,lang=True):
    t0=g.inner_text('#app'); ok(f'{name}: kurz oder lang, {WENIG(name)} oder {N} Schritte',[x.get_attribute('aria-label') for x in g.locator('[data-tw]').all()]==[f'Kurzes Tutorial, {WENIG(name)} Schritte',f'Langes Tutorial, {N} Schritte'] and g.get_attribute('#tw-kurz','aria-checked')=='true' and '%%' not in t0,t0[:300])
    if lang: g.click('#tw-lang'); ok(f'{name}: lang gewählt',g.get_attribute('#tw-lang','aria-checked')=='true' and g.get_attribute('#tw-kurz','aria-checked')=='false')
def kurz(g,name,N,titel):
    wahl(g,name+' kurz',N,False); da=[]
    while True:
        g.click('#tut-go'); g.wait_for_timeout(200); da.append(g.inner_text('h1').replace('\n',' ')); ok(f'{name} kurz {len(da)}',bildfehler(g)==[] and '%%' not in g.inner_text('#app') and g.locator(f'[aria-label="Schritt {len(da)} von {WENIG(name)}"]').count()==1)
        if g.inner_text('#tut-go')!='Weiter': break
    ok(f'{name} kurz: {titel}',da==titel,da)
# alle Folien ansehen: Fortschritt, Reiter unten, das Beispielbild (gemeinsam.py), keine Lücken im Text
TEXT={}; WEG={}; VON={} # VON: wie die Karten auf den Folien gebaut sind
def folien(g,name,reiter,bild=None):
    N=len(reiter); wahl(g,name,N); da=[]; WEG[name]=g.inner_text('#app')
    for i in range(1,N+1):
        g.click('#tut-go'); g.wait_for_timeout(250); t=g.inner_text('#app'); TEXT[name]=TEXT.get(name,'')+t; WEG[name]+=t; aus=bildfehler(g); da.append(an(g)); VON.setdefault(g.inner_text('h1').replace('\n',' '),[bau(g,'.buehne article',n) for n in range(g.locator('.buehne article').count())])
        ok(f'{name} {i}: {g.inner_text("h1")!r}'.replace('\\n',' '),g.locator(f'[aria-label="Schritt {i} von {N}"]').count()==1 and '%%' not in t and 'undefined' not in t and aus==[] and g.locator('#nav[inert]').count()==1 and g.evaluate('document.documentElement.scrollWidth<=innerWidth') and g.inner_text('#tut-go')==('Weiter' if i<N else 'Los geht’s'),(aus,t[-160:]))
        if bild: snap(g,f'{bild}{i}')
    # Steht der Reiter unter «Mehr», leuchtet «Mehr». Das sagt die Begrüssung oder die erste Folie dazu, einmal. In der Ref-App nicht.
    mehr=[NAME[k] for k in unterMehr(g)]; soll=['Mehr' if r in mehr else r for r in reiter]; ok(f'{name}: unten leuchtet der passende Reiter',da==soll,(da,soll))
    ok(f'{name}: sagt einmal, was unter «Mehr» steht',all(WEG.get(name,'').count(f'«{r}» steht unter «Mehr».')==(r in mehr and not name.endswith('Ref-App')) for r in set(reiter)),WEG.get(name))
M=['Start','Training','Kalender','Info','Kontakt','Ref','Profil']; K=['Training']*3+['Start']+['Training']*2+['Kalender','Ordner']; R=['Ref']*6
if schritt33(): M.insert(6,'Lernen'); K+=['Ordner','Lernen'] # dazu «Übungen zusammenstellen» und «Filmstudy vorbereiten»
with sync_playwright() as p:
    b=browser(p); A=['Admin']*(8 if schritt32() else 7 if schritt27() else 6 if schritt23() else 5)
    if schritt25(): K.insert(5,'Training') # dazu «Resultate und Stats»
    GA=['Admin']*(3 if schritt30() else 2 if schritt29() else 1) # die Folien, die nur ein Globaladmin sieht
    m=phone(b); signup(m,'m@x.ch'); join(m,'Mia Weiss','7'); m.wait_for_selector('#tut-go'); snap(m,'tu_m0',True); folien(m,'Alle',M,'tu_m'); m.click('#tut-go'); drin(m); m.wait_for_timeout(500); ok('danach auf dem Start, keine Karte','Hey Mia' in head(m) and karten(m)=='',karten(m))
    # ---- Die Beispiele sind gebaut wie die echten Karten. Ändert sich dort etwas, muss es auch auf den Folien ankommen. ----
    if schritt33():
        TAG="time '19:30') at time zone 'Europe/Zurich'"; sql(f"delete from public.trainings; delete from public.events; insert into public.trainings (team,teams,starts_at,ends_at,place) values ('black','{{black}}',(private.today()+3+{TAG},(private.today()+3+time '21:00') at time zone 'Europe/Zurich','Neufeld'),('black','{{black}}',(private.today()+5+{TAG},(private.today()+5+time '21:00') at time zone 'Europe/Zurich','Neufeld')")
        sql(f"insert into public.events (kind,title,place,starts_at,team,teams,signup_until) values ('gameday','Gameday','Allmend',(private.today()+9+{TAG},'black','{{black}}',private.today()+7),('event','Weekend','Tenero',(private.today()+12+{TAG},'black','{{black}}',private.today()+8)")
        frisch(m); tab(m,'training'); JA=lambda n:m.locator('main article').nth(n).get_by_role('button',name='Dabei',exact=True).first.click(); JA(0); m.wait_for_timeout(900); echt=[bau(m,'main article',n) for n in (0,1)]
        ok('Training: Beispiel wie auf der Seite, zugesagt und offen',VON['Sag bis 12:00, ob du kommst']==echt,(VON['Sag bis 12:00, ob du kommst'],echt))
        tab(m,'kalender'); JA(0); m.wait_for_timeout(900); echt=[bau(m,'main article',n) for n in (0,1)]; ok('Kalender: Beispiel wie auf der Seite, zugesagt und offen',VON['Alles, was ansteht']==echt,(VON['Alles, was ansteht'],echt)); snap(m,'tu_echt')
        sql('delete from public.trainings; delete from public.events'); frisch(m); tab(m,'start')
    konto(m); t=m.inner_text('#p-konto'); ok('Mitglied: nur die eigenen Tutorials','Tutorial ansehen' in t and 'Tutorial der Ref-App' in t and 'Coaches' not in t and 'Admins' not in t,t); m.click('#close'); drin(m)
    # ---- Ref-App: einmal pro Person, nicht pro Handy ----
    tab(m,'ref'); m.wait_for_selector('#tut-go'); folien(m,'Ref-App',R); m.click('#tut-go'); m.wait_for_selector('.ra-tabs'); m.wait_for_timeout(400); ok('bei der Person gemerkt','tutref' in DONE(7),DONE(7))
    m2=phone(b); login(m2,'m@x.ch'); m2.wait_for_timeout(500); tab(m2,'ref'); ok('zweites Handy: gleich die Ref-App',m2.locator('.ra-tabs').count()==1 and m2.locator('#tut-go').count()==0)
    konto(m2); m2.click('#tut-ref'); m2.wait_for_selector('#tut-go'); ok('aus dem Profil nochmals','Die Ref-App' in m2.inner_text('h1')); m2.click('#tut-weg'); drin(m2); m2.wait_for_timeout(300); ok('danach zurück bei Kontakt, wieder hell',an(m2)=='Kontakt' and not m2.evaluate("document.body.classList.contains('dunkel')"),an(m2)); m2.context.close()
    # wer es vor Version 28 auf diesem Handy gesehen hat, sieht es nicht nochmals
    o=phone(b); reg(o,'o@x.ch','Ole Probe','9'); o.evaluate("localStorage.setItem('bb-reftut','1')"); tab(o,'ref'); o.wait_for_timeout(500); ok('früher schon gesehen: kommt nicht nochmals, steht jetzt bei der Person',o.locator('.ra-tabs').count()==1 and 'tutref' in DONE(9),DONE(9))
    # ohne Verbindung merkt es sich das Handy
    sql("update public.profiles set done='{}' where number=9"); o.evaluate("localStorage.removeItem('bb-reftut')"); frisch(o); o.route('**/rpc/tick_step',lambda r:r.abort()); tab(o,'start'); tab(o,'ref'); o.wait_for_selector('#tut-weg'); o.click('#tut-weg'); frisch(o); tab(o,'start'); tab(o,'ref'); ok('ohne Netz: trotzdem nur einmal',o.locator('.ra-tabs').count()==1 and 'tutref' not in DONE(9)); o.unroute('**/rpc/tick_step')
    # ausgeblendeter Reiter: das Tutorial geht trotzdem, danach ist er wieder weg
    sql("update public.profiles set done=array_append(done,'ausref') where number=9"); frisch(o); konto(o); o.click('#tut-ref'); o.wait_for_selector('#tut-go'); ok('ausgeblendet: Tutorial zeigt den Reiter',aktiv(o,'ref')); o.click('#tut-weg'); drin(o); o.wait_for_timeout(300); ok('nachher wieder ausgeblendet','Ref' not in tabs(o) and an(o)=='Kontakt',tabs(o))
    # vom Start aus geöffnet führt das Profil auch dorthin zurück
    tab(o,'start'); o.click('#me'); falte(o,'konto'); o.click('#tut'); o.wait_for_selector('#tut-weg'); o.click('#tut-weg'); drin(o); o.wait_for_timeout(400); ok('Profil vom Start aus: zurück auf den Start',an(o)=='Start')
    # ---- Coach und Admin zugleich: immer nur eine Karte ----
    a=phone(b); aal2(a,False); reg(a,'a@x.ch','Dave Test','29'); sql("update public.profiles set role='admin',roles='{coach,admin}' where number=29"); frisch(a)
    ok('ohne Zwei-Faktor: Hinweis dazu, noch keine Admin-Karte',a.locator('#h-zf').count()==1 and karten(a)=='h-coach',karten(a)); a.click('#hc-x'); a.wait_for_timeout(500); ok('Karte für Coaches weg: noch immer keine für Admins',karten(a) in ('','h-push') and 'tutcoach' in DONE(29),karten(a)); konto(a); ok('und kein Link im Profil',a.locator('#tut-admin').count()==0); a.click('#close'); drin(a)
    sql("update public.profiles set done='{}' where number=29"); aal2(a,True); a.evaluate("localStorage.removeItem('bb-zuletzt')"); out(a); login(a,'a@x.ch'); a.wait_for_timeout(600)
    ok('mit Zwei-Faktor: zuerst nur Coach',karten(a)=='h-coach',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Coach',K,'tu_c'); ok('Coach: wer die Stats sieht, stimmt mit der Datenbank überein',not schritt25() or ('Resultate und Stats sehen alle Mitglieder.' in TEXT['Coach'])==schritt28() and ('Stats nur die Person selbst' in TEXT['Coach'])!=schritt28(),TEXT['Coach'][-900:]); a.click('#tut-go'); drin(a); a.wait_for_timeout(500)
    ok('danach die Karte für Admins, allein',karten(a)=='h-admin' and 'Hey Admin' in a.inner_text('#h-admin'),karten(a)); snap(a,'tu_karte'); a.click('#hc-go'); a.wait_for_selector('#tut-go'); ok('Admin-Tutorial',a.inner_text('h1').replace('\n',' ')=='Hey Admin, schön, dass du da bist'); folien(a,'Admin',A); ok('Admin: die Folie zur Saison passt zur Datenbank',not schritt27() or ('wann die Abschnitte beginnen' in TEXT['Admin'])==schritt28(),TEXT['Admin'][:2500]); ok('Admin sieht nichts vom Globaladmin','Globaladmin' not in a.inner_text('h1')); a.click('#tut-go'); drin(a); a.wait_for_timeout(500)
    ok('fertig: keine Karte mehr, zurück auf dem Start',karten(a) in ('','h-push') and an(a)=='Start' and {'tutcoach','tutadmin'}<=set(DONE(29)),(karten(a),DONE(29))); frisch(a); ok('auch nach dem Neuladen',karten(a) in ('','h-push'))
    konto(a); t=a.inner_text('#p-konto'); ok('im Profil alle vier',all(x in t for x in ('Tutorial ansehen','Tutorial für Coaches','Tutorial für Admins','Tutorial der Ref-App'))); ok('gross genug',small(a)==[],small(a)); snap(a,'tu_profil'); a.click('#close'); drin(a)
    # ---- Globaladmin: eine Folie mehr ----
    sql("update public.profiles set role='globaladmin',roles='{}',done='{}' where number=29"); frisch(a); tab(a,'start'); ok('Globaladmin ohne Rolle Coach: gleich die Karte für Admins',karten(a)=='h-admin',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Globaladmin',A+GA,'tu_a'); ok('mit Folie für den Globaladmin, ab Schritt 29 dazu eine zu den alten Saisons, ab Schritt 30 eine zur Hall of Fame',a.inner_text('h1')==('Hall of Fame' if schritt30() else 'Alte Saisons' if schritt29() else 'Nur für Globaladmins') and 'Nur für Globaladmins' in TEXT['Globaladmin'] and ('änderst' in TEXT['Globaladmin'] and 'vergangene Jahre' in TEXT['Globaladmin'])==schritt29(),a.inner_text('h1')); a.click('#tut-weg'); drin(a); a.wait_for_timeout(500); ok('Überspringen zählt auch',karten(a) in ('','h-push') and 'tutadmin' in DONE(29))
    if schritt30(): # Sportverantwortliche: das Tutorial für Admins, dazu die alten Saisons, aber nichts vom Globaladmin
        sql("update public.profiles set role='admin',roles='{sport}',done='{}' where number=29"); frisch(a); tab(a,'start'); ok('Sportverantwortlich: die Karte für Admins',karten(a)=='h-admin',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Sportverantwortlich',A+['Admin']); T=TEXT['Sportverantwortlich']; ok('mit den alten Saisons, ohne Hall of Fame und Globaladmin',a.inner_text('h1')=='Alte Saisons' and 'Das können nur Globaladmins und Sportverantwortliche.' in T and 'Nur für Globaladmins' not in T and 'Hall of Fame' not in T,T[-600:]); ok('wer ohne Team kommt, wird erklärt','Steht dort «Noch offen»' in T); a.click('#tut-weg'); drin(a); a.wait_for_timeout(500); sql("update public.profiles set role='globaladmin',roles='{}' where number=29"); frisch(a)
    # ---- Kurz: überall drei Schritte ----
    sql("update public.profiles set roles='{coach}' where number=29"); frisch(a)
    for i,n,l,x in (('#tut','Alle',M,['Sag bis 12:00, ob du kommst','Alles, was ansteht','Dein Profil']),('#tut-coach','Coach',K,['Trainings erstellen','Wer kommt?','Nachher bestätigen']),('#tut-admin','Admin',A+GA,['Neue Anmeldungen','Mitglieder','Mitteilungen'] if schritt23() else ['Mitglieder','Mitteilungen']),('#tut-ref','Ref-App',R,['Der Münzwurf','Die Uhr','Punkte und Stats'])):
        if n=='Admin' and not schritt23(): continue
        konto(a); a.click(i); a.wait_for_selector('#tut-go'); kurz(a,n,len(l),x); a.click('#tut-go'); drin(a); a.wait_for_timeout(500)
    # ---- kleines Handy ----
    s=phone(b,320,568); sql("update public.profiles set roles='{coach}' where number=29"); login(s,'a@x.ch'); s.wait_for_timeout(500)
    for i,n,l in (('#tut','Alle',M),('#tut-coach','Coach',K),('#tut-admin','Admin',A+GA),('#tut-ref','Ref-App',R)): konto(s); s.click(i); s.wait_for_selector('#tut-go'); folien(s,'320 '+n,l,f'tu320_{n[0]}'); s.click('#tut-go'); drin(s); s.wait_for_timeout(500); ok(f'320 {n}: zurück bei Kontakt',an(s)=='Kontakt')
    ok('keine Fehler in der Konsole',not errs,errs[:5]); b.close()

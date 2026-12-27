# Version 28: vier Tutorials (alle, Coach, Admin, Ref-App). Keines kommt einem anderen in die Quere, jede Person sieht jedes von selbst nur einmal, auf allen Handys zusammen.
from gemeinsam import *
drin=lambda g:g.wait_for_selector('#nav:not([hidden]):not([inert])')
DONE=lambda n:sql(f"select array_to_string(done,',') from public.profiles where number={n}").split(',')
karten=lambda g:g.evaluate("['h-coach','h-admin','h-push'].filter(i=>document.getElementById(i)).join()")
an=lambda g:g.inner_text('#nav [aria-current]').strip()
ZAHL={5:'fünf',6:'sechs',7:'sieben',8:'acht',9:'neun',10:'zehn',11:'elf'}
def konto(g): tab(g,'kontakt'); g.click('#profil'); falte(g,'konto')
def frisch(g): g.reload(); drin(g); g.wait_for_timeout(600)
# alle Folien ansehen: Fortschritt, Reiter unten, nichts abgeschnitten (der Tacho ist absichtlich angeschnitten), keine Lücken im Text
VOLL="""(()=>{const k=document.querySelector('.buehne').firstElementChild,R=k.getBoundingClientRect(),aus=[];for(const e of k.children){if(getComputedStyle(e).position==='absolute')continue;const r=e.getBoundingClientRect();if(r.left<R.left-1||r.right>R.right+1||(k.children.length>1&&(r.top<R.top-1||r.bottom>R.bottom+1)))aus.push(e.textContent.trim().slice(0,30));}return aus})()"""
TEXT={}
def folien(g,name,reiter,bild=None):
    N=len(reiter); t0=g.inner_text('#app'); ok(f'{name}: Begrüssung nennt {ZAHL[N]} Schritte',f'{ZAHL[N]} Schritte' in t0 and '%%' not in t0,t0[:200]); da=[]
    for i in range(1,N+1):
        g.click('#tut-go'); g.wait_for_timeout(250); t=g.inner_text('#app'); TEXT[name]=TEXT.get(name,'')+t; aus=g.evaluate(VOLL); da.append(an(g))
        ok(f'{name} {i}: {g.inner_text("h1")!r}'.replace('\\n',' '),g.locator(f'[aria-label="Schritt {i} von {N}"]').count()==1 and '%%' not in t and 'undefined' not in t and aus==[] and g.locator('.buehne button,.buehne [id]').count()==0 and g.locator('#nav[inert]').count()==1 and g.evaluate('document.documentElement.scrollWidth<=innerWidth') and g.inner_text('#tut-go')==('Weiter' if i<N else 'Los geht’s'),(aus,t[-160:]))
        if bild: snap(g,f'{bild}{i}')
    ok(f'{name}: unten leuchtet der passende Reiter',da==reiter,da)
M=['Start','Training','Kalender','Ref','Info','Kontakt','Kontakt']; K=['Training']*3+['Start']+['Training']*2+['Kalender','Ordner']; R=['Ref']*6
with sync_playwright() as p:
    b=browser(p); A=['Admin']*(8 if schritt32() else 7 if schritt27() else 6 if schritt23() else 5)
    if schritt25(): K.insert(5,'Training') # dazu «Resultate und Stats»
    GA=['Admin']*(3 if schritt30() else 2 if schritt29() else 1) # die Folien, die nur ein Globaladmin sieht
    m=phone(b); signup(m,'m@x.ch'); join(m,'Mia Weiss','7'); m.wait_for_selector('#tut-go'); folien(m,'Alle',M,'tu_m'); m.click('#tut-go'); drin(m); m.wait_for_timeout(500); ok('danach auf dem Start, keine Karte','Hey Mia' in head(m) and karten(m)=='',karten(m))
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
    sql("update public.profiles set done=array_append(done,'ausref') where number=9"); frisch(o); konto(o); o.click('#tut-ref'); o.wait_for_selector('#tut-go'); ok('ausgeblendet: Tutorial zeigt den Reiter',an(o)=='Ref'); o.click('#tut-weg'); drin(o); o.wait_for_timeout(300); ok('nachher wieder ausgeblendet','Ref' not in tabs(o) and an(o)=='Kontakt',tabs(o))
    # vom Start aus geöffnet führt das Profil auch dorthin zurück
    tab(o,'start'); o.click('#me'); falte(o,'konto'); o.click('#tut'); o.wait_for_selector('#tut-weg'); o.click('#tut-weg'); drin(o); o.wait_for_timeout(400); ok('Profil vom Start aus: zurück auf den Start',an(o)=='Start')
    # ---- Coach und Admin zugleich: immer nur eine Karte ----
    a=phone(b); aal2(a,False); reg(a,'a@x.ch','Dave Test','29'); sql("update public.profiles set role='admin',roles='{coach,admin}' where number=29"); frisch(a)
    ok('ohne Zwei-Faktor: Hinweis dazu, noch keine Admin-Karte',a.locator('#h-zf').count()==1 and karten(a)=='h-coach',karten(a)); a.click('#hc-x'); a.wait_for_timeout(500); ok('Karte für Coaches weg: noch immer keine für Admins',karten(a) in ('','h-push') and 'tutcoach' in DONE(29),karten(a)); konto(a); ok('und kein Link im Profil',a.locator('#tut-admin').count()==0); a.click('#close'); drin(a)
    sql("update public.profiles set done='{}' where number=29"); aal2(a,True); a.evaluate("localStorage.removeItem('bb-zuletzt')"); out(a); login(a,'a@x.ch'); a.wait_for_timeout(600)
    ok('mit Zwei-Faktor: zuerst nur Coach',karten(a)=='h-coach',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Coach',K,'tu_c'); ok('Coach: wer die Stats sieht, stimmt mit der Datenbank überein',not schritt25() or ('Resultate und Stats sehen alle Mitglieder.' in TEXT['Coach'])==schritt28() and ('Stats nur die Person selbst' in TEXT['Coach'])!=schritt28(),TEXT['Coach'][-900:]); a.click('#tut-go'); drin(a); a.wait_for_timeout(500)
    ok('danach die Karte für Admins, allein',karten(a)=='h-admin' and 'Hey Admin' in a.inner_text('#h-admin'),karten(a)); snap(a,'tu_karte'); a.click('#hc-go'); a.wait_for_selector('#tut-go'); ok('Admin-Tutorial',a.inner_text('h1').replace('\n',' ')=='Hey Admin, schön, dass du da bist'); folien(a,'Admin',A); ok('Admin: die Folie zur Saison passt zur Datenbank',not schritt27() or ('Sommerpause' in TEXT['Admin'])==schritt28(),TEXT['Admin'][:2500]); ok('Admin sieht nichts vom Globaladmin','Globaladmin' not in a.inner_text('h1')); a.click('#tut-go'); drin(a); a.wait_for_timeout(500)
    ok('fertig: keine Karte mehr, zurück auf dem Start',karten(a) in ('','h-push') and an(a)=='Start' and {'tutcoach','tutadmin'}<=set(DONE(29)),(karten(a),DONE(29))); frisch(a); ok('auch nach dem Neuladen',karten(a) in ('','h-push'))
    konto(a); t=a.inner_text('#p-konto'); ok('im Profil alle vier',all(x in t for x in ('Tutorial ansehen','Tutorial für Coaches','Tutorial für Admins','Tutorial der Ref-App'))); ok('gross genug',small(a)==[],small(a)); snap(a,'tu_profil'); a.click('#close'); drin(a)
    # ---- Globaladmin: eine Folie mehr ----
    sql("update public.profiles set role='globaladmin',roles='{}',done='{}' where number=29"); frisch(a); tab(a,'start'); ok('Globaladmin ohne Rolle Coach: gleich die Karte für Admins',karten(a)=='h-admin',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Globaladmin',A+GA,'tu_a'); ok('mit Folie für den Globaladmin, ab Schritt 29 dazu eine zu den alten Saisons, ab Schritt 30 eine zur Hall of Fame',a.inner_text('h1')==('Hall of Fame' if schritt30() else 'Alte Saisons' if schritt29() else 'Nur für dich als Globaladmin') and 'Nur für dich als Globaladmin' in TEXT['Globaladmin'] and ('schaltest du sie dort aus' in TEXT['Globaladmin'])==schritt29(),a.inner_text('h1')); a.click('#tut-weg'); drin(a); a.wait_for_timeout(500); ok('Überspringen zählt auch',karten(a) in ('','h-push') and 'tutadmin' in DONE(29))
    if schritt30(): # Sportverantwortliche: das Tutorial für Admins, dazu die alten Saisons, aber nichts vom Globaladmin
        sql("update public.profiles set role='admin',roles='{sport}',done='{}' where number=29"); frisch(a); tab(a,'start'); ok('Sportverantwortlich: die Karte für Admins',karten(a)=='h-admin',karten(a)); a.click('#hc-go'); a.wait_for_selector('#tut-go'); folien(a,'Sportverantwortlich',A+['Admin']); T=TEXT['Sportverantwortlich']; ok('mit den alten Saisons, ohne Hall of Fame und Globaladmin',a.inner_text('h1')=='Alte Saisons' and 'Das können nur Globaladmins und Sportverantwortliche.' in T and 'Nur für dich als Globaladmin' not in T and 'Hall of Fame' not in T,T[-600:]); ok('wer ohne Team kommt, wird erklärt','hat «Noch offen» gewählt' in T); a.click('#tut-weg'); drin(a); a.wait_for_timeout(500); sql("update public.profiles set role='globaladmin',roles='{}' where number=29"); frisch(a)
    # ---- kleines Handy ----
    s=phone(b,320,568); sql("update public.profiles set roles='{coach}' where number=29"); login(s,'a@x.ch'); s.wait_for_timeout(500)
    for i,n,l in (('#tut','Alle',M),('#tut-coach','Coach',K),('#tut-admin','Admin',A+GA),('#tut-ref','Ref-App',R)): konto(s); s.click(i); s.wait_for_selector('#tut-go'); folien(s,'320 '+n,l,f'tu320_{n[0]}'); s.click('#tut-go'); drin(s); s.wait_for_timeout(500); ok(f'320 {n}: zurück bei Kontakt',an(s)=='Kontakt')
    ok('keine Fehler in der Konsole',not errs,errs[:5]); b.close()

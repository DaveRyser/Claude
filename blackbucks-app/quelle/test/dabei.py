# Schritt 30: Mitglieder sehen bei Trainings und Events nur, wer dabei ist. Coaches und Admins sehen alle Antworten, bei Events auch der Vorstand.
# Dazu: beitreten, ohne schon ein Team zu haben («Noch offen»). Beginnt mit der Datenbank nach Schritt 29, Schritt 30 kommt während des Tests dazu.
from gemeinsam import *
drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
def frisch(g): g.reload(); drin(g); g.wait_for_timeout(500)
app=lambda g:g.inner_text('#app').replace('\xa0',' ')
sag=lambda g:g.inner_text('#msg') if g.locator('#msg:visible').count() else ''
# «Dabei: Lea Muster / Nicht dabei: …» aus einer Liste mit Überschriften und Namen
GRUPPEN='''s=>[...document.querySelectorAll(s)].map(d=>[...d.querySelectorAll('h2,h3,.chips span')].map(e=>/^H/.test(e.tagName)?'/'+e.textContent.replace(/:.*/,':'):e.textContent.trim()).filter(Boolean).join(' ')).join(' ').replace(/^\\//,'')'''
def liste(g,t): # Training: auf der Seite Trainings die Karte und dann «Wer kommt?» antippen
    tab(g,'training'); karte(g,t)
    if g.locator(f'#w{t}[aria-expanded=false]').count(): KLICK(g,f'#w{t}'); g.wait_for_timeout(200)
    return ' '.join(g.evaluate(GRUPPEN,f'article:has(#w{t}) .who').split())
def karte_ev(g,e): tab(g,'kalender'); g.locator(f'[data-ev="{e}"]').first.click(); g.wait_for_timeout(300)
def leute(g,e): karte_ev(g,e); g.click('#wer'+e); g.wait_for_selector('h1:has-text("Wer kommt?")'); g.wait_for_timeout(500); t=' '.join(g.evaluate(GRUPPEN,'main').split()); g.click('#back'); g.wait_for_timeout(200); return t
with sync_playwright() as p:
    b=browser(p); G={}
    for k,(n,z,t) in dict(dave=('Dave Test','1','black'),lea=('Lea Muster','12','black'),nico=('Nico Beispiel','7','black'),ben=('Ben Coach','29','black'),vera=('Vera Vorstand','21','black'),cora=('Cora Zweit','31','white')).items(): G[k]=phone(b); aal2(G[k],True) if k=='dave' else None; reg(G[k],k+'@x.ch',n,z,t)
    dave,lea,nico,ben,vera,cora=(G[k] for k in ('dave','lea','nico','ben','vera','cora'))
    sql("update public.profiles set done='{tutcoach,tutadmin,tutref,saison}'; update public.profiles set role='globaladmin' where number=1; update public.profiles set role='coach',roles='{coach}' where number in (29,31); update public.profiles set roles='{vorstand}' where number=21; delete from public.trainings; delete from public.events")
    u='00000000-0000-4000-8000-000000000010'; sql(f"insert into auth.users(id,email) values('{u}','p0@y.ch'); insert into public.profiles(id,name,first_name,number,team,teams) values('{u}','Mia Weiss','Mia',23,'black','{{black}}')")
    T1=sql("insert into public.trainings(team,teams,place,starts_at,ends_at) values('black','{black}','Neufeld',now()+interval '3 days',now()+interval '3 days 90 minutes') returning id").split('\n')[0]
    E1=sql(f"insert into public.events(kind,title,place,starts_at,signup_until) values('event','Bräteln','Gurten',now()+interval '9 days','{D(6)}') returning id").split('\n')[0]; E2=sql(f"insert into public.events(kind,team,teams,title,place,starts_at,signup_until) values('gameday','black','{{black}}','Gameday Black','Allmend',now()+interval '12 days','{D(8)}') returning id").split('\n')[0]
    ID=lambda z:sql(f"select id from public.profiles where number={z}")
    for z,c in ((12,'true'),(7,'false'),(29,'true')): sql(f"insert into public.votes values({T1},'{ID(z)}',{c}); insert into public.event_votes(event_id,user_id,coming) values({E1},'{ID(z)}',{c}),({E2},'{ID(z)}',{c})")

    ALLE='Dabei: Ben Coach Lea Muster /Nicht dabei: Nico Beispiel /Noch keine Antwort: '; NURJA='Dabei: Ben Coach Lea Muster'
    def pruefe(wann):
        for g in (lea,nico,ben,vera,cora,dave): frisch(g)
        ok(f'{wann}: Lea sieht beim Training nur, wer dabei ist',liste(lea,T1)==NURJA,liste(lea,T1)); ok('kein Name von jemandem, der absagt oder nicht antwortet, auch nicht versteckt',not any(x in lea.inner_html('#app') for x in ('Nico Beispiel','Mia Weiss','Dave Test'))); ok('Nico hat abgesagt und sieht das bei sich, in der Liste steht er nicht',liste(nico,T1)==NURJA and nico.get_attribute(f'#v{T1}-0','aria-pressed')=='true',main(nico)[:300])
        ok('der Coach sieht alle Antworten',liste(ben,T1).startswith(ALLE) and all(x in liste(ben,T1).split('Antwort:')[1] for x in ('Dave Test','Mia Weiss','Vera Vorstand')),liste(ben,T1)); ok('der Vorstand sieht bei Trainings wie ein Mitglied nur, wer dabei ist',liste(vera,T1)==NURJA,liste(vera,T1)); ok('der Admin alles',liste(dave,T1).startswith(ALLE),liste(dave,T1))
        karte_ev(lea,E1); k=lea.locator(f'article:has(#wer{E1})').inner_text(); ok('Event: eine Zeile «2 dabei», keine Zahlen zu den anderen','2 dabei' in k and 'nicht dabei' not in k and 'offen' not in k,k); snap(lea,'da_event'); ok('gross genug zum Tippen',small(lea)==[],small(lea)); ok('und in der Liste nur, wer kommt',leute(lea,E1)==NURJA and leute(nico,E2)==NURJA,(leute(lea,E1),leute(nico,E2)))
        for g,w in ((ben,'Coach'),(cora,'Coach von einem anderen Team'),(vera,'Vorstand'),(dave,'Admin')): karte_ev(g,E1); k=re.sub(r'\s+',' ',g.locator(f'article:has(#wer{E1})').inner_text()); ok(f'{w}: alle drei Zahlen und alle Namen','2 dabei 1 nicht dabei 4 offen' in k and leute(g,E1).startswith(ALLE),k)
    pruefe('vor Schritt 30'); snap(ben,'da_coach')

    # ---- beitreten vor Schritt 30: ein Team braucht es ----
    n=phone(b); signup(n,'n@x.ch'); ok('vor Schritt 30 ist das erste Team vorgewählt, «Noch offen» gibt es nicht',n.is_checked('input[name=team][value=black]') and n.locator('input[name=team][value=""]').count()==0 and 'Noch offen' not in app(n)); step('30-hall-of-fame'); pruefe('mit Schritt 30')
    # die Datenbank selbst gibt die Namen nicht heraus
    for g,w in ((lea,'Mitglied'),(vera,'Vorstand')): t=[x for x in call(g,'overview')['trainings'] if x['id']==int(T1)][0]; ok(f'{w}: an der App vorbei gibt es beim Training auch nur, wer kommt',sorted(x['name'] for x in t['people'])==['Ben Coach','Lea Muster'],t['people'])
    t=[x for x in call(lea,'overview')['events'] if x['id']==int(E1)][0]; ok('und beim Event keine Zahlen zu den anderen',(t['yes'],t['no'],t['wait'])==(2,None,None) and sorted(x['name'] for x in call(lea,'event_people',p_event=int(E1)))==['Ben Coach','Lea Muster'],t)
    # zusagen und absagen: die Liste stimmt sofort
    tab(nico,'training'); nico.click(f'#v{T1}-1'); nico.wait_for_timeout(900); ok('Nico sagt doch zu und steht drin',liste(nico,T1)=='Dabei: Ben Coach Lea Muster Nico Beispiel',liste(nico,T1)); frisch(lea); ok('Lea sieht es',liste(lea,T1)=='Dabei: Ben Coach Lea Muster Nico Beispiel')
    sql(f"update public.votes set coming=false where training_id={T1}; delete from public.event_votes"); frisch(lea); ok('kommt niemand, steht das da',liste(lea,T1)=='' and 'Noch hat niemand zugesagt.' in main(lea)); karte_ev(lea,E1); lea.click('#wer'+E1); lea.wait_for_timeout(500); ok('beim Event auch','Noch hat sich niemand angemeldet.' in main(lea)); snap(lea,'da_niemand')

    # ---- beitreten ohne Team ----
    n.reload(); n.wait_for_selector('#code'); wahl=lambda g:g.evaluate("[...document.querySelectorAll('input[name=team]')].map(i=>i.value+(i.checked?'+':'')).join(',')"); ok('mit Schritt 30: nichts vorgewählt, dazu «Noch offen»',wahl(n)=='black,white,' and 'Noch offen' in app(n) and 'Ein Admin teilt dich später ein.' in app(n),wahl(n)); snap(n,'da_beitreten',True); ok('gross genug, ausser dem Link mitten im Satz',small(n)==[' Datenschutz\xaderklärung'],small(n))
    n.fill('#code','nur-fuer-den-test'); n.fill('#name','Kim Ohne'); n.click('[type=submit]'); n.wait_for_timeout(500); ok('ohne Wahl geht es nicht weiter',sag(n)=='Wähle dein Team oder «Noch offen».' and sql('select count(*) from private.antraege')=='0',sag(n)); n.locator('label:has(input[name=team][value=""])').click(); n.click('[type=submit]'); n.wait_for_selector('#w-weg'); ok('wartet, das Team ist offen','Kim Ohne' in app(n) and 'Team noch offen' in app(n) and sql('select team is null from private.antraege')=='t'); snap(n,'da_wartet')
    tab(dave,'admin',zu=True); dave.click('#b-antraege'); dave.wait_for_selector('#ant-list article',timeout=12000); ok('im Admin steht es auch','Team noch offen, seit heute' in main(dave),main(dave)[:300]); snap(dave,'da_admin'); dave.locator('[data-jy]').click(); t=toast(dave); ok('freigegeben, mit dem Hinweis wo man das Team zuteilt',t=='Kim Ohne ist dabei. Das Team teilst du bei «Mitglieder» zu.',t)
    n.wait_for_selector('#tut-weg',timeout=12000); skip(n); ok('Kim ist drin, ohne Team','Hey Kim' in head(n) and sql("select teams::text||coalesce(team,'-') from public.profiles where name='Kim Ohne'")=='{}-',head(n)); snap(n,'da_ohne_team'); tab(n,'training'); ok('Trainings: noch keine, und warum',n.locator('[data-tr]').count()==0 and 'Team' in main(n),main(n)[:200]); snap(n,'da_ohne_training'); [ (tab(n,k),n.wait_for_timeout(200)) for k in ('kalender','info','kontakt','start') ]; ok('alle Reiter gehen auch ohne Team auf',errs==[],errs[:3]); karte_ev(n,E1); ok('Vereinsevents sieht Kim',n.locator(f'article:has(#wer{E1})').count()==1)
    dave.click('#b-people'); dave.wait_for_selector('[data-p]'); dave.wait_for_timeout(300); dave.locator('#list article:has-text("Kim Ohne") [data-p]').click(); dave.wait_for_timeout(300); snap(dave,'da_zuteilen'); dave.click('[id="x-team:white"]'); dave.wait_for_timeout(200); dave.click('#save'); dave.wait_for_timeout(900); ok('der Admin teilt das Team zu',sql("select teams::text from public.profiles where name='Kim Ohne'")=='{white}'); tick(n); tab(n,'start'); ok('bei Kim erscheint es von selbst','Team White' in head(n),head(n))
    # wer schon weiss, wo er spielt, wählt wie bisher
    w=phone(b,320,568); signup(w,'w@x.ch'); snap(w,'da_beitreten_320',True); join(w,'Wanda Weiss','9','white'); skip(w); ok('mit Team wie bisher',sql("select team from public.profiles where name='Wanda Weiss'")=='white')
    ok('keine Skriptfehler',errs==[],errs[:3]); b.close()

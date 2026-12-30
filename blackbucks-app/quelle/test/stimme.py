# Zu- und Absagen: Die App zeigt die Antwort sofort, auch wenn der Server langsam ist, und speichert sie im Hintergrund. Geht etwas schief, springt sie zurück.
from gemeinsam import *
with sync_playwright() as p:
    b=browser(p); a=phone(b); reg(a,'lea@x.ch','Lea Muster','12'); c=phone(b); reg(c,'ben@x.ch','Ben Coach','7')
    sql("update public.profiles set role='coach',roles='{coach}',created_at=now()-interval '200 days',new_until=null,done='{tutcoach,saison,tutref}' where number=7; delete from public.trainings; delete from public.events"); saison_weit()
    T1=sql("insert into public.trainings(team,teams,starts_at,ends_at,place) values('black','{black}',now()+interval '3 days',now()+interval '3 days 90 minutes','Neufeld') returning id").split('\n')[0]
    E1=sql("insert into public.events(kind,title,place,starts_at,team,teams,signup_until) values('event','Grillabend','Allmend',now()+interval '9 days','black','{black}',private.today()+7) returning id").split('\n')[0]
    sql(f"insert into private.event_plan(event_id,frage,antworten,bis) values({E1},'Was bringst du mit?','{{Salat,Kuchen}}',private.today()+7)")
    for g in (a,c): g.reload(); g.wait_for_selector('#nav:not([hidden])'); g.wait_for_timeout(500)
    ja=lambda g,i=T1,x='v':[g.get_attribute(f'#{x}{i}-{k}','aria-pressed') for k in (1,0)]
    db=lambda tab='votes',f='training_id',i=T1:sql(f"select coalesce((select v.coming::text from public.{tab} v join public.profiles p on p.id=v.user_id where p.number=12 and v.{f}={i}),'keine')")
    # Der Server antwortet erst, wenn der Test es erlaubt
    halt=[]; an=[False]
    def weg(r): halt.append(r) if an[0] else r.continue_()
    def los(n=None):
        l=halt[:n]; del halt[:n]; [r.continue_() for r in l]
    a.route('**/rpc/vote*',weg)
    tab(a,'training'); a.click(f'[data-tr="{T1}"]'); a.click(f'[data-who="{T1}"]'); an[0]=True
    ms=a.evaluate("i=>{const t=performance.now();document.getElementById(i).click();return [performance.now()-t,document.getElementById(i).getAttribute('aria-pressed')]}",f'v{T1}-1'); ok('Dabei: sofort zu sehen, obwohl der Server noch nichts weiss',ms[1]=='true' and ms[0]<150 and db()=='keine',ms); ok('und der eigene Name steht gleich in der Liste','Lea Muster' in a.inner_text('.who'),main(a)[:300])
    tick(a); ok('ältere Daten vom Server ändern daran nichts',ja(a)==['true','false'] and 'Lea Muster' in a.inner_text('.who') and db()=='keine')
    a.click(f'#v{T1}-0'); a.click(f'#v{T1}-1'); a.click(f'#v{T1}-0'); ok('schnell umentschieden: Es zählt das letzte Tippen, und es geht nur eine Anfrage aufs Mal weg',ja(a)==['false','true'] and len(halt)==1 and 'Lea Muster' not in a.inner_text('main'),len(halt))
    los(); a.wait_for_timeout(600); ok('danach geht nur noch die letzte Antwort weg',len(halt)==1 and db()=='true' and ja(a)==['false','true'],(len(halt),db())); los(); a.wait_for_timeout(700); ok('gespeichert ist, was zuletzt getippt wurde',db()=='false' and ja(a)==['false','true'] and not halt and a.evaluate("document.querySelector('#toast').hidden"),db())
    tick(c); tab(c,'training'); c.click(f'[data-tr="{T1}"]'); c.click(f'[data-who="{T1}"]'); ok('der Coach sieht es',re.search(r'Nicht dabei[\s\S]*Lea Muster',c.inner_text('.who')) is not None,c.inner_text('.who'))
    an[0]=False; c.click(f'#v{T1}-1'); c.wait_for_timeout(700); t=c.inner_text('.who'); ok('Coach sagt selbst zu: einmal in der Liste',t.count('Ben Coach')==1 and t.index('Ben Coach')<t.index('Lea Muster'),t)
    # ---- Es klappt nicht ----
    an[0]=True; a.click(f'#v{T1}-1'); ok('zuerst die neue Antwort',ja(a)==['true','false']); halt.pop().abort(); a.wait_for_timeout(600); ok('ohne Netz: springt zurück und sagt es',ja(a)==['false','true'] and a.locator('#toast').is_visible() and db()=='false',toast(a))
    a.click(f'#v{T1}-1'); halt.pop().fulfill(status=200,content_type='application/json',body='"geschlossen"'); a.wait_for_timeout(600); ok('der Server lehnt ab: springt auch zurück',ja(a)==['false','true'] and a.locator('#toast').is_visible(),toast(a)); an[0]=False
    # ---- Events ----
    tab(a,'kalender'); a.click(f'#e{E1}'); zahl=lambda:sql(f"select count(*) from public.event_votes where event_id={E1} and coming"); a.click(f'#e{E1}'); an[0]=True; a.click(f'#g{E1}-1'); ok('Event: sofort dabei, und die Frage klappt gleich auf',ja(a,E1,'g')==['true','false'] and a.locator(f'#fw{E1}-1').is_visible() and zahl()=='0')
    a.click(f'#fw{E1}-2'); a.wait_for_timeout(400); ok('abgestimmt wird erst, wenn die Zusage beim Server ist',len(halt)==1 and 'vote_event' in halt[0].request.url,[h.request.url for h in halt]); los(); a.wait_for_timeout(500); los(); a.wait_for_timeout(800); ok('dann zählt beides',zahl()=='1' and sql(f'select antwort from private.event_wahl where event_id={E1}')=='2' and a.get_attribute(f'#fw{E1}-2','aria-pressed')=='true')
    an[0]=False; tick(c); tab(c,'kalender'); c.click(f'#e{E1}'); z=lambda:re.sub(r'\s+',' ',c.inner_text(f'article:has(#e{E1})')); vor=z()
    c.click(f'#g{E1}-1'); gleich=z(); c.wait_for_timeout(900); ok('die Zahlen für den Coach stimmen gleich nach dem Tippen, und der Server sagt dasselbe',gleich!=vor and gleich==z(),(vor,gleich,z()))
    # ---- Start und einfache Sprache: gleiche Buttons ----
    tab(a,'start'); an[0]=True; a.click(f'#v{T1}-1'); ok('auch auf der Startseite',ja(a)==['true','false'] and db()=='false'); a.evaluate("document.querySelector('#n-training').click()"); a.wait_for_timeout(300); ok('beim Wechseln des Reiters bleibt es stehen',ja(a)==['true','false']); los(); a.wait_for_timeout(700); ok('und wird gespeichert',db()=='true')
    # ---- abmelden, während noch etwas unterwegs ist ----
    a.click(f'#v{T1}-0'); out(a); los(); a.wait_for_timeout(500); ok('Abmelden geht auch, wenn noch etwas unterwegs ist',a.locator('#email').count()==1)
    ok('keine Fehler in der App',not errs,errs)

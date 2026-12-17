import os,subprocess
from playwright.sync_api import sync_playwright
from PIL import Image
B='http://127.0.0.1:8124/'; ims=[]; errs=[]
def sql(q): 
    r=subprocess.run(['su','postgres','-c',f'psql -X -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -At -f -'],input=q,capture_output=True,text=True); assert r.returncode==0,r.stderr; return r.stdout.strip()
STEP=open(os.environ['STEP']).read()
def ok(name,cond,info=''): print(('ok   ' if cond else 'FEHLT ')+name,info); assert cond,name
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def phone(path='blackbucks-app/',w=390):
        g=b.new_context(viewport={'width':w,'height':844},has_touch=True,device_scale_factor=2).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+path); g.wait_for_timeout(500); return g
    def snap(g,n):
        g.wait_for_timeout(250); g.screenshot(path=f'k_{n}.png'); ims.append(f'k_{n}.png'); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
    def reg(g,m,n,z,t='black'):
        g.click('#to-signup'); g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#code'); g.fill('#code','nur-fuer-den-test'); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value={t}])').click(); g.click('[type=submit]'); g.wait_for_selector('[data-who]')
    card=lambda g,i:g.locator('article').nth(i)
    txt=lambda g,i:card(g,i).inner_text().replace('\n',' | ')
    # 1) new app, database still as it is today
    a=phone(); reg(a,'a@x.ch','Mara Test','21'); c=phone(); reg(c,'b@x.ch','Paul Test','7'); w=phone(); reg(w,'w@x.ch','Weisser','9','white')
    ok('neue App mit alter Datenbank laeuft',a.locator('[data-act]').count()==0 and 'wartet auf' in txt(a,0))
    c.locator('#v3-1').click(); c.wait_for_selector('#v3-1[aria-pressed=true]'); a.locator('#v3-1').click(); a.wait_for_selector('#v3-1[aria-pressed=true]')
    # 2) database step while both phones are open
    sql(STEP)
    a.wait_for_selector('[data-act]',timeout=10000); ok('Mitglied wird ohne Neuladen Coach','Coach, Team Black' in a.inner_text('header'))
    ok('Mitglied bekommt keine Coach-Knoepfe',c.locator('[data-act]').count()==0 and 'Coach' not in c.inner_text('header'))
    t=txt(a,0); ok('goldener Kasten heute','Noch hat niemand zugesagt. Ohne deine Antwort bis 18:00' in t,t); snap(a,'frage')
    # 3) cancel today, with a way back
    a.click('#n1'); a.wait_for_selector('#j1'); ok('Fokus liegt auf Abbrechen',a.evaluate('document.activeElement.id')=='z1'); snap(a,'sicher')
    sql("insert into public.votes select 5,id,false from public.profiles where number=7 and team='black'"); a.wait_for_timeout(9000); ok('Rueckfrage bleibt offen, wenn die Liste neu laedt',a.locator('#j1').count()==1)
    a.click('#z1'); ok('Abbrechen sagt nichts ab',a.locator('#y1').count()==1 and sql('select count(*) from public.trainings where decision is not null')=='0')
    a.click('#n1'); a.click('#j1'); a.wait_for_selector('#u1'); ok('abgesagt beim Coach','abgesagt' in txt(a,0),a.inner_text('#toast')); snap(a,'abgesagt')
    c.wait_for_timeout(9000); t=txt(c,0); ok('Mitglied sieht abgesagt','abgesagt' in t and 'Wer kommt' not in t,t); snap(c,'mitglied_abgesagt')
    ok('Team White unberuehrt','wartet auf' in txt(w,0))
    a.click('#u1'); a.wait_for_selector('#y1'); ok('Absage zurueckgenommen','wartet auf' in txt(a,0),a.inner_text('#toast'))
    a.click('#y1'); a.wait_for_selector('#n1:has-text("Training absagen")'); ok('zugesagt','findet statt' in txt(a,0),a.inner_text('#toast')); snap(a,'zugesagt')
    c.wait_for_timeout(9000); ok('Mitglied sieht findet statt','findet statt' in txt(c,0)); 
    # 4) cancel a later training: answers survive
    a.click('#n3'); a.click('#j3'); a.wait_for_selector('#u3'); c.wait_for_timeout(9000); ok('spaeteres Training abgesagt, Haken gesperrt','abgesagt' in txt(c,1) and c.locator('#v3-1:disabled').count()==1 and c.locator('#v3-1[aria-pressed=true]').count()==0)
    a.click('#u3'); a.wait_for_selector('#v3-1:enabled'); c.wait_for_timeout(9000); ok('nach dem Zuruecknehmen ist die Antwort wieder da',c.locator('#v3-1[aria-pressed=true]:enabled').count()==1)
    # 5) a member with an old view taps after the coach cancelled
    sql("update public.trainings set decision='abgesagt' where id=3"); c.evaluate("document.querySelector('#v3-0').click()"); c.wait_for_timeout(900); ok('Tippen auf eben Abgesagtes wird erklaert','abgesagt' in c.inner_text('#toast'),c.inner_text('#toast')); sql("update public.trainings set decision=null")
    # 6) around the limit of 10
    sql("insert into auth.users(id,email) select ('00000000-0000-4000-8000-0000000000'||i)::uuid, i||'@y.ch' from generate_series(10,19) i; insert into public.profiles(id,name,number,team) select ('00000000-0000-4000-8000-0000000000'||i)::uuid,'Person '||i,i,'black' from generate_series(10,19) i; insert into public.votes select 1,id,true from public.profiles where number between 10 and 18")
    a.wait_for_timeout(9000); t=txt(a,0); ok('9 dabei','9 dabei' in t and 'Es fehlt 1 bis 10.' in t); a.click('#w1'); a.wait_for_timeout(200); snap(a,'neun')
    sql("insert into public.votes select 1,id,true from public.profiles where number=19 and team='black'"); a.wait_for_timeout(9000); ok('ab 10 findet es von selbst statt','findet statt' in txt(a,0) and '10 dabei' in txt(a,0))
    # 7) straight at the interface as a member
    R='''async x=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/rest/v1/rpc/decide',{method:'POST',headers:{authorization:'Bearer '+s.access_token},body:JSON.stringify(x)});return await r.json()}'''
    ok('Mitglied kann nicht absagen',c.evaluate(R,{'training':3,'what':'abgesagt'})=='kein_coach'); ok('Coach kann fremdes Team nicht absagen',a.evaluate(R,{'training':4,'what':'abgesagt'})=='nicht_gefunden')
    # 9) no connection while deciding
    a.route('**/rpc/**',lambda r:r.abort()); a.click('#n5'); a.click('#j5'); a.wait_for_timeout(800); ok('ohne Netz: Meldung, Karte bleibt',a.locator('#n5').count()==1 and 'Verbindung' in a.inner_text('#toast'),a.inner_text('#toast')); a.unroute('**/rpc/**')
    # 10) small phone, after a new login
    s=phone(w=320); s.fill('#email','a@x.ch'); s.fill('#pw','sicher-12345'); s.click('[type=submit]'); s.wait_for_selector('[data-act]'); sql("delete from public.votes where training_id=1 and user_id::text like '%19'"); s.wait_for_timeout(9000); s.click('#n1'); snap(s,'klein_sicher'); s.click('#z1'); snap(s,'klein')
    small=s.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<44).map(b=>b.innerText||b.id)"); ok('alle Knoepfe gross genug',not small,small)
    a.click('#out'); a.wait_for_selector('#to-signup'); a.fill('#email','b@x.ch'); a.fill('#pw','sicher-12345'); a.click('[type=submit]'); a.wait_for_selector('[data-who]'); ok('anderes Konto auf demselben Handy: keine Coach-Knoepfe',a.locator('[data-act]').count()==0)
    ok('keine Fehler in der App',not errs,errs)
S=Image.new('RGB',(len(ims)*400,844),(90,120,170))
for i,f in enumerate(ims): m=Image.open(f).convert('RGB'); m=m.resize((m.width//2,m.height//2)); S.paste(m,(i*400,0))
S.save('coach.png')

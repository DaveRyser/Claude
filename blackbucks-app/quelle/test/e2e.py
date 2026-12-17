from playwright.sync_api import sync_playwright
from PIL import Image
U='http://127.0.0.1:8124/blackbucks-app/'; ims=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
    def phone():
        g=b.new_context(viewport={'width':390,'height':844},has_touch=True).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(U); g.wait_for_timeout(500); return g
    def snap(g):
        g.wait_for_timeout(250); f=f'e{len(ims)}.png'; g.screenshot(path=f); ims.append(Image.open(f).convert('RGB')); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth')
    msg=lambda g:(g.wait_for_timeout(300),g.inner_text('#msg'))[1]
    def reg(g,m):
        g.click('#to-signup'); g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#code')
    def join(g,n,z,t='black',c='nur-fuer-den-test'):
        g.fill('#code',c); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value={t}])').click(); g.click('[type=submit]')
    a=phone(); snap(a); a.fill('#email','x@x.ch'); a.fill('#pw','falsch123'); a.click('[type=submit]'); print('falsch:',msg(a))
    a.click('#to-signup'); a.fill('#email','a@x.ch'); a.fill('#pw','kurz'); a.click('[type=submit]'); print('kurz:',msg(a)); snap(a); a.reload(); a.wait_for_timeout(400)
    reg(a,'a@x.ch'); join(a,'Nico Berger','24',c='geraten'); print('code:',msg(a)); snap(a); join(a,'Nico Berger','24'); a.wait_for_selector('[data-who]')
    c=phone(); reg(c,'b@x.ch'); join(c,'<b>Lara</b>',''); c.wait_for_selector('[data-who]')
    w=phone(); reg(w,'w@x.ch'); join(w,'Weisser','9','white'); w.wait_for_selector('[data-who]')
    print('heute gesperrt:',a.locator('[data-v]:disabled').count())
    a.locator('[data-v="1"]:enabled').first.click(); a.wait_for_timeout(400); a.locator('[data-who]').nth(1).click(); snap(a)
    c.locator('[data-v="0"]:enabled').first.click(); c.wait_for_timeout(400); a.wait_for_timeout(8500); print('A sieht B:',a.inner_text('.who').replace('\n',' | ')); snap(a)
    w.locator('[data-who]').nth(1).click(); print('Team White sieht:',w.inner_text('.who').replace('\n',' | '))
    a.reload(); a.wait_for_selector('[data-who]'); print('bleibt angemeldet, dabei:',a.locator('[data-v="1"][aria-pressed=true]').count())
    # attacks straight at the database
    R='''async([f,x])=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/rest/v1/rpc/'+f,{method:'POST',headers:{authorization:'Bearer '+(x.anon?'':s.access_token)},body:JSON.stringify(x.a||{})});return JSON.stringify(await r.json())}'''
    print('heute trotzdem:',a.evaluate(R,['vote',{'a':{'training':1,'is_coming':True}}]),'fremdes Team:',a.evaluate(R,['vote',{'a':{'training':4,'is_coming':True}}]),'ohne Login:',a.evaluate(R,['overview',{'anon':True}]))
    d=phone(); reg(d,'d@x.ch'); print('ohne Code:',d.evaluate(R,['overview',{}]),[d.evaluate(R,['join_club',{'a':{'code':'x','my_name':'Dd','my_number':None,'my_team':'black'}}]) for _ in range(6)])
    c.click('#del'); c.locator('#yes-del').scroll_into_view_if_needed(); snap(c); c.click('#yes-del'); c.wait_for_selector('#to-signup'); a.reload(); a.wait_for_selector('[data-who]'); a.locator('[data-who]').nth(1).click(); print('nach Löschen:',a.inner_text('.who').replace('\n',' | '))
    a.click('#out'); a.wait_for_selector('#to-signup'); a.fill('#email','a@x.ch'); a.fill('#pw','sicher-12345'); a.click('[type=submit]'); a.wait_for_selector('[data-who]'); print('wieder drin, Fehler:',errs)
S=Image.new('RGB',(len(ims)*400,844),(90,120,170))
for i,m in enumerate(ims): S.paste(m,(i*400,0))
S.save('e2e.png')

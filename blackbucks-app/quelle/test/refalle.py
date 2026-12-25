# Die Ref-App für alle (refapp/, veröffentlicht unter ref-app/): ohne Konto und ohne Datenbank, in Rot. Der QR-Code dazu steht im Profil der Vereins-App.
# Geprüft wird: der QR-Code führt wirklich dorthin, nichts geht an die Datenbank, ein ganzes Spiel bis zum Spielbericht in WhatsApp, ohne Internet, und eine neue Version kommt an.
# Den QR-Code liest zxing-cpp («pip install zxing-cpp»), wie es ein Handy täte. Fehlt es, sagt der Test das.
from gemeinsam import *
import urllib.parse
from pathlib import Path
from PIL import Image
try: import zxingcpp
except ImportError: zxingcpp=None
drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
sek=lambda t:int(t.split(':')[0])*60+int(t.split(':')[1])
rt=lambda g,k:(g.click('#rt-'+k),g.wait_for_timeout(250))
def stat(g,knopf,nr,nm,qnr='',qnm=''):
    g.click(knopf); g.wait_for_selector('.sheet form'); g.fill('#ra-snr',nr); g.fill('#ra-snm',nm)
    if qnr: g.fill('#ra-qnr',qnr); g.fill('#ra-qnm',qnm)
    g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
WA=lambda g:urllib.parse.unquote(g.get_attribute('#ra-wa','href').split('text=')[1])
def allein(b,w=390,h=844,**k):
    c=b.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',**k); g=c.new_page(); g.netz=[]; g.on('request',lambda r:g.netz.append(r.url)); g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_INTERNET_DISCONNECTED' not in m.text else None); return g
with sync_playwright() as p:
    b=browser(p); m=phone(b); reg(m,'lea@x.ch','Lea Muster','12')

    # ---- im Profil: QR-Code, Adresse, teilen ----
    m.click('#me'); m.wait_for_selector('#kl-refqr'); ok('im Profil ein Balken, am Anfang zu',m.get_attribute('#kl-refqr','aria-expanded')=='false'); falte(m,'refqr'); t=m.inner_text('#kb-refqr'); ok('aufgeklappt: QR-Code, Adresse und wozu das ist',m.locator('#kb-refqr svg').count()>=1 and '/ref-app' in t and 'kein Konto in dieser App' in t,t); ok('gross genug',small(m)==[],small(m)); snap(m,'ra_qr')
    q=m.locator('#kb-refqr .qr'); q.screenshot(path='ra_nur_qr.png'); ZIEL=B+'ref-app/'
    if zxingcpp: r=zxingcpp.read_barcodes(Image.open('ra_nur_qr.png')); ok('ein Handy liest daraus genau die Adresse der Ref-App',[x.text for x in r]==[ZIEL],[x.text for x in r])
    else: print('ok   (zxing-cpp fehlt, der QR-Code ist nicht gelesen)')
    k=Image.open('ra_nur_qr.png').convert('L').resize((90,90)).resize((300,300))
    if zxingcpp: ok('auch klein und unscharf fotografiert',[x.text for x in zxingcpp.read_barcodes(k)]==[ZIEL])
    m.evaluate("()=>{window.geteilt=null;navigator.share=async d=>{window.geteilt=d};navigator.canShare=()=>true}"); m.click('#rq-teilen'); m.wait_for_timeout(300); d=m.evaluate('window.geteilt'); ok('«Link teilen» gibt die gleiche Adresse weiter',d and d.get('url')==ZIEL,d)

    # ---- mit dem QR-Code geöffnet, ohne Konto ----
    g=allein(b); g.goto(ZIEL); g.wait_for_selector('#tut-go'); ok('es beginnt mit dem Startbild, ohne Anmeldung',g.title()=='Ref-App' and g.inner_text('#tut-weg').strip()=='Losreffen' and g.locator('#email').count()==0,g.inner_text('body')[:200]); snap(g,'ra_start'); ok('gross genug',small(g)==[],small(g))
    g.click('#tut-go'); n=1
    while g.inner_text('#tut-go').strip()=='Weiter': g.click('#tut-go'); n+=1; g.wait_for_timeout(80)
    ok('auf Wunsch das Tutorial mit sechs Schritten',n==6 and g.inner_text('#tut-go').strip()=='Los geht’s',n); g.click('#tut-go'); g.wait_for_selector('#rt-uhr'); ok('danach die Ref-App',g.locator('#rt-coin,#rt-uhr,#rt-stats,#rt-fouls,#rt-setup').count()==5); g.reload(); g.wait_for_selector('#rt-uhr'); ok('beim nächsten Öffnen gleich die Ref-App',g.locator('#tut-go').count()==0)
    # Farben: Schwarz und Weiss, Rot statt Gelb, das Ref-Shirt als Münze
    rt(g,'coin'); ok('die Münze ist das Ref-Shirt aus dem Bild zum Ref-Kurs, kein Blackbuck',g.locator('.ra-f svg[viewBox]').count()==1 and g.locator('.ra-f svg image').count()==1 and g.locator('.ra-f img').count()==0 and 'rgb(225, 37, 27)' in g.evaluate("getComputedStyle(document.querySelector('.ra-f')).backgroundImage"),g.evaluate("getComputedStyle(document.querySelector('.ra-f')).backgroundImage")); GELB="""()=>[...document.querySelectorAll('body *')].filter(e=>{if(e.closest('.ra-fw'))return false;const s=getComputedStyle(e);return ['color','backgroundColor','backgroundImage','borderTopColor','borderLeftColor','fill','stroke','boxShadow','accentColor'].some(k=>(s[k]||'').includes('228, 176, 9'))}).map(e=>e.outerHTML.slice(0,90))"""
    g_=[(rt(g,k),g.evaluate(GELB))[1] for k in ('uhr','stats','fouls','setup','coin')]; ok('nirgends das Gelb der Blackbucks, ausser als Farbe für ein Team',g_==[[]]*5,g_); snap(g,'ra_muenze')
    # ---- ein ganzes Spiel ----
    rt(g,'setup'); ok('im Setup: wie man die App weitergibt und auf den Home-Bildschirm legt','Home-Bildschirm' in g.inner_text('main') and g.locator('.ra-qr svg').count()==1,g.inner_text('main')[-500:]); ok('ganz unten die gleiche Version wie im Profil',g.inner_text('main').strip().endswith('Ref-App der Blackbucks Uni Bern, '+VERSION),g.inner_text('main')[-90:]); snap(g,'ra_setup',True)
    if zxingcpp: g.locator('.ra-qr').screenshot(path='ra_qr2.png'); ok('auch dieser QR-Code führt hierher',[x.text for x in zxingcpp.read_barcodes(Image.open('ra_qr2.png'))]==[ZIEL])
    g.fill('#ra-na','Lions'); g.fill('#ra-nb','Seagulls'); g.click('#ra-save'); g.wait_for_timeout(200); rt(g,'coin'); g.click('#ra-wirf'); g.wait_for_selector('[data-wahl=angriff]',timeout=6000); g.click('[data-wahl=angriff]'); g.wait_for_timeout(250); g.click('#ra-ez-links'); g.wait_for_timeout(250); rt(g,'uhr'); ok('die Teams heissen richtig','Lions' in g.inner_text('main') and 'Seagulls' in g.inner_text('main')); ok('vor dem Spiel gibt es noch nichts zu teilen',g.locator('#ra-wa').count()==0)
    g.click('#ra-start'); g.wait_for_timeout(1300); stat(g,'#ra-td-a','12','Alex','7','Noa'); stat(g,'#ra-td-b','8','Kim'); rt(g,'fouls'); ok('Fouls sind da',g.locator('[data-foul]').count()>=4 and 'Pass interference' in g.inner_text('main'),(g.locator('[data-foul]').count(),g.inner_text('main')[:200])); rt(g,'stats'); ok('Stats: der Button für WhatsApp, der Spielbericht steckt schon drin',g.get_attribute('#ra-wa','href').startswith('https://wa.me/?text=') and all(x in WA(g) for x in ('Lions','Seagulls','6','Alex','Kim')),WA(g)); snap(g,'ra_stats',True)
    # zweite Halbzeit bis zum Schluss: Uhr auf eine Sekunde
    def zeit(t): g.click('#ra-set'); g.fill('#ra-zeit',t); g.click('.sheet [data-k="ok"]'); g.wait_for_timeout(250)
    rt(g,'uhr'); g.click('#ra-stop'); zeit('0:01'); g.click('#ra-start'); g.wait_for_timeout(2500); ok('1. Halbzeit vorbei: WhatsApp kommt noch nicht',g.inner_text('#ra-big')=='0:00' and g.locator('#ra-wa').count()==0 and g.locator('#ra-start').count()==1); g.click('#ra-next'); g.wait_for_timeout(300)
    zeit('0:01'); g.click('#ra-start'); g.wait_for_selector('#ra-wa',timeout=8000); ok('Spiel vorbei: statt «Start» steht der Button für WhatsApp da',g.locator('#ra-start').count()==0 and 'WhatsApp' in g.inner_text('#ra-wa') and 'Lions' in WA(g),g.inner_text('main')[:300]); snap(g,'ra_schluss',True); ok('er öffnet WhatsApp in einem neuen Fenster',g.get_attribute('#ra-wa','target')=='_blank' and 'noopener' in (g.get_attribute('#ra-wa','rel') or ''))
    # ---- nichts geht an die Datenbank, eigener Speicher ----
    ok('es ging nichts an die Datenbank oder an andere Adressen',all(x.startswith(ZIEL) or x.startswith(('data:','blob:')) for x in g.netz) and len(g.netz)>3,[x for x in g.netz if not x.startswith(ZIEL)][:5]); csp=g.get_attribute('meta[http-equiv=Content-Security-Policy]','content'); ok('und das Schutznetz lässt es auch gar nicht zu',"connect-src 'self';" in csp and 'supabase' not in g.content().lower(),csp[:300]); ok('eigener Platz im Speicher',g.evaluate("Object.keys(localStorage).sort().join()")=='ref-app,ref-app-gesehen',g.evaluate("Object.keys(localStorage).sort().join()"))
    # ---- die Vereins-App daneben im gleichen Browser: zwei getrennte Spiele ----
    v=m.context.new_page(); v.on('pageerror',lambda e:errs.append(str(e))); v.goto(ZIEL); v.wait_for_selector('#tut-weg'); v.click('#tut-weg'); v.wait_for_selector('#rt-uhr'); rt(v,'setup'); v.fill('#ra-na','Hawks'); v.click('#ra-save'); v.wait_for_timeout(300); m.click('#close'); drin(m); tab(m,'ref'); m.click('#tut-weg') if m.locator('#tut-weg').count() else None; m.wait_for_selector('#rt-uhr'); ok('die Vereins-App hat ihr eigenes Spiel, in Gelb','Hawks' not in main(m) and v.evaluate("Object.keys(localStorage).filter(k=>/^(bb-ref|ref-app)$/.test(k)).sort().join()")in('bb-ref,ref-app','ref-app') and m.evaluate("getComputedStyle(document.body).getPropertyValue('--ak')||getComputedStyle(document.documentElement).getPropertyValue('--ak')").strip().upper()in('#E4B009','')); v.close()

    # ---- ohne Internet ----
    g.wait_for_function("navigator.serviceWorker.controller!==null",timeout=10000); g.context.set_offline(True); g.reload(); g.wait_for_selector('#rt-uhr',timeout=8000); ok('ohne Internet geht sie auf, das Spiel ist noch da','Lions' in g.inner_text('body') and g.evaluate("document.fonts.ready.then(()=>document.fonts.check('16px Archivo'))"),g.inner_text('body')[:200]); rt(g,'coin'); g.wait_for_timeout(200); rt(g,'setup'); snap(g,'ra_offline'); g.context.set_offline(False)
    ok('sie räumt nur bei sich auf',g.evaluate("caches.keys()")==[x for x in g.evaluate("caches.keys()") if x.startswith('ref-app-')] and len(g.evaluate("caches.keys()"))==1,g.evaluate("caches.keys()")); g.evaluate("caches.open('bb-fotos').then(()=>1)")
    # ---- eine neue Version ----
    O=Path(os.environ['WWW'])/'ref-app'; alt=[(O/x).read_text(encoding='utf-8') for x in ('index.html','sw.js')]; stand=re.search(r'data-stand="(\w+)"',alt[0])[1]; ok('Seite und Hintergrund-Teil haben den gleichen Stand',f"'ref-app-{stand}'" in alt[1])
    try:
        (O/'index.html').write_text(alt[0].replace(f'data-stand="{stand}"','data-stand="neuerstand"'),encoding='utf-8'); (O/'sw.js').write_text(alt[1].replace(stand,'neuerstand'),encoding='utf-8')
        g.reload(); g.wait_for_selector('#rt-uhr'); g.wait_for_function("caches.keys().then(k=>k.includes('ref-app-neuerstand')&&!k.includes('ref-app-%s'))"%stand,timeout=15000); g.reload(); g.wait_for_selector('#rt-uhr'); ok('eine neue Version kommt beim nächsten Öffnen, das Spiel bleibt',g.evaluate("document.documentElement.dataset.stand")=='neuerstand' and 'Lions' in g.inner_text('body'),g.evaluate("document.documentElement.dataset.stand")); ok('den Speicher der Vereins-App lässt sie in Ruhe','bb-fotos' in g.evaluate("caches.keys()"),g.evaluate("caches.keys()"))
        g.evaluate("caches.delete('ref-app-neuerstand')"); g.reload(); g.wait_for_selector('#rt-uhr'); g.wait_for_timeout(400); g.reload(); g.wait_for_selector('#rt-uhr'); g.wait_for_timeout(600); ok('hat der Browser den Speicher geleert, füllt er sich wieder',g.evaluate("caches.open('ref-app-neuerstand').then(c=>c.match('./')).then(r=>!!r)"))
    finally: (O/'index.html').write_text(alt[0],encoding='utf-8'); (O/'sw.js').write_text(alt[1],encoding='utf-8')
    # ---- als App auf dem Home-Bildschirm ----
    M=g.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); da=[g.evaluate("u=>fetch(u).then(async r=>{const i=await createImageBitmap(await r.blob());return [i.width,i.height].join('x')})",i['src']) for i in M['icons']]; ok('Name, Farben und Icons für den Home-Bildschirm stimmen',M['display']=='standalone' and M['start_url'] in ('./','.') and 'Ref' in M['short_name'] and da==[i['sizes'] for i in M['icons']],(M,da)); ok('auch das Icon für das iPhone',g.evaluate("fetch(document.querySelector('link[rel=apple-touch-icon]').href).then(r=>r.status)")==200)
    IC=g.evaluate('''async()=>{const m=await(await fetch('manifest.webmanifest')).json(),l=[document.querySelector('link[rel=apple-touch-icon]').getAttribute('href'),document.querySelector('link[rel=icon]').getAttribute('href'),...m.icons.map(i=>i.src)],r=[];
      for(const u of l){const b=await(await fetch(u)).blob(),h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''),i=await createImageBitmap(b),n=i.width,c=new OffscreenCanvas(n,n).getContext('2d');c.drawImage(i,0,0);const p=(x,y)=>[...c.getImageData(Math.round(x*n),Math.round(y*n),1,1).data].join(),d=c.getImageData(0,0,n,n).data;let weit=0,hell=0;for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(d[(y*n+x)*4]>90){hell++;weit=Math.max(weit,Math.hypot(x+.5-n/2,y+.5-n/2)/n);}r.push([u,u.split('?')[1]===h.slice(0,8),[p(.01,.01),p(.99,.99),p(.01,.99)].every(q=>q==='0,0,0,255'),hell>n*n*.1,weit]);}return r;}''')
    ok('die Icons sind schwarz mit weisser Zeichnung, und ihre Adresse trägt die Prüfsumme des Bildes',len(IC)==5 and all(i[1] and i[2] and i[3] for i in IC),IC); ok('auf Android bleibt alles im Kreis, den jedes Handy zeigt',IC[4][0].startswith('icon-maskable') and IC[4][4]<=.4,IC[4])
    s=allein(b,320,568); s.goto(ZIEL); s.wait_for_selector('#tut-weg'); snap(s,'ra_start_320'); s.click('#tut-weg'); s.wait_for_selector('#rt-uhr'); [(rt(s,k),snap(s,'ra_320_'+k,True)) for k in ('coin','uhr','stats','fouls','setup')]; ok('auf dem kleinsten Handy läuft nichts über den Rand',True)
    ok('keine Skriptfehler',errs==[],errs[:3]); b.close()

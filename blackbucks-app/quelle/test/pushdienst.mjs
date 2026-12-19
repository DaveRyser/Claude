// Ersatz für die Push-Dienste von Google und Apple, nur für die Tests.
// Erzeugt Handys mit Schlüsseln (GET /neu/<id>), prüft bei jeder Nachricht die VAPID-Unterschrift und entschlüsselt den Inhalt
// mit einer fremden Bibliothek (http_ece). So zeigt sich, ob die Funktion «push» richtig verschlüsselt. Handys mit «weg» im Namen gibt es nicht mehr (410).
import http from 'node:http';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const ece=createRequire(import.meta.url)('http_ece');
const PORT=+process.env.PUSHPORT,ORIGIN=`http://127.0.0.1:${PORT}`,b64u=b=>Buffer.from(b).toString('base64url');
const devices={},log=[];
function check(auth){
  const m=/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(auth||'');if(!m)return 'Authorization falsch';
  const [,h,c,s,k]=m,raw=Buffer.from(k,'base64url');if(raw.length!==65||raw[0]!==4)return 'Schlüssel falsch';
  const pub=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:b64u(raw.subarray(1,33)),y:b64u(raw.subarray(33))},format:'jwk'});
  const head=JSON.parse(Buffer.from(h,'base64url')),claim=JSON.parse(Buffer.from(c,'base64url')),now=Date.now()/1000;
  if(head.alg!=='ES256'||head.typ!=='JWT')return 'Kopf falsch';
  if(!crypto.verify('sha256',Buffer.from(h+'.'+c),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url')))return 'Unterschrift falsch';
  if(claim.aud!==ORIGIN)return 'aud falsch: '+claim.aud;
  if(!(claim.exp>now&&claim.exp<=now+86400))return 'exp falsch';
  if(!/^(https:|mailto:)/.test(claim.sub))return 'sub falsch';
  return {key:k};
}
http.createServer((req,res)=>{
  const u=new URL(req.url,ORIGIN),end=(code,o)=>{res.writeHead(code,{'content-type':'application/json','access-control-allow-origin':'*'});res.end(JSON.stringify(o));};
  if(req.method==='GET'&&u.pathname.startsWith('/neu/')){
    const id=u.pathname.slice(5),ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();const auth=crypto.randomBytes(16);devices[id]={ecdh,auth};
    return end(200,{endpoint:`${ORIGIN}/push/${id}`,p256dh:b64u(ecdh.getPublicKey()),auth:b64u(auth)});
  }
  if(req.method==='GET'&&u.pathname==='/log')return end(200,log);
  if(req.method==='GET'&&u.pathname==='/leer'){log.length=0;return end(200,{});}
  if(req.method==='POST'&&u.pathname.startsWith('/push/')){
    const id=u.pathname.slice(6),parts=[];req.on('data',d=>parts.push(d));req.on('end',()=>{
      const body=Buffer.concat(parts),d=devices[id],v=check(req.headers.authorization),e={id,ttl:req.headers.ttl,urgency:req.headers.urgency,encoding:req.headers['content-encoding']};
      if(typeof v==='string'){e.fehler=v;log.push(e);return end(401,{});}
      e.key=v.key;if(id.includes('weg')){e.weg=true;log.push(e);return end(410,{});}
      if(!d){e.fehler='Handy unbekannt';log.push(e);return end(404,{});}
      try{e.inhalt=JSON.parse(ece.decrypt(body,{version:'aes128gcm',privateKey:d.ecdh,authSecret:d.auth}).toString());}catch(x){e.fehler='entschlüsseln: '+x.message;}
      log.push(e);end(e.fehler?400:201,{});
    });return;
  }
  end(404,{});
}).listen(PORT,'127.0.0.1');

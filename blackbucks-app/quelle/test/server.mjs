// stand-in for Supabase, only for tests: real Postgres with the real rules, a small login with sessions and authenticator codes like Supabase
import http from 'node:http';import fs from 'node:fs';import pg from 'pg';import {randomUUID as uid,randomBytes,createHash,createHmac} from 'node:crypto';
const db=new pg.Pool({host:'127.0.0.1',port:+process.env.PGPORT,user:'postgres',database:'postgres'}),tok=new Map(),ref=new Map(),codes=new Map(),chal=new Map(),S=process.env.WWW;
// Dateien im Speicher liegen hier. Wer sie hochladen, ansehen und löschen darf, entscheiden wie bei Supabase die Policies auf storage.objects.
const STORE=(process.env.W||'/tmp')+'/speicher',KEY=randomBytes(16);
// E-Mails verschickt der Ersatz keine, die Tests holen den Code unter /test/code. Adressen mit «bestaetigen» müssen zuerst bestätigt werden, an «@aus.test» geht keine E-Mail.
const mail=m=>codes.set(m,String(Math.floor(1e5+Math.random()*9e5)));const offen=new Set();
// /test/aal2?on=1: alle neuen Anmeldungen gelten als mit Code bestätigt. Für ältere Tests, die nichts mit Zwei-Faktor zu tun haben.
let AAL2=false;
// /test/alt?h=13: Der Code der Authenticator-App gilt als so viele Stunden alt, bis er neu eingegeben wird.
let ALT=0;
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
// Codes wie in jeder Authenticator-App (RFC 6238): 30 Sekunden, 6 Ziffern
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',enc32=b=>{let bits='',o='';for(const x of b)bits+=x.toString(2).padStart(8,'0');for(let i=0;i<bits.length;i+=5)o+=B32[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return o;};
const dec32=s=>{let bits='';for(const c of s.replace(/=+$/,''))bits+=B32.indexOf(c).toString(2).padStart(5,'0');const o=[];for(let i=0;i+8<=bits.length;i+=8)o.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(o);};
const totp=(sec,step)=>{const c=Buffer.alloc(8);c.writeBigUInt64BE(BigInt(step));const h=createHmac('sha1',dec32(sec)).update(c).digest(),o=h[19]&15;return String(((h.readUInt32BE(o)&0x7fffffff)%1e6)).padStart(6,'0');};
const okCode=(sec,code)=>{const n=Math.floor(Date.now()/30000);return [-1,0,1].some(d=>totp(sec,n+d)===String(code));};
const user=async(id,email)=>{const f=await db.query("select id,friendly_name,factor_type,status,created_at,updated_at from auth.mfa_factors where user_id=$1 order by created_at",[id]);return {id,email,aud:'authenticated',role:'authenticated',factors:f.rows.length?f.rows:undefined};};
const verified=async id=>(await db.query("select 1 from auth.mfa_factors where user_id=$1 and status='verified'",[id])).rowCount>0;
// Ein Gerät ist eine Session. aal2 heisst: Code aus der Authenticator-App bestätigt.
const ses=async(id,email,sid,aal)=>{
  if(!sid){sid=uid();await db.query('insert into auth.sessions(id,user_id,aal) values($1,$2,$3)',[sid,id,AAL2?'aal2':'aal1']);}
  if(aal)await db.query('update auth.sessions set aal=$2 where id=$1',[sid,aal]);
  aal=(await db.query('select aal from auth.sessions where id=$1',[sid])).rows[0].aal;
  const e=Math.floor(Date.now()/1000)+3600,p={sub:id,exp:e,role:'authenticated',aal,amr:[{method:'password',timestamp:e-3600}].concat(aal==='aal2'?[{method:'totp',timestamp:e-3600-ALT*3600}]:[]),session_id:sid,n:uid()};
  const a=b64({alg:'HS256',typ:'JWT'})+'.'+b64(p)+'.eA',r=uid();tok.set(a,{id,sid,p});ref.set(r,{id,sid,email});
  return{access_token:a,refresh_token:r,token_type:'bearer',expires_in:3600,expires_at:e,user:await user(id,email)};
};
// als die angemeldete Person in der Datenbank arbeiten, mit ihren Rechten
const als=async(T,run)=>{const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${T?'authenticated':'anon'}`);await c.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",[T?.id||'',T?JSON.stringify(T.p):'']);const x=await run(c);await c.query('commit');return x;}catch(e){await c.query('rollback');throw e;}finally{c.release();}};
const sign=(n,exp)=>exp+'.'+createHmac('sha256',KEY).update(n+'|'+exp).digest('base64url');
http.createServer(async(q,r)=>{const parts=[];for await(const c of q)parts.push(c);const raw=Buffer.concat(parts);let b=raw.toString();const u=new URL(q.url,'http://x'),H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','content-type':'application/json'},send=(s,o)=>{r.writeHead(s,H);r.end(o===undefined?'':JSON.stringify(o));};
 try{if(q.method==='OPTIONS')return send(200);const t=(q.headers.authorization||'').slice(7),T=tok.get(t),me=T?.id,P=u.pathname;
 // Speicher wie bei Supabase: hochladen, Link mit Ablaufzeit, abspielen mit Range, löschen
 if(P.startsWith('/storage/v1/')){
   const err=(s,code,m)=>send(s,{statusCode:String(code),error:code,message:m});
   let m=P.match(/^\/storage\/v1\/object\/sign\/([\w-]+)\/(.+)$/);
   if(m&&q.method==='GET'){const [, bk,n]=m,name=decodeURIComponent(n),[exp]=(u.searchParams.get('token')||'').split('.');
     if(!exp||sign(bk+'/'+name,exp)!==u.searchParams.get('token')||+exp<Date.now()/1000)return err(400,'InvalidJWT','invalid signature');
     const f=STORE+'/'+bk+'/'+name;if(!fs.existsSync(f))return err(404,'not_found','Object not found');
     const typ=(await db.query("select metadata->>'mimetype' as t from storage.objects where bucket_id=$1 and name=$2",[bk,name])).rows[0]?.t||'application/octet-stream',size=fs.statSync(f).size,rg=/bytes=(\d*)-(\d*)/.exec(q.headers.range||'');
     if(rg){const a=rg[1]?+rg[1]:size-+rg[2],z=rg[1]&&rg[2]?Math.min(+rg[2],size-1):size-1;r.writeHead(206,{'content-type':typ,'accept-ranges':'bytes','content-range':`bytes ${a}-${z}/${size}`,'content-length':z-a+1,'access-control-allow-origin':'*'});return fs.createReadStream(f,{start:a,end:z}).pipe(r);}
     r.writeHead(200,{'content-type':typ,'accept-ranges':'bytes','content-length':size,'access-control-allow-origin':'*'});return fs.createReadStream(f).pipe(r);}
   if(m&&q.method==='POST'){const [, bk,n]=m,name=decodeURIComponent(n),j=b?JSON.parse(b):{};
     const ok=await als(T,c=>c.query('select 1 from storage.objects where bucket_id=$1 and name=$2',[bk,name]));if(!ok.rowCount)return err(400,'not_found','Object not found');
     const exp=Math.floor(Date.now()/1000)+(+j.expiresIn||60);return send(200,{signedURL:`/object/sign/${bk}/${name}?token=${sign(bk+'/'+name,exp)}`});}
   // mehrere Links auf einmal. Was die Person nicht sehen darf, kommt mit einem Fehler statt mit einem Link zurück.
   m=P.match(/^\/storage\/v1\/object\/sign\/([\w-]+)$/);
   if(m&&q.method==='POST'){const j=b?JSON.parse(b):{},l=Array.isArray(j.paths)?j.paths:[],x=await als(T,c=>c.query('select name from storage.objects where bucket_id=$1 and name = any($2::text[])',[m[1],l])),da=new Set(x.rows.map(o=>o.name)),exp=Math.floor(Date.now()/1000)+(+j.expiresIn||60);
     return send(200,l.map(n=>da.has(n)?{error:null,path:n,signedURL:`/object/sign/${m[1]}/${n}?token=${sign(m[1]+'/'+n,exp)}`}:{error:'Either the object does not exist or you do not have access to it',path:n,signedURL:null}));}
   // Inhalt eines Ordners wie bei Supabase: nur, was die Person sehen darf, Namen ohne den Ordner davor
   m=P.match(/^\/storage\/v1\/object\/list\/([\w-]+)$/);
   if(m&&q.method==='POST'){const j=b?JSON.parse(b):{};let pre=String(j.prefix||'');if(pre&&!pre.endsWith('/'))pre+='/';
     const x=await als(T,c=>c.query("select id,name,metadata,created_at,updated_at,last_accessed_at from storage.objects where bucket_id=$1 and starts_with(name,$2) order by name limit $3 offset $4",[m[1],pre,+j.limit||100,+j.offset||0]));
     return send(200,x.rows.filter(o=>!o.name.slice(pre.length).includes('/')).map(o=>({...o,name:o.name.slice(pre.length)})));}
   m=P.match(/^\/storage\/v1\/object\/([\w-]+)$/);
   if(m&&q.method==='DELETE'){const j=b?JSON.parse(b):{},l=Array.isArray(j.prefixes)?j.prefixes:[];
     const x=await als(T,c=>c.query('delete from storage.objects where bucket_id=$1 and name = any($2::text[]) returning name,id',[m[1],l]));
     for(const o of x.rows)fs.rmSync(STORE+'/'+m[1]+'/'+o.name,{force:true});return send(200,x.rows.map(o=>({name:o.name,id:o.id,bucket_id:m[1]})));}
   m=P.match(/^\/storage\/v1\/object\/([\w-]+)\/(.+)$/);
   if(m&&q.method==='POST'){const [, bk,n]=m,name=decodeURIComponent(n),typ=(q.headers['content-type']||'').split(';')[0];
     if(name.split('/').some(x=>x===''||x==='.'||x==='..'))return err(400,'InvalidKey','Invalid key');
     const k=(await db.query('select file_size_limit as l, allowed_mime_types as a from storage.buckets where id=$1',[bk])).rows[0];if(!k)return err(400,'Bucket not found','Bucket not found');
     if(k.l&&raw.length>+k.l)return err(413,'Payload too large','The object exceeded the maximum allowed size');
     if(k.a&&!k.a.includes(typ))return err(415,'invalid_mime_type',`mime type ${typ} is not supported`);
     try{await als(T,c=>c.query('insert into storage.objects(bucket_id,name,owner,metadata) values($1,$2,$3,$4)',[bk,name,me||null,{mimetype:typ,size:raw.length}]));}
     catch(e){return e.code==='23505'?err(409,'Duplicate','The resource already exists'):err(403,'Unauthorized','new row violates row-level security policy');}
     const ziel=STORE+'/'+bk+'/'+name;fs.mkdirSync(ziel.replace(/\/[^/]*$/,''),{recursive:true});fs.writeFileSync(ziel,raw);return send(200,{Id:uid(),Key:bk+'/'+name});}
   return err(404,'not_found','unbekannt '+P);}
 const j=b?JSON.parse(b):{};
 // Login-Funktionen prüfen, ob es das Gerät noch gibt. Die Datenbank prüft nur den Ausweis, wie bei Supabase.
 const live=async()=>T&&(await db.query('select aal from auth.sessions where id=$1',[T.sid])).rows[0];
 const mail1=async id=>(await db.query('select email from auth.users where id=$1',[id])).rows[0]?.email;
 if(P==='/test/aal2'){AAL2=u.searchParams.get('on')==='1';return send(200,AAL2);}
 if(P==='/test/alt'){ALT=+u.searchParams.get('h')||0;return send(200,ALT);}
 if(P==='/test/code')return send(200,codes.get(u.searchParams.get('m'))||null);
 if(P==='/test/totp'){const x=await db.query("select f.secret from auth.mfa_factors f join auth.users u on u.id=f.user_id where u.email=$1 order by f.created_at desc limit 1",[u.searchParams.get('m')]);return send(200,x.rowCount?totp(x.rows[0].secret,Math.floor(Date.now()/30000)):null);}
 if(P==='/auth/v1/signup'){const x=await db.query('select 1 from auth.users where email=$1',[j.email]),zu=/bestaetigen/.test(j.email);if(x.rowCount&&zu)return send(200,{id:uid(),email:j.email,aud:'authenticated',identities:[]});if(x.rowCount)return send(422,{code:422,error_code:'user_already_exists',msg:'x'});const id=uid();await db.query('insert into auth.users(id,email,pw,raw_user_meta_data) values($1,$2,$3,$4)',[id,j.email,j.password,j.data||{}]);if(zu){offen.add(j.email);mail(j.email);return send(200,{id,email:j.email,aud:'authenticated',identities:[{id}]});}return send(200,await ses(id,j.email));}
 if(P==='/auth/v1/recover'||P==='/auth/v1/resend'){if(/@aus\.test$/.test(j.email))return send(400,{code:400,error_code:'email_address_not_authorized',msg:'Email address "'+j.email+'" cannot be used as it is not authorized'});if((await db.query('select 1 from auth.users where email=$1',[j.email])).rowCount)mail(j.email);return send(200,{});}
 if(P==='/auth/v1/verify'){const x=await db.query('select id from auth.users where email=$1',[j.email]);if(!x.rowCount||codes.get(j.email)!==j.token)return send(403,{code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'});codes.delete(j.email);offen.delete(j.email);return send(200,await ses(x.rows[0].id,j.email));}
 if(P==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token'){
   const R=ref.get(j.refresh_token),s=R&&(await db.query('select aal from auth.sessions where id=$1',[R.sid])).rows[0];
   if(!s)return send(400,{code:400,error_code:'refresh_token_not_found',msg:'Invalid Refresh Token: Refresh Token Not Found'});
   ref.delete(j.refresh_token);return send(200,await ses(R.id,R.email,R.sid,s.aal==='aal2'&&!(await verified(R.id))?'aal1':undefined));}
 if(P==='/auth/v1/token'){const x=await db.query('select id from auth.users where email=$1 and pw=$2',[j.email,j.password]);if(x.rowCount&&offen.has(j.email))return send(400,{code:400,error_code:'email_not_confirmed',msg:'x'});return x.rowCount?send(200,await ses(x.rows[0].id,j.email)):send(400,{code:400,error_code:'invalid_credentials',msg:'x'});}
 if(P==='/auth/v1/logout'){const sc=u.searchParams.get('scope')||'global';if(T){if(sc==='others')await db.query('delete from auth.sessions where user_id=$1 and id<>$2',[me,T.sid]);else if(sc==='local')await db.query('delete from auth.sessions where id=$1',[T.sid]);else await db.query('delete from auth.sessions where user_id=$1',[me]);}return send(204);}
 if(P.startsWith('/auth/v1/')){
   const s=await live();if(!s)return send(403,{code:403,error_code:'session_not_found',msg:'Session from session_id claim in JWT does not exist'});const email=await mail1(me),aal2=s.aal==='aal2';
   if(P==='/auth/v1/user'){if(q.method==='GET')return send(200,await user(me,email));const x=await db.query('select pw from auth.users where id=$1',[me]);
     if(j.password&&!aal2&&await verified(me))return send(401,{code:401,error_code:'insufficient_aal',msg:'AAL2 session is required to update email or password when MFA is enabled.'});
     if(x.rows[0].pw===j.password)return send(422,{code:422,error_code:'same_password',msg:'x'});await db.query('update auth.users set pw=$2 where id=$1',[me,j.password]);return send(200,await user(me,email));}
   if(P==='/auth/v1/factors'&&q.method==='POST'){
     if(!aal2&&await verified(me))return send(403,{code:403,error_code:'insufficient_aal',msg:'AAL2 required to enroll a new factor'});
     if((await db.query('select 1 from auth.mfa_factors where user_id=$1 and friendly_name=$2',[me,j.friendly_name||''])).rowCount)return send(422,{code:422,error_code:'mfa_factor_name_conflict',msg:'A factor with the friendly name "'+j.friendly_name+'" for this user already exists'});
     const id=uid(),sec=enc32(randomBytes(20)),iss=j.issuer||'127.0.0.1';await db.query('insert into auth.mfa_factors(id,user_id,friendly_name,secret) values($1,$2,$3,$4)',[id,me,j.friendly_name||'',sec]);
     const uri=`otpauth://totp/${encodeURIComponent(iss)}:${encodeURIComponent(email)}?secret=${sec}&issuer=${encodeURIComponent(iss)}`;
     return send(200,{id,type:'totp',friendly_name:j.friendly_name,totp:{qr_code:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h29v29H0z"/><path fill="#000000" d="M2 2h7v7H2zM20 2h7v7h-7zM2 20h7v7H2zM11 4h2v2h-2zM14 8h3v2h-3zM11 13h7v3h-7zM20 13h3v2h-3zM13 20h2v5h-2zM18 18h6v2h-6zM22 23h3v3h-3z"/></svg>',secret:sec,uri}});}
   const m=P.match(/^\/auth\/v1\/factors\/([\w-]+)(\/challenge|\/verify)?$/);
   if(m){const f=(await db.query('select * from auth.mfa_factors where id=$1 and user_id=$2',[m[1],me])).rows[0];if(!f)return send(404,{code:404,error_code:'mfa_factor_not_found',msg:'Factor not found'});
     if(m[2]==='/challenge'){const c=uid();chal.set(c,{f:f.id,at:Date.now()});return send(200,{id:c,type:'totp',expires_at:Math.floor(Date.now()/1000)+300});}
     if(m[2]==='/verify'){const c=chal.get(j.challenge_id);if(!c||c.f!==f.id)return send(422,{code:422,error_code:'mfa_challenge_expired',msg:'MFA challenge has expired'});
       if(!okCode(f.secret,j.code))return send(422,{code:422,error_code:'mfa_verification_failed',msg:'Invalid TOTP code entered'});chal.delete(j.challenge_id);ALT=0;
       await db.query("update auth.mfa_factors set status='verified',updated_at=now() where id=$1",[f.id]);return send(200,await ses(me,email,T.sid,'aal2'));}
     if(q.method==='DELETE'){if(f.status==='verified'&&!aal2)return send(403,{code:403,error_code:'insufficient_aal',msg:'AAL2 required to unenroll verified factor'});await db.query('delete from auth.mfa_factors where id=$1',[f.id]);return send(200,{id:f.id});}}
   return send(404,{message:'unbekannt '+P});}
 // wie Supabase ab Schritt 22: der Kalender holt das Abo mit GET, Schlüssel und geheimer Link stehen im Link. Die Datei kommt roh, mit den Kopfzeilen aus response.headers.
 if(q.method==='GET'&&P==='/rest/v1/rpc/kalender'){const u=new URL(q.url,'http://x');if(!u.searchParams.get('apikey'))return send(401,{message:'No API key found in request'});
   const k=[...u.searchParams.keys()],c=await db.connect();try{await c.query('begin');await c.query('set local role anon');
     const x=await c.query(`select public.kalender(${k.map((n,i)=>n.replace(/\W/g,'')+' => $'+(i+1)).join(',')}) as r`,[...u.searchParams.values()]);
     const h=(await c.query("select current_setting('response.headers', true) as h")).rows[0].h;await c.query('commit');
     r.writeHead(200,Object.assign({},...JSON.parse(h||'[]')));return r.end(x.rows[0].r);}
   catch(e){await c.query('rollback');return send(e.code==='PT404'?404:400,{code:e.code,message:e.message});}finally{c.release();}}
 if(P.startsWith('/rest/v1/rpc/')){const f=P.slice(13).replace(/\W/g,''),k=Object.keys(j),c=await db.connect();try{await c.query('begin');await c.query(`set local role ${me?'authenticated':'anon'}`);await c.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",[me||'',me?JSON.stringify(T.p):'']);// wie Supabase (PostgREST): Die Datenbank liest die Werte selbst aus dem JSON, nach den Typen der Funktion. So bleibt eine leere Liste eine leere Liste.
   const n=k.map(x=>x.replace(/\W/g,'')),t=(await c.query("select array(select format('%I %s',n,format_type(t,null)) from unnest(p.proargnames[1:p.pronargs],p.proargtypes::oid[]) x(n,t) where n=any($2::text[])) as s from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=$1 and coalesce(p.proargnames[1:p.pronargs],'{}')@>$2::text[] order by p.pronargs limit 1",[f,n])).rows[0]?.s;
   const x=t?.length?await c.query(`select public.${f}(${n.map(x=>`${x} => w.${x}`).join(',')}) as r from json_to_record($1::json) as w(${t.join(',')})`,[JSON.stringify(j)]):await c.query(`select public.${f}(${n.map((x,i)=>x+' => $'+(i+1)).join(',')}) as r`,Object.values(j));await c.query('commit');return send(200,x.rows[0].r);}catch(e){await c.query('rollback');return send(400,{code:e.code,message:e.message});}finally{c.release();}}
 const p=S+(P.endsWith('/')?P+'index.html':P);const f=fs.readFileSync(p);r.writeHead(200,{'content-type':p.endsWith('html')?'text/html':p.endsWith('.jpg')?'image/jpeg':p.endsWith('.png')?'image/png':p.endsWith('.js')?'text/javascript':'application/octet-stream','cache-control':'max-age=600',etag:'"'+createHash('md5').update(f).digest('hex')+'"'});r.end(q.method==='HEAD'?undefined:f);}catch(e){send(404,{message:String(e)});}
}).listen(+process.env.PORT||8124,'127.0.0.1');

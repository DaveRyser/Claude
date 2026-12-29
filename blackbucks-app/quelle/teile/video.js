// Videos verkleinern, bevor sie in den Trainingsordner kommen: höchstens 640 × 360 Punkte, etwa 1 MB für 10 Sekunden.
// Bildschirmaufnahmen («Wie verwende ich Hudl?») brauchen mehr Punkte, sonst lässt sich die Schrift nicht lesen: höchstens 1280 × 720.
// Das Handy spielt das Video dafür einmal ab und nimmt dabei eine kleine Kopie auf. Das dauert so lange wie das Video.
// Den Ton nimmt die App über den Browser mit, ohne dass er zu hören ist. Geht das nicht, bleibt die Kopie stumm.
// Kann der Browser das alles nicht, oder geht etwas schief, entscheidet ordner.js, ob das Original hochgeladen wird.

const KLEIN=[640,360,800000],GROSS=[1280,720,1600000],ABPS=64000,FPS=30;
export const MAXSEC=180,RATE=(KLEIN[2]+ABPS)/8,RATE_GROSS=(GROSS[2]+ABPS)/8;
// H.264 Stufe 3.0 reicht für 640 × 360, für 1280 × 720 braucht es 3.1
const TYPES=s=>[`video/mp4;codecs=avc1.42E0${s},mp4a.40.2`,'video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
export const recType=gross=>{
  if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)return '';
  for(const t of TYPES(gross?'1F':'1E'))try{if(MediaRecorder.isTypeSupported(t))return t;}catch(e){}
  return '';
};
// kleine MP4- und WebM-Videos bleiben, wie sie sind. MOV vom iPhone wird immer neu gemacht, damit es auf allen Handys läuft.
export const needShrink=f=>f.size>3*1048576||!/^video\/(mp4|webm)$/.test(f.type);
const even=n=>Math.max(2,Math.round(n/2)*2);
export const dims=(w,h,[W,H]=KLEIN)=>{const k=Math.min(1,W/Math.max(w,h),H/Math.min(w,h));return [even(w*k),even(h*k)];};

// Muss direkt beim Antippen von «Speichern» starten: nur dann darf das Handy das Video mit Ton abspielen.
// show(v): wo die Vorschau hinkommt. tick(0 bis 1): Fortschritt. signal: Abbrechen. gross: für Bildschirmaufnahmen.
export function shrinkVideo(file,{show,tick,signal,gross}){
  const M=gross?GROSS:KLEIN,[W,H,VBPS]=M;
  const type=recType(gross),base=type.split(';')[0],url=URL.createObjectURL(file),v=document.createElement('video'),c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false});
  let ctx=null,dest=null,rec=null,done=false,last=Date.now(),watch=0,ton=false;const chunks=[];
  // Ton: über den Browser, nicht über den Lautsprecher
  try{const A=window.AudioContext||window.webkitAudioContext;ctx=new A();const src=ctx.createMediaElementSource(v);dest=ctx.createMediaStreamDestination();src.connect(dest);ctx.resume().catch(()=>{});}
  catch(e){try{ctx?.close();}catch(x){}ctx=null;dest=null;}
  v.muted=!dest;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.disablePictureInPicture=true;v.src=url;
  v.style.cssText='display:block;width:100%;height:100%;object-fit:contain;background:#000';c.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
  show(v,c);
  return new Promise((ok,no)=>{
    const vis=()=>{if(done||!rec)return;if(document.hidden){v.pause();try{rec.pause();}catch(e){}}else{try{rec.resume();}catch(e){}v.play().catch(e=>end(e));last=Date.now();}};
    const end=(err,res)=>{
      if(done)return;done=true;clearInterval(watch);document.removeEventListener('visibilitychange',vis);signal?.removeEventListener('abort',stop);
      try{v.pause();}catch(e){}rec?.stream.getTracks().forEach(t=>t.stop());try{ctx?.close();}catch(e){}
      URL.revokeObjectURL(url);v.removeAttribute('src');try{v.load();}catch(e){}v.remove();c.remove();err?no(err):ok(res);
    };
    const stop=()=>end(Object.assign(new Error('Abgebrochen'),{name:'AbortError'}));
    if(signal?.aborted)return stop();signal?.addEventListener('abort',stop);
    document.addEventListener('visibilitychange',vis);
    v.onloadedmetadata=()=>{const [w,h]=dims(v.videoWidth||W,v.videoHeight||H,M);c.width=w;c.height=h;};
    v.onerror=()=>end(new Error('Das Video lässt sich auf diesem Handy nicht öffnen.'));
    const paint=()=>{if(done)return;try{g.drawImage(v,0,0,c.width,c.height);}catch(e){}const d=isFinite(v.duration)&&v.duration>0?v.duration:0;if(d)tick(Math.min(1,v.currentTime/d));last=Date.now();};
    v.onplaying=()=>{
      if(rec||done)return;
      if(!c.width){const [w,h]=dims(v.videoWidth||W,v.videoHeight||H,M);c.width=w;c.height=h;}
      paint();
      const s=c.captureStream(FPS);
      // Ton nur, wenn der Browser ihn wirklich durchlässt
      if(dest&&ctx?.state==='running'&&!v.muted){dest.stream.getAudioTracks().forEach(t=>s.addTrack(t));ton=true;}
      try{rec=new MediaRecorder(s,{mimeType:type,videoBitsPerSecond:VBPS,audioBitsPerSecond:ABPS});}catch(e){return end(e);}
      rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
      rec.onerror=e=>end(e.error||new Error('Aufnahme'));
      rec.onstop=()=>{if(done)return;const blob=new Blob(chunks,{type:base});end(null,{blob,type:base,ext:base==='video/mp4'?'mp4':'webm',ton});};
      rec.start(1000);
      if('requestVideoFrameCallback'in v){const f=()=>{paint();if(!done&&!v.ended)v.requestVideoFrameCallback(f);};v.requestVideoFrameCallback(f);}
      else{const f=()=>{paint();if(!done&&!v.ended)requestAnimationFrame(f);};requestAnimationFrame(f);}
    };
    v.onended=()=>{tick(1);setTimeout(()=>{try{rec&&rec.state!=='inactive'?rec.stop():end(new Error('Aufnahme leer'));}catch(e){end(e);}},300);};
    // hängt es länger als 15 Sekunden, obwohl die App offen ist, gilt es als gescheitert
    watch=setInterval(()=>{if(!document.hidden&&Date.now()-last>15000)end(new Error('Das Verkleinern hängt.'));},2000);
    // Darf das Handy nicht mit Ton abspielen, dann eben stumm
    v.play().catch(e=>{if(done)return;if(e?.name==='NotAllowedError'&&!v.muted){v.muted=true;v.play().catch(x=>end(x));}else end(e);});
  });
}
// Läuft die Kopie? Ohne Bild gilt sie als kaputt.
export function plays(blob){
  return new Promise(ok=>{
    const v=document.createElement('video'),u=URL.createObjectURL(blob);let d=false;
    const end=r=>{if(d)return;d=true;URL.revokeObjectURL(u);v.removeAttribute('src');ok(r);};
    v.muted=true;v.playsInline=true;v.preload='metadata';v.onloadedmetadata=()=>end(v.videoWidth>0);v.onerror=()=>end(false);setTimeout(()=>end(false),8000);v.src=u;
  });
}

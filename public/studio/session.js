'use strict';
const extra=$('extra'),embedded=window.parent!==window;
let primary=null,other=null,takes=[],total=24,ready=false,opened=false,quiet=false,sourceVersion=0;
const album=[31,38,47,9,65,70];
const activeSources=()=>other?[video,extra]:[video];
const hasFilm=()=>!primary||primary.kind==='video'||other?.kind==='video';
const film=()=>primary?.kind==='audio'&&other?extra:video;
const master=()=>other&&other.duration>primary.duration?extra:video;
const span=()=>total/scenes.length;
const indexAt=t=>Math.min(scenes.length-1,Math.max(0,Math.floor(t/span())));
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t)%60).padStart(2,'0');
const send=(type,data={})=>{if(embedded)parent.postMessage({type,...data},location.origin)};
function markReady(b){
 ready=b;document.body.dataset.ready=String(b);$('work').inert=!b;$('create').disabled=!b
}
function waitForMedia(el,condition,limit=12500){
 return new Promise((resolve,reject)=>{
  const events=['loadeddata','canplay','loadedmetadata','durationchange','seeked','error'];
  const end=err=>{clearTimeout(timer);events.forEach(e=>el.removeEventListener(e,check));if(err)reject(err);else resolve()};
  const check=()=>{if(el.error)end(new Error('media'));else if(condition())end()};
  const timer=setTimeout(()=>end(new Error('timeout')),limit);
  events.forEach(e=>el.addEventListener(e,check));check()
 })
}
async function attach(el,take){
 const url=take?localURL(take.blob):'media/song.mp4';
 const was=el.src;
 el.preload='auto';el.src=url;el.load();forget(was);
 await waitForMedia(el,()=>el.readyState>=1);
 // Some WebM recorders report Infinity until a seek reaches the last packet.
 if(!Number.isFinite(el.duration)&&take){
  try{
   el.currentTime=1e7;await waitForMedia(el,()=>!el.seeking,3500)
  }catch{/* The recording timer is still available. */}
  el.currentTime=0
 }
 if(take&&Number.isFinite(el.duration)&&el.duration>0)take.duration=el.duration;
 if(take&&(!Number.isFinite(take.duration)||take.duration<=0))throw new Error('duration')
}
function pauseAll(){activeSources().forEach(m=>m.pause())}
function seconds(m){return m===extra?other.duration:primary?.duration||total}
function seekAll(t){
 for(const m of activeSources()){
  const end=seconds(m);
  const at=Math.max(0,Math.min(t,end-.025));
  if(m.readyState&&Math.abs(m.currentTime-at)>.0001)m.currentTime=at
 }
}
async function begin(){
 const lead=master();
 if(lead.ended||lead.currentTime>=total-.02)seekAll(0);
 const time=lead.currentTime;
 const playing=activeSources().filter(m=>m===lead||time<seconds(m)-.035);
 await Promise.all(playing.map(m=>m.play()))
}
function updatePlayer(){
 const lead=master();
 if(lead.paused||lead.ended)describe($('play'),'play','נגינה');else describe($('play'),'pause','השהיה')
}
for(const el of [video,extra]){
 el.addEventListener('play',()=>{if(el===master()){selectSticker(-1);updatePlayer()}});
 el.addEventListener('pause',()=>{if(el===master()) {updatePlayer();if(!viewing)pauseAll()}});
 el.addEventListener('ended',()=>{if(el===master()&&!viewing){pauseAll();sync();updatePlayer()}});
 for(const event of ['timeupdate','seeked'])el.addEventListener(event,()=>{
  if(el===master()&&ready&&!viewing)sync()
 })
}
$('play').onclick=()=>{
 if(!master().paused){pauseAll();return}
 const resume=resumeGraph();
 begin().then(()=>resume).catch(()=>{pauseAll();say('לא הצלחנו לנגן. נסו שוב או חזרו לאולפן.')})
};
function setQuiet(){
 for(const m of activeSources())m.muted=quiet;
 describe($('volume'),quiet?'mute':'volume',quiet?'הפעלת צליל':'השתקה')
}
$('volume').onclick=()=>{quiet=!quiet;setQuiet()};
const editState=()=>JSON.stringify([scenes,other?.id]);
let lastExportState;
function leaveStudio(){
 if(embedded)send('hb-studio-close');else location.assign('/recording')
}
$('back').onclick=()=>{
 if(viewing)return;
 stopCamera();pauseAll();
 if(ready&&lastExportState!==editState()){
  panel('חוזרים לאולפן?','<p>העריכות האחרונות עוד לא נכנסו לקליפ. אם תצאו עכשיו הן יימחקו. הקלטת המקור תישאר באולפן.</p><div class="movieButtons"><button id="keepEdits" class="gold">יוצרים קליפ</button><button id="leave" class="snow">יציאה</button></div><button class="snow action" data-close>חזרה לעריכה</button>');
  $('leave').onclick=leaveStudio;
  $('keepEdits').onclick=renderMovie
 }else leaveStudio()
};
function updateTimeline(){
 total=primary?Math.max(primary.duration,other?.duration||0):24;
 $('seek').max=total;
 video.hidden=primary?.kind==='audio'&&!!other;
 extra.hidden=other?.kind!=='video';
 const canPair=primary&&takes.some(t=>t.kind!==primary.kind);
 $('mix').hidden=false;$('mix').disabled=!canPair;$('mix').classList.toggle('pair',!!canPair);
 $('soundName').textContent=other?'קול + וידאו':canPair?(primary.kind==='audio'?'+ וידאו':'+ קול'):(primary?.name||'יהונתן הקטן');
 $('mix').title=canPair?'שילוב קול ווידאו':(primary?.name||'יהונתן הקטן');
 $('mix').setAttribute('aria-label',$('mix').title);
 if(primary){
  $('bars').innerHTML=seq(113,i=>'<b style="height:'+(18+(i*19%7)*7)+'%"></b>');
  buildWaveform(primary.blob,sourceVersion);
 }
 routeLevels();setQuiet();seekAll(0);current=0;nav();draw();shelf();strip();sync();updatePlayer()
}
async function buildWaveform(blob,version){
 if(blob.size>18000000||total>180||!window.OfflineAudioContext)return;
 try{
  const ctx=new OfflineAudioContext(1,1,16000);
  const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());if(version!==sourceVersion||!decoded.length)return;
  const samples=decoded.getChannelData(0),rms=[];
  for(let i=0;i<113;i++){
   let power=0;const start=Math.floor(i*samples.length/113),stop=Math.floor((i+1)*samples.length/113);
   for(let j=start;j<stop;j++)power+=samples[j]**2;
   rms.push(Math.sqrt(power/Math.max(1,stop-start)))
  }
  const peak=Math.max(.001,...rms);
  $('bars').innerHTML=seq(113,i=>'<b style="height:'+Math.round(9+88*rms[i]/peak)+'%"></b>')
 }catch{/* Playback does not depend on waveform decoding. */}
}
let previewJob=0;
async function thumbnails(){
 const ticket=++previewJob;
 if(!primary||!hasFilm())return;
 const source=film(),probe=document.createElement('video');
 probe.muted=true;probe.playsInline=true;probe.preload='auto';probe.src=source.src;
 try{
  await waitForMedia(probe,()=>probe.readyState>=2);
  const c=document.createElement('canvas');c.width=288;c.height=162;
  const ctx=c.getContext('2d');
  for(let i=0;i<scenes.length;i++){
   if(ticket!==previewJob)return;
   probe.currentTime=Math.max(0,Math.min((i+.25)*span(),seconds(source)-.09));
   await waitForMedia(probe,()=>probe.readyState>=2&&!probe.seeking,4000);
   if(ticket!==previewJob)return;
   const k=Math.min(c.width/probe.videoWidth,c.height/probe.videoHeight);
   const w=probe.videoWidth*k,h=probe.videoHeight*k;
   ctx.fillStyle='#100d2d';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(probe,(c.width-w)/2,(c.height-h)/2,w,h);
   const url=c.toDataURL('image/jpeg',.77);
   if(!scenes[i].photo)$('strip').children[i].querySelector('img').src=url;
   // This thumbnail belongs to the source, even when a decoration is undone.
   filmThumbs[i]=url;
   if(current===i&&tab===4&&scene().photo===null)sheet.querySelectorAll('.sampleframe').forEach(f=>f.style.backgroundImage='url('+url+')')
  }
 }catch{/* Camera glyphs remain until a thumbnail can be decoded. */}
 finally{probe.removeAttribute('src');probe.load()}
}
let filmThumbs=[];
const visualThumb=(s,i)=>s.photo??(primary&&hasFilm()?(filmThumbs[i]||'media/film.svg'):s.thumb);
async function pair(take){
 pauseAll();markReady(false);closePanel();sourceVersion++;previewJob++;
 other=take;
 try{
  if(take)await attach(extra,take);
  else{forget(extra.src);extra.removeAttribute('src');extra.load()}
 }catch{other=null;forget(extra.src);extra.removeAttribute('src');extra.load();say('לא הצלחנו לצרף את ההקלטה הנוספת. ההקלטה המקורית נשמרה.')}
 filmThumbs=[];updateTimeline();markReady(true);thumbnails()
}
$('mix').onclick=()=>{
 if(!primary)return;
 pauseAll();
 panel('שילוב קול ווידאו','<p>בחרו הקלטה נוספת מהמפגש. שני הקטעים יתחילו יחד. אם הסרטון קצר יותר, התמונה האחרונה תישאר עד סוף הקול.</p><div id="takeList"></div>');
 const list=$('takeList');
 for(const t of takes.filter(s=>s.kind!==primary.kind)){
  const b=document.createElement('button');b.className='snow action';b.textContent=t.name+' · '+clock(Math.ceil(t.duration));b.dataset.take=t.id;
  b.setAttribute('aria-pressed',String(t.id===other?.id));b.onclick=()=>pair(t);list.append(b)
 }
 if(other){
  const b=document.createElement('button');b.className='action snow';b.textContent='רק ההקלטה המקורית';b.onclick=()=>pair(null);list.append(b)
 }
};
async function startSession(clip,all){
 if(opened)return;opened=true;markReady(false);
 primary=clip;takes=all||[];
 if(clip){
  scenes=album.map(n=>newScene(n));
  video.setAttribute('aria-label',clip.kind==='video'?'הסרטון שלי':'ההקלטה שלי')
 }else video.poster=still(31);
 nav();shelf();draw();strip();$('hint').textContent='מכינים את הקליפ…';
 try{
  await attach(video,clip);updateTimeline();lastExportState=editState();markReady(true);thumbnails()
 }catch{
  $('hint').textContent='ההקלטה לא נפתחה';
  panel('לא הצלחנו לפתוח את ההקלטה','<p>המקור עדיין באולפן. אפשר לחזור ולנסות שוב.</p><button class="gold action" id="goBack">חזרה לאולפן</button>',false);
  $('goBack').onclick=()=>$('back').click()
 }
}
window.addEventListener('message',e=>{
 if(!embedded||e.source!==parent||e.origin!==location.origin)return;
 if(e.data?.type==='hb-studio-open'&&(e.data.clip===null||e.data.clip?.blob instanceof Blob))startSession(e.data.clip,e.data.takes);
 if(e.data?.type==='hb-studio-share-result')shareStatus(e.data.status)
});
window.addEventListener('pagehide',e=>{
 if(e.persisted){pauseAll();return}
 previewJob++;pauseAll();releaseAudio();sessionUrls.forEach(forget)
});
markReady(false);
if(embedded)send('hb-studio-ready');else startSession(null,[]);

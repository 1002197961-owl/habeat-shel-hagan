'use strict';
// Only local media is connected to the movie. The microphone is never reopened.
let audioContext, bus, monitor;
const routes=new Map();
function resumeGraph(){return audioContext?.resume()}
async function audioGraph(){
 if(!audioContext){
  const Engine=window.AudioContext||window.webkitAudioContext;
  audioContext=new Engine();
  bus=audioContext.createGain();monitor=audioContext.createGain();
  bus.connect(monitor);monitor.connect(audioContext.destination)
 }
 const waking=audioContext.resume();
 for(const m of activeSources()){
  if(!routes.has(m)){
   const gain=audioContext.createGain();
   audioContext.createMediaElementSource(m).connect(gain);gain.connect(bus);routes.set(m,gain)
  }
  m.muted=false
 }
 routeLevels();
 monitor.gain.value=quiet?0:1;
 await waking;
 if(audioContext.state!=='running')throw new Error('sound')
}
function routeLevels(){
 for(const [m,gain] of routes){
  if(!other)gain.gain.value=m===extra?0:1;
  else gain.gain.value=m===film() ? .3 : .7
 }
}
function releaseAudio(){audioContext?.close().catch(()=>{})}
function movieRecorder(stream){
 const formats=[
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,opus',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm'
 ];
 for(const mimeType of formats){
  if(MediaRecorder.isTypeSupported&&!MediaRecorder.isTypeSupported(mimeType))continue;
  try{return new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4500000,audioBitsPerSecond:160000})}catch{/* Try the next supported format. */}
 }
 return new MediaRecorder(stream)
}
let pendingCancel=null,completedURL=null;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&viewing)pendingCancel?.('hidden')
});
window.addEventListener('pagehide',()=>pendingCancel?.('hidden'));
async function renderMovie(){
 if(viewing||!ready)return;
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!(window.AudioContext||window.webkitAudioContext)){
  panel('הדפדפן לא תומך ביצירת וידאו','<p>פתחו את האולפן בדפדפן מעודכן שתומך בהקלטת וידאו. אפשר להוריד את המקור מהאולפן.</p>');return
 }
 const lead=master(),point=lead.currentTime>=total-.01?total-span()*.8:lead.currentTime;
 pauseAll();viewing=true;selectSticker(-1);
 panel('יוצרים את הקליפ','<canvas id="mixPreview" width="1280" height="720" aria-label="יצירת הקליפ"></canvas><progress max="100" value="0" id="progress" aria-label="התקדמות"></progress><p id="renderMessage" role="status">מכינים את התמונות והקול… השאירו את המסך פתוח.</p><button id="cancelRender" class="snow action">ביטול</button>',false);
 const canvas=$('mixPreview'),c=canvas.getContext('2d',{alpha:false}),chunks=[];
 let cutStream,dest,controller,raf=0,limit,failed,blob,cancelled=false;
 const cancelledPromise=new Promise((_,reject)=>{pendingCancel=reason=>{cancelled=reason;reject(new Error('aborted'))}});
 $('cancelRender').onclick=()=>pendingCancel?.('cancel');
 try{
  const painting=makeStudioPainter({scenes,video:film(),getPicture:still,getStickerCrop,still,isAudio:!hasFilm()});
  const unlock=audioGraph();
  seekAll(0);
  const wait=activeSources().map(m=>waitForMedia(m,()=>m.readyState>=2&&!m.seeking,20000));
  const [draw]=await Promise.race([Promise.all([painting,unlock,...wait]),cancelledPromise]);
  draw(c,0,0);
  cutStream=canvas.captureStream(25);
  dest=audioContext.createMediaStreamDestination();bus.connect(dest);
  cutStream.addTrack(dest.stream.getAudioTracks()[0]);
  controller=movieRecorder(cutStream);
  const complete=new Promise((resolve,reject)=>{
   controller.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   controller.onerror=()=>reject(new Error('recorder'));
   controller.onstop=()=>lead.ended||lead.currentTime>=total-.12?resolve():reject(new Error('interrupted'));
   const start=performance.now();
   let last=-100;
   const tick=now=>{
    try{
     const t=lead.currentTime;
     if(now-last>=33||lead.ended){
      const index=indexAt(t);
      draw(c,index,t-index*span());
      $('progress').value=Math.min(100,t/total*100);
      $('renderMessage').textContent='מחברים קול, וידאו ותמונות · '+Math.min(100,Math.round(t/total*100))+'%';
      last=now
     }
     if(lead.ended){
      controller.stop();return
     }
     if(activeSources().some(m=>m.error)||audioContext.state!=='running')throw new Error('media');
     if(lead.paused&&now-start>1400)throw new Error('paused');
     raf=requestAnimationFrame(tick)
    }catch(e){reject(e)}
   };
   limit=setTimeout(()=>reject(new Error('timeout')),total*1350+16000);
   controller.start(1000);
   begin().then(()=>{if(!cancelled)raf=requestAnimationFrame(tick)}).catch(reject)
  });
  await Promise.race([complete,cancelledPromise]);
  if(!chunks.length||lead.currentTime<total*.88)throw new Error('short');
  const type=(chunks[0].type||controller.mimeType).split(';')[0];
  if(!['video/mp4','video/webm'].includes(type))throw new Error('format');
  blob=new Blob(chunks,{type})
 }catch(e){failed=e}
 finally{
  pendingCancel=null;cancelAnimationFrame(raf);clearTimeout(limit);
  if(controller&&controller.state!=='inactive'){try{controller.stop()}catch{}}
  cutStream?.getTracks().forEach(t=>t.stop());
  if(dest){try{bus.disconnect(dest)}catch{}}
  if(monitor)monitor.gain.value=1;
  pauseAll();setQuiet();seekAll(point);viewing=false;selectSticker(-1);sync();updatePlayer()
 }
 if(cancelled==='cancel'){closePanel();return}
 if(failed||!blob?.size){
  const note=cancelled==='hidden'?'יצירת הקליפ נעצרה כשהמסך נסגר. השאירו את האולפן פתוח עד לסיום.':'העריכה נשמרה במסך הזה. בדקו שהקטע מתנגן ונסו שוב. אפשר לחזור לאולפן ולהוריד את המקור.';
  panel('הקליפ עדיין לא מוכן','<p>'+note+'</p><button class="snow action" data-close>חזרה לעריכה</button>');return
 }
 showMovie(blob)
}
function shareStatus(result){
 const label=$('fileHint');
 if(!label)return;
 if(result==='shared')label.textContent='הקובץ הועבר לשיתוף.';
 if(result==='failed'||result==='unsupported')label.textContent='שיתוף ישיר אינו זמין בדפדפן הזה. שמרו את הקליפ במכשיר ושתפו אותו מהקבצים.'
}
async function shareMovie(blob,name){
 const files=[new File([blob],name,{type:blob.type})];
 try{
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files}))){
   await navigator.share({files});shareStatus('shared');return
  }
 }catch(e){if(e.name==='AbortError')return;shareStatus('failed');return}
 if(embedded)send('hb-studio-share',{blob,name});else shareStatus('unsupported')
}
function showMovie(blob){
 lastExportState=editState();
 const ext=blob.type==='video/mp4'?'mp4':'webm';
 const id=Date.now(),name='הקליפ שלי-'+id+'.'+ext;
 forget(completedURL);completedURL=localURL(blob);
 panel('הקליפ שלכם מוכן!','<video id="finalClip" aria-label="הקליפ המוכן" controls playsinline preload="metadata"></video><div class="movieButtons"><a class="gold" id="download">שמירה במכשיר</a><button id="sendFile" class="snow">שיתוף</button></div><p id="fileHint" role="status">שמרו במכשיר לפני היציאה. משתפים בעזרת מבוגר ובהסכמת המצולמים.</p><button data-close class="snow action">'+icon('pen')+'חזרה לעריכה</button>');
 $('finalClip').src=completedURL;$('download').href=completedURL;$('download').download=name;
 $('sendFile').onclick=()=>{$('finalClip').pause();shareMovie(blob,name)};
 send('hb-studio-saved',{blob,name:'הקליפ שלי',duration:total,exportId:String(id)})
}
$('create').onclick=renderMovie;

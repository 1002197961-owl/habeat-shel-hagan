'use strict';
// Media stays in this frame. A closed dialog invalidates outstanding permission prompts.
let cameraStream, permissionVersion=0, facing='user', imageOperation=0;
const sessionUrls=new Set();
function localURL(blob){
 const u=URL.createObjectURL(blob);sessionUrls.add(u);return u
}
function forget(u){if(u&&sessionUrls.delete(u))URL.revokeObjectURL(u)}
function stopCamera(){
 permissionVersion++;
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 if($('lens'))$('lens').srcObject=null
}
function closePanel(){stopCamera();if(modal.open)modal.close()}
function panel(title,body,allowClose=true){
 stopCamera();
 $('dialogContent').innerHTML=(allowClose?'<button class="close" aria-label="סגירה" data-close>'+icon('x')+'</button>':'')+'<h2 id="dialogTitle"></h2>'+body;
 $('dialogTitle').textContent=title;
 if(!modal.open)modal.showModal()
}
modal.oncancel=e=>{if(viewing){e.preventDefault();$('cancelRender')?.click()}};
modal.onclose=()=>{if(!modal.open){stopCamera();$('dialogContent').replaceChildren()}};
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&$('lens'))closePanel()
});
window.addEventListener('pagehide',stopCamera);
function cameraFallback(denied){
 panel('צילום תמונה','<p>'+(denied?'הגישה למצלמה לא אושרה. אפשר לאשר אותה בהגדרות הדפדפן ולנסות שוב.':'המצלמה אינה זמינה עכשיו. אפשר לצלם דרך המכשיר או לבחור תמונה קיימת.')+'</p><div class="shotActions"><button class="snow" data-source="native">מצלמת המכשיר</button><button class="gold" data-source="device">בחירת תמונה</button></div>')
}
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia)return cameraFallback(false);
 panel('מצלמים תמונה','<div class="camera"><video id="lens" playsinline autoplay muted></video><div class="viewguide"></div></div><p id="cameraNote" role="status">ממתינים למצלמה…</p><div class="shotActions"><button class="snow" id="flip">החלפת מצלמה</button><button class="gold" id="shot" disabled>'+tool(0)+'צילום</button></div>');
 const token=++permissionVersion, lens=$('lens');
 $('flip').onclick=()=>{facing=facing==='user'?'environment':'user';startCamera()};
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080}},audio:false});
  if(token!==permissionVersion||!modal.open||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
  cameraStream=stream;lens.srcObject=stream;lens.muted=true;await lens.play();
  if(token!==permissionVersion)return;
  const isSelfie=(stream.getVideoTracks()[0].getSettings?.().facingMode||facing)==='user';
  if(isSelfie)lens.style.transform='scaleX(-1)';
  $('cameraNote').textContent='מצלמים רק באישור מבוגר ועם מי שרוצה להצטלם.';
  $('shot').disabled=false;
  $('shot').onclick=async()=>{
   if(!lens.videoWidth||!cameraStream)return;
   $('shot').disabled=true;
   try{
    const result=raster(lens,lens.videoWidth,lens.videoHeight,isSelfie);
    stopCamera();
    const u=await result;
    if(lens.isConnected&&modal.open)addPicture(u);else forget(u)
   }catch{if(modal.open)cameraFallback(false)}
  };
  stream.getVideoTracks()[0].onended=()=>{if(token===permissionVersion)cameraFallback(false)}
 }catch(error){if(token===permissionVersion&&modal.open)cameraFallback(error.name==='NotAllowedError')}
}
// Keep the complete composition, including portrait photos. Strip file metadata.
function raster(source,w,h,mirror=false){
 if(!w||!h)throw new Error('image');
 const scale=Math.min(1,1920/Math.max(w,h)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const c=canvas.getContext('2d');c.fillStyle='#100d2d';c.fillRect(0,0,canvas.width,canvas.height);
 if(mirror){c.translate(canvas.width,0);c.scale(-1,1)}
 c.drawImage(source,0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(localURL(blob)):reject(new Error('image')),'image/jpeg',.94))
}
async function loadPhotos(input){
 const all=Array.from(input.files||[]);input.value='';
 if(!all.length)return;
 const selectedScene=current,limit=scenes.length-current;
 const results=[],token=++imageOperation;
 panel('מכינים את התמונות','<p role="status">עוד רגע…</p>');
 for(const file of all.slice(0,limit)){
  if(!modal.open||token!==imageOperation)break;
  if(!/^image\/(jpeg|pjpeg|png|webp|avif|heif|heic|bmp|gif|x-png|jpe?g)$/i.test(file.type)&&!(file.type===''&&/\.(jpeg|jpg|png|webp|avif|heic|heif|gif)$/i.test(file.name)))continue;
  const url=URL.createObjectURL(file);
  try{
   const img=new Image();img.src=url;await img.decode();
   results.push(await raster(img,img.naturalWidth,img.naturalHeight))
  }catch{/* Invalid images leave existing edits intact. */}
  finally{URL.revokeObjectURL(url)}
 }
 if(token!==imageOperation||!modal.open){results.forEach(forget);return}
 if(!results.length){panel('לא הצלחנו לפתוח את התמונה','<p>נסו תמונה אחרת בפורמט JPG או PNG.</p><button class="snow action" data-source="device">בחירת תמונה אחרת</button>');return}
 closePanel();remember();
 results.forEach((url,i)=>{scenes[selectedScene+i].photo=url});draw();strip();shelf();
 if(results.length<all.length)say('נוספו '+results.length+' מתוך '+all.length+' תמונות. יש מקום לתמונה אחת בכל קטע.');
 else if(results.length===1)say('התמונה נוספה לקטע שבחרתם');
 else say('נוספו '+results.length+' תמונות לפי הסדר')
}
function openSource(type){
 pauseAll();
 if(type==='device'||type==='native'){
  closePanel();
  $(type==='device'?'files':'snapFallback').click();return
 }
 if(type==='camera')return startCamera();
 panel('מוסיפים תמונה לקטע','<div class="choices"><button class="source" data-source="camera">'+tool(0)+'מצלמים</button><button class="source" data-source="device">'+tool(1)+'בוחרים מהמכשיר</button></div><p>כל תמונה תופיע בקטע אחד, החל מהקטע שבחרתם.</p>')
}
for(const id of ['files','snapFallback'])$(id).onchange=e=>loadPhotos(e.target);
modal.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-close')){imageOperation++;closePanel()}
 else if(b.dataset.source)openSource(b.dataset.source)
});
function addPicture(n){
 pauseAll();closePanel();remember();scene().photo=n===-1?null:n;draw();strip();shelf();
 say(n===-1?(hasFilm()?'הסרטון חזר לקטע':'תמונת הלהקה חזרה לקטע'):'התמונה נוספה לקטע שבחרתם')
}

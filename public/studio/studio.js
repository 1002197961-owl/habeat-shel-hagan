'use strict';
const $=s=>document.getElementById(s), video=$('video'), studio=$('studio'), sheet=$('shelf'), modal=$('modal');
const art={
 play:'<path d="M6 4.7Q6 2.5 8 3.7L20 11Q21.7 12 20 13L8 20.3Q6 21.5 6 19.3Z" fill="currentColor"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6"/>',
 movie:'<rect x="2" y="5" width="13" height="14" rx="3" fill="currentColor"/><path d="M15 10 22 6V18L15 14Z" fill="currentColor"/>',
 pic:'<rect x="2" y="3" width="20" height="18" rx="3"/><circle cx="8" cy="9" r="2"/><path d="M2 18l6-5 3 3 5-6 6 7"/>',
 volume:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
 undo:'<path d="M4 10h10a6 6 0 0 1 0 12H9M9 4l-6 6 6 6" transform="translate(0,-2)"/>',
 redo:'<path d="M20 10H10a6 6 0 0 0 0 12h5M15 4l6 6-6 6" transform="translate(0,-2)"/>',
 done:'<path d="m4 12 5 5 11-11" stroke-width="3"/>', x:'<path d="m6 6 12 12M6 18 18 6"/>',
 smaller:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
 larger:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/>',
 remove:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 none:'<circle cx="12" cy="12" r="9"/><path d="M6 18 18 6"/>', pen:'<path d="M4 16 17 3 21 7 8 20 3 21Z M14 6l4 4"/>',
 left:'<path d="M15 5 8 12l7 7"/>',right:'<path d="M9 5 16 12l-7 7"/>'
};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+art[n]+'</svg>';
const tool=n=>'<i aria-hidden="true" class="tool t'+n+'"></i>';
const still=n=>typeof n==="string"?n:'media/f'+String(n).padStart(2,'0')+'.jpg';
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const brand=['#ff4da6','#ffa500','#ffd600','#22c55e','#00b4e6','#8b5cf6'];
$('wave').innerHTML=seq(18,i=>'<i style="height:'+(35+55*Math.sin(i*Math.PI/17)+10*Math.sin(i*3*Math.PI/17))+'%;background:'+brand[i%6]+'"></i>');
const envelope=[92,66,78,81,64,66,69,76,60,76,77,64,73,65,92,96,87,71,70,62,60,49,48,69,66,59,41,45,96,81,78,85,68,98,67,85,77,80,67,67,82,70,81,68,71,88,76,85,69,75,80,76,79,73,91,75,76,76,69,87,78,96,92,88,69,60,83,67,84,72,79,73,63,85,76,84,77,81,59,76,74,75,76,82,78,73,88,93,74,82,71,70,82,80,88,74,74,77,72,89,89,75,64,72,47,46,68,51,47,23,14,13,12];
$('bars').innerHTML=seq(113,i=>'<b style="height:'+envelope[i]+'%"></b>');
$('sparkles').innerHTML=seq(120,i=>'<i style="width:'+(i%6===5?8+i%8:2+i%3)+'px;aspect-ratio:1;top:'+((i*29.7)%99)+'%;left:'+((i*71.22)%99)+'%;opacity:'+(.2+i%5*.1)+'"></i>');
for(const a of ['play','volume','undo','redo','smaller','larger','done','remove'])$(a).innerHTML=icon(a);
const names=['כוכב','לב','תווים','קשת','כתר','שמש','פרפר','כוכב לכת','מיקרופון','תוף','אוזניות','קונפטי','טיל','אסטרונאוט','רובוט','ברק','כדורגל','כדורסל','מכונית מרוץ','גביע','דינוזאור','מכונית שטח','הר געש','גיטרה חשמלית','קצב','נגינה','קול','צלילים'];
const boxes=[
[21,33,348,335],[379,58,333,293],[715,42,340,309],[1056,54,386,290],
[22,378,348,310],[370,362,342,343],[714,375,359,309],[1061,388,374,302],
[49,701,283,359],[356,712,344,342],[708,705,370,352],[1090,690,336,369],
[28,22,343,349],[376,14,348,362],[726,6,345,369],[1094,38,330,330],
[6,379,369,302],[378,378,302,307],[676,389,405,297],[1087,375,350,324],
[11,688,347,377],[330,704,402,359],[719,694,365,368],[1072,688,373,382]];
function getStickerCrop(n){
 let [x,y,w,h]=boxes[n],size=Math.max(w,h);
 const clip=({
  6:'polygon(0 0,100% 0,100% 37%,96.5% 61%,100% 100%,0 100%)',
  7:'polygon(5% 0,100% 0,100% 90%,0 90%,0 45%,5% 37%)',
  11:'polygon(0 18%,11% 5%,41% 4%,58% 2%,86% 2%,100% 20%,100% 100%,0 100%)',
  17:'polygon(0 0,100% 0,100% 55%,94% 79%,75% 100%,0 100%)',
  18:'polygon(2% 40%,34% 14%,100% 12%,100% 87%,2% 87%,0% 69%,3% 53%)',
  19:'polygon(0 3%,100% 3%,100% 94%,0 94%)',
  20:'polygon(0 0,100% 0,100% 34%,89% 48%,85% 62%,83% 99%,0 99%)',
  21:'polygon(18% 5%,89% 5%,96.8% 42%,96.8% 49%,100% 54%,100% 70%,97.5% 73%,96% 76%,96% 95%,0 95%,0 45%,10% 31%)',
  22:'polygon(3% 0,100% 0,100% 46%,96% 60%,96% 97%,0 97%,2% 79%,5.5% 72%,5.5% 57%,1% 50%,0 44%)',
  23:'polygon(6% 0,100% 0,100% 100%,0 100%,0 61%,6% 46%)'
 })[n]||'inset('+(size-h)/size*50+'% '+(size-w)/size*50+'%)';
 return {x:x-(size-w)/2,y:y-(size-h)/2,size,clip}
}
function sticker(n){
 if(n>=24)return '<img class="rig" alt="" src="media/'+['R','G','V','M'][n-24]+'.webp">';
 const {x,y,size,clip}=getStickerCrop(n);
 const p='--sx:'+1448/size*100+'%;--sy:'+1086/size*100+'%;--px:'+x/(1448-size)*100+'%;--py:'+y/(1086-size)*100+'%;';
 return '<i class="sticker" style="'+p+'clip-path:'+clip+';background-image:url(media/'+(n<12?'fun':'go')+'.png)" aria-hidden="true"></i>'
}
const tabNames=['תמונות','מדבקות','אנימציות','רקעים','מסגרות'];
const tabIcons=[tool(1),sticker(0),tool(3),tool(5),tool(4)];
const hints=['בחרו תמונה או צלמו אחת','בחרו מדבקה וגררו אותה למקום','מה יזוז בקליפ שלכם?','בחרו איפה נופיע','בחרו מסגרת לקטע'];
const packNames=['מיקס','חגיגה','אקשן','להקה'];
const packs=[[0,12,1,20,2,16,18,3,10,6,14,11],[0,1,2,3,4,5,6,7,8,9,10,11],[12,13,14,15,16,17,18,19,20,21,22,23],[24,25,26,27,8,9,10,23,2,4,11,15]];
const worldNames=['חלל','אי הדינוזאורים','אצטדיון','במה'];
const effects=['כוכבים','תווים','טיל ממריא','כדור קופץ','לבבות','קונפטי'];
const fxIds=[0,2,12,17,1,11];
const borders=['הופעה','דינוזאורים','לבבות','חלל','כדורגל','קשת','מרוץ','ים'];
let half=0;
let tab=1,pack=0,current=0,selected=-1,viewing=false;
const newScene=(thumb,photo=null)=>({thumb,photo,bg:-1,frame:-1,fx:-1,stickers:[]});
let scenes=[newScene(58,31),newScene(38),newScene(47),newScene(15,9),newScene(65),newScene(70)];
scenes[0].stickers=[{n:12,x:10.8,y:18,s:13},{n:2,x:89,y:17,s:12}];
scenes[1].stickers=[{n:0,x:79,y:20,s:14}];
scenes[2].fx=1;
scenes[3].frame=3;
scenes[4].stickers=[{n:1,x:14,y:19,s:14}];
scenes[5].fx=5;
const scene=()=>scenes[current], past=[], future=[];
const snapshot=()=>({scenes:JSON.parse(JSON.stringify(scenes)),current});
function remember(s=snapshot()){past.push(s);if(past.length>60)past.shift();future.length=0;historyState()}
function historyState(){$('undo').disabled=!past.length;$('redo').disabled=!future.length}
function step(from,to){
 if(!from.length)return;
 pauseAll();to.push(snapshot());const item=from.pop();scenes=item.scenes;go(item.current);historyState()
}
$('undo').onclick=()=>step(past,future);$('redo').onclick=()=>step(future,past);
document.addEventListener('keydown',e=>{
 if(modal.open||viewing||!ready)return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?step(future,past):step(past,future)}
 if(e.key==='Delete'&&selected>=0)$('remove').click();
 if(e.key==='Escape')selectSticker(-1)
});
let msgTimeout;
function say(s){$('msg').textContent=s;$('msg').classList.add('on');clearTimeout(msgTimeout);msgTimeout=setTimeout(()=>$('msg').classList.remove('on'),2500)}
function pressed(b){return ' aria-pressed="'+b+'" '}
function nav(){
 $('nav').innerHTML=seq(5,i=>'<button data-tab="'+i+'"'+pressed(tab===i)+'>'+tabIcons[i]+'<span>'+tabNames[i]+'</span></button>');
}
$('nav').onclick=e=>{const el=e.target.closest('button');if(el)chooseTab(+el.dataset.tab)};
function chooseTab(i){
 pauseAll();tab=i;selectSticker(-1);nav();shelf()
}
function world(n){return '<div class="world w'+n+'"></div>'}
function segments(key,labels,active){return '<div class="chips">'+labels.map((l,i)=>'<button data-'+key+'="'+i+'"'+pressed(i===active)+'>'+l+'</button>').join('')+'</div>'}
function resetBtn(key,l){return '<button class="smallreset" data-'+key+'="-1">'+icon('none')+'ללא '+l+'</button>'}
function frameMarkup(n){
 if(n<0)return '';
 const skin=[3,1,4,0,2,6,5,7][n];
 return '<div class="borderDesign glass glass'+(skin%4)+(skin>3?' second':'')+'"></div>'
}
function shelf(){
 let html='<h2>'+tabNames[tab]+'</h2>';
 if(tab===1){
 html+=segments('pack',packNames,pack)+'<div class="grid stickers half'+half+'">'+packs[pack].map(n=>'<button data-sticker="'+n+'" aria-label="הוספת '+names[n]+'" title="'+names[n]+'">'+sticker(n)+'</button>').join('')+'<button class="switch" data-flip="1">עוד<br>מדבקות</button></div>';
 }else if(tab===0){
 html+='<div class="sourceList"><button class="source" data-source="camera">'+tool(0)+'<span>מצלמים</span></button><button class="source" data-source="device">'+tool(1)+'<span>בוחרים מהמכשיר</span></button></div><div class="quick"><h3>מהאלבום של הלהקה</h3><div class="miniPics">'+[31,38,65,9].map((n,i)=>'<button aria-label="'+['הלהקה','קצב','הגוזלים','קול וצלילים'][i]+'" data-photo="'+n+'"><img src="'+still(n)+'" alt=""></button>').join('')+'</div></div>';
 if(scene().photo!==null)html+='<button class="smallreset" data-photo="-1">'+icon(hasFilm()?'movie':'pic')+(hasFilm()?'חזרה לסרטון':'לתמונת הלהקה')+'</button>';
 }else if(tab===2){
 html+='<div class="options fxoptions">'+effects.map((label,i)=>'<button class="packCard" data-fx="'+i+'"'+pressed(scene().fx===i)+'><div class="fxsample fx'+i+'">'+sticker(fxIds[i])+'</div><span>'+label+'</span></button>').join('')+'</div>'+resetBtn('fx','אנימציה')
 }else if(tab===3){
 html+='<div class="options worlds">'+worldNames.map((label,i)=>'<button class="packCard" data-bg="'+i+'"'+pressed(scene().bg===i)+'>'+world(i)+'<span>'+label+'</span></button>').join('')+'</div>'+resetBtn('bg','רקע')
 }else{
 html+='<div class="options frames">'+borders.map((label,i)=>'<button class="packCard" data-frame="'+i+'"'+pressed(scene().frame===i)+'><div class="sampleframe" style="background-image:url('+still(visualThumb(scene(),current))+')">'+frameMarkup(i)+'</div><span>'+label+'</span></button>').join('')+'</div>'+resetBtn('frame','מסגרת')
 }
 sheet.innerHTML=html
}
sheet.onclick=e=>{
 const el=e.target.closest('button');if(!el)return;const data=el.dataset;
 if(data.flip){half=1-half;shelf();return}
 if(data.pack!==undefined){pack=+data.pack;half=0;shelf();return}
 pauseAll();
 if(data.source)return openSource(data.source);
 if(data.photo!==undefined)return addPicture(+data.photo);
 if(data.sticker!==undefined)return addSticker(+data.sticker);
 for(const key of ['fx','bg','frame'])if(key in data){
  const n=+data[key];if(scene()[key]!==n){remember();scene()[key]=n;draw();shelf();strip()}
 }
};
function setHint(){ $('hint').textContent=viewing?'הנה הקליפ שלכם!':selected>=0?'אפשר לגרור, להגדיל או להקטין':hints[tab] }
function selectSticker(i){
 selected=i;
 document.querySelectorAll('#layers .piece').forEach((el,j)=>el.classList.toggle('selected',j===i));
 $('chosen').hidden=i<0;$('editControls').hidden=i>=0||viewing;setHint();
}
function addSticker(n){
 if(scene().stickers.length>=12)return say('אפשר להסיר מדבקה ולבחור אחרת');
 remember();
 const pos=[[17,20],[81,23],[48,18],[24,77],[76,74],[52,48],[15,50],[87,52],[50,77],[30,36],[70,37],[37,60]];
 const [x,y]=pos.find(([x,y])=>scene().stickers.every(p=>Math.hypot(x-p.x,(y-p.y)*.56)>13))||[50,50];
 scene().stickers.push({x,y,n,s:17});draw();selectSticker(scene().stickers.length-1);
}
function design(n){
 if(n<0)return '';
 let count=[7,6,1,1,5,24][n];
 return seq(count,i=>'<i class="animated fx'+n+'" style="--k:'+i+';--delay:'+(-.57*(i+1))+'s;--p:'+(4+(i*17.7)%91)+'%;--h:'+(5+(i*13)%75)+'%;--t:'+(2.65+i%5*.54)+'s;--tint:'+brand[i%6]+'">'+(n===5?'':sticker(fxIds[n]))+'</i>')
}
function draw(){
 const a=scene(),src=$('photo'),visual=a.photo??(!hasFilm()?a.thumb:null);
 src.hidden=visual===null;
 if(visual!==null)src.src=still(visual);
 $('land').className='world w'+a.bg;$('land').hidden=a.bg<0;
 $('picture').className=a.bg<0?'':(visual===31?'cutout':'inset');
 $('frame').innerHTML=frameMarkup(a.frame);$('moving').innerHTML=design(a.fx);
 $('layers').innerHTML=a.stickers.map((p,i)=>'<button class="piece" data-index="'+i+'" aria-label="מדבקה '+names[p.n]+'" style="top:'+p.y+'%;left:'+p.x+'%;width:'+p.s+'%">'+sticker(p.n)+'</button>').join('');
 selectSticker(-1)
}
function constrain(p){p.x=Math.max(p.s/2,Math.min(100-p.s/2,p.x));p.y=Math.max(p.s*8/9,Math.min(100-p.s*8/9,p.y))}
function position(el,p){constrain(p);el.style.left=p.x+'%';el.style.top=p.y+'%';el.style.width=p.s+'%'}
let drag=null;
$('layers').onpointerdown=e=>{
 if(viewing||drag)return;
 const el=e.target.closest('.piece');
 if(!el){selectSticker(-1);return}
 pauseAll();const i=+el.dataset.index;selectSticker(i);
 const p=scene().stickers[i];drag={el,id:e.pointerId,p,xx:p.x,yy:p.y,x:e.clientX,y:e.clientY,prev:snapshot(),rect:$('layers').getBoundingClientRect()};
 el.setPointerCapture(e.pointerId)
};
$('layers').onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const d=drag;d.p.x=d.xx+100*(e.clientX-d.x)/d.rect.width;d.p.y=d.yy+100*(e.clientY-d.y)/d.rect.height;position(d.el,d.p)
};
$('layers').onpointerup=$('layers').onpointercancel=$('layers').onlostpointercapture=e=>{
 if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;if(d.p.x!==d.xx||d.p.y!==d.yy)remember(d.prev)
};
$('layers').onkeydown=e=>{
 const el=e.target.closest('.piece');if(!el||viewing)return;
 const i=+el.dataset.index;
 const moves={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-3],ArrowDown:[0,3]};
 if(['Enter',' '].includes(e.key)||moves[e.key]){
  e.preventDefault();pauseAll();selectSticker(i);if(moves[e.key]){remember();const [dx,dy]=moves[e.key],p=scene().stickers[i];p.x+=dx;p.y+=dy;position(el,p)}
 }
};
function resize(k){
 const p=scene().stickers[selected];if(!p)return;const sz=Math.max(9,Math.min(41,p.s+k));if(sz!==p.s){remember();p.s=sz;position($('layers').children[selected],p)}
}
$('smaller').onclick=()=>resize(-4);$('larger').onclick=()=>resize(4);
$('remove').onclick=()=>{if(selected>=0){remember();scene().stickers.splice(selected,1);draw()}};
$('done').onclick=()=>selectSticker(-1);
function strip(){
 $('strip').innerHTML=scenes.map((s,i)=>'<button data-pos="'+i+'" aria-label="'+(s.photo===null&&hasFilm()?'סרטון':'תמונה')+' בקטע '+(i+1)+'"'+pressed(i===current)+'><img src="'+still(visualThumb(s,i))+'" alt="">'+icon(s.photo===null&&hasFilm()?'movie':'pic')+'</button>').join('');
}
function go(n){
 pauseAll();current=n;seekAll((n+.02)*span());draw();shelf();strip();sync()
}
$('strip').onclick=e=>{const b=e.target.closest('button');if(b)go(+b.dataset.pos)};
$('addPhoto').onclick=()=>{chooseTab(0);openSource('both')};
function sync(){
 const t=master().currentTime||0;
 const idx=indexAt(t);
 if(idx!==current){current=idx;draw();strip();if(!viewing&&tab!==1)shelf()}
 $('time').innerHTML=clock(t)+' <span>/ '+clock(total)+'</span>';
 $('seek').value=t;$('seek').style.setProperty('--progress',Math.min(100,t/total*100)+'%');$('line').style.left=Math.min(100,t/total*100)+'%';
}
$('seek').oninput=e=>{seekAll(+e.target.value);sync()};
function describe(el,key,title){el.innerHTML=icon(key);el.setAttribute('aria-label',title);el.title=title}
$('team').innerHTML=[24,25,26,27].map(sticker).join('');

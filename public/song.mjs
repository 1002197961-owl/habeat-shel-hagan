import {mountArtist} from './band-actor.mjs'
import {bandLines,createBandVoice} from './bandVoice.mjs'
import {createStageInput} from './stage-input.mjs'
import {matLayout,instrumentIndex,matMidiIndex} from './song-keys.mjs'
import {loadMat} from './calibration.mjs'
import {validMap,STORAGE_KEY,pitch,classify,createOnset} from './guitar-listen.mjs'

const $=id=>document.getElementById(id)
const names=['דו','רה','מי','פה','סול'], offsets=[0,2,4,5,7]
// Eight eighth-note units per call. A dash extends the previous note.
const calls=['533-422-','1234555-','533-422-','13551---','2222234-','3333345-','533-422-','13551---']
const score=[]
calls.join('').split('').forEach((n,t)=>{
 if(n==='-')score.at(-1).len++
 else score.push({t,n:Number(n)-1,len:1,i:score.length})
})
const colors={R:['#22c55e','#ef4550','#facc15','#f9a8d4','#a78bfa',...Array(4).fill('#38bdf8')],G:['#ff5c9b','#fb9b55','#ffd84d','#8ade79','#77ead1','#65a8ff','#c18bff','#f57b7b']}
const symbols=['●','◆','★','♥','✚','1','2','3','4'], drumNames=['ירוק','אדום','צהוב','ורוד','סגול','תכלת 1','תכלת 2','תכלת 3','תכלת 4']
const layout={R:['קצב','תופים','#ffebe2'],M:['צלילים','שטיח נגינה','#d1f8f9'],G:['נגינה','גיטרה','#fff0ba']}
const cards={},roles=Object.keys(layout)
let audio,run=null,frame,epoch=0,stream,source,micFrame,micId=0,quiet=0
const tones=new Set()
const waiting=()=>$('pace').value==='wait'
const unit=()=>waiting()?3000:Number($('pace').value)
let mat=matLayout(5), matMap, micRole=null
const rangeIds={R:'drumCount',G:'guitarCount'}
const size=r=>r==='M'?mat.length:Number($(rangeIds[r]).value)
const keyFor=(r,e)=>instrumentIndex(r,size(r),e)
const drumXY=()=>size('R')===9?[[38,43],[62,43],[25,78],[52,78],[79,78],[13,43],[27,15],[73,15],[87,43]]:size('R')===3?[[38,25],[62,25],[25,75]]:[[33,25],[67,25],[16,75],[50,75],[84,75]]
const keyColor=(r,n)=>r==='M'?mat[n].color:colors[r][n]
const active=()=>roles.filter(r=>!cards[r].el.hidden)
const label=(r,n)=>r==='R'?symbols[n]:r==='M'?mat[n].number:n+1
const pos=(r,n)=>r==='R'?drumXY()[n][0]:(n+.5)*100/size(r)
const line=t=>$('line').textContent=t
const ctx=()=>{
 audio??=new AudioContext()
 if(audio.state!=='running')void audio.resume()
 return audio
}
const extras=[
 ['great',0,2.65,'כל הכבוד! הצלחתם!',[0,.37,1.5]],
 ['beat',2.89,5.49,'איזה יופי! שמרתם על הקצב!',[2.99,3.38,4.06,4.64,4.8]],
 ['full',5.7,8.43,'ניגנתם את כל השיר! כל הכבוד!',[5.8,6.24,6.39,6.65,7.4,7.71]],
 ['turn',8.64,9.8,'עכשיו תורכם!',[8.77,9.24]],
 ['again',11.55,14.05,'ננסה שוב ביחד.',[11.66,12.18,13.02]]
]
for(const r of roles)for(const [id,start,end,text,words] of extras)
 bandLines[r][id]={url:'/reward.mp3',start,end,text,words,gain:1,poses:[]}
const voice=createBandVoice({
 onFrame:(r,f)=>cards[r]?.actor.speak(f),
 onCaption:(text,i)=>{if(text)$('line').replaceChildren(...text.split(' ').map((word,j)=>{
 const span=document.createElement(j===i?'mark':'span');span.textContent=word+' ';return span
 }))},
 onEnd:()=>{quiet=performance.now()+230}
})
function say(r,id){
 if(!$('voice').checked)return
 line(bandLines[r][id].text)
 void voice.play(r,id,ctx())
}
function tone(r,n,len=1,level=1,at=ctx().currentTime){
 const hz=261.625565*2**(((offsets[n%5])+Math.floor(n/5)*12)/12), duration=Math.min(1.6,unit()*len/1000)
 function part(f,end,vol,d,type='sine'){
  const o=audio.createOscillator(),a=audio.createGain()
  o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(end,at+Math.min(.12,d))
  a.gain.setValueAtTime(.0001,at);a.gain.linearRampToValueAtTime(vol*level,at+.008)
  a.gain.exponentialRampToValueAtTime(.0001,at+d)
  o.connect(a).connect(audio.destination);tones.add(o)
  o.onended=()=>{tones.delete(o);o.disconnect();a.disconnect()}
  o.start(at);o.stop(at+d+.02)
 }
 if(r==='R'){part(170+n*36,62+n*12,.16,.19);part(hz,hz,.15,duration)}
 if(r==='G'){part(hz/2,hz/2,.12,duration,'triangle');part(hz,hz,.065,.17)}
 if(r==='M'){part(hz*2,hz*2,.14,duration);part(hz*4,hz*4,.035,.15)}
}
function target(r,n){
 const c=cards[r]
 if(c.target===n)return
 c.target=n
 c.keys.forEach((b,i)=>b.classList.toggle('target',n===i))
}
function motion(r,n,ms=320){
 const c=cards[r]
 c.actor.act('strike',ms,{index:n,alt:n<2,symbol:label(r,n),color:keyColor(r,n)})
}
function celebrate(r,text){
 const c=cards[r];c.actor.act('success',1650);c.result.textContent=text
 c.el.classList.remove('win');void c.el.offsetWidth;c.el.classList.add('win')
 clearTimeout(c.timeout);c.timeout=setTimeout(()=>c.el.classList.remove('win'),1750)
}
function flash(r,n){
 const b=cards[r].keys[n]
 b.classList.add('hit');clearTimeout(b.timer);b.timer=setTimeout(()=>b.classList.remove('hit'),190)
}
function tiles(r,notes,time){
 const c=cards[r],visible=notes.filter(e=>e.t>=time-.49&&e.t<time+(unit()>=2500?1.8:3.2))
 while(c.track.children.length>visible.length)c.track.lastChild.remove()
 visible.forEach((e,i)=>{
  const {t}=e,n=keyFor(r,e)
  let dot=c.track.children[i]
  if(!dot){dot=document.createElement('span');dot.className='token';c.track.append(dot)}
  if(dot.dataset.note!==String(n)){
   dot.dataset.note=n;dot.style.background=keyColor(r,n);dot.style.left=pos(r,n)+'%';dot.textContent=label(r,n)
   if(r==='M')dot.style.setProperty('--narrow',((n%7+.5)*100/7)+'%')
  }
  dot.style.top=81-(t-time)*25+'%'
 })
}
function reset(){
 document.body.removeAttribute('data-playing')
 normalGame()
 epoch++;cancelAnimationFrame(frame);run=null;voice.stop()
 for(const o of tones)try{o.stop()}catch{}
 for(const r of roles){
  const c=cards[r];c.actor.reset();c.track.replaceChildren();c.el.classList.remove('win')
  target(r,null);c.keys.forEach(b=>b.classList.remove('hit'));c.index=0;c.event=null;c.result.textContent=({R:'הקישו על התופים',M:'לחצו על הקלידים',G:'פרטו על הגיטרה'})[r]
 }
 $('stop').hidden=true;$('together').hidden=$('game').hidden=false
 line('לחצו על דמות להדגמה או נגנו יחד')
}
function begin(kind,rs=active(),round=0){
 reset();ctx();$('stop').hidden=false;$('together').hidden=$('game').hidden=true
 run={kind,rs,round}
 document.body.dataset.playing=kind
 if(kind==='solo'){
  for(const r of rs)guide(r)
  line('נגנו את הצליל המסומן בעיגול')
  return
 }
 play(kind==='game'?'listen':kind)
}
function guide(r){
 const c=cards[r],e=score[c.index],end=run.phase==='practice'?run.end:score.length
 if(!e||c.index>=end){target(r,null);c.track.replaceChildren();return}
 const n=keyFor(r,e)
 target(r,n)
 tiles(r,score.slice(c.index,Math.min(end,c.index+(waiting()?1:3))),e.t)
 const instruction=r==='R'?drumNames[n]:r==='M'?'קליד '+label(r,n):'כפתור '+label(r,n)
 c.result.textContent=instruction+'   ׀   '+'\u2066'+c.index+' / '+score.length+'\u2069'
}
function play(phase){
 const {round,rs}=run,full=phase==='band'
 const start=full?0:round*8,end=full?64:start+8
 const notes=score.filter(e=>e.t>=start&&e.t<end)
 if(phase==='answer'&&waiting()){
  run.phase='practice'
  run.end=notes.at(-1).i+1
  for(const r of rs){cards[r].index=notes[0].i;guide(r)}
  line('עכשיו תורכם! נגנו בקצב שלכם');say(rs[0],'turn')
  return
 }
 const step=unit(),clock=ctx(),zero=clock.currentTime+Math.min(3,Math.max(1.55,3*step/1000))-start*step/1000
 Object.assign(run,{phase,notes,step,zero,hits:new Map(rs.map(r=>[r,new Set()]))})
 let drawn=0,sounded=0
 for(const r of rs){
  cards[r].result.textContent=phase==='answer'?'★ 0 / '+notes.length:phase==='band'?'נגנו עם הלהקה':'מקשיבים'
  target(r,null);cards[r].event=null
 }
 if(phase==='answer')say(rs[0],'turn')
 line(({answer:'עכשיו תורכם!',listen:'מקשיבים ואז מנגנים',demo:'כך מנגנים',band:'נגנו כשהתו מגיע לקו'})[phase]+(run.kind==='game'?' · '+(round+1)+' / 8':''))
 function tick(){
  const {step,zero}=run
  const t=(clock.currentTime-zero)*1000/step
  while(sounded<notes.length&&notes[sounded].t<=t+100/step){
   const e=notes[sounded++],at=Math.max(clock.currentTime,zero+e.t*step/1000)
   if(phase!=='answer')for(const r of rs)tone(r,e.n,e.len,rs.length>1?.69:1,at)
   else if(e.t%2===0)tone('R',0,1,.16,at)
  }
  while(drawn<notes.length&&notes[drawn].t<=t){
   const e=notes[drawn++]
   for(const r of rs){
    if(phase!=='answer')motion(r,keyFor(r,e),Math.min(440,step*.95))
    target(r,keyFor(r,e));cards[r].event=e
   }
  }
  for(const r of rs)tiles(r,notes,t)
  if(t>=end){finish();return}
  frame=requestAnimationFrame(tick)
 }
 tick()
}
function later(fn,ms){
 const id=epoch;setTimeout(()=>{if(id===epoch)fn()},ms)
}
function finish(){
 const {phase,rs,hits,notes,round}=run
 run.phase='rest'
 for(const r of rs){target(r,null);cards[r].track.replaceChildren()}
 if(phase==='demo'){
  run.phase='copy';const r=rs[0];cards[r].actor.act('wait',750)
  target(r,keyFor(r,notes[0]));tiles(r,[notes[0]],0)
  cards[r].result.textContent='נסו את הצליל הראשון';say(r,'turn');return
 }
 if(phase==='listen'){play('answer');return}
 const winners=rs.filter(r=>hits.get(r).size>=Math.ceil(notes.length*.7))
 const touched=rs.filter(r=>hits.get(r).size)
 for(const r of rs){
  const n=hits.get(r).size
  if(winners.includes(r))celebrate(r,'★ '+n+' / '+notes.length+' בקצב!')
  else cards[r].result.textContent=n?'♪ '+n+' צלילים בקצב':'אפשר לנסות שוב'
 }
 if(phase==='band'){
  line('השיר הסתיים')
  if(winners.length)say(winners[0],hits.get(winners[0]).size===notes.length?'full':'beat')
  else if(touched.length){celebrate(touched[0],'★ הצטרפתם לשיר');say(touched[0],'great')}
  ready();return
 }
 if(!winners.length){
  line('ננסה שוב ביחד');say(rs[0],'again')
  $('game').hidden=false;$('game').textContent='↻ עוד ניסיון'
  $('game').onclick=()=>begin('game',rs,round)
  return
 }
 say(winners[0],'beat')
 if(round===7){ready();return}
 later(()=>{run.round++;play('listen')},2850)
}
function ready(){
 document.body.removeAttribute("data-playing")
 normalGame()
 run=null;$('together').hidden=$('game').hidden=false;$('stop').hidden=true
}
function press(r,n){
 if($('setup').open||cards[r].el.hidden||n<0||n>=cards[r].keys.length)return
 ctx()
 if(!run){tone(r,r==='M'&&mat.length===3?n+1:n);motion(r,n);return}
 const {kind,rs,phase}=run,c=cards[r]
 if(!rs.includes(r)||['rest','listen','demo'].includes(phase))return
 if(kind==='solo'||phase==='copy'||phase==='practice'){
  if(phase==='practice'&&c.index>=run.end)return
  const e=score[c.index];if(!e)return
  if(n!==keyFor(r,e)){c.actor.act('hint',580);line('חפשו את העיגול');return}
  tone(r,e.n,e.len);motion(r,n);flash(r,n)
  if(phase==='copy'){
   target(r,null);c.track.replaceChildren();celebrate(r,'★ הצלחתם!');say(r,'success');ready();return
  }
  c.index++;guide(r)
  if(phase==='practice'){
   if(c.index===run.end){
    celebrate(r,'★ סיימתם קטע!')
    if(rs.every(k=>cards[k].index===run.end)){
     run.phase='rest'
     if(run.round===7){say(r,'full');ready()}
     else{say(r,'great');later(()=>{run.round++;play('listen')},2850)}
    }
   }
   return
  }
  if(!score[c.index]||score[c.index].t%8===0){
   const done=c.index===score.length
   celebrate(r,done?'★ ניגנתם את כל השיר!':'★ סיימתם קטע!')
   say(r,done?'full':'great')
   if(rs.every(k=>cards[k].index===score.length))ready()
  }
  return
 }
 const t=(audio.currentTime-run.zero)*1000/run.step
 // With slower cues the highlighted key remains valid until the next cue.
 const e=run.step>=2500?c.event:run.notes.find(e=>Math.abs(e.t-t)<=.48)
 if(!e||n!==keyFor(r,e)||run.hits.get(r).has(e.i)){c.actor.act('hint',200);return}
 const hits=run.hits.get(r);hits.add(e.i);tone(r,e.n,e.len,.84);motion(r,n);flash(r,n)
 c.result.textContent='★ '+hits.size+' / '+run.notes.length
 if(phase==='band'&&hits.size%6===0){
  celebrate(r,'★ '+hits.size+' צלילים בקצב')
  if(!voice.playing&&!stream)say(r,'great')
 }
}
for(const [r,[name,title,tint]] of Object.entries(layout)){
 const el=document.createElement('article');el.className=r;el.style.setProperty('--t',tint)
 el.innerHTML='<button class="head"><span class="actor"></span><span><b>'+title+'</b><small>▶ '+name+' מדגימה</small></span></button><div class="track" aria-hidden="true"></div><div class="keys"></div><div class="result"></div>'
 $('band').append(el)
 const actor=mountArtist(el.querySelector('.actor'),r)
 cards[r]={el,actor,keys:[],track:el.querySelector('.track'),result:el.querySelector('.result')}
 renderKeys(r)
 el.querySelector('.head').onclick=()=>begin('demo',[r])
 voice.warm(r)
}
function renderKeys(r){
 const c=cards[r],host=c.el.querySelector('.keys')
 c.track.replaceChildren()
 c.el.dataset.count=size(r)
 c.target=null
 c.keys=Array.from({length:size(r)}).map((_,n)=>{
  const b=document.createElement('button')
  const name=size(r)!==5?'':names[n]
  b.style.setProperty('--c',keyColor(r,n));b.textContent=label(r,n)
  if(name){const small=document.createElement('small');small.textContent=name;b.append(small)}
  b.setAttribute('aria-label',[layout[r][1],r==='R'?drumNames[n]:label(r,n),name].join(' ').trim())
  if(r==='R'){b.style.left=pos(r,n)+'%';b.style.top=drumXY()[n][1]+'%'}
  b.onpointerdown=e=>{if(e.button===0)press(r,n)}
  b.onclick=e=>{if(!e.detail)press(r,n)}
  return b
 })
 host.replaceChildren(...c.keys)
}
function normalGame(){
 $('game').textContent='★ משחק הקצב'
 $('game').onclick=()=>begin('game')
}
function configure(){
 reset()
 const mode=$('mode').value
 for(const r of roles)cards[r].el.hidden=roles.includes(mode)&&mode!==r
 $('range').hidden=cards.M.el.hidden
 $('drumRange').hidden=cards.R.el.hidden
 $('guitarRange').hidden=cards.G.el.hidden
 showPace()
 saveSettings()
}
function showPace(){
 const mode=$('mode').value
 const timed=mode==='band'&&!waiting()
 $('together').textContent=timed?'▶ מנגנים ביחד':roles.includes(mode)?'▶ מנגנים לבד':'▶ כל אחד בקצב שלו'
 $('together').onclick=()=>begin(timed?'band':'solo')
}
function saveSettings(){
 // Teacher preferences never write instrument calibration or request inputs.
 try{localStorage.setItem('habeat.song.settings',JSON.stringify([$('mode').value,$('pace').value,$('voice').checked,$('level').value,$('drumCount').value,$('guitarCount').value]))}catch{}
}
function changeLevel(){
 const count=Number($('level').value)
 const map=loadMat(count)?.notes
 if(micRole==='M'&&!map){
  $('level').value=String(mat.length)
  line('אין כיול ל־'+count+' קלידים. המיקרופון נשאר פעיל עם '+mat.length+' קלידים.')
  return
 }
 mat=matLayout(count)
 matMap=map
 refreshRange('M')
}
function refreshRange(r){
 renderKeys(r)
 saveSettings()
 if(!run||!run.rs.includes(r))return
 if(run.kind==='solo'||run.phase==='practice')guide(r)
 else if(run.phase==='copy'){
  target(r,keyFor(r,run.notes[0]))
  tiles(r,[run.notes[0]],0)
 }else if(run.phase!=='rest'&&cards[r].event)target(r,keyFor(r,cards[r].event))
}
for(const r of ['R','G'])$(rangeIds[r]).onchange=()=>refreshRange(r)
$('level').onchange=changeLevel
let lastPace
$('pace').onchange=()=>{
 const switched=waiting()!==(lastPace==='wait')
 lastPace=$('pace').value
 saveSettings()
 showPace()
 if(!run)return
 if(switched&&waiting()&&['band','answer'].includes(run.phase)){
  // Give each player time on the current cue without replaying earlier notes.
  cancelAnimationFrame(frame)
  if(run.phase==='band'){
   run.kind='solo';run.phase=null;document.body.dataset.playing='solo'
  }else{
   run.phase='practice';run.end=run.notes.at(-1).i+1
  }
  for(const r of run.rs){
   const current=cards[r].event||run.notes[0]
   cards[r].index=Math.min(run.notes.at(-1).i,current.i+Number(run.hits.get(r).has(current.i)))
   guide(r)
  }
  line('עכשיו מנגנים בקצב שלכם')
 }else if(switched&&run.kind==='solo'&&$('mode').value==='band'){
  reset()
  line('לחצו על ״מנגנים ביחד״ כדי להתחיל שוב בקצב משותף')
 }else if(run.kind==='solo'||run.phase==='practice'){
  for(const r of run.rs)guide(r)
 }else if(['listen','demo','band','answer'].includes(run.phase)){
  // Keep the musical position, scores and next visible cue at the new tempo.
  const now=audio.currentTime
  const position=(now-run.zero)*1000/run.step
  const start=run.notes[0].t
  // Limit the lead-in even when changing from the fastest speed to the slowest.
  run.zero=now+Math.min(3,(start-position)*unit()/1000)-start*unit()/1000
  run.step=unit()
 }
}
const sensors=createStageInput({
 onNote:(r,key)=>{
  const n=r==='R'?key:r==='M'?matMidiIndex(mat.length,key):size('G')===8?matMidiIndex(14,key):offsets.indexOf(key%12)
  if(cards[r])press(r,n)
 },
 onStatus:text=>$('notice').textContent=text,
 onChange:({midi})=>$('midi').textContent=midi?'ניתוק MIDI':'חיבור MIDI'
})
function off(){
 micRole=null;micId++;cancelAnimationFrame(micFrame);source?.disconnect();source=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 $('mat').textContent='מיקרופון לשטיח';$('gtr').textContent='מיקרופון לגיטרה'
}
async function mic(r){
 const btn=$(r==='M'?'mat':'gtr'),was=!!stream&&btn.textContent.startsWith('כיבוי')
 off()
 const status=t=>$('notice').textContent=t
 if(was)return status('המיקרופון כבוי')
 const id=micId
 try{
  if(r==='M')matMap=loadMat(mat.length)?.notes
  const map=r==='M'?matMap:validMap(JSON.parse(localStorage.getItem(STORAGE_KEY)))
  if(!map)return status(r==='M'?'אין כיול ל־'+mat.length+' קלידים. בחרי טווח מכויל בתחתית המסך או כיילי את השטיח.':'נדרש כיול של הגיטרה.')
  micRole=r
  const ac=ctx(),input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false}})
  if(id!==micId){input.getTracks().forEach(t=>t.stop());return}
  stream=input;source=ac.createMediaStreamSource(stream)
  const analyser=ac.createAnalyser();analyser.fftSize=4096;source.connect(analyser)
  const buf=new Float32Array(4096),onset=createOnset({frames:3,gapMs:155})
  btn.textContent='כיבוי מיקרופון '+(r==='M'?'לשטיח':'לגיטרה')
  status('המיקרופון פעיל. השתמשו באוזניות כדי שהמיקרופון לא יקלוט את השיר.')
  stream.getAudioTracks()[0].onended=()=>{if(micId===id){off();status('המיקרופון נותק')}}
  function detect(t){
   if(id!==micId)return
   micFrame=requestAnimationFrame(detect)
   if($('setup').open||voice.playing||t<quiet||['demo','listen','rest'].includes(run?.phase)){onset.mute();return}
   analyser.getFloatTimeDomainData(buf)
   const f=onset.feed(pitch(buf,ac.sampleRate),t)
   if(f){
    const k=classify(f,r==='M'?matMap:map)
    if(k!==null)press(r,r==='M'?mat.findIndex(key=>key.number===k):k-1)
   }
  }
  micFrame=requestAnimationFrame(detect)
 }catch{if(id===micId){off();status('אין גישה למיקרופון. אפשר לנגן במגע.')}}
}
$('mat').onclick=()=>mic('M');$('gtr').onclick=()=>mic('G')
$('midi').onclick=()=>sensors.toggleMidi()
$('settings').onclick=()=>{reset();$('setup').showModal()}
$('setup').onclose=configure
$('stop').onclick=reset
// A legacy three-item preference stored 480 ms on every page visit, even
// without a teacher choice. Start those sessions at the preschool tempo.
if(loadMat(3)&&!loadMat(5))$('level').value='3'
try{
 const [mode,pace,v,level,d,g]=JSON.parse(localStorage.getItem('habeat.song.settings'))
 if(['3','5','9'].includes(d))$('drumCount').value=d
 if(['3','5','8'].includes(g))$('guitarCount').value=g
 if([...roles,'all','band'].includes(mode))$('mode').value=mode
 if(['3','5','14'].includes(level)&&!(level==='5'&&loadMat(3)&&!loadMat(5)))$('level').value=level
 if((level||pace!=='480')&&Array.from($('pace').options).some(o=>o.value===pace))$('pace').value=pace
 $('voice').checked=v!==false
}catch{}
lastPace=$('pace').value
renderKeys('R');renderKeys('G')
changeLevel()
configure()
if(location.hash==='#setup')$('settings').click()
function leave(){reset();sensors.stop();off();$('notice').textContent='המיקרופון כבוי'}
window.addEventListener('pagehide',leave)
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})

const panes=[...document.querySelectorAll('[data-pane]')]
for(const btn of panes)btn.onclick=()=>{
 for(const child of panes){
  $(child.dataset.pane).hidden=child!==btn
  child.setAttribute('aria-pressed',String(child===btn))
 }
}
// A quiet welcome uses the real rigs only, never audio or game events.
let greeting=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const welcomeTimer=setInterval(()=>{
 if(document.hidden||run||voice.playing||reduced.matches||$('setup').open)return
 const list=active(),r=list[greeting++%list.length]
 if(r&&!cards[r].el.classList.contains('win'))cards[r].actor.act('wave',1120)
},3700)

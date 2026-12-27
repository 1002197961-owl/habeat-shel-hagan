import {mountArtist} from './band-actor.mjs'
import {createBandVoice,bandLines} from './bandVoice.mjs'
import {createStageInput} from './stage-input.mjs'
import {mountFilms} from './stage-films.mjs'

const $=q=>document.querySelector(q)
const parts={
  R:['קצב','תופים','#ffb499','#e66748','#ffede0'],
  G:['נגינה','גיטרה','#ffdd76','#db8111','#fff1b1'],
  V:['קול','זמזום','#f690b7','#cf3976','#ffe6f2'],
  M:['צלילים','קלידים','#5bd4d1','#008c95','#d6fff7']
}
const roles=Object.keys(parts)
const pads=['#22C55E','#ef3340','#FACC15','#F9A8D4','#A78BFA','#38BDF8','#38BDF8','#38BDF8','#38BDF8']
const symbols=['●','◆','★','♥','✚','1','2','3','4']
const keys=[60,62,64,65]
const musicians={},activeTimers=new Map()
const $sync=$('#sync'), $settings=$('#settings')
const startLine='בחרו דמות או נגנו בכלי'
let ctx,muted=false,quietAt=0,microphone=false,chosen='R',guide=null,epoch=0,ensemble=false
let direction=false,drumCount=0,lastHit=0,narration='',status=startLine
const clock=new Set(),tones=new Set()

function line(text= startLine) {
  status=text
  if(!narration)$('#line').textContent=text
}
function caption(text,word) {
  if(text!==narration){
    narration=text
    if(!text){$('#line').textContent=status;return}
    const words=text.split(' ').map(w=>{const e=document.createElement('span');e.textContent=w;return e})
    $('#line').replaceChildren(...words.flatMap((w,i)=>i?[' ',w]:[w]))
  }
  Array.from($('#line').children).forEach((span,i)=>span.classList.toggle('word',i===word))
}
function forRole(role,fn){
  for(const id of role==='all'?roles:[role])fn(musicians[id],id)
}
const voices=createBandVoice({
  onFrame:(role,frame)=>forRole(role,m=>m.actor.speak(frame)),
  onCaption:caption,
  onEnd:()=>{quietAt=Math.max(quietAt,performance.now()+220)}
})
function schedule(fn,ms){
  const turn=epoch
  const id=setTimeout(()=>{clock.delete(id);if(turn===epoch)fn()},ms)
  clock.add(id)
}
function audio(){
  if(muted)return
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    return ctx
  }catch{return null}
}
function hush(){
  voices.stop()
  for(const tone of tones)try{tone.stop()}catch{}
  tones.clear()
}
function note(role,num,single=false){
  const sound=audio()
  if(!sound)return
  const at=sound.currentTime
  function partial(hz,level,len,delay=0,end=hz,type='sine'){
    if(tones.size>40)return
    const wave=sound.createOscillator(),amp=sound.createGain(),time=at+delay
    wave.type=type
    wave.frequency.setValueAtTime(hz,time)
    wave.frequency.exponentialRampToValueAtTime(end,time+Math.min(.165,len))
    amp.gain.setValueAtTime(.0001,time)
    amp.gain.linearRampToValueAtTime(level,time+.006)
    amp.gain.exponentialRampToValueAtTime(.0001,time+len)
    wave.connect(amp).connect(sound.destination)
    wave.onended=()=>{tones.delete(wave);wave.disconnect();amp.disconnect()}
    tones.add(wave);wave.start(time);wave.stop(time+len+.01)
    quietAt=Math.max(quietAt,performance.now()+(len+delay)*1000+130)
  }
  if(role==='R'){
    partial(195+num*62,.29,.39,0,66+num*13)
    partial(710+num*160,.07,.072,0,167+num*40,'triangle')
    return
  }
  const pitch=440*2**((num-69)/12)
  if(role==='M'){
    partial(pitch,.159,.9)
    partial(2*pitch,.053,.31)
    partial(3*pitch,.024,.17)
  }else if(role==='G'){
    for(const [i,step] of (single?[0]:[0,7,12,16]).entries())partial(pitch*2**(step/12),.087,.77,i*.044,undefined,'triangle')
  }else{
    partial(pitch,.093,.64)
    partial(pitch*2,.037,.44)
  }
}
function clearCue(){
  guide=null
  for(const {card,buttons} of Object.values(musicians)){
    delete card.dataset.guide
    buttons.forEach(b=>b.classList.remove('target'))
  }
}
function endPhrase(){
  epoch++
  clock.forEach(clearTimeout);clock.clear()
  voices.stop()
  ensemble=false
  $sync.setAttribute('aria-pressed','false')
  $sync.querySelector('span').textContent='מנגנים יחד'
  $sync.querySelector('img').src='/assets/icons/pilot/play_standard_idle.png'
  if(guide)musicians[guide.role].actor.reset()
  clearCue()
}
function reset(){
  endPhrase();hush()
  forRole('all',m=>m.actor.reset())
  activeTimers.forEach(clearTimeout);activeTimers.clear()
  for(const b of document.querySelectorAll('.instrument .active'))b.classList.remove('active')
  forRole('all',m=>delete m.card.dataset.hit)
  drumCount=0
  line()
}
function ping(role,index){
  const {card,buttons}=musicians[role]
  const button=buttons[index]
  card.dataset.hit='true'
  clearTimeout(activeTimers.get(card))
  activeTimers.set(card,setTimeout(()=>{delete card.dataset.hit},300))
  if(!button)return
  button.classList.add('active')
  clearTimeout(activeTimers.get(button))
  activeTimers.set(button,setTimeout(()=>button.classList.remove('active'),245))
}
function cue(role,index){
  return role==='R'?{color:pads[index],symbol:symbols[index]}:{alt:role==='M'?index<2:direction}
}
function target(role){
  return role==='M'?1:0
}
async function say(role,kind){
  const id=epoch
  const info=bandLines[role][kind]
  const milliseconds=muted?0:await voices.play(role,kind,audio())
  if(id!==epoch)return 0
  if(milliseconds)return milliseconds
  if(info.text)line(info.text)
  return Math.round(1000*(info.end-info.start))
}
function demo(role,kind='hint'){
  reset();chosen=role
  const index=target(role),m=musicians[role],token=epoch
  guide={role,index}
  m.card.dataset.guide='true'
  m.buttons[index].classList.add('target')
  m.actor.act('hint',740,cue(role,index))
  line('מקשיבים לדוגמה')
  say(role,kind).then(ms=>{
    if(token!==epoch)return
    schedule(()=>{
      m.actor.act('play',680,cue(role,index))
      schedule(()=>{
        ping(role,index)
        if(role==='R')note(role,index)
        say(role,'signature')
      },360)
      schedule(()=>{
        m.actor.act('wait',620,cue(role,index))
        line(role==='V'?(microphone?'עכשיו אפשר לזמזם':'נוגעים בגל כדי לשמוע זמזום'):'תורכם לנגן בעיגול')
      },1280)
    },ms+120)
  })
}
function perform(role,value,source='touch'){
  if(document.hidden||document.querySelector('dialog[open]'))return
  const real=source==='instrument'
  const index=role==='M'&&real?keys.findIndex(note=>note%12===value%12):role==='R'||role==='M'?value:0
  const m=musicians[role],now=performance.now()
  const task=guide?.role===role,match=task&&guide.index===index&&(role!=='V'||real)
  if(!ensemble){
    if(!task||match)endPhrase()
    else{
      epoch++;clock.forEach(clearTimeout);clock.clear()
      voices.stop()
    }
  }
  chosen=role
  direction=!direction
  m.card.dataset.input=source
  const options=cue(role,index)
  if(role==='R')drumCount=now-lastHit<3500?drumCount+1:1
  if(role==='R')lastHit=now
  const double=role==='R'&&!task&&drumCount===2
  if(double||match)drumCount=0
  if(role!=='V')note(role,role==='R'?index:real?value:role==='M'?keys[index]:48,real)
  else if(!real){
    if(ensemble)note('V',67)
    else say('V','signature')
  }
  const action=match||double?'success':role==='R'||(role==='V'&&real)?'heard':'strike'
  m.actor.act(action,action==='success'?(role==='R'?1150:role==='V'?960:900):action==='heard'?630:510,options)
  ping(role,index)
  if(ensemble)return
  if(match){
    line('ניגנתם עם '+parts[role][0]+'!')
    schedule(()=>say(role,'success'),350)
  }else if(task){
    line(role==='V'?(microphone?'זמזמו צליל אחד':'אפשר להפעיל האזנה בהגדרות'):'נסו לנגן בעיגול')
  }else{
    line(double?'שתי הקשות יחד!':role==='V'&&real?'קול הקשיבה לצליל':role==='R'?'קצב מקשיבה':role==='G'?'פריטה בגיטרה':role==='M'?'נגינה בקלידים':'זמזום עם קול')
    schedule(()=>line(startLine),2400)
  }
}
function playTogether(){
  if(ensemble){reset();return}
  reset()
  ensemble=true
  $sync.setAttribute('aria-pressed','true')
  $sync.querySelector('span').textContent='עוצרים'
  $sync.querySelector('img').src='/assets/icons/pilot/stop_standard_idle.png'
  const id=epoch
  forRole('all',m=>m.actor.act('wave',1010))
  say('all','sync').then(ms=>{
    if(id!==epoch)return
    const beats=[
      {R:0},{G:48},{V:67},{M:64},{R:1,M:62},{G:48,V:67},{R:0,M:65},{R:0,G:48,V:67,M:60}
    ]
    schedule(()=>line('אפשר להצטרף בנגינה'),ms)
    beats.forEach((beat,n)=>{
      const when=ms+480+650*n
      for(const [role,num] of Object.entries(beat)){
        const index=role==='M'?keys.indexOf(num):role==='R'?num:0
        schedule(()=>musicians[role].actor.act('play',610,cue(role,index)),when-322)
        schedule(()=>{
          ping(role,index)
          if(role==='V')say('V','signature')
          else note(role,num)
        },when)
      }
    })
    schedule(()=>{endPhrase();line('אפשר לנגן שוב')},ms+5950)
  })
}

function createPerformer(role) {
  const [name,instrument,color,edge,tint]=parts[role]
  const card=document.createElement('div')
  card.className='performer'
  card.dataset.role=role
  card.style.cssText='--color:'+color+';--edge:'+edge+';--tint:'+tint
  const controls={
    R:['ירוק','אדום','צהוב'].map((label,i)=>'<button class="pad" style="--pad:'+pads[i]+'" aria-label="תוף '+label+'">'+symbols[i]+'</button>').join(''),
    G:'<button class="strum" aria-label="פריטה בגיטרה">'+'<i></i>'.repeat(6)+'</button>',
    V:'<button class="hum" aria-label="השמעת זמזום">'+[15,39,61,35,76,54,30,45,19].map(h=>'<i style="--bar:'+h+'%"></i>').join('')+'</button>',
    M:['דו','רה','מי','פה'].map((note,i)=>'<button class="key" aria-label="קליד '+note+'">'+(i+1)+'</button>').join('')
  }
  card.innerHTML='<button class="character" aria-label="הדגמה עם '+name+'"><span class="artist" aria-hidden="true"></span><span class="name">'+name+'</span></button><div class="instrument" role="group" aria-label="'+instrument+'">'+controls[role]+'</div>'
  $('.band').append(card)
  const actor=mountArtist(card.querySelector('.artist'),role)
  const buttons=[...card.querySelectorAll('.instrument button')]
  card.querySelector('.character').onclick=()=>demo(role)
  buttons.forEach((button,i)=>{
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return
      perform(role,i)
    })
    button.addEventListener('click',event=>{
      if(event.detail===0)perform(role,i,'keyboard')
    })
  })
  musicians[role]={actor,buttons,card}
  voices.warm(role)
}
roles.forEach(createPerformer)
voices.warm('all')
const sensors=createStageInput({
  onNote:(role,index)=>perform(role,index,'instrument'),
  isQuiet:()=>!document.querySelector('dialog[open]')&&!voices.playing&&!ensemble&&performance.now()>quietAt,
  onStatus:text=>{
    $('#notice').textContent=text
    if(!$settings.open)line(text)
  },
  onChange:({mic,midi})=>{
    microphone=mic
    $('#microphone').setAttribute('aria-pressed',String(mic))
    $('#midi').setAttribute('aria-pressed',String(midi))
    $('#setup').classList.toggle('live',mic||midi)
    $('#setup').setAttribute('aria-label','הגדרות וחיבור כלים'+(mic?' • המיקרופון פעיל':'')+(midi?' • MIDI פעיל':''))
  }
})
$('#hint').onclick=()=>demo(chosen,'retry')
$('#replay').onclick=()=>demo(chosen)
$sync.onclick=playTogether
$('#sound').onclick=e=>{
  muted=!muted
  e.currentTarget.setAttribute('aria-pressed',String(!muted))
  e.currentTarget.querySelector('use').setAttribute('href',muted?'#muted':'#audio')
  if(muted)hush()
  else audio()
}
$('#setup').onclick=()=>{
  reset()
  $settings.showModal()
}
$('#microphone').onclick=()=>{audio();sensors.toggleMic()}
$('#midi').onclick=()=>{audio();sensors.toggleMidi()}
$('#settings [data-close]').onclick=()=>$settings.close()
$settings.onclose=()=>{if(microphone)line('אפשר לזמזם צליל אחד')}
const pref=matchMedia('(prefers-reduced-motion: reduce)')
let reduced=false
function motion(){
  forRole('all',m=>m.actor.reduce(reduced))
  $('#motion').setAttribute('aria-pressed',String(reduced||pref.matches))
  $('#motion').disabled=pref.matches
}
motion()
pref.addEventListener?.('change',motion)
$('#motion').onclick=()=>{reduced=!reduced;motion()}
window.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return
  if(e.key==='Escape')reset()
  const role=roles[Number(e.key)-1]
  if(role)perform(role,target(role),'keyboard')
})
mountFilms({
  onOpen(){reset();sensors.stop();$settings.close()},
  onClose(){line()},
  onTry(key){
    reset()
    chosen='R'
    line(key==='chime'?'הקישו פעמיים על התופים':'הקישו פעם אחת על התוף')
    musicians.R.actor.act('wait',620)
    say('R','hint')
    musicians.R.buttons[0].classList.add('target')
    musicians.R.buttons[0].focus({preventScroll:true})
  }
})
function leave(){
  reset()
  sensors.stop()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
window.addEventListener('pagehide',e=>{
  leave()
  if(!e.persisted){
    voices.destroy()
    ctx?.close().catch(()=>{})
    forRole('all',m=>m.actor.destroy())
  }
})

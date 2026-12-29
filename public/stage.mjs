import {createStageCheck} from './stage-check.mjs'
import {createTurn,respond,createChorus} from './stage-turns.mjs'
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
let lastDemo=null,chorus=null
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
// The phase stays visible while the speech caption follows individual words.
const phaseLabel=$('#phase')
function phase(key){
  if(key)document.body.dataset.round=key
  else delete document.body.dataset.round
  $('#title').hidden=!!key
  phaseLabel.hidden=!key
  if(!key)return
  const [title,icon]={
    listen:['מקשיבים','ear'],turn:['תורכם!','touch-cue'],hum:['מזמזמים','mic'],
    joined:['הצלחנו!',''],music:['כולם יחד','audio'],finish:['כל הכבוד!','']
  }[key]
  phaseLabel.querySelector('span').textContent=title
  phaseLabel.querySelector('svg').style.display=icon?'':'none'
  if(icon)phaseLabel.querySelector('use').setAttribute('href','#'+icon)
  for(const id of ['hint','replay'])$('#'+id).disabled=!['listen','turn','hum'].includes(key)
}
function markTarget(m,index){
  const button=m.buttons[index]
  button.classList.add('target')
  button.setAttribute('aria-current','step')
  button.setAttribute('aria-describedby','line')
}
function clearCue(){
  guide=null
  for(const {card,buttons} of Object.values(musicians)){
    delete card.dataset.guide
    delete card.dataset.part
    delete card.dataset.waiting
    delete card.dataset.remaining
    for(const b of buttons){
      b.classList.remove('target')
      b.removeAttribute('aria-current')
      b.removeAttribute('aria-describedby')
      b.querySelector('.finger')?.remove()
    }
  }
}
function cancelTimers(){
  epoch++
  clock.forEach(clearTimeout);clock.clear()
  voices.stop()
}
function clearGuide(){
  cancelTimers()
  if(guide)musicians[guide.role].actor.reset()
  clearCue()
}
function panel(active){
  $sync.setAttribute('aria-pressed',String(active))
  $sync.querySelector('span').textContent=active?'עוצרים':'מנגנים יחד'
  $sync.querySelector('img').src='/assets/icons/pilot/'+(active?'stop':'play')+'_standard_idle.png'
}
function reset(){
  clearGuide();hush()
  ensemble=false;chorus=null
  panel(false)
  phase(null)
  $('#hint').disabled=$('#replay').disabled=false
  forRole('all',m=>{
    m.actor.reset()
    delete m.card.dataset.hit
    delete m.card.dataset.joined
  })
  activeTimers.forEach(clearTimeout);activeTimers.clear()
  for(const b of document.querySelectorAll('.instrument .active'))b.classList.remove('active')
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
  return role==='R'?{color:pads[index],symbol:symbols[index]}:{index,alt:role==='M'?index<2:direction}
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
function invite(){
  if(!guide)return
  const {role,index,remaining,film}=guide
  const m=musicians[role]
  if(chorus){
    const hum=role==='V'&&microphone
    phase(hum?'hum':'turn')
    markTarget(m,index)
    const b=m.buttons[index]
    b.querySelector('.finger')?.remove()
    if(!hum)b.insertAdjacentHTML('beforeend','<svg class="finger" viewBox="0 0 68 80" aria-hidden="true"><use href="#touch-cue"/></svg>')
  }
  m.card.dataset.waiting='true'
  m.card.dataset.remaining=String(remaining)
  m.actor.act('wait',role==='R'?620:850,cue(role,index))
  const prompt={
    R:remaining===2?'הקישו פעמיים על התוף':film==='chime'?'עוד הקשה אחת':'תורכם להקיש על התוף',
    M:'תורכם לנגן בקליד עם העיגול',
    G:'תורכם לפרוט על המיתרים',
    V:microphone?'תורכם לזמזם צליל אחד':'נוגעים בגל כדי לשמוע זמזום'
  }
  line(chorus?{
    R:'נוגעים פעם אחת בתוף הירוק',G:'נוגעים פעם אחת במיתרים',
    V:microphone?'מזמזמים צליל אחד':'נוגעים בגל הוורוד',
    M:'נוגעים בקליד מספר 2'
  }[role]:prompt[role])
}
function demo(role,kind='hint',film=null,opening=false){
  if(chorus&&!ensemble){
    clearGuide()
    hush()
  }else reset()
  chosen=role
  const index=target(role),m=musicians[role],token=epoch
  guide=createTurn(role,index,film,kind)
  lastDemo={role,kind,film}
  m.card.dataset.guide='true'
  if(chorus){
    phase('listen')
    m.card.dataset.part='solo'
  }else markTarget(m,index)
  m.actor.act('hint',740,cue(role,index))
  const touchVoice=chorus&&role==='V'&&!microphone
  line(chorus?{R:'קצב מדגימה הקשה אחת',G:'נגינה מדגימה פריטה',V:'קול מדגימה זמזום',M:'צלילים מדגימה על הקלידים'}[role]:'מקשיבים לדוגמה')
  // No opening medley. The first sound to copy belongs to the green drum.
  const instruction=opening?say('all','sync'):touchVoice&&kind==='hint'?Promise.resolve(180):say(role,kind)
  instruction.then(ms=>{
    if(token!==epoch)return
    const count=guide.remaining
    for(let n=0;n<count;n++){
      const start=ms+120+n*980
      schedule(()=>m.actor.act('play',680,cue(role,index)),start)
      schedule(()=>{
        ping(role,index)
        note(role,role==='R'?index:role==='M'?keys[index]:role==='G'?55:67,true)
        say(role,'signature')
      },start+360)
    }
    schedule(()=>{
      invite()
      if(opening&&!muted)say('R','hint')
    },ms+1400+(count-1)*980)
  })
}
function repeat(retry){
  if(ensemble || (chorus&&!guide))return
  const {role,kind,film}=guide||lastDemo||{role:chosen,kind:'hint',film:null}
  demo(role,retry?'retry':kind,film)
}
function noMoreTurns(){
  const score=chorus.score()
  chorus=null
  phase('music')
  line('הלהקה מנגנת בשבילכם')
  conduct(score)
}
function finishTurn(role,outcome,pitch){
  const m=musicians[role]
  clearCue()
  const token=epoch
  const complete=outcome==='match'
  if(chorus&&chorus.add(role,pitch)){
    m.card.dataset.joined='true'
    phase('joined')
  }
  line(complete?'ניגנתם עם '+parts[role][0]+'!':outcome==='listen'?'קצב הקשיבה להקשה':outcome==='chime'?'שתי הקשות יחד!':'שמענו את הזמזום של קול')
  const after=()=>{
    if(chorus) {
      const next=chorus.next()
      if(next)demo(next)
      else noMoreTurns()
    } else {panel(false);line()}
  }
  schedule(async()=>{
    let delay=0
    if(complete)delay=await say(role,'success')
    if(epoch===token)schedule(after,Math.max(outcome==='chime'?1200:820,delay+300))
  },complete?{R:330,G:760,M:1050,V:920}[role]:outcome==='touch-hum'?710:330)
}
function perform(role,value,source='touch'){
  if(document.hidden||document.querySelector('dialog[open]'))return
  const real=source==='instrument'
  const index=role==='M'&&real?keys.findIndex(note=>note%12===value%12):role==='R'||role==='M'?value:0
  const m=musicians[role],now=performance.now()
  const response=respond(guide,role,index,source,microphone)
  const task=response!=='other'
  // In a quartet the others can play along without interrupting the soloist.
  // A teacher's sound check never arrives here.
  const accompany=ensemble||(!task&&(!!chorus||!!guide?.film))
  if(!accompany){
    if(task)cancelTimers()
    else{clearGuide();lastDemo=null}
    chosen=role
  }
  if(role==='G')direction=!direction
  m.card.dataset.input=source
  const options=cue(role,index)
  if(role==='R'&&!task&&!accompany){
    drumCount=now-lastHit<3500?drumCount+1:1
    lastHit=now
  }
  const double=role==='R'&&!task&&!accompany&&drumCount===2
  if(role==='R'&&(double||task))drumCount=0
  const pitch=role==='R'?index:real?value:role==='M'?keys[index]:role==='G'?48:67
  if(role!=='V')note(role,pitch,real)
  else if(!real){
    if(accompany)note('V',67)
    else say('V','signature')
  }
  const celebrate=double||response==='match'||response==='chime'
  const action=celebrate?'success':role==='R'||(role==='V'&&real)?'heard':'strike'
  // A hum played by touch gets the same expressive mic gesture. It is an
  // example from the character, never a claim that the child sang.
  if(response==='touch-hum')options.phrase=true
  const duration=role==='R'?(celebrate?1150:630):(celebrate||options.phrase?1420:720)
  m.actor.act(action,duration,options)
  // Only the guided flourish echoes the two upper keys. Unprompted notes
  // and other players' accompaniments remain one-to-one with their input.
  if(role==='M'&&response==='match'){
    for(const [key,delay] of [[2,470],[3,780]])schedule(()=>{
      ping(role,key)
      note(role,keys[key])
    },delay)
  }
  ping(role,index)
  if(accompany){
    // A different instrument is welcome. Keep the current soloist's invitation.
    if(chorus&&guide&&musicians[guide.role].card.dataset.waiting){
      const b=musicians[guide.role].buttons[guide.index]
      const hand=b.querySelector('.finger')
      if(hand)b.append(hand)
    }
    return
  }
  if(task){
    delete m.card.dataset.waiting
    if(chorus)m.buttons[guide.index].querySelector('.finger')?.remove()
    if(response==='near'||response==='example'||response==='again'){
      line(response==='again'?'עוד הקשה אחת':role==='V'?'אפשר לזמזם עכשיו':'נסו לנגן בעיגול')
      schedule(invite,role==='R'?680:755)
    }else finishTurn(role,response,pitch)
  }else{
    line(double?'שתי הקשות יחד!':role==='V'&&real?'קול הקשיבה לצליל':role==='R'?'קצב מקשיבה':role==='G'?'פריטה בגיטרה':role==='M'?'נגינה בקלידים':'זמזום עם קול')
    schedule(()=>line(startLine),2400)
  }
}
// Only the closing song has a musical clock. The children set the pace.
function conduct(beats){
  ensemble=true
  const tempo=740
  beats.forEach((beat,n)=>{
    const when=480+tempo*n
    for(const [role,num] of Object.entries(beat)){
      const index=role==='M'?keys.findIndex(x=>x%12===num%12):role==='R'?num:0
      schedule(()=>musicians[role].actor.act('play',610,cue(role,index)),when-322)
      schedule(()=>{
        ping(role,index)
        if(role==='V')say('V','signature')
        else note(role,num,role==='G'&&num!==48)
      },when)
    }
  })
  schedule(()=>{
    phase('finish')
    line('ניגנו יחד!')
    forRole('all',m=>m.actor.act('wave',1100))
    schedule(reset,2200)
  },tempo*beats.length+660)
}
function playTogether(){
  if($sync.getAttribute('aria-pressed')==='true'){reset();return}
  reset()
  panel(true)
  lastDemo=null
  chorus=createChorus()
  demo(chorus.next(),'hint',null,true)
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
  card.querySelector('.character').onclick=()=>{
    if(chorus||ensemble)repeat(false)
    else demo(role)
  }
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
const check=createStageCheck()
const sensors=createStageInput({
  onNote:(role,index)=>{
    if($settings.open)check.note(role,index)
    else perform(role,index,'instrument')
  },
  isQuiet:()=>!$('#gallery').open&&!voices.playing&&!ensemble&&performance.now()>quietAt,
  onStatus:text=>{
    $('#notice').textContent=text
    if(!$settings.open)line(text)
  },
  onChange:({mic,midi})=>{
    check.state({mic,midi})
    const changeVoice=mic!==microphone&&guide?.role==='V'&&musicians.V.card.dataset.waiting
    microphone=mic
    if(changeVoice)invite()
    $('#microphone').setAttribute('aria-pressed',String(mic))
    $('#midi').setAttribute('aria-pressed',String(midi))
    $('#setup').classList.toggle('live',mic||midi)
    $('#setup').setAttribute('aria-label','הגדרות וחיבור כלים'+(mic?' • המיקרופון פעיל':'')+(midi?' • MIDI פעיל':''))
  }
})
$('#hint').onclick=()=>repeat(true)
$('#replay').onclick=()=>repeat(false)
$sync.onclick=()=>location.assign('/band-together')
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
$settings.onclose=()=>{check.reset();if(microphone)line('אפשר לזמזם צליל אחד')}
const pref=matchMedia('(prefers-reduced-motion: reduce)')
let reduced=false
function motion(){
  document.body.dataset.still=String(reduced||pref.matches)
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
  onOpen(){reset();sensors.stopMic();$settings.close()},
  onClose(){line()},
  onTry(key){
    const role={listen:'R',chime:'R',guitar:'G',voice:'V',keys:'M'}[key]
    if(!role)return
    demo(role,'hint',key)
    musicians[role].buttons[target(role)].focus({preventScroll:true})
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

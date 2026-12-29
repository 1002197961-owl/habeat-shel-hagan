// An artist only consumes state. No note, achievement or audio is emitted by a pose.
export function mountArtist(host,role) {
  const still = document.createElement('img')
  still.alt=''
  still.src='/assets/characters/rig/'+role+'.webp'
  Object.assign(still.style,{position:'absolute',inset:'0',height:'100%',width:'100%',objectFit:'contain',pointerEvents:'none'})
  if(getComputedStyle(host).position==='static')host.style.position='relative'
  host.append(still)
  host.dataset.liveCharacter=role
  host.dataset.rigLoading='true'
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let stage,disposed=false,frame=0,action='idle',start=0,duration=0,opts={},speech=null,invited=false
  let reduced=false
  const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v)
  function paint(now){
    if(disposed)return
    const t=Math.max(0,now-start),f=duration?Math.min(1,t/duration):1
    const stillMode=motion.matches||reduced
    const tap=1-smooth((f-.14)/.86)
    const hit=['heard','strike','success','correct'].includes(action)
    const bounce=Math.sin(f*Math.PI)**2
    const vocal=role==='V'&&(action==='strike'||action==='play')
    const data={action,t,f,tap,invited,bounce,success:action==='success',
      blink:action==='wave'&&f>.52&&f<.60, impact:hit||(action==='play'&&f>.49),
      talk:vocal?.73*bounce:0,rounded:.75,...opts,...speech,reduced:stillMode}
    if(stage&&!stage.render(data))stage=null
    still.hidden=!!stage&&!!host.querySelector('canvas')
    if(f===1&&duration){
      action=invited?'listening':'idle';duration=0
      host.dataset.pose=action
    }
  }
  function tick(now){
    frame=0
    paint(now)
    if(duration&&!disposed)request()
  }
  function request(){if(!frame&&!disposed)frame=requestAnimationFrame(tick)}
  function act(kind,ms=650,options={}){
    if(disposed)return
    opts=options
    action=host.dataset.pose=kind
    invited=kind==='wait'||kind==='listening'
    start=performance.now()
    duration=ms
    request()
  }
  const ready=import('/katzav-stage.mjs').then(async({createStage})=>{
    if(disposed)return false
    const view=await createStage(host,role)
    if(disposed){view?.dispose();return false}
    stage=view
    const canvas=host.querySelector('canvas')
    if(canvas)canvas.addEventListener('webglcontextlost',()=>{
      if(!disposed){stage=null;still.hidden=false}
    },{once:true})
    paint(performance.now())
    return !!view
  }).catch(()=>false).finally(()=>{delete host.dataset.rigLoading})
  host.dataset.pose='idle'
  function reset(){
    if(disposed)return
    speech=null;invited=false;opts={}
    host.dataset.speaking='false'
    act('idle',0)
  }
  return {ready,act,reset,
    speak(value){
      speech=value?.speaking?value:null
      host.dataset.speaking=String(!!speech)
      request()
    },
    reduce(value){reduced=value;request()},
    destroy(){
      disposed=true
      cancelAnimationFrame(frame)
      stage?.dispose()
      still.remove()
      delete host.dataset.liveCharacter
    }
  }
}

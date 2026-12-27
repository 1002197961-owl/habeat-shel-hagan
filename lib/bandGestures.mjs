import {Euler,Quaternion,MathUtils} from 'three'

const points=['touchAlt','finger1','finger2','finger3']
export function bandContact(role,state,samples) {
  if(role==='M' && Number.isInteger(state.index) && points[state.index])return points[state.index]
  return state.alt && samples.touchAlt?'touchAlt':'touch'
}

// Character acting, driven exclusively by the existing lesson clock. Build
// accents once in bone space, leaving the authored contact samples intact.
export function bindBandGestures(model,role) {
  const {joints,samples}=model.userData
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
  const arch=(x,a,b,c,d)=>ease((x-a)/(b-a))*ease((d-x)/(d-c))
  const rad=MathUtils.degToRad
  const read=name=>typeof name==='string'?samples[name]:name
  const left=/^(upper_arm|forearm|hand|index|middle|ring).*_L$/
  const right=/^(upper_arm|forearm|hand|index|middle|ring).*_R$/
  const pose=(source,changes={})=>{
    const out=read(source).map(v=>v.slice())
    const bone=name=>out[joints.indexOf(name)]
    for(const [limb,from,amount=1] of changes.parts||[]){
      joints.forEach((name,i)=>{
        if(!limb.test(name))return
        const a=out[i],b=read(from)[i]
        for(let j=0;j<3;j++)a[j]+=(b[j]-a[j])*amount
        new Quaternion().fromArray(a,3).slerp(new Quaternion().fromArray(b,3),amount).normalize().toArray(a,3)
      })
    }
    function tip(name,pitch=0,turn=0,tilt=0){
      const slot=bone(name)
      if(!slot)return
      const q=new Quaternion().setFromEuler(new Euler(rad(pitch),rad(turn),rad(tilt)))
      new Quaternion().fromArray(slot,3).multiply(q).normalize().toArray(slot,3)
    }
    tip('head',changes.pitch,changes.turn,changes.tilt)
    tip('crest_02',changes.crest||0)
    for(const s of ['L','R']){
      const brow=bone('brow_'+s)
      if(brow)brow[1]+=(changes.brows||0)+(s==='L'?1:-1)*(changes.arch||0)
    }
    return out
  }
  // Rotate around the character's frontal axis without assuming identical
  // local bone axes across the left and right sides of a rig.
  function liftArm(source,side,shoulder,elbow,wrist) {
    const out=pose(source)
    const parent=new Quaternion(),turn=new Quaternion(),local=new Quaternion()
    for(const [name,amount] of [['upper_arm',shoulder],['forearm',elbow],['hand_fk',wrist]]){
      const key=name+'_'+side,slot=out[joints.indexOf(key)]
      if(name==='upper_arm')model.getObjectByName(key).parent.getWorldQuaternion(parent)
      turn.setFromEuler(new Euler(0,0,rad(amount)))
      local.fromArray(slot,3).premultiply(parent.clone().invert().multiply(turn).multiply(parent)).normalize()
      local.toArray(slot,3)
      parent.multiply(local)
    }
    return out
  }
  let listen,wait,reply,success
  if(role==='G'){
    // Release the strings, let the wrist travel, then look back at the child.
    const palm=pose('offer',{pitch:-5,turn:-9,tilt:6,arch:.009})
    const ring=pose('up',{parts:[[right,'offer',.46]],pitch:-8,turn:6,tilt:-6,brows:.016,crest:-3})
    const sweep=pose('beam',{pitch:-5,turn:-8,tilt:9,crest:3})
    listen=pose('listen',{parts:[[right,'offer',.30]],pitch:-4,turn:-7,tilt:-5,brows:.009})
    wait=[[.22,'up'],[.53,palm],[.66,palm],[1,listen]]
    reply=hit=>[[.06,hit],[.155,hit],[.46,ring],[.71,'small'],[1,'neutral']]
    success=hit=>[[.07,hit],[.145,hit],[.32,ring],[.51,sweep],[.63,sweep],[.79,palm],[.9,'settle'],[1,'neutral']]
  }else if(role==='V'){
    const cup=liftArm('wave','L',11,29,-14)
    listen=pose('listen',{parts:[[left,cup]],pitch:-3,turn:5,tilt:-6,brows:.008,arch:.008})
    const open=pose('offer',{pitch:-1,turn:7,tilt:-6})
    const inhale=pose('up',{parts:[[left,cup]],pitch:-4,turn:7,tilt:-7,brows:.011})
    const sing=pose('touch',{parts:[[left,'offer']],pitch:-6,tilt:6,arch:.007})
    const high=pose('touch',{parts:[[left,'wave',.85]],pitch:-9,turn:6,tilt:8,brows:.019,crest:-3})
    const breathe=pose('up',{parts:[[left,'offer',.6]],pitch:-4,tilt:2})
    wait=[[.36,open],[.48,open],[.82,listen],[1,listen]]
    reply=()=>[[.135,inhale],[.32,'touch'],[.52,sing],[.66,sing],[.8,breathe],[1,'neutral']]
    success=()=>[[.095,inhale],[.19,'touch'],[.34,sing],[.54,high],[.63,high],[.78,breathe],[.9,'settle'],[1,'neutral']]
  }else if(role==='M'){
    const guide=pose('offer',{parts:[[left,'up']],turn:-9,tilt:5,brows:.009})
    const fan=pose('beam',{parts:[[right,'offer',.64]],pitch:-5,turn:8,tilt:-8})
    const both=pose('up',{parts:[[right,'upAlt']],pitch:-4,turn:4,arch:.007})
    listen=pose('listen',{parts:[[left,'up',.69],[right,'upAlt',.48]],tilt:4,brows:.012})
    wait=[[.28,guide],[.54,both],[.71,'upAlt'],[1,listen]]
    reply=hit=>[[.057,hit],[.18,hit],[.43,hit==='touchAlt'?'upAlt':'up'],[.72,listen],[1,'neutral']]
    // Contact holds span 120, 470 and 780 ms of the 1420 ms response.
    success=hit=>[[.07,hit],[.126,hit],[.216,both],[.304,'finger2'],[.364,'finger2'],
      [.445,'up'],[.522,'finger3'],[.574,'finger3'],[.73,fan],[.825,both],[.923,'settle'],[1,'neutral']]
  }
  return function act(state,mix,entry) {
    const {action,f=1,reduced=false}=state
    const win=action==='success'||(role==='V'&&action==='strike'&&state.phrase===true)
    const playing=win||action==='strike'||action==='heard'||action==='correct'
    if(!playing && action!=='wait' && action!=='listening')return null
    // The celebration is a fixed ascending motif starting on the first
    // finger. During individual turns and examples follow the child's key.
    const hit=role==='M'&&win?'finger1':bandContact(role,state,samples)
    if(reduced){
      const still=playing?(f<.6?hit:'neutral'):'listen'
      mix(still,still,1)
      return {}
    }
    if(action==='listening'){
      mix(listen,listen,0)
      return {}
    }
    const keys=win?success(hit):playing?reply(hit):wait
    let from=entry,start=0
    for(const [end,to] of keys){
      if(f<=end){mix(from,to,ease((f-start)/(end-start)));break}
      start=end;from=to
    }
    const vocal=role==='V'&&playing
    const sing=vocal?arch(f,.14,.31,.61,.82):0
    const smile=win?.85*arch(f,.085,.33,.74,1):playing?.54*arch(f,.115,.38,.58,.95):.29*arch(f,0,.27,.5,.87)
    return {smile,hum:sing*(win?.62:.45),blink:win && f>.815 && f<.866}
  }
}

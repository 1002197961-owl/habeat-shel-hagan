// Reference 1: one pulse per accepted hit, even when the listener plays quickly.
// Reference 2: the final pulse sustains while Katzav brings her hands to her waist.
// The controller consumes existing lesson decisions and never sends an input,
// awards a point, starts an audio clip, schedules a delay or runs an idle loop.
const clamp = n => Math.max(0, Math.min(1, n))
const smooth = n => { const u = clamp(n); return u*u*(3-2*u) }
const entry = Symbol('lastKatzavPose')

export function bindKatzavReactions(model) {
  const {joints,samples}=model.userData
  if (!samples?.ear || !samples?.hips) return null
  const bones=joints.map(n=>model.getObjectByName(n))
  const shell=model.getObjectByName('CoreShell').material
  const mark=model.getObjectByName('CoreDot').material
  const navy=shell.color.clone(), idleMark=mark.color.clone()
  const cyan=navy.clone().set(0x37d9f2), teal=navy.clone().set(0x123c66)
  const echo=navy.clone().set(0x21c4fa), ivory=navy.clone().set(0xfff9dd)
  const captured=samples[entry]=bones.map(()=>new Float32Array(7))
  let previous='', lastT=-1
  return function react(state,mix) {
    const {action,t=0,f=1,invited=false,reduced=false}=state
    const base=invited?'listen':'neutral'
    const proud=action==='success'
    const listening=action==='correct'||action==='heard'
    const active=proud||listening
    // If another hit interrupts a gesture, start at the visible pose.
    if (active && (action!==previous || t===0 || t<lastT)) {
      for(let i=0;i<bones.length;i++){
        bones[i].position.toArray(captured[i])
        bones[i].quaternion.toArray(captured[i],3)
      }
    }
    previous=action
    lastT=t
    // An immediate, soft response; a second pulse requires a second event.
    let light=0
    if(active){
      if(reduced) light=f<.66?.50:0
      else if(proud) light=(.78+.22*smooth(f/.22))*(1-smooth((f-.64)/.28))
      else light=(.72+.28*smooth(f/.15))*(1-smooth((f-.22)/.52))
    }
    shell.color.copy(navy).lerp(cyan,light)
    shell.emissive.copy(echo)
    shell.emissiveIntensity=.32*light
    mark.color.copy(idleMark).lerp(teal,light)
    mark.emissive.copy(ivory)
    mark.emissiveIntensity=active?0:invited?.18:state.impact?.84*(1-smooth(t/240)):0
    if(!active)return null
    if(reduced){
      mix(base,base,0)
      return {smile:0,blink:false,light:0}
    }
    if(!proud){
      if(f<.105)mix(entry,'earset',smooth(f/.105))
      else if(f<.31)mix('earset','ear',smooth((f-.105)/.205))
      else if(f<.60)mix('ear','earsoft',smooth((f-.31)/.29))
      else mix('earsoft',base,smooth((f-.60)/.4))
      return {smile:.23*smooth(f/.3)*smooth((1-f)/.39),blink:false,light}
    }
    if(f<.11)mix(entry,'earsoft',smooth(f/.11))
    else if(f<.22)mix('earsoft','hips_ready',smooth((f-.11)/.11))
    else if(f<.36)mix('hips_ready','hips',smooth((f-.22)/.14))
    else if(f<.46)mix('hips','hips_nod',smooth((f-.36)/.10))
    else if(f<.58)mix('hips_nod','hips_glow',smooth((f-.46)/.12))
    else if(f<.76)mix('hips_glow','hips_settle',smooth((f-.58)/.18))
    else if(f<.88)mix('hips_settle','hips_out',smooth((f-.76)/.12))
    else mix('hips_out',base,smooth((f-.88)/.12))
    return {smile:.55*smooth(f/.37)*smooth((1-f)/.38),blink:f>.4&&f<.464,light}
  }
}

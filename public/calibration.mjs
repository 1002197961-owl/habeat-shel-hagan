// A portable kit contains only finished numeric maps. A MIDI port is always
// chosen on the computer where it will be used. No audio or device IDs travel.
import {validMap, serialize, STORAGE_KEY as GUITAR, cents} from './guitar-listen.mjs'

const MAT='habeat.mat-calibration.v1'
const PROFILE='habeat.instrument-profile.v1'
const LEGACY='habeat-preview-mapping-v1'
const PENDING='habeat.unbound-drums.v1'
const pads=['green','orange','yellow','pink','purple','blue','blue-left-inner','blue-right-inner','blue-right-outer']
const sizes=[3,5,14]
const keys=n=>Array.from({length:n},(_,i)=>i+(n===3?6:n===5?5:1))

function read(key){
  try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}
}
// Compare after writing. Restore the previous valid maps if an import fails.
function write(changes){
  const before=[]
  try{
    for(const [key,value] of changes){
      const old=localStorage.getItem(key)
      const next=value===null?null:JSON.stringify(value)
      if(next===old)continue
      if(next===null)localStorage.removeItem(key)
      else localStorage.setItem(key,next)
      before.push([key,old])
      if(localStorage.getItem(key)!==next)throw Error('write failed')
    }
    return true
  }catch{
    for(const [key,old] of before.reverse()){
      try{if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old)}catch{}
    }
    return false
  }
}

function mat(count,notes){
  if(!sizes.includes(count)||!notes||Array.isArray(notes))return null
  const clean={}
  for(const k of keys(count)){
    const f=notes[k]
    if(!Number.isFinite(f)||f<85||f>1500||Object.values(clean).some(prev=>Math.abs(cents(f,prev))<67))return null
    clean[k]=f
  }
  return {count,notes:clean}
}
function matChanges(item){
  const old=read(MAT)
  const maps={}
  for(const count of sizes){
    const prior=old?.version===1&&mat(count,old.maps?.[count])
    if(prior)maps[count]=prior.notes
  }
  maps[item.count]=item.notes
  return [MAT,{version:1,last:item.count,maps}]
}
export function saveMat(count,notes){
  const item=mat(count,notes)
  return !!item&&write([matChanges(item)])
}
export function loadMat(count){
  const saved=read(MAT)
  if(saved?.version!==1)return null
  const n=count??saved.last
  for(const size of sizes){
    if(size<n)continue
    const good=mat(size,saved.maps?.[size])
    if(good)return mat(n,good.notes)
  }
  return null
}

// Wire channels are 0–15. The turn-taking profile uses channels 1–16.
function cleanDrums(notes){
  if(!notes||Object.keys(notes).length!==pads.length)return null
  const clean={},used=new Set()
  for(const [key,id] of Object.entries(notes)){
    if(!/^(?:[0-9]|1[0-5]):(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(key)||!pads.includes(id)||used.has(id))return null
    used.add(id);clean[key]=id
  }
  return clean
}
function fromProfile(profile){
  if(profile?.version!==1||!Array.isArray(profile.pads)||profile.pads.length!==9)return null
  const notes={}
  for(const pad of profile.pads){
    if(!Number.isInteger(pad?.channel)||!Number.isInteger(pad.note))return null
    notes[(pad.channel-1)+':'+pad.note]=pad.id
  }
  return cleanDrums(notes)
}
function drumPreset(){
  return cleanDrums(read(PENDING))||fromProfile(read(PROFILE))||cleanDrums(read(LEGACY)?.notes)
}
export function hasDrumPreset(){return !!drumPreset()}
export function hasIncomingDrums(){return !!cleanDrums(read(PENDING))}
function portInfo(input){
  if(!input?.id||input.state!=='connected'||typeof input.id!=='string')return null
  return {id:input.id,name:input.name||'כניסת MIDI ללא שם',manufacturer:input.manufacturer||''}
}
export function loadDrums(inputs){
  const profile=read(PROFILE),legacy=read(LEGACY)
  if(profile?.port?.id){
    const list=inputs.map(portInfo).filter(x=>x&&x.id===profile.port.id&&x.name===profile.port.name&&x.manufacturer===profile.port.manufacturer)
    const notes=fromProfile(profile)
    if(list.length===1&&notes)return {inputId:list[0].id,notes}
    if(legacy?.inputId===profile.port.id&&list.length!==1)return null
  }
  const notes=cleanDrums(legacy?.notes)
  if(notes&&inputs.filter(p=>portInfo(p)?.id===legacy.inputId).length===1)return {inputId:legacy.inputId,notes}
  return null
}
export function saveDrums(input,raw){
  const port=portInfo(input),notes=cleanDrums(raw)
  if(!port||!notes)return false
  const learned=Object.entries(notes).map(([key,id])=>{
    const [channel,note]=key.split(':').map(Number)
    return {id,channel:channel+1,note}
  }).sort((a,b)=>pads.indexOf(a.id)-pads.indexOf(b.id))
  return write([[PROFILE,{version:1,port,pads:learned}],[LEGACY,{inputId:port.id,notes}],[PENDING,null]])
}
export function applyDrumPreset(input){
  const notes=drumPreset()
  if(!notes||!saveDrums(input,notes))return null
  return {inputId:input.id,notes}
}
export function clearIncomingDrums(){return write([[PENDING,null]])}

export function savedKit(){
  return {g:validMap(read(GUITAR)),m:loadMat(),d:drumPreset()}
}
function names(kit){
  return [kit.g&&'גיטרה',kit.m&&('שטיח ('+kit.m.count+' מקשים)'),kit.d&&'תופים'].filter(Boolean).join(' • ')
}
// The fragment is a snapshot for the same site. Do not include the sender's
// localStorage objects, microphone settings, USB names or timestamps.
export function encodeKit(kit){
  if(!names(kit))return ''
  const g=kit.g&&Object.values(kit.g)
  const m=kit.m&&keys(kit.m.count).map(k=>kit.m.notes[k])
  const d=kit.d&&pads.map(id=>{
    const [ch,note]=Object.keys(kit.d).find(k=>kit.d[k]===id).split(':').map(Number)
    return ch*128+note
  })
  return '#tune='+btoa(JSON.stringify([1,g,m,d])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
export function decodeKit(fragment){
  if(!/^#tune=[a-zA-Z0-9_-]{9,1300}$/.test(fragment))return null
  try{
    const data=JSON.parse(atob(fragment.slice(6).replaceAll('-','+').replaceAll('_','/')))
    if(!Array.isArray(data)||data.length!==4||data[0]!==1)return null
    const [,g,m,d]=data
    const kit={g:null,m:null,d:null}
    if(g!==null){
      if(!Array.isArray(g)||g.length!==8)return null
      kit.g=validMap({version:1,notes:Object.fromEntries(g.map((f,i)=>[i+1,f]))})
      if(!kit.g)return null
    }
    if(m!==null){
      if(!Array.isArray(m)||!sizes.includes(m.length))return null
      kit.m=mat(m.length,Object.fromEntries(keys(m.length).map((k,i)=>[k,m[i]])))
      if(!kit.m)return null
    }
    if(d!==null){
      if(!Array.isArray(d)||d.length!==9||!d.every(n=>Number.isInteger(n)&&n>=0&&n<2048))return null
      kit.d=cleanDrums(Object.fromEntries(d.map((n,i)=>[Math.floor(n/128)+':'+(n%128),pads[i]])))
      if(!kit.d)return null
    }
    return names(kit)?kit:null
  }catch{return null}
}
export function installKit(fragment){
  const kit=decodeKit(fragment)
  if(!kit)return false
  const changes=[]
  if(kit.g)changes.push([GUITAR,serialize(kit.g)])
  if(kit.m)changes.push(matChanges(kit.m))
  if(kit.d)changes.push([PENDING,kit.d])
  return write(changes)
}
export function mountShare(root){
  const refresh=()=>{
    const kit=savedKit()
    root.replaceChildren()
    if(!names(kit))return
    const button=document.createElement('button')
    button.type='button';button.textContent='העתקת קישור לגנים עם הכיול'
    button.style.cssText='background:#ddf6ed;color:#15483c;font-weight:800;border-radius:16px;padding:10px 14px;min-height:44px;max-width:100%;white-space:normal'
    const info=document.createElement('p')
    info.setAttribute('role','status')
    info.style.cssText='font-size:15px;color:#36375a;margin:6px 0;line-height:1.35'
    info.textContent='בקישור ייכללו הכיולים השמורים של '+names(kit)+'.'
    const fallback=document.createElement('input')
    fallback.type='text';fallback.readOnly=true;fallback.dir='ltr';fallback.hidden=true;fallback.style.width='100%'
    fallback.setAttribute('aria-label','קישור לגנים להעתקה')
    button.onclick=async()=>{
      const latest=savedKit(),hash=encodeKit(latest)
      if(!hash){refresh();return}
      const url=new URL('/'+hash,location.origin).href
      fallback.hidden=true
      try{
        await navigator.clipboard.writeText(url)
        info.textContent='✓ הקישור הועתק. אפשר לשלוח לגנים עם אותם כלים. אחרי כיול חדש יש להעתיק שוב.'
      }catch{
        fallback.value=url;fallback.hidden=false;fallback.focus();fallback.select()
        info.textContent='העתיקו את הקישור המסומן ושלחו לגנים עם אותם כלים.'
      }
    }
    root.append(button,info,fallback)
  }
  refresh()
  return refresh
}
export {names as kitNames}

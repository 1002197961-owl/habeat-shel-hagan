import test from 'node:test'
import assert from 'node:assert/strict'
import {createStageInput,stagePads} from '../public/stage-input.mjs'

function setup(t) {
  const raf=new Map(),stored=new Map(),notes=[]
  let seq=0,tm=0
  const access=Object.assign(new EventTarget(),{inputs:new Map()})
  const browser={
    window:new EventTarget(),document:Object.assign(new EventTarget(),{hidden:false}),
    localStorage:{getItem:k=>stored.get(k)??null},
    navigator:{requestMIDIAccess:async opts=>{assert.equal(opts.sysex,false);return access}},
    requestAnimationFrame:f=>{raf.set(++seq,f);return seq},
    cancelAnimationFrame:n=>raf.delete(n)
  }
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  for (const [key,value] of Object.entries(browser)) Object.defineProperty(globalThis,key,{value,configurable:true})
  const environment={stored,access,raf,notes,quiet:true}
  environment.stage=createStageInput({
    onNote:(...a)=>notes.push(a), onChange:s=>{environment.state=s}, isQuiet:()=>environment.quiet
  })
  environment.frame=count=>{
    for (let i=0;i<count;i++) {
      tm+=35
      const queued=[...raf.values()]
      raf.clear()
      for (const f of queued) f(tm)
    }
  }
  t.after(()=>{
    environment.stage.stop()
    for(const key of Object.keys(browser)) {
      if(previous[key]) Object.defineProperty(globalThis,key,previous[key])
      else delete globalThis[key]
    }
  })
  return environment
}
const port=(id,name)=>Object.assign(new EventTarget(),{id,name,state:'connected',manufacturer:'Maker'})
function send(port,data,timeStamp=performance.now()+2) {
  const event=Object.assign(new Event('midimessage'),{data:Uint8Array.from(data)})
  Object.defineProperty(event,'timeStamp',{value:timeStamp})
  port.dispatchEvent(event)
}
const profileKey='habeat.instrument-profile.v1'
const profile={version:1,port:{id:'d',name:'SENOSEN',manufacturer:'Maker'},
  pads:stagePads.map((id,i)=>({id,note:46+i,channel:10}))}

test('stage routes calibrated SENOSEN pads, keys and guitar, ignoring stale, duplicate, unmapped and note-off deliveries',async t=>{
  const {access,stored,stage,notes}=setup(t)
  const keys=port('a','keyboard'),strings=port('b','guitar'),drum=port('d','SENOSEN')
  stored.set(profileKey,JSON.stringify(profile))
  for(const p of [keys,strings,drum]) access.inputs.set(p.id,p)
  assert.equal(await stage.toggleMidi(),true)
  send(keys,[144,60,100])
  send(keys,[144,61,0])
  send(keys,[128,60,100])
  send(keys,[144,61,100],1)
  send(strings,[144,42,100])
  send(keys,[193,25])
  send(keys,[145,47,100])
  send(drum,[153,37,120])
  send(drum,[144,46,127])
  const stamp=performance.now()+2
  for(let i=0;i<9;i++){
    send(drum,[153,46+i,120],stamp+i)
    send(drum,[153,46+i,120],stamp+i)
  }
  assert.deepEqual(notes,[['M',60],['G',42],['G',47],...stagePads.map((_,i)=>['R',i])])
  notes.length=0
  drum.state='disconnected'
  access.dispatchEvent(new Event('statechange'))
  send(drum,[153,46,127])
  drum.state='connected'
  access.dispatchEvent(new Event('statechange'))
  send(drum,[153,46,127])
  stage.stop()
  send(drum,[153,48,127])
  assert.deepEqual(notes,[['R',0]])
})

test('stage accepts complete legacy drum calibration but rejects changed identity and duplicated notes',async t=>{
  const {access,stored,stage,notes}=setup(t)
  const drum=port('d','SENOSEN')
  access.inputs.set(drum.id,drum)
  stored.set('habeat-preview-mapping-v1',JSON.stringify({
    inputId:'d',notes:Object.fromEntries(stagePads.map((pad,i)=>['9:'+(i+42),pad]))
  }))
  await stage.toggleMidi()
  send(drum,[153,46,127])
  assert.deepEqual(notes,[['R',4]])
  for(const invalid of [
    {...profile,port:{...profile.port,name:'different'}},
    {...profile,pads:[profile.pads[0],{...profile.pads[1],note:46}]}
  ]) {
    stage.stop()
    stored.set(profileKey,JSON.stringify(invalid))
    await stage.toggleMidi()
    send(drum,[153,46,127])
    assert.equal(notes.length,1)
  }
})

test('voice input starts only by request, gates speakers, rearms on release and closes on hide or pending cancellation',async t=>{
  const env=setup(t)
  const {stage,notes,frame,raf}=env
  let hz=440,sample=0,track=null,micStarts=0,micCloses=0
  window.AudioContext=class {
    sampleRate=48000
    state='running'
    async resume(){}
    async close(){micCloses++;this.state='closed'}
    createAnalyser(){return {getFloatTimeDomainData(data){
      for(let i=0;i<data.length;i++)data[i]=hz===0?0:.1*Math.sin(2*Math.PI*hz*(sample++)/48000)
    }}}
    createMediaStreamSource(){return {connect(){},disconnect(){}}}
  }
  function getStream(){
    micStarts++
    const current=track=Object.assign(new EventTarget(),{readyState:'live',stop(){this.readyState='ended'}})
    return {getTracks:()=>[current]}
  }
  navigator.mediaDevices={getUserMedia:async()=>getStream()}
  assert.equal(micStarts,0)
  assert.equal(await stage.toggleMic(),true)
  assert.equal(env.state.mic,true)
  env.quiet=false;frame(12);env.quiet=true;frame(5)
  assert.deepEqual(notes,[])
  frame(10)
  assert.deepEqual(notes,[['V',69]])
  env.quiet=false;frame(5);env.quiet=true;frame(20)
  assert.deepEqual(notes,[['V',69]])
  hz=0;frame(6);hz=261.626;frame(15)
  assert.deepEqual(notes,[['V',69],['V',60]])
  document.hidden=true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(env.state.mic,false)
  assert.equal(track.readyState,'ended')
  assert.equal(raf.size,0)
  document.hidden=false
  let finish
  navigator.mediaDevices.getUserMedia=async()=>new Promise(resolve=>{finish=resolve})
  const pending=stage.toggleMic()
  stage.stop()
  finish(getStream())
  assert.equal(await pending,false)
  assert.equal(track.readyState,'ended')
  assert.equal(micStarts,2)
  assert.equal(micCloses,2)
})

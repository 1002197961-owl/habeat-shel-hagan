import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createBandVoice,bandLines} from '../public/bandVoice.mjs'

test('17 original recordings remain intact and every word and articulation cue fits its source range',()=>{
  const hash=createHash('sha256')
  const files=[]
  for (const [role,lines] of Object.entries(bandLines)) {
    assert.deepEqual(Object.keys(lines),role==='all'?['sync']:['hint','retry','success','signature'])
    for(const clip of Object.values(lines)) {
      const bytes=readFileSync(new URL('../public'+clip.url,import.meta.url))
      files.push({bytes,file:clip.file})
      assert.equal(clip.words.length,clip.text?clip.text.split(' ').length:0)
      assert.ok(clip.start>=0 && clip.end>clip.start && clip.gain>0)
      for (const cues of [clip.words,clip.poses.map(([time])=>time)]) {
        assert.ok(cues.every((v,i)=>v>=clip.start && v<clip.end && (!i||v>cues[i-1])))
      }
    }
  }
  assert.equal(files.length,17)
  for(const {bytes} of files.sort((a,b)=>a.file.localeCompare(b.file)))hash.update(bytes)
  assert.equal(hash.digest('hex'),'ba224260a930c013ffa5e30f65344deebaec12611a9f2ce1fae20f54e24ce80b')
})

// Synthetic PCM and an explicit audio clock let CI test every cue without speakers.
function setup(t) {
  const raf=new Map(),reports=[],sync=[],states=[],sounds=[]
  const media={matches:false}
  let seq=0
  const browser={
    fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),
    matchMedia:()=>media,
    requestAnimationFrame:f=>{raf.set(++seq,f);return seq},
    cancelAnimationFrame:n=>raf.delete(n)
  }
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  for(const [key,value] of Object.entries(browser)) Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
  const pcm=new Float32Array(80000).fill(.1)
  const ctx={
    currentTime:0,state:'running',
    async decodeAudioData(){return {getChannelData:()=>pcm,sampleRate:16000,duration:5}},
    createGain(){return {gain:{value:0},connect(){},disconnect(){}}},
    createBufferSource(){
      const node={start(...a){sounds.push(a)},stop(){},connect(){},disconnect(){}}
      ctx.latest=node
      return node
    }
  }
  const frame=()=>{
    const queued=[...raf.values()]
    raf.clear()
    for(const f of queued)f()
  }
  const voice=createBandVoice({onFrame:(role,info)=>states.push([role,info]),
    onCaption:(text,i,role)=>sync.push([text,i,role]),onEnd:(...args)=>reports.push(args)})
  t.after(()=>{
    voice.destroy()
    for(const key of Object.keys(browser)) {
      if(previous[key]) Object.defineProperty(globalThis,key,previous[key])
      else delete globalThis[key]
    }
  })
  return {voice,ctx,frame,raf,sync,reports,states,sounds,media}
}

test('captions follow the audio clock; instrumental clips and closed-mouth humming never open lips',async t=>{
  const {voice,ctx,frame,raf,sync,reports,states,sounds}=setup(t)
  for (const [role,lines] of Object.entries(bandLines)){
    await voice.warm(role)
    for (const [kind,clip] of Object.entries(lines)){
      const at=ctx.currentTime,secs=clip.end-clip.start
      const ms=await voice.play(role,kind,ctx)
      assert.equal(ms,Math.round(secs*1000))
      assert.deepEqual(sounds.at(-1),[at,clip.start,secs])
      for(let i=0;i<secs;i+=1/60) {ctx.currentTime=at+i;frame()}
      assert.equal(sync.at(-1)[1],clip.words.length-1)
      if(!clip.text || kind==='signature' && role==='V') assert.ok(states.every(([,p])=>p.talk===0))
      else assert.ok(states.some(([,p])=>p.talk>.1))
      if(clip.text) assert.ok(states.some(([,p])=>Object.keys(p.shapes).length))
      assert.ok(states.every(([,p])=>p.talk>=0 && p.talk<=1))
      ctx.latest.onended()
      assert.equal(raf.size,0)
      assert.deepEqual(reports.at(-1),[role,'ended'])
      assert.deepEqual(sync.at(-1),['',-1,role])
      states.length=0
    }
  }
  assert.equal(sounds.length,17)
})

test('pending cancellation, interruption, reduced motion and destruction do not leak audio or stale events',async t=>{
  const {voice,ctx,frame,raf,states,sounds,media,sync}=setup(t)
  const pending=voice.play('G','hint',ctx)
  voice.stop()
  assert.equal(await pending,0)
  assert.equal(sounds.length,0)
  await voice.play('V','hint',ctx)
  const late=ctx.latest.onended
  media.matches=true
  await voice.play('M','success',ctx)
  late()
  assert.equal(voice.role,'M')
  ctx.currentTime+=.15
  frame()
  assert.equal(sync.at(-1)[1],0)
  assert.equal(states.at(-1)[1].talk,0)
  assert.deepEqual(states.at(-1)[1].shapes,{})
  voice.destroy()
  assert.equal(raf.size,0)
  assert.equal(voice.playing,false)
  assert.equal(await voice.play('R','hint',ctx),0)
})

test('media failures return control to the player and can be retried',async t=>{
  const {voice,ctx,reports}=setup(t)
  const saved=globalThis.fetch
  globalThis.fetch=async()=>({ok:false})
  assert.equal(await voice.play('G','retry',ctx),0)
  assert.equal(voice.playing,false)
  assert.deepEqual(reports.at(-1),['G','error'])
  globalThis.fetch=saved
  assert.ok(await voice.play('G','retry',ctx)>0)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './load-ts.mjs'
import { mountKatzav } from '../public/katzav.mjs'
import { readFileSync } from 'node:fs'
const { KatzavVoice,phrases } = await loadTs('../lib/katzavVoice.ts')

test('Hebrew phrases stay within the original recordings, speech stops on new input, stale endings are ignored', async t=>{
 const originals={
   '01-pulse-hint':[2.46,25826], '02-pulse-retry':[3.34,34321],
   '03-pulse-success':[2.30,20549], '04-pulse-signature':[1.22,9655]
 }
 const requested=[], sources=[],captions=[],mouths=[],gains=[],words=[]
 t.mock.method(globalThis,'fetch', async url=>{
   requested.push(url)
   return {ok:true,arrayBuffer:async()=>new ArrayBuffer(2)}
 })
 const ctx={state:'running',currentTime:0,destination:{},
   decodeAudioData:async()=>({duration:9,sampleRate:50,getChannelData:()=>new Float32Array(500).fill(.15)}),
   createGain(){const gain={gain:{},connect(){},disconnect(){this.stopped=true}};gains.push(gain);return gain},
   createBufferSource(){ const source={connect(){},disconnect(){},stop(){this.stopped=true},start(...args){this.played=args}}; sources.push(source);return source }
 }
 const v=new KatzavVoice(f=>mouths.push(f),line=>captions.push(line),index=>words.push(index))
 await v.prepare(ctx)
 assert.equal(requested.length,4)
 for(const [name,[id,start,end,text,gain,marks]] of Object.entries(phrases)){
   const src='/audio/katzav/'+id+'.mp3'
   assert.ok(requested.includes(src))
   assert.equal(readFileSync('public'+src).length,originals[id][1])
   assert.ok(start>=0 && start<end && end<=originals[id][0])
   assert.equal(marks.length,text.split(' ').length)
   ctx.currentTime=0
   assert.equal(v.say(name),Math.round((end-start)*1000))
   assert.deepEqual(sources.at(-1).played,[0,start,end-start])
   assert.equal(gains.at(-1).gain.value,gain)
   assert.equal(captions.at(-1),text)
   assert.ok(mouths.at(-1)()>0)
   for(const [idx,time] of marks.entries()){
     assert.ok(time>=start && time<end)
     ctx.currentTime=time-start+.001
     mouths.at(-1)()
     assert.equal(words.at(-1),idx)
   }
 }
 const ended=sources.at(-1).onended
 v.say('hint');ended()
 assert.equal(captions.at(-1),phrases.hint[3])
 v.destroy();assert.ok(sources.every(s=>s.stopped));assert.equal(mouths.at(-1),null)
 assert.ok(gains.every(g=>g.stopped))
 assert.equal(v.say('together'),0)
})

test('one puppet, one animation clock, proper hand contact, cancellation, accessible visual cues',()=>{
 let raf, reduced=false
 globalThis.window={matchMedia:()=>({get matches(){return reduced}})}
 globalThis.requestAnimationFrame=f=>{raf=f;return 1}
 globalThis.cancelAnimationFrame=()=>{raf=null}
 const host={dataset:{},querySelectorAll(){
   this.nodes=Object.fromEntries([...this.innerHTML.matchAll(/data-part="(\w+)"/g)].map(([,part])=>[part,{dataset:{part},setAttribute(k,v){this[k]=v}}]))
   return Object.values(this.nodes)
 },replaceChildren(){}}
 const guide=mountKatzav(host)
 guide.cue('#22C55E','●')
 guide.prepare(280);raf(performance.now()+151)
 const raised=host.nodes.hand.transform
 guide.strike('#22C55E','●')
 assert.notEqual(raised,host.nodes.hand.transform)
 assert.match(host.nodes.hand.transform,/translate\(315 216\)/)
 guide.wait();guide.react('hint','#f00','◆')
 assert.equal(host.dataset.pose,'hint');assert.equal(host.nodes.symbol.textContent,'◆')
 raf(performance.now()+680)
 assert.equal(host.nodes.symbol.textContent,'●')
 assert.equal(host.dataset.pose,'listening')
 guide.react('success','#22C55E','●');guide.reset()
 assert.equal(host.dataset.pose,'idle');assert.equal(raf,null)
 reduced=true
 guide.speak(()=>1);assert.equal(host.nodes.mouth.opacity,'0')
 guide.react('correct','#aabbcc','2')
 assert.equal(host.nodes.symbol.textContent,'2')
 guide.destroy();assert.equal(raf,null)
})

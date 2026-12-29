import test from 'node:test'
import assert from 'node:assert/strict'
import {saveMat,loadMat,loadDrums,saveDrums,applyDrumPreset,savedKit,encodeKit,decodeKit,installKit,hasIncomingDrums} from '../public/calibration.mjs'
const keys=['green','orange','yellow','pink','purple','blue','blue-left-inner','blue-right-inner','blue-right-outer']
const drumNotes=Object.fromEntries(keys.map((k,i)=>['9:'+(42+i),k]))
const a={id:'A-ONLY',name:'test drum',manufacturer:'test company',state:'connected'}
const b={...a,id:'B-ONLY'}
const guitarKey='habeat.guitar-calibration.v1'
const guitar=Object.fromEntries([220,247,262,294,330,350,392,440].map((f,i)=>[i+1,f]))
const small={6:262,7:294,8:330}
function fresh(){
 const memory=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
   getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)
 }})
 return memory
}
test('A finished mat survives different levels, invalid measurements and a blocked write',()=>{
 fresh()
 assert.ok(saveMat(3,small))
 assert.equal(saveMat(3,{6:277,7:294}),false)
 assert.equal(saveMat(3,{...small,8:295}),false)
 assert.deepEqual(loadMat(),{notes:small,count:3})
 assert.equal(loadMat(5),null)
 const full=Object.fromEntries(Array.from({length:14},(_,i)=>[i+1,180*2**(i/12)]))
 assert.ok(saveMat(14,full))
 assert.deepEqual(loadMat().notes,full)
 assert.deepEqual(loadMat(3).notes,small)
 assert.equal(loadMat(5).notes[5],full[5])
 localStorage.setItem=()=>{throw Error('quota')}
 assert.equal(saveMat(3,{6:200,7:300,8:400}),false)
 assert.deepEqual(loadMat(3).notes,small)
})
test('Share a single numeric snapshot with a different device. Never bind a MIDI port without approval.',()=>{
 fresh()
 assert.equal(encodeKit(savedKit()),'')
 assert.equal(saveDrums(a,{...drumNotes,'9:42':'pink'}),false)
 assert.ok(saveDrums(a,drumNotes))
 assert.deepEqual(loadDrums([a]),{inputId:a.id,notes:drumNotes})
 assert.equal(loadDrums([b]),null)
 assert.equal(loadDrums([{...a,name:'Other'}]),null)
 assert.ok(saveMat(3,small))
 localStorage.setItem(guitarKey,JSON.stringify({version:1,notes:guitar}))
 const code=encodeKit(savedKit())
 const values=JSON.parse(atob(code.slice(6).replaceAll('-','+').replaceAll('_','/')))
 assert.deepEqual(values,[1,Object.values(guitar),Object.values(small),Array.from({length:9},(_,i)=>9*128+42+i)])
 fresh()
 assert.ok(installKit(code))
 assert.deepEqual(savedKit().g,guitar)
 assert.deepEqual(loadMat().notes,small)
 assert.ok(hasIncomingDrums())
 assert.equal(loadDrums([b]),null)
 assert.equal(applyDrumPreset({...b,state:'disconnected'}),null)
 assert.deepEqual(applyDrumPreset(b),{inputId:b.id,notes:drumNotes})
 assert.equal(hasIncomingDrums(),false)
 assert.equal(loadDrums([a]),null)
 assert.deepEqual(loadDrums([b]).notes,drumNotes)
 assert.equal(JSON.parse(localStorage.getItem('habeat.instrument-profile.v1')).pads[0].channel,10)
})
test('A missing map, malformed link or failed import cannot wipe an earlier working kit',()=>{
 fresh()
 assert.ok(saveMat(3,small))
 for(const data of [[1,null,[],null],[2,null,null,null],[1,[1,2,3],null,null],[1,null,[220,220,440],null],[1,null,null,Array(9).fill(10)]]){
  assert.equal(decodeKit('#tune='+btoa(JSON.stringify(data)).replace(/=+$/,'')),null)
 }
 const code=encodeKit({g:guitar,m:{count:3,notes:{6:400,7:500,8:600}},d:null})
 const set=localStorage.setItem
 localStorage.setItem=(k,v)=>{if(k!==guitarKey)throw Error('quota');set(k,v)}
 assert.equal(installKit(code),false)
 assert.equal(savedKit().g,null)
 assert.deepEqual(loadMat().notes,small)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {matLayout,matIndex,matMidiIndex} from '../public/song-keys.mjs'

test('Mat key numbers and MIDI positions are consistent with each selected range',()=>{
 const white=[60,62,64,65,67,69,71,72,74,76,77,79,81,83]
 for(const [count,first,keys] of [[3,6,white.slice(1,4)],[5,5,white.slice(0,5)],[14,1,white]]){
  const range=matLayout(count)
  assert.equal(range.length,count)
  assert.equal(range[0].number,first)
  assert.equal(range.at(-1).number,first+count-1)
  assert.deepEqual(keys.map(k=>matMidiIndex(count,k)),range.map((_,i)=>i))
  assert.equal(matMidiIndex(count,61),-1)
 }
})
test('The song cues use all and only the displayed mat keys',()=>{
 const song='533-422-1234555-533-422-13551---2222234-3333345-533-422-13551---'
 for(const count of [3,5,14]){
  const used=new Set()
  Array.from(song).forEach((n,t)=>{if(n!=='-')used.add(matIndex(count,{n:Number(n)-1,t}))})
  assert.deepEqual(used,new Set(matLayout(count).keys()))
 }
})
import {instrumentIndex} from '../public/song-keys.mjs'
test('Each drum and guitar range uses every active target and no inactive targets',()=>{
 for(const [role,max] of [['R',9],['G',8]])for(const count of [3,5,max]){
  const used=new Set()
  Array.from('533-422-1234555-533-422-13551---2222234-3333345-533-422-13551---').forEach((n,t)=>{
   if(n!=='-')used.add(instrumentIndex(role,count,{n:Number(n)-1,t}))
  })
  assert.deepEqual([...used].sort(),Array.from({length:count},(_,i)=>i))
 }
})

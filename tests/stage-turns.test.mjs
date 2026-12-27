import assert from 'node:assert/strict'
import test from 'node:test'
import {createTurn,respond,createChorus} from '../public/stage-turns.mjs'

test('Each film teaches the gesture that was just watched. Two drum events may be arbitrarily far apart.',()=>{
  const listening=createTurn('R',0,'listen')
  assert.equal(respond(listening,'R',0,'touch',false),'listen')
  const chime=createTurn('R',0,'chime')
  assert.equal(respond(chime,'M',0,'touch',false),'other')
  assert.equal(chime.remaining,2)
  assert.equal(respond(chime,'R',1,'instrument',false),'again')
  assert.equal(chime.remaining,1)
  assert.equal(respond(chime,'G',0,'touch',false),'other')
  assert.equal(chime.remaining,1)
  assert.equal(respond(chime,'R',2,'touch',false),'chime')
})
test('Another key can sound without completing the marked key exercise',()=>{
  const turn=createTurn('M',1)
  for(const key of [0,2,3,-1])assert.equal(respond(turn,'M',key,'instrument',false),'near')
  assert.equal(respond(turn,'M',1,'touch',false),'match')
})
test('Touch can finish the hum exercise without a microphone. It cannot trigger sung praise.',()=>{
  const turn=createTurn('V',0)
  assert.equal(respond(turn,'V',0,'touch',false),'touch-hum')
  assert.equal(respond(turn,'V',0,'keyboard',false),'touch-hum')
  assert.equal(respond(turn,'V',0,'touch',true),'example')
  assert.equal(respond(turn,'V',0,'instrument',true),'match')
})
test('Encore plays only after four distinct contributions. No sampled child voice or measured pitch is retained.',()=>{
  const band=createChorus()
  assert.equal(band.next(),'R')
  assert.ok(band.add('M',62))
  assert.equal(band.add('M',70),false)
  assert.equal(band.add('other',0),false)
  assert.ok(band.add('R',2))
  assert.equal(band.next(),'G')
  assert.ok(band.add('V',99))
  assert.equal(band.complete,false)
  assert.deepEqual(band.score(),[])
  assert.ok(band.add('G',51))
  assert.equal(band.complete,true)
  assert.deepEqual(band.score(),[{M:62},{R:2},{V:null},{G:51},{M:62,R:2,V:null,G:51}])
})

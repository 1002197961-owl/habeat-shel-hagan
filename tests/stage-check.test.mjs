import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createStageCheck} from '../public/stage-check.mjs'
import {stagePads} from '../public/stage-input.mjs'

const html=readFileSync(new URL('../public/stage.html',import.meta.url),'utf8')
function setup() {
  const nodes=new Map()
  const dom={getElementById(id){
    assert.equal(html.split('id="'+id+'"').length,2,'one '+id+' in the actual settings markup')
    if(!nodes.has(id))nodes.set(id,{textContent:''})
    return nodes.get(id)
  }}
  const dialog=dom.getElementById('settings')
  dialog.open=true
  const check=createStageCheck(dom)
  check.reset()
  return {check,dialog,read:key=>dom.getElementById('check-'+key).textContent}
}

test('adult hardware view is opt-in and ignores closed-dialog events',()=>{
  const {check,dialog,read}=setup()
  assert.equal(check.note('R',0),false)
  assert.equal(check.note('V',69),false)
  check.state({midi:true,mic:false})
  assert.equal(check.note('V',69),false)
  assert.equal(read('midi-count'),'0')
  assert.equal(read('mic-count'),'0')
  dialog.open=false
  assert.equal(check.note('G',67),false)
  assert.equal(read('midi-count'),'0')
})

test('drum labels use physical pads, including red and the four distinct blue pads',()=>{
  const {check,read}=setup()
  check.state({midi:true,mic:false})
  const labels=['ירוק','אדום','צהוב','ורוד','סגול','תכלת 1','תכלת 2','תכלת 3','תכלת 4']
  assert.equal(labels.length,stagePads.length)
  labels.forEach((label,index)=>{
    assert.ok(check.note('R',index))
    assert.equal(read('midi-last'),'תופים · פד '+label)
  })
  assert.equal(read('midi-count'),'9')
})

test('valid raw notes, rejected values and two independent input totals',()=>{
  const {check,read}=setup()
  check.state({mic:true,midi:true})
  for(const pair of [['R',9],['M',-1],['G',128],['V',69.5],['M','64'],['G',NaN],['other',2]]){
    assert.equal(check.note(...pair),false)
  }
  check.note('G',0)
  assert.equal(read('midi-last'),'גיטרה · תו 0')
  check.note('M',127)
  assert.equal(read('midi-last'),'קלידים · תו 127')
  check.note('V',69)
  assert.match(read('mic-last'),/440 הרץ/)
  assert.equal(read('midi-count'),'2')
  assert.equal(read('mic-count'),'1')
  check.state({mic:true,midi:false})
  assert.equal(read('midi-count'),'0')
  assert.equal(read('mic-count'),'1')
  assert.equal(check.note('M',64),false)
  check.reset()
  assert.equal(read('mic-count'),'0')
  assert.doesNotMatch(read('mic-last'),/440/)
  assert.ok(check.note('V',57))
  assert.match(read('mic-last'),/220 הרץ/)
  assert.equal(read('mic-count'),'1')
})

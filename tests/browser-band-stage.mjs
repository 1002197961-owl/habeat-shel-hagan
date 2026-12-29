// All notes are browser fixtures. No permission prompt, personal data or real sharing.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base=process.env.PREVIEW_TEST_URL||'http://127.0.0.1:3010'
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE,
  args:['--no-sandbox','--disable-webgl']
})
try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   const port=Object.assign(new EventTarget(),{id:'stage-fixture',name:'E-DRUM',manufacturer:'mock',state:'connected'})
   localStorage.setItem('habeat.instrument-profile.v1',JSON.stringify({version:1,port:{id:port.id,name:port.name,manufacturer:port.manufacturer},pads:[{id:'green',channel:10,note:38}]}))
   Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>Object.assign(new EventTarget(),{inputs:new Map([[port.id,port]])})})
   window.strike=(note,velocity=91)=>{const e=new Event('midimessage');Object.defineProperty(e,'data',{value:new Uint8Array([153,note,velocity])});port.dispatchEvent(e)}
   Object.defineProperty(navigator,'share',{value:async data=>{window.sharedURL=data.url}})
   Object.defineProperty(navigator,'canShare',{value:()=>true})
   window.seen=[]
   new MutationObserver(ms=>{
     for(const m of ms)if(m.attributeName==='data-pose')window.seen.push([m.target.dataset.liveCharacter,m.target.dataset.pose])
   }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-pose']})
 })
 await page.goto(base+'/stage')
 await page.waitForFunction(()=>document.querySelectorAll('[data-rig="3d"]').length===4)
 for(const [width,height] of [[320,568],[844,390],[1366,768],[768,1024],[390,844]]){
   await page.setViewportSize({width,height})
   assert.ok(await page.evaluate(()=>[...document.querySelectorAll('main button,main a')].every(el=>{
     const r=el.getBoundingClientRect()
     return r.width>30 && r.height>32 && r.right<=innerWidth+1&&r.left>=-1&&r.bottom<=innerHeight+1&&r.top>=-1
   })),String(width))
 }
 const pick=role=>page.locator('[data-role='+role+'] .character')
 const part=role=>page.locator('[data-role='+role+'] .artist')
 const utterance=role=>page.waitForFunction(role=>document.querySelector('[data-role='+role+'] [data-speaking=true]')&&document.querySelector('#line .word'),role,{timeout:7000})
 const seen=(role,pose)=>page.evaluate(([role,pose])=>window.seen.some(([r,p])=>r===role&&p===pose),[role,pose])
 await page.locator('.pad').first().tap()
 assert.ok(await seen('R','heard'))
 await page.locator('.pad').first().tap()
 assert.ok(await seen('R','success'))
 await page.locator('#setup').click()
 await page.locator('#midi').click()
 await page.locator('#midi[aria-pressed=true]').waitFor()
 await page.evaluate(()=>{window.seen=[];window.strike(38);window.strike(38,0);window.strike(70)})
 assert.equal(await page.locator('#check-midi-count').textContent(),'1')
 assert.match(await page.locator('#check-midi-last').textContent(),/ירוק/)
 assert.equal(await seen('R','heard'),false,'An adult test is never a game turn')
 assert.equal(await seen('R','success'),false,'No celebration during setup')
 await page.locator('#settings [data-close]').click()
 await page.waitForFunction(()=>document.querySelector('#check-midi-count').textContent==='0')
 await page.evaluate(()=>{window.seen=[];window.strike(38,0);window.strike(60)})
 assert.deepEqual(await page.evaluate(()=>window.seen),[])
 await page.evaluate(()=>window.strike(38))
 assert.ok(await seen('R','heard'))
 assert.equal(await page.locator('[data-role=R]').getAttribute('data-input'),'instrument')
 await page.evaluate(()=>window.strike(38))
 assert.ok(await seen('R','success'))
 for(const role of ['R','G','V','M']){
   await pick(role).click()
   await utterance(role)
   const target=page.locator('[data-role='+role+'] .target')
   if(role==='M'){
     await page.locator('.key').first().tap()
     assert.equal(await part(role).getAttribute('data-pose'),'strike')
     assert.equal(await target.count(),1)
   }
   await target.tap()
   if(role==='V'){
     assert.equal(await target.count(),0,'Touch-only participation must not require a microphone')
     assert.equal(await seen('V','success'),false,'Playing the hum is not singing')
   }else{
     assert.ok(await seen(role,'success'))
     await utterance(role)
   }
 }
 await page.locator('#sync').click()
 await page.waitForURL(base+'/band-together')
 await page.locator('#together').waitFor()
 // Component test only. The public button now opens the song, as asserted
 // above. Export the internal untimed routine for its existing turn tests.
 await page.route(base+'/stage.mjs',async route=>{
   const response=await route.fetch()
   await route.fulfill({response,body:(await response.text())+'\nexport {playTogether}\n'})
 },{times:1})
 await page.goto(base+'/stage')
 await page.waitForFunction(()=>document.querySelectorAll('[data-rig="3d"]').length===4)
 await page.evaluate(async()=>{const stage=await import('/stage.mjs');stage.playTogether()})
 await page.waitForFunction(()=>document.querySelectorAll('.artist[data-speaking=true]').length===4)
 assert.equal(await page.locator('body').getAttribute('data-round'),'listen')
 assert.equal(await page.locator('.target,.finger').count(),0)
 assert.equal(await page.locator('[data-guide=true]').getAttribute('data-role'),'R')
 // The invitation hands over to an untimed child response with one highlighted target.
 for(const [i,role] of ['R','G','V','M'].entries()){
   const card=page.locator('[data-role='+role+']')
   await card.locator('.target').waitFor({timeout:10000})
   assert.equal(await page.locator('body').getAttribute('data-round'),'turn')
   assert.equal(await page.locator('.finger').count(),1)
   assert.equal(await card.locator('.target .finger').count(),1)
   assert.equal(await page.locator('[data-waiting=true]').count(),1)
   assert.equal(await page.locator('[data-joined=true]').count(),i)
   if(role==='R'){
     await page.locator('[data-role=V] .character').click()
     await page.locator('[data-role=R][data-waiting=true] .finger').waitFor()
     assert.equal(await page.locator('#sync').getAttribute('aria-pressed'),'true')
     await page.locator('.key').first().tap()
     assert.equal(await card.locator('.target').count(),1)
   }
   if(role==='R'||role==='M'){
     const hand=card.locator('.target .finger')
     await hand.evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished)))
     const {x,y,correct}=await hand.evaluate(e=>{
       const {x,y}=new DOMPoint(42,53).matrixTransform(e.getScreenCTM())
       return {x,y,correct:e.closest('button').contains(document.elementFromPoint(x,y))}
     })
     assert.ok(correct,'The palm must belong to the marked button')
     await page.touchscreen.tap(x,y)
   }else await card.locator('.target').tap()
   assert.equal(await page.locator('[data-joined=true]').count(),i+1)
 }
 await page.waitForFunction(()=>document.querySelectorAll('.artist[data-pose=play]').length===4,null,{timeout:11000})
 assert.equal(await page.locator('.finger').count(),0)
 assert.equal(await page.locator('body').getAttribute('data-round'),'music')
 await page.waitForFunction(()=>document.querySelector('#line').textContent==='ניגנו יחד!',null,{timeout:11500})
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('.artist[data-pose=idle]').count(),4)
 assert.equal(await page.locator('.target,[data-joined=true]').count(),0)
 await page.locator('#movies').click()
 await page.locator('#gallery[open]').waitFor()
 for(const clip of ['listen','chime','guitar','voice','keys']){
    await page.locator('[data-film='+clip+']').click()
    assert.ok((await page.locator('video').getAttribute('src')).includes(clip+'.mp4'))
    await page.locator('#share').click()
    assert.equal(await page.evaluate(()=>window.sharedURL),base+'/stage#'+clip)
    assert.equal(await page.locator('video').evaluate(el=>el.paused),true)
 }
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('#gallery[open]').count(),0)
 await page.goto(base+'/stage#chime')
 assert.equal(await page.locator('[data-film=chime]').getAttribute('aria-pressed'),'true')
 await page.locator('#try').click()
 assert.equal(await page.locator('#gallery[open]').count(),0)
 await page.locator('.pad').first().tap()
 await page.locator('[data-remaining="1"][data-waiting=true]').waitFor({timeout:3000})
 await page.locator('.key').first().tap()
 assert.equal(await page.locator('.pad.target').count(),1)
 await page.locator('.pad').nth(1).tap()
 assert.equal(await page.locator('.pad.target').count(),0)
 assert.equal(await part('R').getAttribute('data-pose'),'success')
 await page.locator('#replay').click()
 await page.locator('[data-remaining="2"][data-waiting=true]').waitFor({timeout:7500})
 await page.keyboard.press('Escape')
 for (const [clip,role] of [['guitar','G'],['voice','V'],['keys','M']]) {
    await page.goto(base+'/stage#'+clip)
    await page.locator('#gallery[open]').waitFor()
    assert.equal(await page.locator('[data-film='+clip+']').getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('track').getAttribute('src'),'/media/band/'+clip+'.vtt')
    await page.locator('#try').click()
    const target=page.locator('[data-role='+role+'] .target')
    await target.waitFor()
    if(role==='M'){
      await page.locator('.key').first().tap()
      assert.equal(await target.count(),1)
    }
    await target.tap()
    assert.equal(await target.count(),0)
    assert.equal(await part(role).getAttribute('data-pose'),role==='V'?'strike':'success')
    await page.keyboard.press('Escape')
 }
 assert.deepEqual(errors,[])
 console.log('PASS: 4 live rigs, touch, MIDI fixture, speech, interrupted guidance, ensemble, gallery, sharing and 5 viewports')
}finally{await browser.close()}

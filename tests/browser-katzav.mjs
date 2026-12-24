// Offline only. Port events enter the same listeners as real hardware. No
// access to real MIDI, a microphone, student data or a remote audio service.
import assert from 'node:assert/strict'
import { launch, fixture, button, connect, send, close, base, noScroll } from './turn-browser-fixture.mjs'
const browser=await launch()
try {
 const page=await browser.newPage({viewport:{width:360,height:640}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await fixture(page)
 const line=text=>page.waitForFunction(text=>document.querySelector('.katzav-line')?.textContent===text &&
   document.querySelector('[data-spoken-word=true]')!==null,text,{polling:'raf',timeout:6000})
 await page.locator('.katzav-actor svg').waitFor()
 await button(page,'קצב מדגימה').click()
 await page.locator('.katzav-actor[data-speaking=true]').waitFor({timeout:6500})
 await line('ננסה פעם אחת יחד.')
 await page.waitForFunction(()=>document.querySelector('[data-part="mouth"]')?.getAttribute('opacity')==='1')
 await button(page,'עצירת הדגמה').click()
 assert.equal(await page.locator('[data-speaking=true]').count(),0)
 await noScroll(page)
 await connect(page)
 await button(page,'הבא — כיוון הפדים').click()
 for(const [label,note] of [['ירוק — אמצע שמאל',38],['תכלת 1 — שמאל חיצוני למטה',43]]){
  await button(page,'כיוון '+label).click();await send(page,note)
  await page.waitForFunction(note=>JSON.parse(localStorage.getItem('habeat.instrument-profile.v1')||'{}').pads?.some(p=>p.note===note),note)
 }
 await button(page,'הבא — למשחק').click()
 await page.getByLabel('מהירות ההדגמה').selectOption('650')
 await close(page)
 await button(page,'התחילו').click()
 await line('ננסה פעם אחת יחד.')
 // A strike lasts 245 ms. Locator backoff can skip the entire motion.
 // Sample each rendered frame and check the actual impact graphic as well.
 await page.waitForFunction(()=>{
   const actor=document.querySelector('.katzav-actor[data-pose="strike"]')
   return actor?.querySelector('[data-part="wave"]')?.getAttribute('opacity')==='1'
     && actor.getBoundingClientRect().height>0
 },undefined,{polling:'raf',timeout:8000})
 await line('טוּם!')
 await page.locator('[data-turn="waiting"]').waitFor()
 const note=await page.locator('[data-sequence-step]').getAttribute('data-sequence-pad')==='green'?38:43
 await send(page,note===38?43:38)
 await page.locator('[data-pose=hint]').waitFor({timeout:1500})
 await line('כאן, בעיגול.')
 assert.equal(await page.locator('[data-cued=true]').count(),1)
 await send(page,note)
 await page.locator('[data-pose=success]').waitFor({timeout:1500})
 await line('נגעת פעם אחת.')
 await button(page,'לשלב הבא').click()
 await page.locator('[data-turn="waiting"]').waitFor()
 const order=await page.locator('[data-sequence-step]').evaluateAll(nodes=>nodes.map(n=>n.dataset.sequencePad))
 assert.equal(order.length,2)
 for(const p of order)await send(page,p==='green'?38:43)
 await page.locator('[data-turn=responded]').waitFor()
 await page.locator('[data-pose=idle]').waitFor()
 assert.equal(await page.locator('[data-speaking=true]').count(),0,'No single-hit line after two notes')
 await button(page,'עצירה').click()
 assert.equal(await page.locator('[data-pose=idle]').count(),1)
 assert.equal(await page.locator('[data-speaking=true]').count(),0)
 await page.evaluate(()=>{
   const keys=['green','orange','purple','yellow','pink','blue','blue-left-inner','blue-right-inner','blue-right-outer']
   localStorage.setItem('habeat-preview-mapping-v1',JSON.stringify({inputId:window.__fixture.port.id,notes:Object.fromEntries(keys.map((key,i)=>['9:'+(38+i),key]))}))
 })
 await page.goto(base+'/band-together.html')
 await page.locator('#katzav svg').waitFor({timeout:5000})
 await page.locator('#settings').click()
 await page.locator('#midiConnect').click()
 await page.locator('#adult').check()
 await page.locator('#close').click()
 await page.locator('#free').click()
 await page.locator('#katzav[data-pose=listening]').waitFor()
 await page.locator('[data-pad=green]').click()
 assert.equal(await page.locator('#katzav').getAttribute('data-pose'),'listening')
 await page.evaluate(()=>window.__fixture.port.onmidimessage({data:new Uint8Array([153,38,90]),timeStamp:performance.now()}))
 await page.locator('#katzav[data-pose=heard]').waitFor({timeout:1800})
 await page.locator('#stop').click()
 assert.equal(await page.locator('#katzav').getAttribute('data-pose'),'idle')
 assert.deepEqual(errors,[])
 console.log('PASS Katzav: speech, mouth, preview cancel, demonstration, alternate hit, success, MIDI/teacher separation in ensemble. Software only.')
} finally { await browser.close() }

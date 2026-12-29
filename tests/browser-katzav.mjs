// Offline only. Port events enter the same listeners as real hardware. No
// access to real MIDI, a microphone, student data or a remote audio service.
import assert from 'node:assert/strict'
import { launch, fixture, button, connect, send, close, base, noScroll } from './turn-browser-fixture.mjs'
const browser=await launch()
try {
 const page=await browser.newPage({viewport:{width:360,height:640}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const renderer=async (selector,screen=page)=>{
  const host=screen.locator(selector)
  await host.locator(':scope > svg').waitFor({state:'attached'})
  await screen.waitForFunction(s=>!document.querySelector(s)?.dataset.rigLoading,selector,{timeout:30000})
  const result=await host.evaluate(el=>{
   const svg=el.querySelector(':scope > svg'),canvas=el.querySelector(':scope > canvas')
   const visible=node=>!!node&&node.getBoundingClientRect().height>0&&getComputedStyle(node).visibility==='visible'
   const backend=el.dataset.renderer
   const live=backend==='cpu' ? !!canvas?.getContext('2d') :
    canvas?.getContext('webgl2')?.isContextLost()===false
   return {backend,rig:el.dataset.rig,svg:visible(svg),canvas:visible(canvas),live}
  })
  assert.ok(['webgl','cpu'].includes(result.backend),'A working GLB must render with WebGL2 or the CPU rasterizer: '+JSON.stringify(result))
  assert.deepEqual(result,{backend:result.backend,rig:'3d',svg:false,canvas:true,live:true})
  return result.backend
 }
 await fixture(page)
 const line=text=>page.waitForFunction(text=>document.querySelector('.katzav-line')?.textContent===text &&
   document.querySelector('[data-spoken-word=true]')!==null,text,{polling:'raf',timeout:6000})
 const lesson3D=await renderer('.katzav-actor')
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
 // Component test only. The original ensemble renderer now sits behind
 // /band-setup. Cancel its one navigation back to the song after closing
 // the dialog so its independent MIDI/teacher and fallback tests can run.
 // browser-saved-calibration covers the actual redirect without interception.
 await page.goto(base+'/band-setup')
 await page.locator('#setup[open]').waitFor()
 const band3D=await renderer('#katzav')
 await page.locator('#midiConnect').click()
 await page.locator('#adult').check()
 await page.evaluate(()=>navigation.addEventListener('navigate',event=>{
   if(new URL(event.destination.url).pathname==='/band-together')event.preventDefault()
 },{once:true}))
 await page.locator('#close').click()
 await page.locator('#free').click()
 await page.locator('#katzav[data-pose=listening]').waitFor()
 await page.locator('[data-pad=green]').click()
 assert.equal(await page.locator('#katzav').getAttribute('data-pose'),'listening')
 await page.evaluate(()=>window.__fixture.port.onmidimessage({data:new Uint8Array([153,38,90]),timeStamp:performance.now()}))
 await page.locator('#katzav[data-pose=heard]').waitFor({timeout:1800})
 await page.locator('#stop').click()
 assert.equal(await page.locator('#katzav').getAttribute('data-pose'),'idle')
 // Deliberate context loss must reveal the live SVG and preserve its input binding.
 if(band3D==='webgl'){
  const requested=await page.locator('#katzav canvas').evaluate(canvas=>{
   const ext=canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
   if(!ext)return false
   ext.loseContext()
   return true
  })
  if(requested){
   await page.locator('#katzav > svg').waitFor({state:'visible'})
   assert.equal(await page.locator('#katzav canvas').count(),0)
   await page.locator('#free').click()
   await page.evaluate(()=>window.__fixture.port.onmidimessage({data:new Uint8Array([153,38,90]),timeStamp:performance.now()}))
   await page.waitForFunction(()=>document.querySelector('#katzav')?.dataset.pose==='heard',null,{polling:'raf',timeout:1800})
   await page.locator('#stop').click()
  }
 }
 // Block only WebGL2 in a fresh context. Leave the browser's 2D canvas,
 // speech, input transport, module loading and real model data untouched.
 const cpuContext=await browser.newContext({viewport:{width:390,height:844}})
 try {
  const cpuPage=await cpuContext.newPage()
  cpuPage.on('pageerror',e=>errors.push(e.message))
  await cpuPage.addInitScript(()=>{
   const getContext=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return type==='webgl2'?null:getContext.call(this,type,...args)
   }
  })
  await fixture(cpuPage)
  assert.equal(await renderer('.katzav-actor',cpuPage),'cpu')
  const pixels=await cpuPage.locator('.katzav-actor > canvas').evaluate(canvas=>{
   const {width,height}=canvas
   const rgba=canvas.getContext('2d').getImageData(0,0,width,height).data
   let opaque=0,clear=0,colored=0
   for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]===0)clear++
    if(rgba[i+3]>127){
     opaque++
     if(Math.abs(rgba[i]-rgba[i+2])>24)colored++
    }
   }
   return {total:width*height,opaque,clear,colored}
  })
  assert.ok(pixels.total>0 && pixels.opaque>pixels.total*.04,'The CPU image has a visible figure: '+JSON.stringify(pixels))
  assert.ok(pixels.clear>pixels.total*.01,'The CPU image keeps its transparent background')
  assert.ok(pixels.colored>pixels.total*.01,'Rendered geometry has color')
  await noScroll(cpuPage)
 } finally {await cpuContext.close()}
 assert.deepEqual(errors,[])
 console.log('Katzav renderer', {lesson:lesson3D,band:band3D,forced:'cpu'})
 console.log('PASS Katzav: speech, mouth, preview cancel, demonstration, alternate hit, success, MIDI/teacher separation in ensemble. Software only.')
} finally { await browser.close() }

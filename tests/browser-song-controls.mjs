// Touch-only play on the unified song screen, with a saved 14-key mat.
import assert from 'node:assert/strict'
import {base,launch,noScroll} from './turn-browser-fixture.mjs'

const browser=await launch()
try {
  const page=await browser.newPage({viewport:{width:1366,height:599}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      sessionStorage.setItem('unexpectedMic','1')
      throw Error('Unexpected microphone request')
    }})
  })
  await page.goto(base+'/band-together')
  const level=page.locator('#level'),pace=page.locator('#pace')
  const controls=async()=>{
    await noScroll(page)
    for(const control of [level,pace]){
      assert.ok(await control.isVisible()&&await control.isEnabled())
      assert.ok(await control.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1
      }))
    }
  }
  assert.equal(await level.inputValue(),'5')
  assert.equal(await pace.inputValue(),'3000')
  const speeds=await pace.locator('option').evaluateAll(opts=>opts.map(o=>o.value))
  for(const ms of ['5000','4000','3000','700','480','250'])assert.ok(speeds.includes(ms),ms)
  const calibration=await page.evaluate(async()=>{
    const {saveMat}=await import('/calibration.mjs')
    saveMat(14,Object.fromEntries(Array.from({length:14},(_,i)=>[i+1,180*2**(i/12)])))
    return localStorage.getItem('habeat.mat-calibration.v1')
  })
  assert.ok(calibration)
  for(const viewport of [{width:1366,height:599},{width:390,height:844}]){
    await page.setViewportSize(viewport)
    for(const [count,first] of [[3,6],[5,5],[14,1]]){
      await level.selectOption(String(count))
      const numbers=await page.locator('.M .keys button').evaluateAll(keys=>
        keys.map(b=>Number(b.textContent.match(/\d+/)?.[0])))
      assert.deepEqual(numbers,Array.from({length:count},(_,i)=>first+i))
      for(const role of ['R','G'])assert.equal(await page.locator('.'+role+' .keys button').count(),5)
      await controls()
    }
  }
  await level.selectOption('3')
  await pace.selectOption('5000')
  await page.reload()
  assert.equal(await level.inputValue(),'3')
  assert.equal(await pace.inputValue(),'5000')
  await page.locator('#settings').click()
  await page.locator('#setup #mode').selectOption('M')
  await page.locator('#done').click()
  await page.locator('.R').waitFor({state:'hidden'})
  for(const size of ['3','5','14']){
    await level.selectOption(size)
    await page.locator('#together').click()
    const target=page.locator('.M .keys button.target')
    await target.click()
    await page.locator('.M .result').filter({hasText:/\b1\s*\//}).waitFor()
    await page.locator('#stop').click()
    await controls()
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('habeat.mat-calibration.v1')),calibration)
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('unexpectedMic')),null)
  assert.deepEqual(errors,[])
  console.log('PASS song controls: two viewports, 3/5/14 playable keys, saved pace and intact calibration without microphone.')
} finally {await browser.close()}

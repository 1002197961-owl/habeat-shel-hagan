// ChromeOS-sized viewport, simulated Web MIDI only. No physical USB device.
import assert from 'node:assert/strict'
import {base,launch,noScroll} from './turn-browser-fixture.mjs'

const browser=await launch()
try {
  const page=await browser.newPage({viewport:{width:1366,height:599}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>{errors.push(d.message());void d.dismiss()})
  await page.addInitScript(()=>{
    window.requests=[]
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      window.requests.push('microphone')
      throw Error('Unexpected microphone request')
    }})
    if(sessionStorage.getItem('unsupported')){
      delete Navigator.prototype.requestMIDIAccess
      return
    }
    const access=new EventTarget()
    access.inputs=new Map()
    const port={id:'mock-1',name:'USB Drum Test',manufacturer:'Fixture',state:'connected'}
    window.plugIn=()=>{
      access.inputs.set(port.id,port)
      const event=new Event('statechange')
      access.dispatchEvent(event)
      access.onstatechange?.(event)
    }
    window.playPads=()=>{
      for(let i=0;i<9;i++)port.onmidimessage({data:new Uint8Array([153,38+i,90])})
    }
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async options=>{
      window.requests.push(options)
      if(window.requests.length===1)throw new DOMException('Blocked','SecurityError')
      return access
    }})
  })
  const connect=page.locator('#midiConnect'),calibrate=page.locator('#midiCal'),status=page.locator('#dCal')
  await page.goto(base+'/band-setup')
  await page.locator('#setup[open]').waitFor()
  assert.deepEqual(await page.evaluate(()=>window.requests),[])
  await connect.click()
  await status.filter({hasText:/הגדרות האתר/}).waitFor()
  const denied=await status.innerText()
  assert.match(denied,/הרשא|גישה/)
  assert.ok(await connect.isEnabled())
  assert.ok(await calibrate.isDisabled())
  await noScroll(page)
  await page.locator('#level').selectOption('3')
  assert.equal(await status.innerText(),denied)
  await connect.click()
  await status.filter({hasText:/לא זוה/}).waitFor()
  assert.ok(await calibrate.isDisabled())
  await page.evaluate(()=>window.plugIn())
  assert.match(await status.innerText(),/USB Drum Test/)
  assert.ok(await calibrate.isEnabled())
  await calibrate.click()
  await page.evaluate(()=>window.playPads())
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('habeat.instrument-profile.v1'))?.pads.length),9)
  assert.deepEqual(await page.evaluate(()=>window.requests),[{sysex:false},{sysex:false}])

  await page.evaluate(()=>sessionStorage.setItem('unsupported','1'))
  await page.reload()
  assert.equal(await page.evaluate(()=>'requestMIDIAccess' in navigator),false)
  await page.locator('#setup[open]').waitFor()
  if(await connect.isEnabled())await connect.click()
  assert.match(await status.innerText(),/MIDI/)
  assert.doesNotMatch(await status.innerText(),/הגדרות האתר/)
  assert.ok(await calibrate.isDisabled())
  assert.deepEqual(await page.evaluate(()=>window.requests),[])
  assert.deepEqual(errors,[])
  console.log('PASS MIDI denial, retry, no inputs, hotplug, nine saved pads and unsupported browser. Simulated input.')
}finally{await browser.close()}

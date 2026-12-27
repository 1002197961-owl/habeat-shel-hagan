// Same physical order as PAD_CUES. The legacy "orange" ID belongs to the red pad.
// No default SENOSEN notes are assumed. Both saved maps are read-only here.
export const stagePads=['green','orange','yellow','pink','purple','blue','blue-left-inner','blue-right-inner','blue-right-outer']
function readMap(key) {
  try {return JSON.parse(localStorage.getItem(key))} catch {return null}
}
function drumMap(input) {
  const p=readMap('habeat.instrument-profile.v1')
  const map=new Map()
  if (p?.port?.id===input.id) {
    if (p.version!==1 || !input.id || p.port.name!==(input.name||'כניסת MIDI ללא שם') ||
        p.port.manufacturer!==(input.manufacturer||'') || !Array.isArray(p.pads) ||
        !p.pads.length || p.pads.length>9) return map
    const used=new Set()
    for (const pad of p.pads) {
      if (!pad || !stagePads.includes(pad.id) || used.has(pad.id) ||
          !Number.isInteger(pad.channel) || pad.channel<1 || pad.channel>16 ||
          !Number.isInteger(pad.note) || pad.note<0 || pad.note>127) return new Map()
      // The versioned profile stores channels as 1..16. MIDI bytes use 0..15.
      const key=(pad.channel-1)+':'+pad.note
      if (map.has(key)) return new Map()
      used.add(pad.id)
      map.set(key,stagePads.indexOf(pad.id))
    }
    return map
  }
  const legacy=readMap('habeat-preview-mapping-v1')
  if (!legacy?.inputId || legacy.inputId!==input.id) return null
  const pairs=Object.entries(legacy.notes||{})
  if (pairs.length!==9 || new Set(pairs.map(pair=>pair[1])).size!==9) return map
  for (const [key,pad] of pairs) {
    if (!/^(?:[0-9]|1[0-5]):(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-7])$/.test(key) ||
        !stagePads.includes(pad)) return new Map()
    map.set(key,stagePads.indexOf(pad))
  }
  return map
}

// Short, local periodicity check. Reject quiet or unpitched input. This detects
// a sustained musical tone, not the identity of the person or instrument.
function pitchedNote(data,rate,work) {
  const stride=Math.max(1,Math.floor(rate/9000)), n=Math.floor(data.length/stride)
  let mean=0
  for (let i=0;i<n;i++) {
    let sum=0
    for (let j=0;j<stride;j++) sum+=data[i*stride+j]
    work[i]=sum/stride
    mean+=work[i]
  }
  mean/=n
  let energy=0
  for (let i=0;i<n;i++) { work[i]-=mean; energy+=work[i]*work[i] }
  if (energy<n*.011**2) return null
  const hz=rate/stride, lo=Math.floor(hz/1000), hi=Math.ceil(hz/90)
  let before=-1,last=-1
  for (let lag=lo-1;lag<=hi+1;lag++) {
    let cross=0,left=0,right=0
    for (let i=lag;i<n;i++) {
      const a=work[i], b=work[i-lag]
      cross+=a*b
      left+=a*a
      right+=b*b
    }
    const now=cross/Math.sqrt(left*right||1)
    if (lag>lo && last>.79 && last>before && last>=now) {
      const delta=.5*(before-now)/(before-2*last+now)
      const frequency=hz/(lag-1+delta)
      return 69+12*Math.log2(frequency/440)
    }
    before=last
    last=now
  }
  return null
}

export function createStageInput({onNote,onStatus=()=>{},onChange=()=>{},isQuiet=()=>true}) {
  let mic=null, midi=null
  const report=()=>onChange({mic:!!mic?.live,midi:!!midi?.access})
  const visible=()=>!document.hidden
  function detachIfIdle() {
    if (mic || midi) return
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('pagehide',stop)
  }
  function watch() {
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',stop)
  }
  function hide() {
    if (!visible()) {
      stop()
      onStatus('הקלט מהכלים כבוי. אפשר לחבר אותם שוב.')
    }
  }
  function stopMic() {
    const session=mic
    if (!session) return
    mic=null
    if (session.frame!=null) cancelAnimationFrame(session.frame)
    session.source?.disconnect()
    session.stream?.getTracks().forEach(track=>track.stop())
    if (session.ctx && session.ctx.state!=='closed') session.ctx.close().catch(()=>{})
    detachIfIdle()
    report()
  }
  async function toggleMic() {
    if (mic) {stopMic();onStatus('המיקרופון כבוי.');return false}
    const Audio=window.AudioContext||window.webkitAudioContext
    if (!visible() || !Audio || !navigator.mediaDevices?.getUserMedia) {
      onStatus('המיקרופון אינו זמין כאן. אפשר לנגן במגע.')
      return false
    }
    const session=mic={}
    watch()
    onStatus('ממתינים לאישור המיקרופון.')
    try {
      const ctx=session.ctx=new Audio()
      const resumed=ctx.resume().then(()=>true,()=>false)
      // The stream feeds only the analyser. No playback path, recording or upload.
      const stream=await navigator.mediaDevices.getUserMedia({
        video:false,audio:{echoCancellation:true,autoGainControl:false,noiseSuppression:true}
      })
      if (session!==mic) {stream.getTracks().forEach(track=>track.stop());return false}
      session.stream=stream
      if (!visible() || !(await resumed) || ctx.state!=='running') throw new Error('Audio unavailable')
      if (session!==mic) return false
      const analyser=ctx.createAnalyser()
      analyser.fftSize=ctx.sampleRate>55000?4096:2048
      session.source=ctx.createMediaStreamSource(stream)
      session.source.connect(analyser)
      const data=new Float32Array(analyser.fftSize), work=new Float32Array(analyser.fftSize)
      let last=-Infinity, suppressUntil=0, previous=null, stable=0, silent=0, armed=true
      function listen(now) {
        if (mic!==session) return
        session.frame=requestAnimationFrame(listen)
        if (now-last<30) return
        last=now
        if (!isQuiet()) {suppressUntil=now+220;stable=0;silent=0;previous=null;return}
        if (now<suppressUntil) return
        analyser.getFloatTimeDomainData(data)
        const note=pitchedNote(data,ctx.sampleRate,work)
        if (note===null) {
          stable=0
          if (++silent>=3) {armed=true;previous=null}
          return
        }
        silent=0
        if (!armed) return
        stable=previous!==null && Math.abs(previous-note)<.9 ? stable+1 : 1
        previous=note
        if (stable>=3) {armed=false;onNote('V',Math.round(note))}
      }
      function ended() {
        if (mic===session) {
          stopMic()
          onStatus('המיקרופון נותק. אפשר להמשיך במגע.')
        }
      }
      for (const track of stream.getTracks()) track.addEventListener('ended',ended,{once:true})
      if (!stream.getTracks().some(t=>t.readyState!=='ended')) throw new Error('No audio')
      session.live=true
      session.frame=requestAnimationFrame(listen)
      report()
      onStatus('המיקרופון פעיל. נסו לזמזם צליל אחד ואז לעצור.')
      return true
    } catch {
      if (session===mic) {
        stopMic()
        onStatus('לא התאפשר חיבור למיקרופון. בדקו הרשאה או המשיכו במגע.')
      }
      return false
    }
  }

  function stopMidi() {
    const session=midi
    if (!session) return
    midi=null
    session.access?.removeEventListener('statechange',session.bind)
    for (const remove of session.ports.values()) remove()
    session.ports.clear()
    detachIfIdle()
    report()
  }
  async function toggleMidi() {
    if (midi) {stopMidi();onStatus('חיבור MIDI כבוי.');return false}
    if (!visible() || !navigator.requestMIDIAccess) {
      onStatus('חיבור MIDI אינו זמין כאן. אפשר לנגן במגע.')
      return false
    }
    const session=midi={ports:new Map()}
    watch()
    onStatus('ממתינים לאישור חיבור MIDI.')
    try {
      const access=await navigator.requestMIDIAccess({sysex:false})
      if (session!==midi) return false
      session.access=access
      function bind() {
        if (midi!==session) return
        const current=[...access.inputs.values()].filter(p=>p.state==='connected')
        for (const [port,remove] of session.ports) {
          if (!current.includes(port)) {remove();session.ports.delete(port)}
        }
        let needsMap=false
        for (const port of current) {
          const map=drumMap(port)
          const name=(port.name||'')+' '+(port.manufacturer||'')
          const percussion=/senosen|drum|percussion|תופים/i.test(name)
          const strings=/guitar|גיטרה/i.test(name)
          if ((percussion || map) && !map?.size) needsMap=true
          if (session.ports.has(port)) continue
          const seen=new Set(), programs=new Map(), since=performance.now()
          let unlearned=false
          function message(e) {
            if (midi!==session || !visible() || port.state!=='connected' || access.inputs.get(port.id)!==port) return
            const d=e.data
            if (!d || !d.length || d[0]<128 || d[0]>255) return
            const channel=d[0]&15
            if (Number.isFinite(e.timeStamp) && e.timeStamp>0 && e.timeStamp<since) return
            if (d.length===2 && (d[0]&240)===192 && d[1]<128) {
              programs.set(channel,d[1])
              return
            }
            if (d.length!==3 || (d[0]&240)!==144 || d[1]>127 || !d[2] || d[2]>127) return
            if (Number.isFinite(e.timeStamp) && e.timeStamp>0) {
              const key=e.timeStamp+':'+d.join(',')
              if (seen.has(key)) return
              seen.add(key)
              if (seen.size>256) seen.delete(seen.values().next().value)
            }
            if (map || percussion || channel===9) {
              const pad=map?.get(channel+':'+d[1])
              if (pad!==undefined) onNote('R',pad)
              else if (!unlearned) {
                unlearned=true
                onStatus('הפד אינו מכויל. אפשר לכייל את התופים במשחק התורות.')
              }
              return
            }
            const program=programs.get(channel)
            onNote(strings || (program>=24 && program<=31)?'G':'M',d[1])
          }
          // In Web MIDI, adding a listener opens this input implicitly. Removing
          // only our own listener leaves any other in-page MIDI clients intact.
          port.addEventListener('midimessage',message)
          session.ports.set(port,()=>port.removeEventListener('midimessage',message))
        }
        onStatus(!current.length?'ממתינים לכלי MIDI. בדקו את הכבל.':
          needsMap?'חיבור MIDI פעיל. התופים זקוקים לכיול במשחק התורות.':'כלי MIDI מחוברים. אפשר לנגן.')
      }
      session.bind=bind
      access.addEventListener('statechange',bind)
      bind()
      report()
      return true
    } catch {
      if (midi===session) {
        stopMidi()
        onStatus('לא התאפשר חיבור MIDI. אפשר להמשיך במגע.')
      }
      return false
    }
  }
  function stop() {stopMic();stopMidi()}
  return {toggleMic,toggleMidi,stopMic,stop}
}

'use client'


import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleHelp, Headphones, ChevronRight, ChevronLeft, X, Clapperboard, Download, Share2, Trash2 } from 'lucide-react'
import { CharacterCompanions } from '@/components/characters/CharacterCompanions'
import { AppShell } from '@/components/layout/AppShell'
import { BackHeader } from '@/components/layout/BackHeader'
import { BRAND } from '@/lib/constants'

type Kind = 'audio' | 'video'
type Take = { id: number; blob: Blob; name: string; kind: Kind; duration: number }
type Clip = Take & { url: string }
type Capture = { recorder: MediaRecorder; stream: MediaStream; started: number; ended?: number }
type Editor = { clip: Take | null; takes: Take[]; saved: Set<string> }
type Phase = 'idle' | 'requesting' | 'recording' | 'stopping'

function filename(blob: Blob, name: string) {
  const mime = blob.type.split(';')[0].toLowerCase()
  const ext = mime === 'video/mp4' ? 'mp4' : mime === 'audio/mp4' ? 'm4a'
    : mime.includes('ogg') ? 'ogg' : mime.includes('quicktime') ? 'mov' : 'webm'
  return name.replace(/\.(mp4|m4a|webm|mov|ogg)$/i, '') + '.' + ext
}

async function shareFile(blob: Blob, name: string) {
  try {
    if (!navigator.share) return 'unsupported'
    const file = new File([blob], filename(blob, name), { type: blob.type.split(';')[0] })
    const payload = { files: [file] }
    if (navigator.canShare && !navigator.canShare(payload)) return 'unsupported'
    await navigator.share(payload)
    return 'shared'
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed'
  }
}

function stopTracks(stream: MediaStream) {
  stream.getTracks().forEach(track => track.stop())
}

function makeRecorder(stream: MediaStream, kind: Kind) {
  const options = kind === 'video'
    ? ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm']
    : ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']
  for (const mimeType of options) {
    if (!MediaRecorder.isTypeSupported?.(mimeType)) continue
    try { return new MediaRecorder(stream, { mimeType }) } catch { /* Try the next supported container. */ }
  }
  return new MediaRecorder(stream)
}

export default function RecordingPage() {
  const [kind, setKind] = useState<Kind>('audio')
  const [phase, setPhase] = useState<Phase>('idle')
  const [clips, setClips] = useState<Clip[]>([])
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [editing, setEditing] = useState(false)
  const [shareHint, setShareHint] = useState<number | null>(null)
  const capture = useRef<Capture | null>(null)
  const request = useRef(0)
  const preview = useRef<HTMLVideoElement | null>(null)
  const frame = useRef<HTMLIFrameElement | null>(null)
  const editor = useRef<Editor | null>(null)
  const clipsRef = useRef<Clip[]>([])
  const counter = useRef(0)
  const shelf=useRef<HTMLDialogElement>(null)
  const help=useRef<HTMLDialogElement>(null)
  const [selected,setSelected]=useState(0)
  const busy = phase !== 'idle'
  const recording = phase === 'recording'

  // Keep the source bytes here while switching views. Object URLs are local
  // playback handles only. The editor receives structured clones of the Blobs.
  const addClip = useCallback((blob: Blob, kind: Kind, duration: number, name?: string) => {
    const id = ++counter.current
    const title = name || (kind === 'video' ? 'הסרטון שלי' : 'ההקלטה שלי')
    const clip = { id, blob, kind, duration, name: title + ' · ' + id, url: URL.createObjectURL(blob) }
    clipsRef.current = [clip, ...clipsRef.current]
    setClips(clipsRef.current)
  }, [])

  const remove = (clip: Clip) => {
    clipsRef.current = clipsRef.current.filter(c => c.id !== clip.id)
    setClips(clipsRef.current)
    URL.revokeObjectURL(clip.url)
  }

  const stop = useCallback(() => {
    const active = capture.current
    if (!active || active.ended !== undefined) return
    active.ended = performance.now()
    setPhase('stopping')
    if (active.recorder.state !== 'inactive') active.recorder.stop()
    stopTracks(active.stream)
  }, [])

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => {
      if (capture.current) setSeconds(Math.floor((performance.now() - capture.current.started) / 1000))
    }, 250)
    return () => clearInterval(timer)
  }, [recording])

  useEffect(() => {
    const onPageHide = () => {
      request.current++
      if (capture.current) stop()
      else setPhase('idle')
    }
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      request.current++
      const active = capture.current
      capture.current = null
      if (active) {
        if (active.recorder.state !== 'inactive') active.recorder.stop()
        stopTracks(active.stream)
      }
      clipsRef.current.forEach(clip => URL.revokeObjectURL(clip.url))
    }
  }, [stop])

  function pauseAll() {
    document.querySelectorAll<HTMLMediaElement>('video,audio').forEach(el => el.pause())
  }

  const start = async () => {
    if (busy || capture.current || editor.current) return
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('הדפדפן הזה אינו תומך בהקלטה. נסו לפתוח את הקישור בדפדפן מעודכן.')
      return
    }
    pauseAll()
    const token = ++request.current
    setPhase('requesting')
    let media: MediaStream | undefined
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video' && { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      })
      if (token !== request.current) { stopTracks(media); return }
      const instance = makeRecorder(media, kind)
      const active: Capture = { recorder: instance, stream: media, started: performance.now() }
      capture.current = active
      const chunks: Blob[] = []
      if (preview.current && kind === 'video') {
        preview.current.srcObject = media
        void preview.current.play().catch(() => {})
      }
      instance.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      instance.onerror = () => {
        if (capture.current !== active) return
        setError('ההקלטה נקטעה. בדקו את הקטע לפני העריכה או הקליטו שוב.')
        stop()
      }
      instance.onstop = () => {
        stopTracks(active.stream)
        if (capture.current !== active) return
        capture.current = null
        if (preview.current) preview.current.srcObject = null
        const duration = ((active.ended ?? performance.now()) - active.started) / 1000
        const blob = new Blob(chunks, { type: instance.mimeType || chunks[0]?.type || kind + '/webm' })
        if (blob.size && duration > 0) addClip(blob, kind, duration)
        else setError('לא התקבלה הקלטה. נסו להקליט שוב במשך כמה שניות.')
        setPhase('idle')
      }
      media.getTracks().forEach(track => track.addEventListener('ended', () => {
        if (capture.current === active) stop()
      }, { once: true }))
      instance.start(500)
      setSeconds(0)
      setPhase('recording')
    } catch (cause) {
      if (media) stopTracks(media)
      if (token !== request.current) return
      capture.current = null
      if (preview.current) preview.current.srcObject = null
      setPhase('idle')
      setError(cause instanceof DOMException && cause.name === 'NotAllowedError'
        ? 'כדי להקליט, אשרו גישה למיקרופון' + (kind === 'video' ? ' ולמצלמה' : '') + ' ונסו שוב.'
        : 'לא הצלחנו להתחיל להקליט. בדקו שהמכשיר מחובר ופנוי ונסו שוב.')
    }
  }

  const openStudio = (clip?: Clip) => {
    if (busy || editor.current || capture.current) return
    pauseAll()
    setError('')
    const takes = clipsRef.current.map(({ id, blob, name, kind, duration }) => ({ id, blob, name, kind, duration }))
    editor.current = { clip: takes.find(take => take.id === clip?.id) ?? null, takes, saved: new Set() }
    window.history.pushState({ hbStudio: true }, '', '#studio')
    setEditing(true)
  }

  useEffect(() => {
    const back = () => {
      if (!editor.current) return
      editor.current = null
      setEditing(false)
    }
    const message = (event: MessageEvent) => {
      const child = frame.current?.contentWindow
      const state = editor.current
      if (!state || !child || event.source !== child || event.origin !== window.location.origin) return
      const data = event.data
      if (data?.type === 'hb-studio-ready') {
        child.postMessage({ type: 'hb-studio-open', clip: state.clip, takes: state.takes }, window.location.origin)
      } else if (data?.type === 'hb-studio-close') {
        back()
        if (window.history.state?.hbStudio) window.history.back()
      } else if (data?.blob instanceof Blob && data.blob.size && data.blob.type.startsWith('video/')) {
        const name = (typeof data.name === 'string' && data.name || 'הקליפ שלי').replace(/\.(mp4|webm|mov)$/i, '')
        if (data.type === 'hb-studio-saved') {
          const duration = Number.isFinite(data.duration) && data.duration > 0 ? data.duration : 0
          const key = String(data.exportId ?? [name, data.blob.size, duration].join('|'))
          if (state.saved.has(key)) return
          state.saved.add(key)
          addClip(data.blob, 'video', duration, name)
        } else if (data.type === 'hb-studio-share') {
          void shareFile(data.blob, name).then(status => {
            if (frame.current?.contentWindow === child) child.postMessage({ type: 'hb-studio-share-result', status }, window.location.origin)
          })
        }
      }
    }
    window.addEventListener('message', message)
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('popstate', back)
    }
  }, [addClip])

  useEffect(() => {
    if (!editing) return
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = old }
  }, [editing])

  if (editing) return (
    <iframe ref={frame} title="סטודיו הקליפים" src="/studio/index.html"
      allow="camera; microphone; web-share; fullscreen; autoplay" allowFullScreen
      className="fixed inset-0 z-[100] h-full w-full border-0" style={{ height: '100dvh', background: BRAND.navy }} />
  )

  const clip = clips[Math.min(selected,Math.max(0,clips.length-1))]
  const move=(delta:number)=>{
    pauseAll()
    setSelected((clips.indexOf(clip)+delta+clips.length)%clips.length)
  }
  return <AppShell className="hb-rec">
    <BackHeader title="אולפן הקלטה">
      <button disabled={busy} className="hb-gold" onClick={()=>openStudio()}>
        <i className="hb-art movie" aria-hidden/>כניסה לסטודיו
      </button>
    </BackHeader>
    <div className="hb-booth">
      <section className="hb-panel hb-deck">
        <h2>מה נקליט?</h2>
        <div className="hb-choice">
          <button disabled={busy} aria-pressed={kind==='audio'} onClick={()=>{setKind('audio');setError('')}}><i className="hb-art mic" aria-hidden/>קול</button>
          <button disabled={busy} aria-pressed={kind==='video'} onClick={()=>{setKind('video');setError('')}}><i className="hb-art camera" aria-hidden/>וידאו</button>
        </div>
        <p className="hb-tip" role={error?'alert':'status'}>
          {error || (phase==='requesting'?'ממתינים לאישור גישה…':phase==='stopping'?'מכינים את ההקלטה…':recording?'בסיום לחצו על עצירה.':kind==='video'?'לפני שמצלמים ילדים, בקשו עזרה מהגננת.':'אפשר לשיר, לדבר או לנגן.')}
        </p>
        {phase==='requesting'
          ? <button className="hb-gold" onClick={()=>{request.current++;setPhase('idle')}}>ביטול</button>
          : <button className="hb-gold hb-start" data-record-action={recording?'stop':'start'} disabled={phase==='stopping'} onClick={recording?stop:start}>
            <i aria-hidden/>{recording?'עצירה':phase==='stopping'?'מסיימים…':'התחילו להקליט'}
          </button>}
        <button className="hb-more" onClick={()=>help.current?.showModal()} disabled={busy}><CircleHelp size={21}/>איך מקליטים?</button>
      </section>
      <section className="hb-monitor">
        <div className="hb-scene" data-filming={recording&&kind==='video'}>
          <CharacterCompanions characters={['V']} height={240} moment={recording?'listening':clips.length?'success':kind==='video'?'play':'idle'}/>
          {kind==='video'&&<video ref={preview} autoPlay muted playsInline aria-label="תצוגה מקדימה של המצלמה" hidden={!recording}/>}
          <span className="hb-cue">{recording?'מקליטים · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):busy?'עוד רגע…':clips.length?'ההקלטה מוכנה!':'מוכנים ליצור?'}</span>
        </div>
        <div className="hb-shelf">
          <button disabled={busy} onClick={()=>{setSelected(0);shelf.current?.showModal()}}><Headphones/>היצירות שלי ({clips.length})</button>
          {clip&&!busy?<button className="hb-gold" onClick={()=>openStudio(clips[0])}><Clapperboard/>לסטודיו</button>:
            <span aria-hidden className="hb-bars">{Array.from({length:45},(_,i)=><i key={i} style={{height:(20+(i*37)%80)+'%',animationDelay:-.09*i+'s'}}/>)}</span>}
        </div>
      </section>
    </div>
    <dialog ref={help} className="hb-pop">
      <h2>איך מקליטים?</h2>
      <p>בוחרים קול או וידאו ולוחצים על ״התחילו להקליט״. מבקשים מהגננת לאשר גישה למיקרופון או למצלמה.</p>
      <p>בסיום לוחצים על ״עצירה״. ב״יצירות שלי״ אפשר להקשיב ולהוריד את הקובץ. לוחצים על ״לסטודיו״ כדי ליצור ממנו קליפ.</p>
      <button className="hb-gold" onClick={()=>help.current?.close()}>הבנתי</button>
    </dialog>
    <dialog ref={shelf} className="hb-pop" onClose={pauseAll} aria-label="היצירות שלי">
      <div className="hb-row"><h2>היצירות שלי במפגש הזה</h2><button aria-label="סגירה" onClick={()=>shelf.current?.close()}><X/></button></div>
      {!clip?<p>כאן יופיעו ההקלטות והקליפים שלכם.</p>:
        <article key={clip.id} data-clip-id={clip.id} data-kind={clip.kind}>
          <div className="hb-row">
            {clips.length>1&&<button aria-label="היצירה הקודמת" onClick={()=>move(-1)}><ChevronRight/></button>}
            <strong>{clip.name}</strong>
            {clips.length>1&&<button aria-label="היצירה הבאה" onClick={()=>move(1)}><ChevronLeft/></button>}
          </div>
          {clip.kind==='video'?<video src={clip.url} controls playsInline preload="metadata"/>:<audio src={clip.url} controls preload="metadata"/>}
          <button className="hb-gold" data-edit-clip={clip.id} aria-label={'לסטודיו עם '+clip.name} onClick={()=>{shelf.current?.close();openStudio(clip)}}><Clapperboard/>לסטודיו</button>
          <div className="hb-row">
            <a href={clip.url} download={filename(clip.blob,clip.name)}><Download size={17}/>הורדה</a>
            <button onClick={async()=>{
              const result=await shareFile(clip.blob,clip.name)
              setShareHint(result==='unsupported'||result==='failed'?clip.id:null)
            }}><Share2 size={17}/>שיתוף</button>
            <button onClick={()=>{remove(clip);setSelected(0)}}><Trash2 size={17}/>מחיקה</button>
          </div>
          {shareHint===clip.id&&<p role="status">השיתוף הישיר לא זמין. הורידו את הקובץ ושתפו אותו מהמכשיר.</p>}
        </article>}
      <p>היצירות זמינות עד היציאה מהאולפן. הורידו אותן כדי לשמור במכשיר. שתפו בעזרת מבוגר.</p>
    </dialog>
  </AppShell>
}

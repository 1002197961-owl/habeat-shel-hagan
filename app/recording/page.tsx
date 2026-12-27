'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Clapperboard, Download, Share2, Trash2 } from 'lucide-react'
import { CharacterIntro } from '@/components/characters/CharacterCompanions'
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

const studioButton = 'inline-flex items-center justify-center gap-2 min-h-12 rounded-2xl border-2 border-yellow-100 bg-gradient-to-b from-yellow-200 to-amber-400 px-4 py-2 font-black text-indigo-950 shadow-[0_3px_0_#c8790a] disabled:opacity-50'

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

  return <AppShell bg="#fff8f0">
    <BackHeader title="אולפן הקלטה 🎤" bg={BRAND.orange} />
    <div className="p-4 space-y-3" dir="rtl">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Link href="/guide" className="inline-flex min-h-12 items-center rounded-xl bg-white px-3 py-2 text-base font-bold text-indigo-800 shadow-sm">🎬 איך מקליטים?</Link>
        <button disabled={busy} className={studioButton} onClick={() => openStudio()}><Clapperboard size={21} aria-hidden/>כניסה לסטודיו</button>
      </div>
      <CharacterIntro character="V" moment={recording ? 'listening' : clips.length ? 'success' : 'idle'}>
        <p className="text-base text-slate-800">
          {recording ? 'בסיום לחצו על עצירה.' : clips.length ? 'לחצו על ״לסטודיו״ כדי לקשט את ההקלטה ולהכין קליפ.' : 'בחרו קול או וידאו והתחילו להקליט. לפני שמצלמים ילדים, בקשו עזרה מהגננת.'}
        </p>
      </CharacterIntro>
      <div className="flex gap-2">
        <button disabled={busy} aria-pressed={kind === 'audio'} onClick={() => setKind('audio')} className="flex-1 rounded-xl p-3 font-bold" style={{ background: kind === 'audio' ? BRAND.pink : '#e5e7eb', color: BRAND.navy }}>🎙️ קול</button>
        <button disabled={busy} aria-pressed={kind === 'video'} onClick={() => setKind('video')} className="flex-1 rounded-xl p-3 font-bold" style={{ background: kind === 'video' ? '#5936be' : '#e5e7eb', color: kind === 'video' ? 'white' : BRAND.navy }}>🎬 וידאו</button>
      </div>
      {kind === 'video' && <video ref={preview} autoPlay muted playsInline aria-label="תצוגה מקדימה של המצלמה" className="w-full rounded-2xl bg-slate-900 object-contain" hidden={!recording} style={{ maxHeight: '33dvh' }}/>}
      <div className="rounded-2xl p-4 text-center text-white" style={{ background: BRAND.navy }}>
        <p className="text-lg font-bold" role="status">
          {recording ? '🔴 מקליטים · ' + seconds + ' שניות' : phase === 'requesting' ? 'ממתינים לאישור גישה…' : phase === 'stopping' ? 'מכינים את ההקלטה…' : clips.length ? clips[0].name : 'מוכנים ליצור?'}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          {!busy && clips[0] && <button className={studioButton + ' text-xl'} onClick={() => openStudio(clips[0])}><Clapperboard aria-hidden/>לסטודיו</button>}
          {phase === 'requesting'
            ? <button className="rounded-xl bg-white px-5 py-3 font-bold text-indigo-950" onClick={() => { request.current++; setPhase('idle') }}>ביטול</button>
            : <button data-record-action={recording ? 'stop' : 'start'} disabled={phase === 'stopping'} onClick={recording ? stop : start} className="rounded-xl px-5 py-3 font-black" style={{ background: recording ? '#c61e49' : clips.length ? '#fff' : '#50e796', color: recording ? 'white' : BRAND.navy }}>
              {recording ? '⏹ עצירה' : phase === 'stopping' ? 'מסיימים…' : '⏺ התחילו להקליט'}
            </button>}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-900 text-sm">{error}</p>}
      <h2 className="font-black text-lg" style={{ color: BRAND.navy }}>היצירות שלי במפגש הזה</h2>
      <p className="text-sm text-slate-700">היצירות זמינות כאן עד היציאה מהאולפן. הורידו אותן כדי לשמור במכשיר. שתפו בעזרת מבוגר.</p>
      {clips.map(clip => <article key={clip.id} data-clip-id={clip.id} data-kind={clip.kind} className="rounded-xl bg-white p-3 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <strong className="break-words min-w-0">{clip.name}</strong>
          <button className={studioButton + ' shrink-0'} disabled={busy} data-edit-clip={clip.id} aria-label={'לסטודיו עם ' + clip.name} onClick={() => openStudio(clip)}><Clapperboard size={20} aria-hidden/>לסטודיו</button>
        </div>
        {clip.kind === 'video'
          ? <video src={clip.url} controls playsInline preload="metadata" className="w-full max-h-64 rounded-lg bg-slate-900" />
          : <audio src={clip.url} controls preload="metadata" className="w-full" />}
        <div className="flex flex-wrap gap-2 font-bold text-sm">
          <a href={clip.url} download={filename(clip.blob, clip.name)} className="flex min-h-11 items-center gap-1 rounded-lg bg-indigo-700 text-white px-3"><Download size={17} aria-hidden/>הורדה</a>
          <button className="flex min-h-11 items-center gap-1 rounded-lg bg-indigo-100 text-indigo-950 px-3" onClick={async () => {
            const result = await shareFile(clip.blob, clip.name)
            setShareHint(result === 'unsupported' || result === 'failed' ? clip.id : null)
          }}><Share2 size={17} aria-hidden/>שיתוף</button>
          <button onClick={() => remove(clip)} className="flex min-h-11 items-center gap-1 rounded-lg bg-slate-100 px-3"><Trash2 size={17} aria-hidden/>מחיקה</button>
        </div>
        {shareHint === clip.id && <p role="status" className="text-sm text-indigo-950">השיתוף הישיר לא זמין. הורידו את הקובץ ושתפו אותו מהמכשיר.</p>}
      </article>)}
    </div>
  </AppShell>
}

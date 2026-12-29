'use client'
import { CharacterCompanions } from '@/components/characters/CharacterCompanions'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { BackHeader } from '@/components/layout/BackHeader'
import { NarrationReader } from '@/components/audio/NarrationReader'
import { useNarration } from '@/hooks/useNarration'
import { NARRATION } from '@/lib/narrationCatalog'

import { playMusic, stopMusic } from '@/lib/audio'
import { CATALOG_KEY, CATALOG_URL, DEMO_TRACKS, playableCatalogRow, getApprovedRecording, type LibraryTrack } from '@/lib/catalog'

export default function LibraryPage() {
  const [sounding,setSounding] = useState(false)
  const [playing,setPlaying] = useState<string|null>(null)
  const [catalog,setCatalog] = useState<LibraryTrack[]>(DEMO_TRACKS)
  const [source,setSource] = useState<'loading'|'live'|'fallback'>('loading')
  const [message,setMessage] = useState('')
  const narration = useNarration()
  const requestId = useRef(0)
  const request = useRef<AbortController|null>(null)
  const recording = useRef<HTMLAudioElement|null>(null)
  const objectUrl = useRef<string|null>(null)
  const stop = () => {
    requestId.current++; request.current?.abort(); request.current=null
    setSounding(false)
    stopMusic()
    if (recording.current) { recording.current.pause(); recording.current.removeAttribute('src'); recording.current.load(); recording.current=null }
    if (objectUrl.current) { URL.revokeObjectURL(objectUrl.current); objectUrl.current=null }
  }
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(),8000)
    fetch(`${CATALOG_URL}/rest/v1/song_catalog?select=*&published=eq.true&rights_status=eq.cleared&order=sort_order.asc`,{
      headers:{apikey:CATALOG_KEY},signal:controller.signal,
    }).then(async r => {if(!r.ok)throw new Error('catalog');return r.json()})
      .then((rows:unknown) => {
        if (!Array.isArray(rows)) throw new Error('catalog')
        const approved=rows.map(playableCatalogRow).filter((t):t is LibraryTrack => t!==null)
        setCatalog(approved); setSource('live')
      }).catch(() => {setSource('fallback')})
      .finally(() => clearTimeout(timeout))
    return () => {clearTimeout(timeout);controller.abort()}
  },[])
  useEffect(() => {
    const leave = () => {stop();setPlaying(null)}
    window.addEventListener('pagehide',leave)
    return () => {window.removeEventListener('pagehide',leave);stop()}
  },[])
  const toggle = async (track:LibraryTrack) => {
    const wasPlaying = playing===track.id
    stop(); narration.reset(); setPlaying(null); setMessage('')
    if(wasPlaying)return
    const current=requestId.current
    setPlaying(track.id)
    try {
      if(track.audio.kind==='builtin') {
        await playMusic(track.audio.id,() => {if(current===requestId.current){setPlaying(null);setSounding(false)}})
      } else {
        const controller = new AbortController();request.current=controller
        const url=await getApprovedRecording(track,controller.signal)
        if(current!==requestId.current){URL.revokeObjectURL(url);return}
        objectUrl.current=url
        const audio=new Audio(url);recording.current=audio
        audio.onended=() => {if(current===requestId.current){stop();setPlaying(null)}}
        audio.onerror=() => {if(current===requestId.current){stop();setPlaying(null);setMessage('השמע אינו זמין כרגע. נסו שוב.')}}
        await audio.play()
      }
      if(current===requestId.current)setSounding(true)
    } catch {
      if(current!==requestId.current)return
      stop();setPlaying(null);setMessage('לא הצלחנו להשמיע. בדקו את החיבור ואת עוצמת הקול ונסו שוב.')
    }
  }
  const [position,setPosition]=useState(0)
  const current=Math.min(position,Math.max(0,catalog.length-1))
  const track=catalog[current]
  const choose=(step:number)=>{
    stop();setPlaying(null);setMessage('');narration.reset()
    setPosition((current+step+catalog.length)%catalog.length)
  }
  return <AppShell className="hb-library">
    <BackHeader title="ספריית השירים" onBack={()=>{stop();narration.reset()}}>
      <a href="/familiar-songs.html" className="hb-gold">מנגנים שירים מוכרים</a>
    </BackHeader>
    <div className="hb-spread">
      <aside className="hb-monitor">
        <div className="hb-scene">
          <CharacterCompanions characters={['G']} height={220} moment={sounding?'play':narration.state.status==='playing'?'listening':'idle'}/>
          <span className="hb-cue">בחרו קטע והצטרפו לקצב</span>
        </div>
        <Link href="/guide" className="hb-pill">צפו בהדרכת הספרייה</Link>
      </aside>
      <div className="hb-panel hb-book">
        {track&&<>
          <div className="hb-switch">
            <button disabled={catalog.length<2} aria-label="לקטע הקודם" onClick={()=>choose(-1)}>›</button>
            <strong>{current+1} מתוך {catalog.length}</strong>
            <button disabled={catalog.length<2} aria-label="לקטע הבא" onClick={()=>choose(1)}>‹</button>
          </div>
          <section key={track.id} aria-label={track.title}>
            <h2><span aria-hidden>{track.emoji}</span> {track.title}</h2>
            <p>{track.audio.kind==='builtin'?'קטע אינסטרומנטלי מקורי':track.audio.format==='sung'?'הקלטת שירה':'קטע אינסטרומנטלי'} · {track.duration}</p>
            {!track.narrationId&&<p>{track.prompt}</p>}
            <button className="hb-gold" onClick={()=>toggle(track)} aria-label={(playing===track.id?'עצור ':'נגן ')+track.title}>
              {playing===track.id?'■ עצור':'▶ השמיעו לי'}
            </button>
            {track.narrationId&&<NarrationReader compact asset={NARRATION[track.narrationId]} player={narration} label={'ההסבר על '+track.title} beforePlay={()=>{stop();setPlaying(null);setMessage('')}}/>}
          </section>
        </>}
        {source==='fallback'&&<p className="hb-note">אין כרגע חיבור לקטלוג. שלושת קטעי ההתנסות זמינים במכשיר.</p>}
        {source==='live'&&!catalog.length&&<p role="status">עדיין אין שירים מאושרים להשמעה.</p>}
        {message&&<p role="status">{message}</p>}
      </div>
    </div>
  </AppShell>
}

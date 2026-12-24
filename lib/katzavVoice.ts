// Reuse complete phrases from the garden's own Hebrew narration. These boundaries
// include breath room, measured from the decoded files, not guessed TTS timing.
export const phrases = {
  colors: ['color-parade-voice', 2.52, 4.74, 'כל צבע מקבל צליל.'],
  listen: ['garden-hello-voice', 2.84, 4.03, 'בואו נקשיב.'],
  join: ['garden-hello-voice', 5.26, 6.89, 'ונצטרף לקצב!'],
  try: ['rain-dance-voice', 3.90, 5.00, 'בואו ננסה!'],
} as const
type Line = keyof typeof phrases
type Mouth = (readLevel: (() => number) | null) => void

export class KatzavVoice {
  private context?: AudioContext
  private loading?: Promise<void>
  private controller = new AbortController()
  private buffers = new Map<string, AudioBuffer>()
  private active?: AudioBufferSourceNode
  private pending = [...new Set(Object.values(phrases).map(p => p[0]))].map(async id => {
    try {
      const r = await fetch('/audio/' + id + '.mp3', {signal: this.controller.signal})
      if (r.ok) return {id, bytes: await r.arrayBuffer()}
    } catch { /* An offline lesson must still accept drums. */ }
  })

  constructor(private mouth: Mouth, private caption: (line: string) => void) {}

  async prepare(ctx: AudioContext) {
    this.context = ctx
    this.loading ??= Promise.all(this.pending.map(async request => {
      const clip = await request
      if (!clip || this.controller.signal.aborted) return
      try {
        const buffer = await ctx.decodeAudioData(clip.bytes)
        if (!this.controller.signal.aborted) this.buffers.set(clip.id, buffer)
      } catch { /* Visual cues remain available. */ }
    })).then(() => {})
    let deadline: ReturnType<typeof setTimeout> | undefined
    await Promise.race([this.loading,new Promise<void>(resolve => { deadline=setTimeout(resolve,1800) })])
    clearTimeout(deadline)
  }
  stop() {
    const node=this.active
    if (!node) return
    this.active=undefined
    node.onended=null
    try { node.stop() } catch { /* ended */ }
    node.disconnect()
    this.mouth(null)
    this.caption('')
  }
  say(key: Line) {
    this.stop()
    const [src,start,end,text] = phrases[key]
    const buffer=this.buffers.get(src), ctx=this.context
    if (!buffer || !ctx || ctx.state!=='running' || this.controller.signal.aborted || end>buffer.duration) return 0
    const node=ctx.createBufferSource()
    this.active=node
    node.buffer=buffer
    node.connect(ctx.destination)
    const at=ctx.currentTime, data=buffer.getChannelData(0)
    node.onended=()=>{ if(this.active===node) this.stop() }
    try { node.start(at,start,end-start) }
    catch { this.stop(); return 0 }
    this.caption(text)
    // Envelope follower on decoded narration only. Never use microphone data.
    this.mouth(() => {
      const pos=(ctx.currentTime-at+start)*buffer.sampleRate
      const until=Math.min(Math.ceil(pos+.035*buffer.sampleRate), data.length)
      const i0=Math.max(0,Math.floor(pos-.016*buffer.sampleRate))
      let sum=0
      for(let i=i0; i<until; i+=4) sum+=data[i]*data[i]
      return Math.min(1,Math.sqrt(sum*4/Math.max(1,until-i0))*5.6)
    })
    return Math.round((end-start)*1000)
  }
  destroy() {
    this.controller.abort()
    this.stop()
    this.buffers.clear()
  }
}

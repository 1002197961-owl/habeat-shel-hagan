// Original Pulse MP3s supplied by Ravit. Cue times are seconds in the decoded
// originals. Keep the files intact and skip only the silent heads and tails.
export const phrases = {
  hint:      ['01-pulse-hint',       .655, 2.24, 'כאן, בעיגול.',         .71, [.74,1.34]],
  together:  ['02-pulse-retry',      .605, 3.11, 'ננסה פעם אחת יחד.',    .84, [.68,1.33,1.69,2.32]],
  single:    ['03-pulse-success',    .695, 2.13, 'נגעת פעם אחת.',       1.45, [.78,1.25,1.57]],
  signature: ['04-pulse-signature',  .55,   .99, 'טוּם!',                .46, [.59]],
} as const
type Line = keyof typeof phrases
type Mouth = (readLevel: (() => number) | null, round?: () => number) => void
type Playback = { node: AudioBufferSourceNode, gain: GainNode }
const ids = Object.values(phrases).map(p => p[0])
export class KatzavVoice {
  private context?: AudioContext
  private loading?: Promise<void>
  private controller = new AbortController()
  private buffers = new Map<string, AudioBuffer>()
  private active?: Playback
  private pending = ids.map(async id => {
    try {
      const r = await fetch('/audio/katzav/' + id + '.mp3', {signal: this.controller.signal})
      if (r.ok) return {id, bytes: await r.arrayBuffer()}
    } catch { /* An offline lesson must still accept drums. */ }
  })

  constructor(private mouth: Mouth, private caption: (line: string) => void, private word: (i: number) => void = () => {}) {}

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
    const playing=this.active
    if (!playing) return
    this.active=undefined
    const {node,gain}=playing
    node.onended=null
    try { node.stop() } catch { /* ended */ }
    node.disconnect()
    gain.disconnect()
    this.mouth(null)
    this.caption('')
    this.word(-1)
  }
  say(key: Line) {
    this.stop()
    const [src,start,end,text,volume,words] = phrases[key]
    const buffer=this.buffers.get(src), ctx=this.context
    if (!buffer || !ctx || ctx.state!=='running' || this.controller.signal.aborted || end>buffer.duration) return 0
    const node=ctx.createBufferSource(), gain=ctx.createGain()
    this.active={node,gain}
    node.buffer=buffer
    gain.gain.value=volume
    node.connect(gain)
    gain.connect(ctx.destination)
    const at=ctx.currentTime, data=buffer.getChannelData(0)
    node.onended=()=>{ if(this.active?.node===node) this.stop() }
    try { node.start(at,start,end-start) }
    catch { this.stop(); return 0 }
    this.caption(text)
    let wordIndex=-1
    const position=()=>ctx.currentTime-at+start
    // The actor samples a single audio clock for lips and word emphasis.
    this.mouth(() => {
      const time=position()
      let current=-1
      while(current+1<words.length && time>=words[current+1])current++
      if(current!==wordIndex){wordIndex=current;this.word(current)}
      const pos=time*buffer.sampleRate
      const until=Math.min(Math.ceil(pos+.028*buffer.sampleRate), data.length)
      const i0=Math.max(0,Math.floor(pos-.018*buffer.sampleRate))
      let sum=0
      for(let i=i0; i<until; i+=4) sum+=data[i]*data[i]
      const level=Math.min(1,Math.sqrt(sum*4/Math.max(1,until-i0))*volume*6)
      // Closed lips at the end of "tum" and around the consonants in "pa'am".
      if(key==='signature' && time>.833) return 0
      if(key==='together' && ((time>1.295 && time<1.36)||(time>1.636 && time<1.70))) return 0
      if(key==='single' && ((time>1.208 && time<1.282)||(time>1.527 && time<1.575))) return 0
      return level
    },()=>{
      // Rounded /u/ in "tum" and "ba'igul".
      const t=position()
      if(key==='signature') return Math.max(0,Math.min(1,(t-.63)*18,(.865-t)*18))
      if(key==='hint') return Math.max(0,Math.min(1,(t-1.745)*14,(2.06-t)*16))
      return 0
    })
    return Math.round((end-start)*1000)
  }
  destroy() {
    this.controller.abort()
    this.stop()
    this.buffers.clear()
  }
}

// Original, verbatim Hebrew voice pack. Timings are seconds in the untrimmed files.
// Mouth cues are approximate articulation guides, blended against the recorded energy.
function line(id,start,end,text,gain,words,articulation='') {
  const file=id+'.mp3'
  const folder=id.includes('-pulse-')?'katzav':'band'
  const poses=articulation.split(' ').filter(Boolean).map(pair=>{
    const [ms,name]=pair.split(':')
    return [Number(ms)/1000,name]
  })
  return {file,url:'/audio/'+folder+'/'+file,start,end,text,gain,words,poses}
}
export const bandLines={
  R:{
    hint:line('01-pulse-hint',.655,2.24,'כאן, בעיגול.',.71,[.74,1.34],
      '730:KG 900:AA 1150:DNT 1340:Seal 1430:EE 1580:II 1720:KG 1860:UU 2100:L'),
    retry:line('02-pulse-retry',.605,3.11,'ננסה פעם אחת יחד.',.84,[.68,1.33,1.69,2.32],
      '690:DNT 800:EE 910:DNT 1010:AA 1110:SZ 1200:EE 1320:Seal 1410:AA 1650:Seal 1740:AA 1900:HXR 2040:AA 2180:DNT 2360:II 2470:AA 2680:HXR 2820:AA 3010:DNT'),
    success:line('03-pulse-success',.695,2.13,'נגעת פעם אחת.',1.45,[.78,1.25,1.57],
      '778:DNT 846:AA 930:KG 1050:AA 1170:DNT 1243:Seal 1340:AA 1550:Seal 1625:AA 1788:HXR 1910:AA 2060:DNT'),
    signature:line('04-pulse-signature',.55,.99,'טוּם!',.46,[.59],
      '590:DNT 680:UU 790:UU 850:Seal')
  },
  G:{
    hint:line('05-resonance-hint',.776,2.76,'היד עוברת על המיתר.',1.07,[.843,1.393,1.815,1.932],
      '845:HXR 905:AA 984:II 1075:AA 1264:DNT 1390:OO 1500:FV 1560:EE 1630:HXR 1710:EE 1785:DNT 1830:AA 1900:L 1960:AA 2020:Seal 2100:EE 2200:II 2280:DNT 2440:AA 2560:HXR'),
    retry:line('06-resonance-retry',.732,2.82,'ננסה תנועה קטנה יותר.',1.36,[.799,1.372,1.846,2.236],
      '790:DNT 869:EE 960:DNT 1060:AA 1160:SZ 1260:EE 1370:DNT 1435:DNT 1530:UU 1690:AA 1846:KG 1915:DNT 1990:AA 2070:DNT 2160:AA 2240:II 2320:OO 2400:DNT 2520:EE 2640:HXR'),
    success:line('07-resonance-success',.687,2.955,'פרטת פעם אחת והקשבת.',.99,[.745,1.215,1.463,2.156],
      '745:Seal 817:AA 886:HXR 940:DNT 1010:AA 1140:DNT 1215:Seal 1310:AA 1435:Seal 1520:AA 1630:HXR 1765:AA 1930:DNT 2156:FV 2210:EE 2300:II 2370:KG 2470:SH 2580:AA 2710:FV 2800:DNT'),
    signature:line('08-resonance-signature',0,.8,'',3.1,[])
  },
  M:{
    hint:line('09-flow-hint',.724,4.14,'העיגול מסמן את הקליד.',.84,[.79,1.82,2.947,3.181],
      '790:HXR 872:AA 1030:II 1170:KG 1350:UU 1480:UU 1580:L 1820:Seal 1940:EE 2065:SZ 2240:AA 2380:Seal 2520:EE 2660:DNT 2980:EE 3110:DNT 3190:HXR 3300:AA 3430:KG 3540:L 3670:II 3850:II 3970:DNT'),
    retry:line('10-flow-retry',.704,3.851,'נקשיב ואז ננסה שוב.',.8,[.77,2.1,2.66,3.37],
      '770:DNT 855:AA 956:KG 1070:SH 1230:II 1360:II 1500:FV 2100:FV 2210:EE 2350:AA 2515:SZ 2660:DNT 2750:EE 2840:DNT 2950:AA 3070:SZ 3220:EE 3370:SH 3540:UU 3710:FV'),
    success:line('11-flow-success',.73,2.86,'מצאת את הקליד עם העיגול.',.69,[.815,1.308,1.457,1.798,1.949],
      '815:Seal 895:AA 1010:SZ 1135:AA 1240:DNT 1320:EE 1400:DNT 1470:AA 1540:KG 1600:L 1680:II 1760:DNT 1830:II 1915:Seal 1980:AA 2110:II 2230:KG 2390:UU 2530:UU 2660:L'),
    signature:line('12-flow-signature',0,.5,'',3.9,[])
  },
  V:{
    hint:line('13-voice-hint',.828,3.3,'אפשר לפתוח את הפה כך.',.66,[.888,1.3,1.785,1.942,2.8],
      '895:EE 976:FV 1045:SH 1160:AA 1250:HXR 1300:L 1355:II 1410:FV 1480:DNT 1570:OO 1650:AA 1735:HXR 1815:EE 1900:DNT 2010:AA 2098:Seal 2152:Seal 2260:EE 2450:EE 2800:KG 2940:AA 3110:HXR'),
    retry:line('14-voice-retry',.746,3.69,'אפשר להקשיב ולנסות שוב.',.65,[.81,1.205,2.428,3.16],
      '820:EE 903:FV 969:SH 1070:AA 1150:HXR 1210:L 1280:EE 1390:AA 1460:KG 1540:SH 1660:II 1840:FV 2430:FV 2490:EE 2560:L 2640:EE 2700:DNT 2790:AA 2870:SZ 2960:OO 3080:DNT 3180:SH 3350:UU 3520:FV'),
    success:line('15-voice-success',.719,2.69,'נתת מקום לקול שלך.',.67,[.811,1.235,1.783,2.17],
      '811:DNT 890:AA 978:DNT 1060:AA 1180:DNT 1240:Seal 1340:AA 1460:KG 1590:OO 1710:Seal 1790:L 1860:AA 1930:KG 2030:OO 2110:L 2180:SH 2260:EE 2350:L 2440:HXR 2510:AA'),
    signature:line('16-voice-signature',.764,1.325,'מְמְמְ…',.96,[.845],'845:Seal 1210:Seal')
  },
  all:{
    sync:line('17-bandsync-line',.683,1.998,'בואו ננסה יחד.',.54,[.743,1.029,1.418],
      '743:Seal 826:OO 940:UU 1029:DNT 1100:EE 1165:DNT 1220:AA 1280:SZ 1360:EE 1430:II 1515:AA 1640:HXR 1760:AA 1850:DNT')
  }
}

function poseAt(poses,t) {
  if (!poses.length) return {}
  for (let i=1;i<poses.length;i++) {
    const [b,to]=poses[i]
    if (t>b) continue
    const [a,from]=poses[i-1]
    if (from===to) return {[from]:1}
    const u=Math.max(0,(t-a)/(b-a)), weight=u*u*(3-2*u)
    return {[from]:1-weight,[to]:weight}
  }
  return {[poses[poses.length-1][1]]:1}
}

export function createBandVoice({onFrame=()=>{},onCaption=()=>{},onEnd=()=>{}}={}) {
  const lifetime=new AbortController()
  const downloads=new Map()
  const buffers=new Map()
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  let active=null, owned=null
  function load(url) {
    if (!downloads.has(url)) {
      downloads.set(url,fetch(url,{signal:lifetime.signal}).then(response=>{
        if (!response.ok) throw new Error('Audio unavailable')
        return response.arrayBuffer()
      }).catch(error=>{ downloads.delete(url); throw error }))
    }
    return downloads.get(url)
  }
  async function warm(role) {
    if (lifetime.signal.aborted || !bandLines[role]) return
    await Promise.allSettled(Object.values(bandLines[role]).map(item=>load(item.url)))
  }
  function finish(entry,reason) {
    if (!entry || active!==entry) return
    active=null
    const {role,kind,node,gain,frame}=entry
    if (frame!=null) cancelAnimationFrame(frame)
    if (node) {
      node.onended=null
      if (reason!=='ended') try { node.stop() } catch { /* Not started yet. */ }
      node.disconnect()
      gain?.disconnect()
    }
    onFrame(role,{talk:0,rounded:0,shapes:{},speaking:false,kind})
    onCaption('',-1,role)
    onEnd(role,reason)
    entry.cancel()
  }
  function stop() { finish(active,'stop') }

  async function play(role,kind,context) {
    const clip=bandLines[role]?.[kind]
    if (!clip?.url || lifetime.signal.aborted) return 0
    stop()
    const entry={role,kind}
    active=entry
    const cancelled=new Promise(resolve=>{entry.cancel=()=>resolve(null)})
    let timer
    const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3500)})
    try {
      const ctx=context ?? (owned ??= new (globalThis.AudioContext||globalThis.webkitAudioContext)())
      const ready=ctx.state==='running' ? Promise.resolve() : ctx.resume()
      const data=buffers.get(clip.url) ?? load(clip.url).then(bytes=>ctx.decodeAudioData(bytes.slice(0)))
      const result=await Promise.race([Promise.all([ready,data]),cancelled,timeout])
      if (active!==entry) return 0
      if (!result || ctx.state!=='running') {finish(entry,'error');return 0}
      const buffer=result[1]
      buffers.set(clip.url,buffer)
      const duration=Math.min(buffer.duration,clip.end)-clip.start
      if (!(duration>0)) throw new Error('Empty recording')
      const node=entry.node=ctx.createBufferSource()
      const gain=entry.gain=ctx.createGain()
      node.buffer=buffer
      gain.gain.value=clip.gain
      node.connect(gain)
      gain.connect(ctx.destination)
      const pcm=buffer.getChannelData(0), rate=buffer.sampleRate
      let word=-2
      const at=ctx.currentTime
      node.onended=()=>finish(entry,'ended')
      node.start(at,clip.start,duration)
      // A single audio clock drives both the mouth and the highlighted word.
      function tick() {
        if (active!==entry) return
        const t=ctx.currentTime-at+clip.start
        let index=-1
        while (t>=clip.words[index+1]) index++
        if (index!==word) {
          word=index
          onCaption(clip.text,word,role)
          if (active!==entry) return
        }
        const speaking=!!clip.text
        let shapes={}, talk=0, rounded=0
        if (speaking && !motion?.matches) {
          const begin=Math.max(0,Math.floor((t-.018)*rate)), end=Math.min(pcm.length,Math.ceil((t+.024)*rate))
          let sum=0
          for (let i=begin;i<end;i+=4) sum+=pcm[i]*pcm[i]
          const level=Math.min(1,Math.sqrt(sum*4/Math.max(1,end-begin))*clip.gain*6)
          if (level>.025) {
            shapes=poseAt(clip.poses,t)
            talk=level*Math.max(0,1-(shapes.Seal||0)*1.45)
            rounded=(shapes.UU||0)+(shapes.OO||0)
          }
        }
        onFrame(role,{talk,rounded,shapes,speaking,kind})
        if (active===entry) entry.frame=requestAnimationFrame(tick)
      }
      tick()
      return Math.round(duration*1000)
    } catch {
      finish(entry,'error')
      return 0
    } finally {clearTimeout(timer)}
  }

  function destroy() {
    lifetime.abort()
    stop()
    downloads.clear()
    buffers.clear()
    if (owned && owned.state!=='closed') owned.close().catch(()=>{})
    owned=null
  }
  return {play,warm,stop,destroy,get playing(){return !!active},get role(){return active?.role ?? null}}
}

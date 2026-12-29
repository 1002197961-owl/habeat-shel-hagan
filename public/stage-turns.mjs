// One response belongs to one active invitation. There is no timer in a turn.
// The band collects instrument choices, never microphone samples or names.
export const order=['R','G','V','M']
export function createTurn(role,index,film=null,kind='hint'){
  return {role,index,film,kind,remaining:film==='chime'?2:1}
}
export function respond(turn,role,index,source,mic) {
  if(!turn||turn.role!==role)return 'other'
  if(turn.index!==index&&!(role==='R'&&turn.film))return 'near'
  // A child without a microphone can answer with a touch and hear the hum.
  // It must never create an assertion that a human voice was recognised.
  if(role==='V'&&source!=='instrument')return mic?'example':'touch-hum'
  if(turn.remaining>1){turn.remaining--;return 'again'}
  if(turn.film==='listen')return 'listen'
  if(turn.film==='chime')return 'chime'
  return 'match'
}
export function createChorus(){
  const parts=new Map()
  return {
    add(role,note) {
      if(!order.includes(role)||parts.has(role))return false
      // Reuse the band's vocal sound for the finale, never the child's pitch.
      parts.set(role,role==='V'?null:note)
      return true
    },
    next(){return order.find(id=>!parts.has(id))},
    get complete(){return parts.size===order.length},
    score(){
      if(parts.size!==order.length)return []
      return [...Array.from(parts,([role,note])=>({[role]:note})),Object.fromEntries(parts)]
    }
  }
}

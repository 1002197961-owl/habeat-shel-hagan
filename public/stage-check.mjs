import {stagePads} from './stage-input.mjs'

// R is an index into the calibrated pad order. Orange is the legacy ID for red.
// G/M are raw MIDI note numbers. V is the detector's nearest semitone.
const pads={
  green:'ירוק',orange:'אדום',yellow:'צהוב',pink:'ורוד',purple:'סגול',
  blue:'תכלת 1','blue-left-inner':'תכלת 2',
  'blue-right-inner':'תכלת 3','blue-right-outer':'תכלת 4'
}

function describe(role,index) {
  if (!Number.isInteger(index) || index<0 || index>127) return null
  switch(role) {
    case 'R': {
      const pad=pads[stagePads[index]]
      return pad ? 'תופים · פד '+pad : null
    }
    case 'G': return 'גיטרה · תו '+index
    case 'M': return 'קלידים · תו '+index
    case 'V': return 'צליל רציף · כ־'+Math.round(440*2**((index-69)/12))+' הרץ'
    default: return null
  }
}

// A passive view. Only the existing sensor controller can grant access or
// report a validated event. An active permission alone never counts as a note.
export function createStageCheck(root=document) {
  const dialog=root.getElementById('settings')
  function row(name,prompt) {
    const base='check-'+name
    const last=root.getElementById(base+'-last')
    const count=root.getElementById(base+'-count')
    let active=false, total=0
    function clear() {
      total=0
      count.textContent='0'
      last.textContent=active ? prompt : 'כבוי'
    }
    return {
      clear,
      update(enabled) {
        if(active===enabled)return
        active=enabled
        clear()
      },
      add(text) {
        if(!active)return false
        last.textContent=text
        count.textContent=String(++total)
        return true
      }
    }
  }
  const midiRow=row('midi','נגנו צליל בכלי המחובר')
  const micRow=row('mic','זמזמו צליל ואז עצרו')
  return {
    state({mic,midi}) {
      midiRow.update(midi===true)
      micRow.update(mic===true)
    },
    note(role,index) {
      if(!dialog.open)return false
      const message=describe(role,index)
      if(!message)return false
      return (role==='V'?micRow:midiRow).add(message)
    },
    reset() {
      midiRow.clear()
      micRow.clear()
    }
  }
}

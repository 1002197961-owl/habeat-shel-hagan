// The recorded song keeps its five pitches. The mat can be played as a
// movement part (three adjacent keys or a walk along the entire mat).
const matColors=['#ff5c9b','#fb9b55','#ffd84d','#8ade79','#f58dc8','#ffc859','#77ead1','#65a8ff','#c18bff','#f57b7b','#85caff','#baee71','#a994f9','#f6c66a']
export function matLayout(count){
 const first={3:6,5:5,14:1}[count]
 if(!first)throw new RangeError('Unknown mat layout')
 return Array.from({length:count},(_,index)=>({number:first+index,color:matColors[first+index-1]}))
}
export function matIndex(count,note){
 if(count===3)return [0,0,1,2,2][note.n]
 if(count===14){
  // Change register only at the start of a new two-phrase section.
  return [0,4,9,9][Math.floor(note.t/16)]+note.n
 }
 return note.n
}
export function matMidiIndex(count,midi){
 const degree=[0,2,4,5,7,9,11].indexOf(midi%12)
 if(degree<0)return -1
 if(count===14)return (Math.floor(midi/12)-5)*7+degree
 return degree-(count===3?1:0)
}

// Physical targets change by phrase. The score still supplies the pitch and duration.
export function instrumentIndex(role,count,note){
 if(role==='M')return matIndex(count,note)
 if(count===3)return [0,0,1,2,2][note.n]
 if(count===5)return note.n
 if(count!==(role==='R'?9:8))throw new RangeError('Unknown instrument layout')
 return note.n+(note.t>=16&&note.t<48?count-5:0)
}

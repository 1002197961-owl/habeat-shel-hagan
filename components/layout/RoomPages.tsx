'use client'
import {useLayoutEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'

// Keep controls mounted across pages so open panels and selections survive navigation.
export function RoomPages({children}:{children:React.ReactNode}){
 const host=useRef<HTMLDivElement>(null)
 const [page,go]=useState(0)
 const [total,count]=useState(1)
 useLayoutEffect(()=>{
  const node=host.current
  if(!node)return
  let frame=0
  function arrange(){
   if(!node)return
   const parts=Array.from(node.children) as HTMLElement[]
   const groups:HTMLElement[][]=[[]]
   const height=node.clientHeight
   let used=0
   for(const child of parts){
    child.removeAttribute('data-page-off')
    child.style.removeProperty('zoom')
    const size=child.offsetHeight
    if(used&&used+size>height){groups.push([]);used=0}
    groups[groups.length-1].push(child)
    if(size>height&&height>0)child.style.setProperty('zoom',String((height-4)/size))
    used+=size+12
   }
   const index=Math.min(page,groups.length-1)
   groups.forEach((group,n)=>group.forEach(el=>{if(n!==index)el.setAttribute('data-page-off','')}))
   count(groups.length)
   if(index!==page)go(index)
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(arrange)}
  const resize=new ResizeObserver(schedule)
  const change=new MutationObserver(schedule)
  resize.observe(node)
  change.observe(node,{childList:true,subtree:true,characterData:true})
  document.fonts.ready.then(schedule)
  arrange()
  return ()=>{resize.disconnect();change.disconnect();cancelAnimationFrame(frame)}
 },[page,children])
 return <div className="hb-panel hb-pages">
  <div ref={host} className="hb-stack">{children}</div>
  {total>1&&<div className="hb-switch">
   <button type="button" aria-label="לעמוד הקודם" onClick={()=>go((page+total-1)%total)}><ChevronRight/></button>
   <strong aria-live="polite">{page+1} מתוך {total}</strong>
   <button type="button" aria-label="לעמוד הבא" onClick={()=>go((page+1)%total)}><ChevronLeft/></button>
  </div>}
 </div>
}

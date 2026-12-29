'use client'
import {useLayoutEffect,useRef} from 'react'
import { cn } from '@/lib/utils'
import '../../public/ensemble.css'

interface AppShellProps {
  children: React.ReactNode
  bg?: string
  className?: string
}

export function AppShell({ children, className }:AppShellProps) {
  const inside=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const el=inside.current
    if(!el)return
    let frame=0
    const fit=()=>{
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        if(!el.isConnected)return
        const content=el.querySelector<HTMLElement>('.hb-questions,.hb-result,.hb-book,.hb-deck')
        if(!content)return
        content.style.removeProperty('zoom')
        const room=el.getBoundingClientRect().bottom
        for(let i=0;i<4;i++){
          const box=content.getBoundingClientRect()
          const factor=Math.min(1,content.clientHeight/Math.max(1,content.scrollHeight),(room-box.top)/Math.max(1,box.height))
          if(factor>.995)break
          const prev=Number(content.style.getPropertyValue('zoom'))||1
          content.style.setProperty('zoom',String(Math.max(.45,prev*factor*.985)))
        }
      })
    }
    const resize=new ResizeObserver(fit)
    resize.observe(el)
    const mutations=new MutationObserver(fit)
    mutations.observe(el,{childList:true,subtree:true,characterData:true})
    document.fonts.ready.then(fit)
    fit()
    return ()=>{cancelAnimationFrame(frame);resize.disconnect();mutations.disconnect()}
  },[])
  return <main dir="rtl" className={cn('hb-room',className)}>
    <div ref={inside} className="hb-inside">{children}</div>
  </main>
}

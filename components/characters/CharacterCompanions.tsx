'use client'
import { useEffect, useRef } from 'react'
import type { StaticCharacterId } from '@/lib/staticCharacters'

type Musician = StaticCharacterId | 'V'
type Moment = 'idle' | 'listening' | 'play' | 'success'
type Artist = { act: (pose:string, duration:number)=>void; reset:()=>void; destroy:()=>void }

function Companion({role, height, live, moment}: {role:Musician; height:number; live:boolean; moment:Moment}) {
  const host=useRef<HTMLSpanElement>(null)
  const artist=useRef<Artist|null>(null)
  const current=useRef(moment)
  const show=(actor:Artist,pose:Moment)=>{
    if(pose==='idle')actor.reset()
    else actor.act(pose==='listening'?'wait':pose,pose==='success'?1010:680)
  }
  useEffect(()=>{
    current.current=moment
    if(artist.current)show(artist.current,moment)
  },[moment])
  useEffect(()=>{
    const node=host.current
    if(!live||!node)return
    let disposed=false
    const url='/band-actor.mjs'
    import(/* webpackIgnore: true */ url).then(({mountArtist})=>{
      if(disposed)return
      const player:Artist=mountArtist(node,role)
      artist.current=player
      show(player,current.current)
    }).catch(()=>{ /* Keep the matching still if the rig is unavailable. */ })
    return ()=>{disposed=true;artist.current?.destroy();artist.current=null}
  },[role,live])
  return <span data-companion={role} className="relative block min-w-0 shrink" style={{width:height*(role==='R'?1.25:1),height}}>
    <img alt="" src={'/assets/characters/rig/'+role+'.webp'} className="w-full h-full object-contain" draggable={false}/>
    {live&&<span className="absolute inset-0" ref={host}/>}
  </span>
}

/** Quiet group portraits share the live stage's meshes. Solo guides follow the active task. */
export function CharacterCompanions({ characters = ['R','G','V','M'], height = 88, moment='idle' }: {
  characters?: readonly Musician[]; height?: number; moment?:Moment
}) {
  return <div dir="ltr" data-character-companions className="flex items-end justify-center pointer-events-none select-none" aria-hidden="true">
    {characters.map(role => <Companion role={role} height={height} key={role} live={characters.length===1} moment={moment} />)}
    <style>{'[data-companion]:has([data-live-character])>img{visibility:hidden}'}</style>
  </div>
}

export function CharacterIntro({ character, children, moment }: {
  character: Musician; children: React.ReactNode; moment?:Moment
}) {
  return <div className="flex items-center gap-3 rounded-2xl bg-white p-3" data-character-intro>
    <div className="shrink-0"><CharacterCompanions characters={[character]} height={90} moment={moment}/></div>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
}

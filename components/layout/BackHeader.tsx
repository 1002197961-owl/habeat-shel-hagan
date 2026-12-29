'use client'

import Link from 'next/link'
import { PilotIcon } from '@/components/ui/PilotIcon'
import { WAVE_COLORS } from '@/lib/constants'

interface BackHeaderProps {
  title: string
  bg?: string
  backHref?: string
  onBack?: () => void
  children?: React.ReactNode
}

export function BackHeader({title,backHref='/',onBack,children}:BackHeaderProps){
  return <header dir="rtl" className="hb-header">
    <div className="hb-logo" aria-hidden="true">
      <b>הביט</b><strong>של הגן</strong>
      <span>{Array.from({length:18},(_,i)=><i key={i} style={{background:WAVE_COLORS[i%6],height:Math.round(35+55*Math.sin(i*Math.PI/17))+'%',animationDelay:-.17*i+'s'}}/>)}</span>
    </div>
    <h1>{title.replace(/\s*[\u{1F300}-\u{1FAFF}⭐].*$/u,'')}</h1>
    {children}
    <Link href={backHref} onClick={onBack} aria-label="חזרה" className="hb-back">
      <PilotIcon name={backHref==='/'?'home':'back'} size={32}/>
      <span>{backHref==='/'?'לבית':'חזרה'}</span>
    </Link>
  </header>
}

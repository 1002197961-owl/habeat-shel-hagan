'use client'

import { useEffect, useState } from 'react'
import { SavedCalibration } from '@/components/home/SavedCalibration'
import { CharacterCompanions } from '@/components/characters/CharacterCompanions'
import { NAV_SCREENS, WAVE_COLORS } from '@/lib/constants'
import { Film, Drama } from 'lucide-react'
import './welcome.css'

const group = ['G', 'V', 'R', 'M'] as const
const icons = [[21,33,348,335],[715,42,340,309],[49,701,283,359],[356,712,344,342]]

function Sticker({index}:{index:number}){
  const [x,y,w,h]=icons[index], size=Math.max(w,h)
  return <i aria-hidden="true" style={{
    backgroundSize: (144800/size)+'% '+(108600/size)+'%',
    backgroundPosition: ((x-(size-w)/2)*100/(1448-size))+'% '+((y-(size-h)/2)*100/(1086-size))+'%',
    clipPath:'inset('+((size-h)*50/size)+'% '+((size-w)*50/size)+'%)'
  }}/>
}

function WelcomeBand(){
  const [beat,setBeat]=useState(-1)
  useEffect(()=>{
    const quiet=matchMedia('(prefers-reduced-motion: reduce)')
    let timer:number
    const update=()=>{
      window.clearInterval(timer)
      if(document.hidden||quiet.matches){setBeat(-1);return}
      setBeat(0)
      timer=window.setInterval(()=>setBeat(n=>(n+1)%10),1100)
    }
    update()
    quiet.addEventListener('change',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      window.clearInterval(timer)
      quiet.removeEventListener('change',update)
      document.removeEventListener('visibilitychange',update)
    }
  },[])
  return <div className="welcome-band" dir="ltr" aria-hidden="true">
    {group.map((role,i)=><div key={role}>
      <CharacterCompanions height={210} characters={[role]}
        moment={beat===6?'success':beat===3-i||beat===8?'play':'idle'} />
    </div>)}
  </div>
}

export default function HomePage(){
  const [play,...other]=NAV_SCREENS
  return <main dir="rtl" className="welcome">
    <SavedCalibration/>
    <div className="welcome-sky" aria-hidden="true">
      {Array.from({length:18},(_,i)=><i key={i} style={{left:3+(i*29)%94+'%',top:4+(i*17)%58+'%',animationDelay:-i*.43+'s'}}/>)}
    </div>
    <header className="welcome-top">
      <a href="/stage" aria-label="לבמה עם להקת הביט"><Drama aria-hidden="true"/><span>לבמה</span></a>
      <h1><b>הביט</b> <strong>של הגן</strong>
        <span aria-hidden="true">{Array.from({length:18},(_,i)=><i key={i} style={{background:WAVE_COLORS[i%6],height:(35+55*Math.sin(i*Math.PI/17))+'%',animationDelay:-.17*i+'s'}}/>)}</span>
      </h1>
      <a href="/stage#moments" aria-label="לצפייה בסרטוני הלהקה"><Film aria-hidden="true"/><span>סרטוני הלהקה</span></a>
    </header>
    <WelcomeBand/>
    <a className="welcome-play" href={play.href}><Sticker index={3}/>{play.label}<span aria-hidden="true">▶</span></a>
    <nav aria-label="פעילויות מוזיקליות" className="welcome-links">
      {other.map((item,i)=><a key={item.id} href={item.href}><Sticker index={i}/>{item.label}</a>)}
    </nav>
  </main>
}

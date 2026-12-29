'use client'
import { CharacterCompanions } from '@/components/characters/CharacterCompanions'

import { useState } from 'react'
import Link from 'next/link'
import { AppShell } from '@/components/layout/AppShell'
import { BackHeader } from '@/components/layout/BackHeader'

const lessons = {
  children: [
    { title: 'בואו נכיר את הביט!', text: 'בחרו כפתור צבעוני במסך הבית. בכל מסך אפשר לחזור הביתה ולנסות משהו חדש.', href: '/', emoji: '🎵', file: '/videos/children-welcome.mp4' },
    { title: 'איך מנגנים שיר?', text: 'בספרייה בוחרים קטע. לוחצים על „השמיעו לי”, מקשיבים ומצטרפים בקצב.', href: '/library', emoji: '🥁', file: '/videos/children-library.mp4' },
    { title: 'איך יוצרים ומקליטים?', text: 'בשיר הקסם בוחרים תשובות ומקבלים מילים לשיר. באולפן מבקשים עזרה מהגננת להקלטה.', href: '/magic-song', emoji: '✨', file: '/videos/children-create.mp4' },
  ],
}

export default function GuidePage() {
  const [index,setIndex]=useState(0)
  const items=lessons.children,lesson=items[index]
  return <AppShell className="hb-guide">
    <BackHeader title="איך משתמשים בביט של הגן?"/>
    <div className="hb-spread">
      <aside className="hb-monitor">
        <div className="hb-scene">
          <CharacterCompanions characters={[index===0?'R':index===1?'G':'V']} height={220} moment="play"/>
        </div>
        <div className="hb-row"><a href="/stage" className="hb-pill">לבמה עם הלהקה</a><a href="/stage#moments" className="hb-pill">סרטוני הלהקה</a></div>
      </aside>
      <div className="hb-panel hb-book">
        <div className="hb-switch">
          <button aria-label="ההדרכה הקודמת" onClick={()=>setIndex((index+items.length-1)%items.length)}>›</button>
          <strong>הדרכה {index+1} מתוך {items.length}</strong>
          <button aria-label="ההדרכה הבאה" onClick={()=>setIndex((index+1)%items.length)}>‹</button>
        </div>
        <section key={index}><h2>{lesson.emoji} {lesson.title}</h2>
          <p>{lesson.text}</p>
          <Link href={lesson.href} className="hb-gold">נסו עכשיו ←</Link>
        </section>
      </div>
    </div>
  </AppShell>
}

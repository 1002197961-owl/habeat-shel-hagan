import { SavedCalibration } from '@/components/home/SavedCalibration'
import { CharacterCompanions } from '@/components/characters/CharacterCompanions'
import { LogoHero }   from '@/components/home/LogoHero'
import { StatsStrip } from '@/components/home/StatsStrip'
import Link from 'next/link'
import { NavGrid }    from '@/components/home/NavGrid'

export default function HomePage() {
  return (
    <main dir="rtl" className="min-h-screen bg-home">
      <SavedCalibration />
      <LogoHero />
      <div className="mx-auto mb-4 w-fit max-w-[calc(100%-2.5rem)] rounded-3xl bg-amber-50 px-3 pt-1 pb-2 shadow-lg">
        <a className="block text-center text-indigo-950 font-black" href="/stage">
          <CharacterCompanions height={96}/>
          <span className="block rounded-2xl py-2.5 bg-amber-300 text-lg">לבמה עם להקת הביט</span>
        </a>
        <a className="flex justify-center items-center min-h-11 text-indigo-950 font-bold" href="/stage#moments">לצפייה בסרטוני הלהקה</a>
      </div>
      <StatsStrip />
      <div className="px-5 pb-4 grid grid-cols-2 gap-2"><a href="/band-together" className="block rounded-2xl bg-emerald-100 px-4 py-3 text-center font-black text-emerald-950 shadow-md">🥁🎹 תופים ושטיח ביחד</a><Link href="/guide" className="block rounded-2xl bg-white/95 px-4 py-3 text-center font-black text-indigo-950 shadow-md">🎵 איך משחקים?</Link><a href="/guitar" className="col-span-2 block rounded-2xl bg-orange-100 px-4 py-3 text-center font-black text-orange-950 shadow-md">🎸 מנגנים בגיטרה</a></div>
      <NavGrid />
    </main>
  )
}

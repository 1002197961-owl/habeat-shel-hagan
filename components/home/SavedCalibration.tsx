'use client'
import {useEffect, useRef, useState} from 'react'
import {decodeKit, installKit, kitNames, savedKit} from '@/public/calibration.mjs'

export function SavedCalibration(){
  const dialog=useRef<HTMLDialogElement>(null)
  const [fragment,setFragment]=useState('')
  const [problem,setProblem]=useState(false)
  const [saved,setSaved]=useState(false)
  const kit=decodeKit(fragment)
  useEffect(()=>{
    const view=()=>{
      setSaved(false)
      setProblem(false)
      setFragment(location.hash.startsWith('#tune=')?location.hash:'')
    }
    view()
    window.addEventListener('hashchange',view)
    return ()=>window.removeEventListener('hashchange',view)
  },[])
  useEffect(()=>{
    const modal=dialog.current
    if(fragment&&!modal?.open)modal?.showModal()
    if(!fragment&&modal?.open)modal.close()
  },[fragment])
  const clear=()=>{
    history.replaceState(history.state,'',location.pathname+location.search)
    setFragment('')
  }
  const store=()=>{
    if(!installKit(fragment)){setProblem(true);return}
    clear()
    setSaved(true)
  }
  const existing=kit?savedKit():null
  const replace=existing&&kit&&((kit.g&&existing.g)||(kit.m&&existing.m)||(kit.d&&existing.d))
  return <>
    {saved&&<p role="status" className="bg-emerald-100 text-emerald-950 font-bold py-3 px-4 text-center">הכיול נשמר בדפדפן הזה. אפשר לבחור פעילות.</p>}
    <dialog ref={dialog} aria-labelledby="calibration-title" onCancel={clear} className="m-auto rounded-3xl p-5 w-[min(92vw,420px)] bg-amber-50 text-indigo-950 shadow-xl backdrop:bg-indigo-950/55 text-center" dir="rtl">
      <h2 className="font-black text-2xl mb-3" id="calibration-title">{kit?'כיול מוכן לגן':'קישור הכיול אינו תקין'}</h2>
      {kit?<div className="grid gap-3">
        <p className="font-bold text-lg bg-white rounded-2xl p-3">{kitNames(kit)}</p>
        <p>שמרי את הכיול אם בגן יש אותם כלים ובאותו סידור.</p>
        {kit.d&&<p>בחיבור התופים בחרי את הכיול מהקישור ואשרי את הכלי המחובר.</p>}
        {replace&&<p className="font-bold">השמירה תעדכן כיול קיים לכלים שברשימה.</p>}
        {problem&&<p role="alert" className="text-rose-900 font-bold">השמירה לא הצליחה. פתחי את הקישור בדפדפן רגיל שמאפשר שמירת נתונים.</p>}
        <button className="bg-amber-300 rounded-2xl min-h-12 text-lg font-black" onClick={store}>שמירה וכניסה למשחק</button>
      </div>:<p>בדקי שהקישור הועתק במלואו. הכיול במכשיר לא השתנה.</p>}
      <button className="font-bold min-h-12 mt-1 px-4" onClick={clear}>{kit?'כניסה בלי לשמור':'כניסה למשחק'}</button>
    </dialog>
  </>
}

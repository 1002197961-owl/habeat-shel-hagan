const clips={
  listen:{
    title:'קצב מקשיבה',
    description:'קצב מטה את הראש ומקשיבה לשני צלצולים. הלב שלה מאיר בתכלת.'
  },
  chime:{
    title:'קצב חוגגת',
    description:'קצב מניחה ידיים על המותניים. שלושה צלילים עולים והלב שלה מאיר.'
  }
}
const clipFromHash=()=>location.hash==='#chime'?'chime':
  location.hash==='#listen' || location.hash==='#moments'?'listen':null

export function mountFilms({onOpen=()=>{},onTry=()=>{},onClose=()=>{}}={}) {
  const dialog=document.getElementById('gallery')
  const trigger=document.getElementById('movies')
  const el=selector=>dialog.querySelector(selector)
  const video=el('video'),watch=el('#watch'),closeButton=el('[data-close]')
  const url=el('#url'),status=el('#shared'),save=el('#save')
  const choices=[...dialog.querySelectorAll('[data-film]')]
  const lifecycle=new AbortController()
  const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:lifecycle.signal})
  let current=null,returnTo=null,generation=0
  const shareURL=()=>new URL('/stage#'+current,location.href).href
  const halt=()=>{
    video.pause()
    watch.hidden=false
  }
  function clearVideo() {
    halt()
    video.removeAttribute('src')
    video.replaceChildren()
    video.load()
  }
  function dismiss(removeHash=true) {
    if(!current) return
    current=null
    generation++
    clearVideo()
    if(removeHash && clipFromHash()) history.replaceState(history.state,'',location.pathname+location.search)
    if(dialog.open) dialog.close()
    const target=returnTo?.isConnected?returnTo:trigger
    returnTo=null
    target.focus({preventScroll:true})
    onClose()
  }
  function show(key) {
    if(!key) {dismiss(false);return}
    if(key===current && dialog.open) return
    const entering=!dialog.open
    if(entering) {
      const previous=document.activeElement
      returnTo=previous instanceof HTMLElement && previous!==document.body && !dialog.contains(previous)?previous:trigger
      onOpen()
    }
    generation++
    current=key
    halt()
    const clip=clips[key],src='/media/katzav/'+key
    const captions=document.createElement('track')
    captions.kind='captions'
    captions.srclang='he'
    captions.label='עברית'
    captions.src=src+'.vtt'
    captions.default=true
    video.replaceChildren(captions)
    video.setAttribute('aria-label',clip.title)
    // Safari can use a short time fragment as a still, without starting playback.
    video.src=src+'.mp4#t=0.15'
    video.load()
    watch.setAttribute('aria-label','ניגון הסרטון ״'+clip.title+'״')
    el('#description').textContent=clip.description
    save.href=src+'.mp4'
    save.download='katzav-'+key+'.mp4'
    url.hidden=true
    url.value=shareURL()
    status.textContent=''
    for(const button of choices) button.setAttribute('aria-pressed',String(button.dataset.film===key))
    if(entering) {
      dialog.showModal()
      watch.focus({preventScroll:true})
    }
  }

  async function share() {
    if(!current) return
    const serial=generation
    const payload={title:clips[current].title+' • הביט של הגן',url:shareURL()}
    halt()
    url.hidden=true
    status.textContent=''
    try {
      if(navigator.share && (!navigator.canShare || navigator.canShare(payload))) {
        await navigator.share(payload)
        return
      }
    } catch(error) {
      if(error?.name==='AbortError') return
    }
    if(serial!==generation) return
    try {
      await navigator.clipboard.writeText(payload.url)
      if(serial===generation) status.textContent='הקישור הועתק.'
    } catch {
      if(serial!==generation) return
      url.hidden=false
      url.value=payload.url
      url.focus()
      url.select()
      url.setSelectionRange(0,url.value.length)
      status.textContent='אפשר להעתיק את הקישור המסומן ולשתף אותו.'
    }
  }

  trigger.setAttribute('aria-label','סרטוני קצב')
  trigger.setAttribute('aria-haspopup','dialog')
  trigger.setAttribute('aria-controls','gallery')
  listen(trigger,'click',event=>{
    if(event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    if(!clipFromHash()) history.pushState(history.state,'','#moments')
    show(clipFromHash())
  })
  for(const button of choices) listen(button,'click',()=>{
    const key=button.dataset.film
    if(!Object.hasOwn(clips,key)) return
    history.replaceState(history.state,'','#'+key)
    show(key)
  })
  listen(watch,'click',async()=>{
    if(!current) return
    const serial=generation
    try {
      if(video.ended || video.currentTime<=.2) video.currentTime=0
      await video.play()
    } catch(error) {
      if(generation===serial && error?.name!=='AbortError') status.textContent='הניגון לא התחיל. אפשר לנסות שוב או להוריד את הסרטון.'
    }
  })
  listen(video,'play',()=>{
    if(!dialog.open || document.hidden) {halt();return}
    if(document.activeElement===watch) video.focus({preventScroll:true})
    watch.hidden=true
  })
  listen(video,'pause',()=>{if(video.paused)watch.hidden=false})
  listen(video,'ended',()=>{watch.hidden=false})
  listen(video,'error',()=>{
    if(current && video.error) status.textContent='הסרטון אינו זמין לניגון כרגע. אפשר לנסות להוריד אותו.'
  })
  listen(el('#share'),'click',share)
  listen(url,'click',()=>url.select())
  listen(el('#try'),'click',()=>{
    const key=current
    if(key) {dismiss();onTry(key)}
  })
  listen(closeButton,'click',()=>dismiss())
  listen(dialog,'cancel',event=>{event.preventDefault();dismiss()})
  listen(dialog,'close',()=>{if(!dialog.open)dismiss()})
  listen(document,'visibilitychange',()=>{if(document.hidden && current)halt()})
  listen(window,'pagehide',()=>{if(current)halt()})
  const sync=()=>show(clipFromHash())
  listen(window,'hashchange',sync)
  listen(window,'popstate',sync)
  listen(window,'pageshow',sync)
  sync()
  return ()=>{lifecycle.abort();dismiss(false)}
}

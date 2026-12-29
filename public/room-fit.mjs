// Fit short steps after content, orientation or font changes. Leave stage input and calibration data untouched.
const setup=document.querySelector('.hb-guitar #setup,.hb-band-setup #setup')
if(setup){
 const rows=[...setup.querySelectorAll(':scope>.row')]
 const tabs=document.createElement('div')
 tabs.className='hb-tabs'
 const guitar=document.body.classList.contains('hb-guitar')
 const labels=guitar?['הכנה','כיול ובדיקה','הגדרות ושיתוף']:['תופים','שטיח','הגדרות ושיתוף']
 const panes=labels.map((label,i)=>{
  const btn=document.createElement('button')
  btn.type='button';btn.textContent=label
  btn.onclick=()=>select(i)
  tabs.append(btn)
  return btn
 })
 setup.querySelector('h2').after(tabs)
 function select(index){
  panes.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
  rows.forEach((e,i)=>e.hidden=Math.min(i,2)!==index)
  setup.querySelector(':scope>p').hidden=index!==0
  setup.querySelector('#sendCalibration').style.display=index===2?'':'none'
 }
 select(0)
}
const root=document.querySelector('.hb-static,.turn-screen')
if(root){
 let pending
 const fit=()=>{
  cancelAnimationFrame(pending)
  pending=requestAnimationFrame(()=>{
   for(const d of document.querySelectorAll('dialog[open]')){
    if(!d.offsetWidth)continue
    d.style.removeProperty('zoom')
    d.style.removeProperty('max-height')
    if(d.scrollHeight>d.clientHeight+2){
     const size=Math.min(1,(innerHeight*.92)/d.scrollHeight)
     d.style.setProperty('zoom',String(size))
     d.style.maxHeight=94/size+'dvh'
    }
   }
  })
 }
 const watch=new MutationObserver(fit)
 for(const d of document.querySelectorAll('dialog'))watch.observe(d,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden']})
 window.addEventListener('resize',fit)
 document.fonts.ready.then(fit)
 fit()
}

import {bindKatzavReactions} from './katzavReactions.mjs'
import {softwareStage} from './katzavRaster.mjs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// The mic and wrist have separate baked tracks. During a blend the elbow
// follows an arc, so a straight interpolation of the mic can slip out of
// the hand. Reapply the authored grip in the hand's current local frame.
function bindMicrophone(model) {
  const hand=model.getObjectByName('hand_fk_R')
  const mic=model.getObjectByName('instrument_root')
  if(!hand || !mic?.parent)return null
  model.updateMatrixWorld(true)
  const grip=hand.matrixWorld.clone().invert().multiply(mic.matrixWorld)
  const local=new THREE.Matrix4(),scale=new THREE.Vector3()
  return ()=>{
    hand.updateWorldMatrix(true,false)
    mic.parent.updateWorldMatrix(true,false)
    local.copy(mic.parent.matrixWorld).invert().multiply(hand.matrixWorld).multiply(grip)
    local.decompose(mic.position,mic.quaternion,scale)
  }
}

// A small set of baked transforms from the animator's control rig. Each event
// starts from the shared lesson clock. Rendering never sends an instrument note.
function bindPose(model,role) {
  const {joints,samples}=model.userData
  if (!joints || !samples?.touch) throw Error('Missing playable poses')
  const bones=joints.map(name=>model.getObjectByName(name))
  if (bones.some(b=>!b?.isBone)) throw Error('Incomplete skeleton')
  const shapes=[]
  const core=model.getObjectByName('CoreDot')
  model.traverse(part=>{
    if(part.morphTargetDictionary) {
      for (const [key,index] of Object.entries(part.morphTargetDictionary)) {
        shapes.push({key,index,weights:part.morphTargetInfluences})
      }
    }
  })
  if (!core || !shapes.some(s=>s.key==='OO')) throw Error('Missing face or Beat Core')
  const react=role==='R' && bindKatzavReactions(model) || null
  const holdMic=role==='V'?bindMicrophone(model):null
  const glyphs=['CoreDot','CoreRing','CoreHigh'].map(n=>model.getObjectByName(n)).filter(Boolean)
    .map(mesh=>({mesh,size:mesh.scale.clone()}))
  const p=new THREE.Vector3(), q=new THREE.Quaternion()
  const clamp=n=>Math.max(0,Math.min(1,n))
  const smooth=n=>{n=clamp(n);return n*n*(3-2*n)}
  // A child can answer before the handoff has finished. Capture the current
  // local transforms once, then interpolate on the existing lesson clock.
  const entry=bones.map(()=>new Float32Array(7))
  let previous,lastTime=-1,lastFraction=-1
  function mix(a,b,t) {
    const A=a===entry?entry:samples[a],B=samples[b]
    for(let i=0;i<bones.length;i++) {
      const bone=bones[i]
      bone.position.fromArray(A[i]).lerp(p.fromArray(B[i]),t)
      bone.quaternion.fromArray(A[i],3).slerp(q.fromArray(B[i],3),t).normalize()
    }
    if(t>0 && t<1)holdMic?.()
  }
  const celebration={
    M:[[0,'neutral'],[.13,'up'],[.28,'finger1'],[.44,'finger2'],[.60,'finger3'],[.78,'beam'],[.91,'nod'],[1,'neutral']],
    G:[[0,'neutral'],[.18,'up'],[.46,'touch'],[.66,'beam'],[.87,'offer'],[1,'neutral']],
    V:[[0,'neutral'],[.19,'up'],[.5,'touch'],[.75,'beam'],[1,'neutral']]
  }[role]
  function sequence(keys,f){
    for(let i=1;i<keys.length;i++){
      const [prev,a]=keys[i-1],[end,b]=keys[i]
      if(f<=end){mix(i===1?entry:a,b,smooth((f-prev)/(end-prev)));break}
    }
  }
  return function pose(state) {
    const {action,f=1,t=0,invited=false,tap=0,rounded=0,reduced=false,talk=0,bounce=0,blink=false}=state
    const base=invited?'listen':'neutral'
    if(action!==previous || t<lastTime || f<lastFraction){
      for(let i=0;i<bones.length;i++){
        bones[i].position.toArray(entry[i])
        bones[i].quaternion.toArray(entry[i],3)
      }
    }
    previous=action;lastTime=t;lastFraction=f
    const reaction=react?.(state,mix)
    const touch=state.alt&&samples.touchAlt?'touchAlt':'touch'
    let smile=reaction?.smile||0
    if(reaction){
      // The event handler above already mixed the pose.
    } else if(reduced) {
      mix(base,(action==='strike' && f<.6)?touch:base,1)
    } else if(action==='wave') {
      if(f<.32)mix(entry,'wave',smooth(f/.32))
      else if(f<.68)mix('wave','offer',smooth((f-.32)/.36))
      else mix('offer',base,smooth((f-.68)/.32))
      smile=.46*Math.sin(Math.PI*f)
    } else if(action==='play'){
      const up=state.alt&&samples.upAlt?'upAlt':'up'
      if(f<.32)mix(entry,up,smooth(f/.32))
      else if(f<.525)mix(up,touch,smooth((f-.32)/.205))
      else mix(touch,base,smooth((f-.64)/.36))
    } else if(action==='prepare') {
      if(f<.54)mix(entry,'up',smooth(f/.54))
      else mix('up','touch',smooth((f-.54)/.46))
    } else if(action==='strike') {
      // The drum is already at contact after prepare. A live strum or
      // keypress takes ~38 ms to arrive, still within the tap's full hold.
      if(role!=='R'&&f<.075)mix(entry,touch,smooth(f/.075))
      else mix(base,touch,tap)
    } else if(action==='wait') {
      if(f<.52)mix(entry,'offer',smooth(f/.52))
      else mix('offer','listen',smooth((f-.52)/.48))
    } else if(action==='success' && celebration) {
      sequence(celebration,f)
      smile=.88*smooth(f/.24)*smooth((1-f)/.25)
    } else if(action==='success') {
      if(f<.22)mix(entry,'joy',smooth(f/.22))
      else if(f<.77)mix('beam','joy',bounce)
      else if(f<.88)mix('joy','settle',smooth((f-.77)/.11))
      else mix('settle','neutral',smooth((f-.88)/.12))
      smile=.9*smooth(f/.20)*smooth((1-f)/.22)
    } else if(action==='hint') {
      if(f<.36)mix(entry,'small',smooth(f/.36))
      else if(f<.66)mix('small','anticipate',smooth((f-.36)/.30))
      else mix('anticipate',base,smooth((f-.66)/.34))
    } else if(action==='correct'||action==='heard') {
      mix(f<.5?entry:base,'nod',Math.sin(Math.PI*f))
      smile=action==='correct'?.54*Math.sin(Math.PI*f):0
    } else mix(base,base,0)
    const volume=reduced?0:clamp(talk)
    const round=clamp(rounded)
    const closeEyes=!reduced && (reaction?.blink??blink)
    const face={
      Light:reaction?.light||0,
      AA:volume*(1-round),OO:volume*round,Joy:smile*(1-volume),
      Blink_L:closeEyes?1:0,Blink_R:closeEyes?1:0,
    }
    if(state.shapes&&!reduced) {
      const seal=state.shapes.Seal||0
      face.AA=face.OO=0
      face.Joy=smile*(1-volume)*(1-seal)
      for(const [name,weight] of Object.entries(state.shapes)) {
        face[name]=weight*(name==='Seal'?1:volume)
      }
    }
    for(const {key,index,weights} of shapes)weights[index]=face[key]||0
    if(react)return
    // The string resonates, the voice breathes and the three keys reply in sequence.
    for(const [i,{mesh,size}] of glyphs.entries()){
      const u=f-(role==='M'?i*.15:0)
      const strength=state.impact&&u>=0?(1-smooth(u/(role==='G'?.82:.72))):0
      mesh.scale.copy(size)
      if(!reduced){
        const grow=(state.invited?.08:0)+strength*.22
        mesh.scale.multiplyScalar(1+grow)
        if(role==='V')mesh.scale.y+=size.y*.28*volume
      }
      if(mesh.material?.emissive){
        mesh.material.emissive.set(state.success?0xffcc61:0xfff9dd)
        mesh.material.emissiveIntensity=(invited?.14:0)+.62*strength
      }
    }
  }
}


const actors={R:'Katzav',G:'G',M:'M',V:'V'}

function studio(scene,role) {
  const sky = new THREE.HemisphereLight(0xfffcf6, 0xffdbc6, 1.38)
  const aim = new THREE.Object3D()
  aim.position.set(0.25, 1.45, 0.15)
  scene.add(sky, aim)
  function light(color, intensity, x, y, z) {
    const lamp = new THREE.DirectionalLight(color, intensity)
    lamp.position.set(x, y, z)
    lamp.target = aim
    scene.add(lamp)
  }
  light(0xfff3e4, 2.35, -3.5, 6.4, 4.6)
  light(0xdceaff, 1.04,  3.6, 2.1, 4.1)
  light(0xffecd8, 2.38,  2.5, 5.2, -3.8)

  // One soft footprint texture, shared across the floor. No shadow-map pass.
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 128
  const ctx = sheet.getContext('2d')
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [offset, alpha] of [[0,1],[.4,.82],[.66,.41],[.88,.055],[1,0]]) {
    fade.addColorStop(offset, 'rgba(255,255,255,' + alpha + ')')
  }
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  const map = new THREE.CanvasTexture(sheet)
  const patch = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const shade = (opacity) => new THREE.MeshBasicMaterial({
    color: 0x452338, transparent: true, opacity, map, depthWrite: false, toneMapped: false,
  })
  const broad = shade(.125), contact = shade(.32), stands = shade(.31)
  function shadow(material, x, z, rx, rz) {
    const plane = new THREE.Mesh(patch, material)
    plane.position.set(x, -.003, z)
    plane.scale.set(rx, 1, rz)
    scene.add(plane)
  }
  shadow(broad, .02, .08, 1.40, .93)
  shadow(contact, -.725, .13, .615, .60)
  shadow(contact, .55, -.08, .615, .60)
  if(role!=='R') return contact
  shadow(broad, 1.57, .61, 1.04, .96)
  for (const x of [1.116, 2.024]) {
    for (const z of [.175, 1.045]) shadow(stands, x, z, .245, .219)
  }
  return contact
}

// Draw the same symbols as the nine pads, including on devices without a
// matching symbol font. The label sits on the badge in world space.
function markerTexture() {
  const card = document.createElement('canvas')
  card.width = card.height = 192
  const ctx = card.getContext('2d')
  ctx.translate(96, 96)
  const texture = new THREE.CanvasTexture(card)
  texture.colorSpace = THREE.SRGBColorSpace
  function write(symbol) {
    ctx.clearRect(-96,-96,192,192)
    ctx.fillStyle = '#1e1b4b'
    ctx.beginPath()
    if (symbol === '◆') {
      ctx.moveTo(0,-88); ctx.lineTo(83,0); ctx.lineTo(0,88); ctx.lineTo(-83,0)
    } else if (symbol === '★') {
      for (let n=0; n<10; n++) {
        const a = (n/5-.5) * Math.PI, r = n%2 ? 43 : 90
        ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r + 6)
      }
    } else if (symbol === '♥') {
      ctx.moveTo(0,80)
      ctx.bezierCurveTo(-158,-21,-54,-116,0,-49)
      ctx.bezierCurveTo(54,-116,158,-21,0,80)
    } else if (symbol === '✚') {
      ctx.rect(-26,-84,52,168); ctx.rect(-84,-26,168,52)
    } else if (/^[1-4]$/.test(symbol)) {
      ctx.font='900 186px Arial,sans-serif'
      ctx.textAlign='center'
      const m = ctx.measureText(symbol)
      ctx.fillText(symbol,0,(m.actualBoundingBoxAscent - m.actualBoundingBoxDescent)/2)
    } else {
      ctx.arc(0,0,58,0,Math.PI*2)
    }
    ctx.fill()
    texture.needsUpdate = true
  }
  return {texture, write}
}

function bindDrum(model) {
  const cues = new Set()
  let marker
  model.traverse(part => {
    if (part.name === 'DrumMarker') marker = part
    for (const m of Array.isArray(part.material) ? part.material : [part.material]) {
      if (m?.color && /^DrumCue(?:[._-]\d+)?$/.test(m.name)) cues.add(m)
    }
  })
  if (!cues.size) throw new Error('Katzav model has no drum cue material')
  // The R-A badge is on the front-right facet. Permit the central badge on
  // older meshes, identified by the position of their original raised dot.
  const central = marker && new THREE.Box3().setFromObject(marker).getCenter(new THREE.Vector3()).x < 1.9
  if (marker) marker.visible = false
  const {texture, write} = markerTexture()
  const side = central ? .33 : .17
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(side,side),new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }))
  if (central) sign.position.set(1.57,.399,1.458)
  else {
    sign.position.set(2.169,.463,1.209)
    sign.rotation.y = Math.PI/4
  }
  const mount = marker?.parent || model
  mount.attach(sign)
  let lastColor, lastSymbol
  return (color='#ffbb65', symbol='●') => {
    if (lastSymbol !== symbol) { write(symbol); lastSymbol = symbol }
    if (lastColor !== color) {
      for (const m of cues) m.color.set(color)
      lastColor = color
    }
  }
}

function release(scene) {
  const resources = new Set()
  scene.traverse(node => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!m || resources.has(m)) continue
      resources.add(m)
      for (const value of Object.values(m)) if (value?.isTexture) resources.add(value)
    }
  })
  for (const asset of resources) {
    asset.dispose()
    if (asset.isTexture) asset.image?.close?.()
  }
  scene.clear()
}

export async function createStage(host,role='R') {
  if(!Object.hasOwn(actors,role))throw Error('Unknown musician')
  const modelURL='/assets/characters/rig/'+actors[role]+'.glb'
  const designAspect=role==='R'?450/355:role==='G'?1.08:.96
  const center=role==='R'?.44:0
  // Keep the working SVG visible until the complete GLB draws successfully.
  const fallback = host.querySelector(':scope > svg')
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  Object.assign(canvas.style,{position:'absolute',inset:'0',display:'block',width:'100%',height:'100%',pointerEvents:'none'})
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,30)
  const tilt = THREE.MathUtils.degToRad(9)
  camera.position.set(center,1.55 + 10*Math.sin(tilt),.30 + 10*Math.cos(tilt))
  camera.lookAt(center,1.55,.30)
  let renderer, gl, observer, disposed=false, failed=false, moved=false
  let visibility, position, pending=0, fence=null, nextSize=null
  function applySize() {
    if(!nextSize)return
    renderer.setSize(nextSize.width,nextSize.height,false)
    nextSize=null
  }
  function dispose() {
    if (disposed) return
    disposed=true
    cancelAnimationFrame(pending)
    if(fence)gl.deleteSync(fence)
    observer?.disconnect()
    window.removeEventListener('resize',resize)
    canvas.removeEventListener('webglcontextlost',lost)
    if (canvas.parentNode === host) {
      canvas.remove()
      delete host.dataset.rig
      delete host.dataset.renderer
      if (fallback) fallback.style.visibility=visibility
      else {
        const still=host.querySelector(':scope > img')
        if(still)still.hidden=false
      }
      if (moved && host.style.position==='relative') host.style.position=position
    }
    release(scene)
    renderer?.dispose()
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  function lost(event) {
    event.preventDefault()
    dispose()
  }
  function paint() {
    if (disposed) return false
    try {
      if (!gl) {applySize();renderer.render();return true}
      if (!gl.isContextLost()) {
        // Never queue a stream of old poses on a slow GPU. Audio, taps and
        // captions keep their own clock. Repaint just the newest pose.
        if (fence) {
          const status=gl.clientWaitSync(fence,0,0)
          if (status===gl.TIMEOUT_EXPIRED) {
            if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint()})
            return true
          }
          gl.deleteSync(fence);fence=null
        }
        if(pending){cancelAnimationFrame(pending);pending=0}
        // Resizing clears the drawing buffer. Retain the previous frame
        // until the GPU can draw the new dimensions in this same turn.
        applySize()
        renderer.render(scene,camera)
        fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
        gl.flush()
        if (!failed && !gl.isContextLost() && renderer.info.render.calls>0) return true
      }
    } catch { /* An unsupported GPU must leave the original SVG usable. */ }
    dispose()
    return false
  }
  function resize() {
    if (disposed) return
    const w=host.clientWidth||450, h=host.clientHeight||355
    const aspect=w/h, halfH=1.835*Math.max(1,designAspect/aspect)
    const scale=gl?Math.min(2,Math.max(1,window.devicePixelRatio||1),820/Math.max(w,h)):Math.min(2,640/Math.max(w,h))
    const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale))
    if ((nextSize??canvas).width===width && (nextSize??canvas).height===height &&
        camera.top===halfH && camera.right===halfH*aspect) return
    camera.top=halfH; camera.bottom=-halfH; camera.right=halfH*aspect; camera.left=-camera.right
    camera.updateProjectionMatrix()
    nextSize=canvas.parentNode===host && canvas.width===width && canvas.height===height ? null : {width,height}
    if (canvas.parentNode===host) paint()
  }
  try {
    gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const {scene:model}=await loader.loadAsync(modelURL)
    scene.add(model)
    if (gl?.isContextLost() || (fallback && fallback.parentNode !== host)) {
      dispose()
      return null
    }
    if(gl){
      canvas.addEventListener('webglcontextlost',lost)
      renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
      renderer.setClearColor(0x000000,0)
      renderer.outputColorSpace=THREE.SRGBColorSpace
      renderer.toneMapping=THREE.NeutralToneMapping
      renderer.debug.onShaderError=()=>{ failed=true }
    }
    const contact=studio(scene,role)
    const drum=role==="R"?bindDrum(model):()=>{}
    const pose=bindPose(model,role)
    pose({})
    drum()
    if(!gl)renderer=softwareStage(canvas,model,camera,role)
    resize()
    if(gl)await renderer.compileAsync(scene,camera)
    if (!paint()) return null
    // Finish the first render behind the SVG, before exposing the canvas.
    while(fence && !disposed && !gl.isContextLost() && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
      await new Promise(resolve=>setTimeout(resolve,16))
    }
    if(disposed||gl?.isContextLost()||(fallback&&fallback.parentNode!==host)){
      dispose()
      return null
    }
    visibility=fallback?.style.visibility
    position=host.style.position
    moved=window.getComputedStyle(host).position==='static'
    host.append(canvas)
    if (moved) host.style.position='relative'
    if (fallback) fallback.style.visibility='hidden'
    host.dataset.rig='3d'
    host.dataset.renderer=gl?'webgl':'cpu'
    if ('ResizeObserver' in window) {
      observer=new ResizeObserver(resize)
      observer.observe(host)
    }
    window.addEventListener('resize',resize)
    function render(state) {
      if (disposed) return false
      try {
        pose(state)
        drum(state.color,state.symbol)
        contact.opacity=.32 - .075*Math.min(1,Math.max(0,Number(state.bounce)||0))
        return paint()
      } catch {
        dispose()
        return false
      }
    }
    return {render,dispose,model,camera}
  } catch {
    dispose()
    return null
  }
}

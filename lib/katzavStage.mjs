import {softwareStage} from './katzavRaster.mjs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// A small set of baked transforms from the animator's control rig. Each event
// starts from the shared lesson clock. Rendering never sends an instrument note.
function bindPose(model) {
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
  const size=core.scale.clone()
  const p=new THREE.Vector3(), q=new THREE.Quaternion()
  const clamp=n=>Math.max(0,Math.min(1,n))
  const smooth=n=>{n=clamp(n);return n*n*(3-2*n)}
  function mix(a,b,t) {
    const A=samples[a],B=samples[b]
    for(let i=0;i<bones.length;i++) {
      const bone=bones[i]
      bone.position.fromArray(A[i]).lerp(p.fromArray(B[i]),t)
      bone.quaternion.fromArray(A[i],3).slerp(q.fromArray(B[i],3),t).normalize()
    }
  }
  return function pose(state) {
    const {action,f=1,t=0,invited=false,tap=0,rounded=0,reduced=false,talk=0,bounce=0,blink=false}=state
    const base=invited?'listen':'neutral'
    let smile=0
    if(reduced) {
      mix(base,(action==='strike' && f<.6)?'touch':base,1)
    } else if(action==='prepare') {
      if(f<.54)mix('neutral','up',smooth(f/.54))
      else mix('up','touch',smooth((f-.54)/.46))
    } else if(action==='strike') {
      mix('neutral','touch',tap)
    } else if(action==='wait') {
      if(f<.52)mix('neutral','offer',smooth(f/.52))
      else mix('offer','listen',smooth((f-.52)/.48))
    } else if(action==='success') {
      if(f<.22)mix('neutral','joy',smooth(f/.22))
      else if(f<.77)mix('beam','joy',bounce)
      else if(f<.88)mix('joy','settle',smooth((f-.77)/.11))
      else mix('settle','neutral',smooth((f-.88)/.12))
      smile=.9*smooth(f/.20)*smooth((1-f)/.22)
    } else if(action==='hint') {
      if(f<.36)mix(base,'small',smooth(f/.36))
      else if(f<.66)mix('small','anticipate',smooth((f-.36)/.30))
      else mix('anticipate',base,smooth((f-.66)/.34))
    } else if(action==='correct'||action==='heard') {
      mix(base,'nod',Math.sin(Math.PI*f))
      smile=action==='correct'?.54*Math.sin(Math.PI*f):0
    } else mix(base,base,0)
    const volume=reduced?0:clamp(talk)
    const round=clamp(rounded)
    const face={
      AA:volume*(1-round),OO:volume*round,Joy:smile*(1-volume),
      Blink_L:(!reduced&&blink)?1:0,Blink_R:(!reduced&&blink)?1:0,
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
    const strength=state.impact&&t<240?1-smooth(t/240):0
    core.scale.copy(size).multiplyScalar(1+(reduced?0:.75*strength)+(invited?.2:0))
    core.material.emissive.set(state.success?0xffcc61:0xfff9dd)
    core.material.emissiveIntensity=invited?.18:.84*strength
  }
}


const designAspect = 450 / 355
const modelURL = '/assets/characters/rig/Katzav.glb'

function studio(scene) {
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

export async function createStage(host) {
  // Keep the working SVG visible until the complete GLB draws successfully.
  const fallback = host.querySelector(':scope > svg')
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  Object.assign(canvas.style,{position:'absolute',inset:'0',display:'block',width:'100%',height:'100%',pointerEvents:'none'})
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,30)
  const tilt = THREE.MathUtils.degToRad(9)
  camera.position.set(.44,1.55 + 10*Math.sin(tilt),.30 + 10*Math.cos(tilt))
  camera.lookAt(.44,1.55,.30)
  let renderer, gl, observer, disposed=false, failed=false, moved=false
  let visibility, position, pending=0, fence=null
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
      if (!gl) {renderer.render();return true}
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
    if (canvas.width===width && canvas.height===height && camera.top===halfH) return
    camera.top=halfH; camera.bottom=-halfH; camera.right=halfH*aspect; camera.left=-camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(width,height,false)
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
    const contact=studio(scene)
    const drum=bindDrum(model)
    const pose=bindPose(model)
    pose({})
    drum()
    if(!gl)renderer=softwareStage(canvas,model,camera)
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

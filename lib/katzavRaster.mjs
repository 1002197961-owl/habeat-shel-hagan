// A small orthographic renderer for school devices with WebGL disabled.
// Draw the actual posed GLB vertices and facial morphs into a depth buffer.
// No separate animation clock, input source, video or replacement artwork.
import {Vector3, Matrix3} from 'three'

const srgb=new Uint8ClampedArray(2049)
for(let i=0;i<srgb.length;i++){
  const x=i/2048
  srgb[i]=255*(x<.0031308?12.92*x:1.055*x**(1/2.4)-.055)
}
const channel=x=>srgb[Math.max(0,Math.min(2048,Math.round(x*2048)))]
const stride=6

function triangle(v,a,b,c,w,h,depth,pixels){
  const x=v[a],y=v[a+1],x1=v[b],y1=v[b+1],x2=v[c],y2=v[c+1]
  const det=(x1-x)*(y2-y)-(x2-x)*(y1-y)
  if(Math.abs(det)<1e-5)return
  const left=Math.max(0,Math.ceil(Math.min(x,x1,x2)))
  const right=Math.min(w-1,Math.floor(Math.max(x,x1,x2)))
  const top=Math.max(0,Math.ceil(Math.min(y,y1,y2)))
  const bottom=Math.min(h-1,Math.floor(Math.max(y,y1,y2)))
  const du=(y2-y)/det,dv=(y-y1)/det
  for(let j=top;j<=bottom;j++){
    let u=(left-x)*du-(j-y)*(x2-x)/det
    let t=(left-x)*dv+(j-y)*(x1-x)/det
    let index=w*j+left
    for(let i=left;i<=right;i++,index++,u+=du,t+=dv){
      const s=1-u-t
      if(s<-.00001||u<-.00001||t<-.00001)continue
      const z=s*v[a+2]+u*v[b+2]+t*v[c+2]
      if(z>=depth[index])continue
      depth[index]=z
      const k=index*4
      pixels[k]=s*v[a+3]+u*v[b+3]+t*v[c+3]
      pixels[k+1]=s*v[a+4]+u*v[b+4]+t*v[c+4]
      pixels[k+2]=s*v[a+5]+u*v[b+5]+t*v[c+5]
      pixels[k+3]=255
    }
  }
}

export function softwareStage(canvas,model,camera,role='R'){
  const ctx=canvas.getContext('2d',{alpha:true})
  if(!ctx)throw Error('No canvas')
  const meshes=[],skeletons=new Set()
  let badge,image,depth
  model.traverseVisible(o=>{
    if(!o.isMesh)return
    if(o.material.map?.isCanvasTexture){badge=o;return}
    if(o.skeleton)skeletons.add(o.skeleton)
    const {position,color,normal}=o.geometry.attributes
    const verts=new Float32Array(stride*position.count)
    const indices=o.geometry.index.array
    const face=/^(Mouth|Lid|Lower|Eye|Spark|Pupil|Brow|Sclera|Amber|Iris)/.test(o.name)
    meshes.push({o,position,color,normal,verts,indices,face})
  })
  const p=new Vector3(),n=new Vector3(),v=new Vector3(),normalMatrix=new Matrix3()
  function setSize(w,h){
    canvas.width=w;canvas.height=h
    image=ctx.createImageData(w,h)
    depth=new Float32Array(w*h)
  }
  function render(){
    const {width:w,height:h}=canvas
    depth.fill(Infinity);image.data.fill(0)
    camera.updateMatrixWorld()
    model.updateMatrixWorld(true)
    for(const skeleton of skeletons)skeleton.update()
    for(const {o,position,color,normal,verts,indices,face} of meshes){
      const {color:base,emissive,emissiveIntensity:e}=o.material
      normalMatrix.getNormalMatrix(o.matrixWorld)
      for(let i=0,k=0;i<position.count;i++,k+=stride){
        o.getVertexPosition(i,p)
        let light=1,rim=0,spec=0
        if(!face){
          n.fromBufferAttribute(normal,i)
          if(o.isSkinnedMesh){
            v.fromBufferAttribute(position,i)
            o.applyBoneTransform(i,n.add(v)).sub(p)
          }
          n.applyNormalMatrix(normalMatrix)
          const key=Math.max(0,-.41*n.x+.73*n.y+.55*n.z)
          const fill=Math.max(0,.61*n.x+.32*n.y+.71*n.z)
          rim=Math.max(0,.36*n.x+.75*n.y-.55*n.z)
          light=.38+.72*key+.30*fill+.59*rim
          spec=.068*Math.pow(Math.max(0,-.22*n.x+.46*n.y+.86*n.z),24)
        }
        p.applyMatrix4(o.matrixWorld).project(camera)
        verts[k]=(p.x+1)*w*.5-.5;verts[k+1]=(1-p.y)*h*.5-.5;verts[k+2]=p.z
        verts[k+3]=channel(base.r*(color?color.getX(i):1)*light+spec+emissive.r*e)
        verts[k+4]=channel(base.g*(color?color.getY(i):1)*(light-.05*rim)+spec+emissive.g*e)
        verts[k+5]=channel(base.b*(color?color.getZ(i):1)*(light-.08*rim)+spec+emissive.b*e)
      }
      for(let j=0;j<indices.length;j+=3){
        triangle(verts,indices[j]*stride,indices[j+1]*stride,indices[j+2]*stride,w,h,depth,image.data)
      }
    }
    ctx.putImageData(image,0,0)
    const unit=h/(camera.top-camera.bottom)
    ctx.save()
    ctx.globalCompositeOperation='destination-over'
    for(const [x,z,rx,rz] of role!=="R"?[[-.61,.11,.65,.6],[.55,-.08,.65,.6]]:[[-.725,.13,.61,.60],[.55,-.08,.61,.6],[1.57,.61,1.04,.86]]){
      p.set(x,0,z).project(camera)
      ctx.save()
      ctx.translate((1+p.x)*w/2,(1-p.y)*h/2)
      ctx.scale(rx*unit,rz*unit*.16)
      const g=ctx.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,'rgba(69,35,56,.29)');g.addColorStop(1,'rgba(69,35,56,0)')
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    ctx.restore()
    if(badge){
      p.setFromMatrixPosition(badge.matrixWorld).project(camera)
      const d=unit*badge.geometry.parameters.width
      ctx.drawImage(badge.material.map.image,(1+p.x)*w/2-.36*d,(1-p.y)*h/2-.50*d,d*.72,d)
    }
  }
  return {render,setSize,dispose(){meshes.length=0;skeletons.clear();image=depth=null}}
}

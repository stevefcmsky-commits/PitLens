import * as T from 'three'
import type {Car} from './car'
import {tyreMaterial} from './rubber-finish'
import type {SurfaceDeposit} from './studio-surface'

const exposedParts=new Set(['front-wing','front-plates','nose','chassis','cockpit','halo','mirrors','sidepods','floor','boards','engine-cover','cameras','rear-wing','rear-plates','front-suspension','rear-suspension','ftm'])
export function bodyWeatherMaterial(part:string,material:T.MeshStandardMaterial,layer?:string){
  return exposedParts.has(part)&&material.isMeshStandardMaterial&&!material.userData.glass&&!material.transparent&&(!layer||(['shell','tub','upper','lower'].includes(layer)&&material.userData.glass===false))&&!tyreMaterial(material.name)
}

// A repeating height/seed/runoff/powder atlas. Bead centres are fixed; the
// seed channel determines how early each bead appears. Rivulets meander
// down the gravity-aligned projection rather than following livery UVs.
function weatherTile(){
  const size=256,data=new Uint8Array(size*size*4)
  let seed=0x29fb4a81
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  const beads=Array.from({length:42},()=>({x:random()*size,y:random()*size,r:2.8+random()*9,seed:.07+.87*random()}))
  const trails=Array.from({length:12},()=>({x:random()*size,w:.7+random()*1.9,phase:random()*Math.PI*2,amp:1+random()*4,seed:random()}))
  const grid=Array.from({length:8*8},random)
  const wrap=(v:number)=>((v%size)+size)%size
  const dist=(x:number,y:number)=>Math.min(Math.abs(x-y),size-Math.abs(x-y))
  const mix=(a:number,b:number,t:number)=>a*(1-t)+b*t
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let height=0,birth=0,run=0
    for(const drop of beads){
      const r=Math.hypot(dist(x,drop.x),dist(y,drop.y))/drop.r
      const h=r<1?Math.sqrt(1-r*r):0
      if(h>height){height=h;birth=drop.seed}
    }
    for(const trail of trails){
      const line=wrap(trail.x+Math.sin(y*Math.PI*4/size+trail.phase)*trail.amp)
      const cross=dist(x,line)/trail.w
      const down=.25+.75*Math.pow(.5+.5*Math.sin(y*Math.PI*6/size+trail.phase),2)
      run=Math.max(run,Math.exp(-cross*cross)*down*(.45+.55*trail.seed))
    }
    const gx=x*8/size,gy=y*8/size,i=Math.floor(gx),j=Math.floor(gy)
    const tx=gx-i,ty=gy-j,a=tx*tx*(3-2*tx),b=ty*ty*(3-2*ty)
    const noise=mix(mix(grid[j*8+i],grid[j*8+(i+1)%8],a),mix(grid[((j+1)%8)*8+i],grid[((j+1)%8)*8+(i+1)%8],a),b)
    const k=(y*size+x)*4
    data[k]=Math.round(height*255);data[k+1]=Math.round(birth*255);data[k+2]=Math.round(run*255)
    data[k+3]=Math.round((noise*.88+random()*.12)*255)
  }
  const tile=new T.DataTexture(data,size,size,T.RGBAFormat)
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter
  tile.generateMipmaps=true;tile.anisotropy=2;tile.needsUpdate=true
  return tile
}

// This is scoped to the Photo tool. No model textures, geometry or wheel
// material callbacks are replaced. The original callbacks/cache keys return
// on exit, so driving, teardown, tyre compounds and decals remain independent.
let bodyWeatherEpoch=0
export class BodyWeather{
  private epoch=++bodyWeatherEpoch
  private tile=weatherTile()
  private skyTarget=new T.WebGLRenderTarget(768,384,{depthTexture:new T.DepthTexture(768,384,T.UnsignedIntType),stencilBuffer:false})
  private skyCamera=new T.OrthographicCamera(-3.3,3.3,1.45,-1.45,.1,6)
  private skyMatrix={value:new T.Matrix4()}
  private uniforms={
    bodyWater:{value:0},bodySnow:{value:0},bodyClock:{value:0},bodyRain:{value:0},
    bodyTile:{value:this.tile},bodyDepth:{value:this.skyTarget.depthTexture},bodyExposureMatrix:this.skyMatrix
  }
  private restore:(()=>void)[]=[]
  private ready=false
  constructor(private car:Car,private renderer:T.WebGLRenderer){
    const seen=new Set<T.MeshStandardMaterial>()
    for(const mesh of car.meshes){
      const m=mesh.material
      if(seen.has(m)||!bodyWeatherMaterial(mesh.userData.part,m,mesh.userData.layer))continue
      seen.add(m)
      const old=m.onBeforeCompile,cache=m.customProgramCacheKey
      m.onBeforeCompile=(shader,r)=>{
        old.call(m,shader,r)
        Object.assign(shader.uniforms,this.uniforms)
        shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
          varying vec3 vBodyWorld,vBodyNormal;
          uniform float bodySnow;
          uniform sampler2D bodyDepth;
          uniform mat4 bodyExposureMatrix;`)
          .replace('#include <begin_vertex>',`#include <begin_vertex>
            vBodyWorld=(modelMatrix*vec4(transformed,1.)).xyz;
            vec3 scaledNormal=mat3(modelMatrix)*objectNormal;
            vBodyNormal=normalize(scaledNormal);
            if(bodySnow>.06){
              // Actual shallow thickness modifies the silhouette on exposed
              // upward surfaces; fine powder relief remains fragment-based.
              vec4 exposure=bodyExposureMatrix*vec4(vBodyWorld,1.);
              vec3 q=exposure.xyz/exposure.w*.5+.5;
              float shelter=(q.z-texture2D(bodyDepth,q.xy).r)*5.9;
              float retention=smoothstep(.25,.90,vBodyNormal.y)*(1.-smoothstep(.018,.088,shelter));
              float blanket=bodySnow*retention;
              transformed+=normalize(objectNormal)*(.0045*smoothstep(.12,.90,blanket)/max(.001,length(scaledNormal)));
            }`)
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
          varying vec3 vBodyWorld,vBodyNormal;
          uniform float bodyWater,bodySnow,bodyClock,bodyRain;
          uniform sampler2D bodyTile,bodyDepth;
          uniform mat4 bodyExposureMatrix;
          // Estimate sky exposure from the highest car surface above each
          // world XZ point. Upper wing decks shield the lower elements.
          float bodySky(vec3 p){
            vec4 a=bodyExposureMatrix*vec4(p,1.);
            vec3 q=a.xyz/a.w*.5+.5;
            float above=(q.z-texture2D(bodyDepth,q.xy).r)*5.9;
            return 1.-smoothstep(.018,.088,above);
          }
          vec4 bodySample(vec3 p,vec3 n,float scale){
            vec3 w=abs(n);w*=w;w*=w;w/=max(.0001,w.x+w.y+w.z);
            return texture2D(bodyTile,p.zy*scale)*w.x+
              texture2D(bodyTile,p.xz*scale)*w.y+
              texture2D(bodyTile,p.xy*scale)*w.z;
          }
          // View-space derivatives turn the height atlas into physically
          // oriented normals while leaving the original normal map intact.
          vec3 bodyRelief(vec3 n,float h,vec3 p){
            vec3 dx=dFdx(p),dy=dFdy(p),a=cross(dy,n),b=cross(n,dx);
            float det=dot(dx,a);
            return normalize(max(1.e-8,abs(det))*n-sign(det)*(dFdx(h)*a+dFdy(h)*b));
          }`)
          .replace('#include <map_fragment>',`#include <map_fragment>
            float rainFilm=0.,rainBead=0.,snowLayer=0.,bodyHeight=0.,runoff=0.;
            if(bodyWater>0.||bodySnow>0.){
              vec3 p=vBodyWorld,n=normalize(vBodyNormal);
              float up=clamp(n.y,0.,1.),sky=bodySky(p);
              float receiving=smoothstep(-.23,.28,n.y)*(.29+.71*sky);
              // Contact-angle beads and runoff: water films build on
              // flatter panels; vertical areas drain quicker and form
              // long downward trails. None of these follow the livery.
              if(bodyWater>0.){
                vec4 drops=bodySample(p,n,3.8);
                float retain=.53+.47*up;
                float birth=smoothstep(drops.g-.12,drops.g+.035,bodyWater*retain);
                rainBead=drops.r*birth*receiving;
                rainFilm=smoothstep(.02,.85,bodyWater)*receiving*(.38+.62*up);
                vec3 drift=p;drift.y+=bodyClock*.034;
                vec3 side=abs(n);float denom=max(.001,side.x+side.z);
                float streams=(texture2D(bodyTile,vec2(drift.z*4.6,drift.y*1.7)).b*side.x+
                  texture2D(bodyTile,vec2(drift.x*4.6,drift.y*1.7)).b*side.z)/denom;
                runoff=streams*bodyWater*(1.-up)*receiving*(.54+.46*bodyRain);
                diffuseColor.rgb*=1.-rainFilm*.13-runoff*.11-rainBead*.08;
                bodyHeight=rainBead*.0022+runoff*.0012;
              }
              // Accumulation builds on upward, sky-exposed surfaces, and
              // recedes from those same patches as it melts. Steep, shaded
              // and downward-facing panels cannot grow the powder layer.
              if(bodySnow>0.){
                float grain=bodySample(p,n,19.).a;
                float cloud=bodySample(p,n,2.8).a;
                float holding=smoothstep(.23,.87,up)*sky;
                float deposition=bodySnow*holding*(.78+.44*cloud);
                float dust=smoothstep(.025,.43,deposition)*.28;
                float cover=smoothstep(.26,.82,deposition)*.76;
                snowLayer=clamp(dust+cover,0.,1.)*(.86+.14*grain);
                vec3 snowColor=vec3(.71,.73,.76)+vec3((grain-.5)*.105+(cloud-.5)*.025);
                diffuseColor.rgb=mix(diffuseColor.rgb,snowColor,snowLayer);
                // Relief is shallow on a dusted panel; deeper deposited
                // crystals accentuate folds and the wind-exposed edges.
                bodyHeight=mix(bodyHeight,(.00035+.0042*deposition+.0013*grain)*snowLayer,snowLayer);
              }
            }`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,.12,clamp(rainFilm*.72+rainBead*.65+runoff*.20,0.,.92));
            roughnessFactor=mix(roughnessFactor,.89,snowLayer);`)
          .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
            metalnessFactor*=1.-snowLayer*.96;`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            if(bodyWater>0.||bodySnow>0.)normal=bodyRelief(normal,bodyHeight,-vViewPosition);`)
      }
      m.customProgramCacheKey=()=>cache.call(m)+'-studio-body-weather-'+this.epoch
      m.needsUpdate=true
      // Evict cached shader uniforms that point to this instance's atlas.
      this.restore.push(()=>{m.onBeforeCompile=old;m.customProgramCacheKey=cache;m.dispose();m.needsUpdate=true})
    }
  }
  // A static top-down depth image of the actual assembled vehicle, including
  // tyre occlusion, gives camera-independent precipitation shelter. Build
  // only once on the first wet/snowy frame, with no per-frame render pass.
  private captureExposure(){
    const r=this.renderer,scene=new T.Scene()
    const silhouette=this.car.root.clone(true)
    const material=new T.MeshBasicMaterial({side:T.DoubleSide})
    scene.overrideMaterial=material;scene.add(silhouette)
    silhouette.traverse(o=>{
      if(o instanceof T.Mesh){
        const m=o.material as T.MeshStandardMaterial
        if(m.userData.glass||m.alphaTest>.02)o.visible=false
      }
    })
    const camera=this.skyCamera
    camera.position.set(0,4,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld(true)
    this.skyMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const target=r.getRenderTarget(),viewport=r.getViewport(new T.Vector4()),scissor=r.getScissor(new T.Vector4()),scissorTest=r.getScissorTest()
    try{
      r.setRenderTarget(this.skyTarget);r.setScissorTest(false);r.clear()
      r.render(scene,camera)
      this.ready=true
    }finally{
      r.setRenderTarget(target);r.setViewport(viewport);r.setScissor(scissor);r.setScissorTest(scissorTest)
      scene.clear();material.dispose()
    }
  }
  update(state:SurfaceDeposit,time:number,raining:boolean){
    if((state.water>0||state.snow>0)&&!this.ready)this.captureExposure()
    this.uniforms.bodyWater.value=state.water;this.uniforms.bodySnow.value=state.snow
    this.uniforms.bodyClock.value=time;this.uniforms.bodyRain.value=raining?1:0
  }
  dispose(){
    for(const reset of this.restore)reset()
    this.restore.length=0;this.skyTarget.dispose();this.tile.dispose()
  }
}

import * as T from 'three'

// Finish only the temporary manufacturing view. The parked car and all
// geometry used by the wind solver, collision shapes and inspection stay intact.
type Standard=T.MeshStandardMaterial
function grain(m:Standard,kind:'cast'|'brushed'|'manifold'){
  m.customProgramCacheKey=()=> 'intro-finish-'+kind
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroGrain;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvIntroGrain=transformed;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroGrain;')
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        vec3 q=vIntroGrain;
        float pitch=${kind==='cast'?'172.0':'215.0'};
        float ux=dot(q,vec3(1.,.38,.17))*pitch;
        float vy=dot(q,vec3(.23,1.,.64))*pitch*${kind==='cast'?'1.21':'0.14'};
        float grain=sin(ux)*sin(vy);
        float grainFade=1.-smoothstep(.18,1.65,max(fwidth(ux),fwidth(vy)));
        grain*=grainFade;
        roughnessFactor=clamp(roughnessFactor+grain*${kind==='cast'?'.045':'.032'},.13,.96);
        diffuseColor.rgb*=1.+grain*${kind==='cast'?'.022':'.012'};
        ${kind==='manifold'?'float heat=smoothstep(-.45,.58,q.y+.3*sin(q.x*11.)); diffuseColor.rgb*=mix(vec3(1.12,.97,.79),vec3(.76,.91,1.13),heat);':''}
      `)
  }
}

// The Ferrari source's painted sidepod hides a large yellow atlas patch
// in the exposed shell of the educational assembly. The temporary cell is
// bare satin composite there, not a giant painted sponsor sticker.
export function exposedCellFinish(mesh:T.Mesh,carRoot:T.Group,m:Standard){
  if(!/sf25_(details|generics|decals2)/i.test(m.name))return
  mesh.updateWorldMatrix(true,false)
  carRoot.updateWorldMatrix(true,false)
  const rest=new T.Matrix4().copy(carRoot.matrixWorld).invert().multiply(mesh.matrixWorld)
  m.customProgramCacheKey=()=> 'intro-exposed-composite'
  m.onBeforeCompile=shader=>{
    shader.uniforms.introRest={value:rest}
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroRest; uniform mat4 introRest;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvIntroRest=(introRest*vec4(transformed,1.)).xyz;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vIntroRest;')
      .replace('#include <map_fragment>',`#include <map_fragment>
        float gold=step(diffuseColor.b*1.42,diffuseColor.g)*step(diffuseColor.g*.95,diffuseColor.r)*step(diffuseColor.r,diffuseColor.g*2.1)*step(.075,diffuseColor.g);
        float zone=step(-.75,vIntroRest.x)*step(vIntroRest.x,.20)*step(.15,abs(vIntroRest.z))*step(-.13,vIntroRest.y)*step(vIntroRest.y,.63);
        vec2 uv=vec2(vIntroRest.x,vIntroRest.y)*640.;
        float warp=sin(uv.x+uv.y)*sin(uv.x-uv.y);
        float detail=warp*(1.-smoothstep(.3,2.,max(fwidth(uv.x),fwidth(uv.y))));
        vec3 composite=vec3(.026,.028,.032)*(1.+.26*detail);
        diffuseColor.rgb=mix(diffuseColor.rgb,composite,gold*zone);
      `)
  }
}

export function finishMechanical(groups:T.Object3D[]){
  const changes:{mesh:T.Mesh,previous:Standard}[]=[]
  const materials=new Map<Standard,Standard>()
  for(const group of groups)group.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||o.material.map)return
    const previous=o.material,NAME=previous.name.toLowerCase()
    if(!/alloy|cast|steel|machined|manifold|gunmetal|tool|bronze|polished|anodized|linear guide|bulkhead/.test(NAME))return
    let m=materials.get(previous)
    if(!m){
      m=previous.clone()
      let kind:'cast'|'brushed'|'manifold'=/cast|alloy|bulkhead|gunmetal/.test(NAME)?'cast':'brushed'
      if(/manifold/.test(NAME)){
        kind='manifold'
        m.color.setRGB(.205,.191,.175)
        m.roughness=.38;m.metalness=.86
      }else if(/cast alloy/.test(NAME)){
        m.color.multiplyScalar(.75);m.roughness=.48
      }else if(/machined steel|polished|brushed|linear guide/.test(NAME)){
        m.color.multiplyScalar(.82);m.roughness=Math.max(.28,m.roughness)
      }else if(/bronze|brass/.test(NAME)){
        m.color.lerp(new T.Color(.23,.22,.20),.50);m.roughness=Math.max(.36,m.roughness)
      }
      // Three clones userData through JSON; animated color state needs actual Color instances.
      if(previous.userData.base instanceof T.Color)m.userData.base=m.color.clone()
      if(previous.userData.emission instanceof T.Color)m.userData.emission=previous.userData.emission.clone()
      grain(m,kind)
      materials.set(previous,m)
    }
    o.material=m;changes.push({mesh:o,previous})
  })
  return ()=>{
    for(const {mesh,previous} of changes)mesh.material=previous
    for(const m of materials.values())m.dispose()
  }
}

/** Low-profile keyed socket and drive collar: the shaft should look like a
 * real fastening tool instead of a naked cylindrical pin. Outboard only. */
export function spindleFinish(node:T.Object3D,side:number){
  const scale=node.scale.x
  const shell=new T.MeshStandardMaterial({name:'Tool machined steel drive collar',color:0x30363d,metalness:.84,roughness:.33})
  const ring=new T.MeshStandardMaterial({name:'Tool anodized steel stop ring',color:0x6b6252,metalness:.82,roughness:.37})
  const steel=new T.MeshStandardMaterial({name:'Tool brushed linear guide shoulder',color:0x697078,metalness:.86,roughness:.27})
  const base=Math.abs(node.position.z)
  const attach=(material:T.MeshStandardMaterial,z:number,r:number,length:number,segments:number)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(r/scale,r/scale,length/scale,segments,1,false),material)
    mesh.rotation.x=Math.PI/2
    mesh.position.z=side*(z-base)/scale
    node.add(mesh)
    ;(node.userData.socketCollars??=[]).push(mesh)
  }
  // Existing tool housing occupies 1.16-1.28 m; no extra intrusion toward hub.
  const centre=base-.1175
  attach(shell,centre,.065,.075,16)
  attach(steel,centre-.04,.058,.013,32)
  attach(ring,centre+.043,.064,.009,32)
  attach(shell,centre+.064,.059,.031,12)
}
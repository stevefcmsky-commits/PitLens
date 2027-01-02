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
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float micro=grain*.000052;
        vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
        vec3 rx=cross(py,normal),ry=cross(normal,px);
        float den=dot(px,rx);
        normal=normalize(max(1e-8,abs(den))*normal-sign(den)*(dFdx(micro)*rx+dFdy(micro)*ry));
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
        m.roughness=.29;m.metalness=.90
      }else if(/cast alloy/.test(NAME)){
        m.color.multiplyScalar(.91);m.roughness=.39
      }else if(/machined steel|polished|brushed|linear guide/.test(NAME)){
        m.color.multiplyScalar(.96);m.roughness=Math.max(.19,m.roughness*.82);m.metalness=Math.max(.86,m.metalness)
      }else if(/bronze|brass/.test(NAME)){
        m.color.lerp(new T.Color(.23,.22,.20),.50);m.roughness=Math.max(.36,m.roughness)
      }
      // Three clones userData through JSON; animated color state needs actual Color instances.
      if(previous.userData.base instanceof T.Color)m.userData.base=m.color.clone()
      if(previous.userData.emission instanceof T.Color)m.userData.emission=previous.userData.emission.clone()
      m.envMapIntensity=1.35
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
import * as T from 'three'
import type {Solutions} from './flow-data'

// Registered to the same inlet heights in the two centre sections. Plot
// at the model scale, through the endplate, so small differences stay visible.
export function wakeGuide([corner,straight]:Solutions,blend:{value:number}){
  const xyz=[],attributes=[],indices=[]
  for(const j of [5,6,7]){
    const a=corner[0].paths[j],b=straight[0].paths[j]
    for(const reference of [0,1]){
      let count=0
      for(let i=0;i<a.length;i++){
        const [x,y]=a[i]
        if(x<1.25||x>3.75)continue
        const n=xyz.length/3
        for(const side of [-1,1]){
          xyz.push(x,y,0)
          attributes.push(b[i][1],side,reference)
        }
        if(count++)indices.push(n-2,n-1,n,n,n-1,n+1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('guide',new T.Float32BufferAttribute(attributes,3))
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    uniforms:{blend},transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 guide;
      uniform float blend;
      varying vec3 path;
      void main(){
        path=vec3(position.x,guide.yz);
        vec3 p=position;
        p.y=mix(p.y,guide.x,mix(blend,1.-blend,guide.z));
        p.y+=guide.y*.022;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 path;
      void main(){
        float px=abs(path.y)/max(fwidth(path.y),.001);
        float fade=smoothstep(1.26,1.7,path.x)*(1.-smoothstep(3.12,3.74,path.x));
        float dash=1.-smoothstep(.23,.28,abs(fract(path.x*14.)-.5));
        vec3 colour=mix(vec3(.15,.97,1.),vec3(1.,.75,.22),path.z);
        float edge=smoothstep(.56,1.38,px);
        gl_FragColor=vec4(mix(colour,vec3(.006,.044,.084),edge),
          fade*mix(1.,dash,path.z)*(1.-smoothstep(1.48,2.34,px))*.97);
      }`
  })
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.renderOrder=10
  mesh.visible=false
  return mesh
}

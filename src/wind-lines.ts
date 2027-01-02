import * as T from 'three'
import type {Grid} from './grid'
import {fieldSampler,type Point} from './field-sample'
import {traceWind} from './wind-samples'

// True 3D endpoint streamlines, rather than 2D silhouettes with motion added.
// We fade between separately solved wing states; we never claim that a
// rendered interpolation of streamline geometry solves an intermediate state.
export function streamlines(grid:Grid,band:number,blend:{value:number},phase:{value:number},
  density:{value:number},strength:{value:number}){
  const seeds:Point[]=[]
  const sections=band<0?[-1.08,-.78,-.42,0,.42,.78,1.08]:[[.035,.42,.81][band]]
  const heights=band<0?[.08,.2,.33,.47,.64,.83,1.04,1.28,1.54,1.82]:Array.from({length:17},(_,j)=>.07+j*.113)
  for(const z of sections)for(const y of heights)seeds.push([-4.72,y,z])
  return grid.map((raw,i)=>{
    const field=fieldSampler(raw)
    const positions:number[]=[],travel:number[]=[],weights:number[]=[]
    for(const [n,seed] of seeds.entries()){
      const path=traceWind(raw,seed,field)
      for(let j=1;j<path.length;j++){
        positions.push(...path[j-1],...path[j])
        travel.push((j-1)*.045,j*.045)
        const w=Math.min(1,n%3===0?1:.78)
        weights.push(w*Math.min(1,(j-1)*.12,(path.length-j)*.075),w*Math.min(1,j*.12,(path.length-j-1)*.075))
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('travel',new T.Float32BufferAttribute(travel,1))
    g.setAttribute('weight',new T.Float32BufferAttribute(weights,1))
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{blend,phase,density,strength,end:{value:i}},
      vertexShader:`attribute float travel,weight;varying vec2 info;
        void main(){info=vec2(travel,weight);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float blend,phase,density,strength,end;varying vec2 info;
        void main(){
          float pose=end<.5?1.-blend:blend;
          // Keep endpoint paths out of transitional mixed geometry.
          pose=smoothstep(.51,1.,pose);
          float pulse=.52+.48*pow(.5+.5*cos(6.7*(info.x-phase)),4.);
          gl_FragColor=vec4(vec3(.8,.94,1.),min(.8,pose*info.y*strength*(density/(.75+density))*(.44+.6*pulse)));
        }`})
    const line=new T.LineSegments(g,material);line.renderOrder=4
    return line
  })
}
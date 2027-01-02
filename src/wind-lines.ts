import * as T from 'three'
import type {Grid} from './grid.ts'
import {fieldSampler,type Point} from './field-sample.ts'
import {traceWind} from './wind-samples.ts'

export const streamlineExtent=32
// Guides are explicitly NOT solver tracks. Continue only a valid inlet
// trace and an actual outlet arrival, never a stalled or blocked path.
export function flowGuide(path:Point[]){
  if(path.length<2)return {inlet:undefined,outlet:undefined}
  const first=path[0],last=path.at(-1)!,prev=path.at(-2)!
  const inlet=first[0]<-4.60&&path[1][0]>first[0]?[-streamlineExtent,first[1],first[2]] as Point:undefined
  const outlet=last[0]>4.86&&last[0]>prev[0]?[streamlineExtent,last[1],last[2]] as Point:undefined
  return {inlet,outlet}
}
// True 3D endpoint streamlines, rather than 2D silhouettes with motion added.
// Fade between separately solved wing states; avoid claiming that rendered
// interpolation of streamline geometry solves an intermediate state.
export function streamlines(grid:Grid,band:number,blend:{value:number},phase:{value:number},
  density:{value:number},strength:{value:number}){
  const seeds:Point[]=[]
  const sections=band<0?[-1.08,-.78,-.42,0,.42,.78,1.08]:[[.035,.42,.81][band]]
  const heights=band<0?[.08,.2,.33,.47,.64,.83,1.04,1.28,1.54,1.82]:Array.from({length:17},(_,j)=>.07+j*.113)
  for(const z of sections)for(const y of heights)seeds.push([-4.72,y,z])
  return grid.map((raw,i)=>{
    const field=fieldSampler(raw)
    const positions:number[]=[],travel:number[]=[],weights:number[]=[],actual:number[]=[]
    const segment=(a:Point,b:Point,u:number,v:number,wa:number,wb:number,solved:boolean)=>{
      positions.push(...a,...b);travel.push(u,v);weights.push(wa,wb);actual.push(Number(solved),Number(solved))
    }
    for(const [n,seed] of seeds.entries()){
      const path=traceWind(raw,seed,field)
      if(path.length<2)continue
      const {inlet,outlet}=flowGuide(path)
      const w=n%3===0?1:.78
      const first=path[0],last=path.at(-1)!
      if(inlet)segment(inlet,first,inlet[0]-first[0],0,w,w,false)
      for(let j=1;j<path.length;j++){
        const start=inlet?1:Math.min(1,(j-1)*.12),end=outlet?1:Math.min(1,(path.length-j)*.075)
        const nextStart=inlet?1:Math.min(1,j*.12),nextEnd=outlet?1:Math.min(1,(path.length-j-1)*.075)
        segment(path[j-1],path[j],(j-1)*.045,j*.045,w*Math.min(start,end),w*Math.min(nextStart,nextEnd),true)
      }
      if(outlet){const t=(path.length-1)*.045;segment(last,outlet,t,t+outlet[0]-last[0],w,w,false)}
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('travel',new T.Float32BufferAttribute(travel,1))
    g.setAttribute('weight',new T.Float32BufferAttribute(weights,1))
    g.setAttribute('actual',new T.Float32BufferAttribute(actual,1))
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{blend,phase,density,strength,end:{value:i}},
      vertexShader:`attribute float travel,weight,actual;varying vec4 info;
        void main(){info=vec4(travel,weight,actual,position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float blend,phase,density,strength,end;varying vec4 info;
        void main(){
          float pose=end<.5?1.-blend:blend;
          pose=smoothstep(.51,1.,pose);
          float pulse=.52+.48*pow(.5+.5*cos(6.7*(info.x-phase)),4.);
          float edge=1.-smoothstep(29.,32.,abs(info.w));
          float dash=smoothstep(.15,.25,fract(.85*(info.x-phase)));
          float guide=.51*edge*(.58+.42*dash);
          float numericEdge=info.z*smoothstep(-4.73,-4.25,info.w)*(1.-smoothstep(4.4,4.95,info.w));
          float alpha=min(.8,pose*info.y*strength*(density/(.75+density))*(.44+.6*pulse));
          gl_FragColor=vec4(mix(vec3(.50,.66,.73),vec3(.8,.94,1.),numericEdge),alpha*mix(guide,1.,numericEdge));
        }`})
    const line=new T.LineSegments(g,material);line.renderOrder=4
    return line
  })
}
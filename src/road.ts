import * as T from 'three'
import {sectorSize,type Course,type CoursePoint} from './course'

// A strip aligned to the sampled centreline. Lateral coordinates in metres
// keep the kerbs at the same distance as the four contact-patch queries.
export class Road {
  private points?:CoursePoint[]
  private stripe=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 road,world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        road=uv;world=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec2 road,world;
      float line(float d,float w){
        float edge=max(fwidth(d),.012);
        return 1.-smoothstep(w-edge,w+edge,d);
      }
      void main(){
        float x=road.x,z=abs(road.y);
        float noise=fract(52.982*fract(dot(floor(road*82.),vec2(.06711,.00583))));
        vec3 color=mix(vec3(.042,.053,.066),vec3(.012,.02,.029),smoothstep(5.66,6.,z));
        color*=.88+.2*noise+.16*sin(x*.6);
        color*=1.-.25*exp(-pow(abs(z-.88)*2.,2.));
        float stripe=step(.5,fract(x/3.));
        float dash=line(abs(mod(x+6.,12.)-6.),.65)*line(z,.043);
        color=mix(color,vec3(.7,.75,.8),max(line(abs(z-4.7),.065),dash*.38));
        color=mix(color,mix(vec3(.61,.029,.052),vec3(.57),stripe),line(abs(z-5.17),.34));
        float spot=line(abs(mod(x+6.,12.)-6.),.13)*line(abs(z-5.74),.085);
        color+=vec3(1.,1.5,2.)*spot;
        if(z>20.){
          // Double sided, reflective apex chevrons and edge posts.
          float v=z-24.;
          if(v<0.){
            color=mix(vec3(.04,.06,.086),vec3(.8,.9,1.),step(-.28,v));
          }else{
            float u=road.y<0.?1.-x:x;
            float arrow=abs(fract(u*2.)-.26-abs(v-.5)*.78);
            color=mix(vec3(.008,.012,.019),vec3(1.,.54,.065),line(arrow,.105));
          }
        }
        float fade=1.-smoothstep(90.,210.,length(world));
        gl_FragColor=vec4(color,z>20.?fade:fade*(1.-smoothstep(6.2,8.,z)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  readonly mesh=new T.Mesh(new T.BufferGeometry(),this.stripe)
  private origin=0
  constructor(scene:T.Object3D){
    this.mesh.renderOrder=-5
    this.mesh.frustumCulled=false
    scene.add(this.mesh)
  }
  sync(course:Course,x:number,z:number){
    const points=course.points
    if(this.points!==points){
      this.points=points
      this.origin=points[0].x
      const pos:number[]=[],uv:number[]=[],index:number[]=[]
      // Close the stripe period at each sector seam so regenerating the
      // surrounding window never moves existing road paint.
      const middle=points.find(p=>p.x===this.origin-sectorSize)!.at
      const end=points[points.length-1].at
      for(let i=0;i<points.length;i++){
        const p=points[i],length=p.at<middle?middle:end-middle
        const u=p.at<middle?p.at:p.at-middle
        const along=u/length*Math.round(length/12)*12+(p.at<middle?0:Math.round(middle/12)*12)
        for(const side of [-8,8]){
          pos.push(p.x-this.origin+side*Math.sin(p.heading),0,p.z+side*Math.cos(p.heading))
          uv.push(along,side)
        }
        const k=i*2
        if(i)index.push(k-2,k,k+1,k-2,k+1,k-1)
      }
      const panel=(p:CoursePoint,side:number,arrow:boolean)=>{
        const first=pos.length/3,s=Math.sin(p.heading),c=Math.cos(p.heading)
        const width=arrow?.82:.07
        for(const h of [0,1])for(const dx of [-width,width]){
          const lateral=side*(arrow?6.9:6.24)+dx*c
          pos.push(p.x-this.origin+side*(arrow?6.9:6.24)*s+dx*s,
            arrow?.19+h*.73:h*.58,p.z+lateral)
          uv.push(dx>0?1:0,(arrow?24:23)+h*(arrow?1:.98))
          if(arrow&&side<0)uv[uv.length-1]*=-1
        }
        index.push(first,first+1,first+2,first+2,first+1,first+3)
      }
      let last=-30
      for(const p of points){
        // Re-anchor the spacing as well as the paint at sector boundaries.
        if(p.at===middle)last=middle-30
        const turn=Math.abs(p.curve)>.006
        if(p.at-last<(turn?12:29))continue
        last=p.at
        if(turn)panel(p,-Math.sign(p.curve),true)
        else for(const side of [-1,1])panel(p,side,false)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setIndex(index)
      this.mesh.geometry.dispose()
      this.mesh.geometry=geo
    }
    this.mesh.position.set(this.origin-x,-.008,-z)
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.stripe.dispose()
  }
}

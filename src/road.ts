import * as T from 'three'
import asphaltTexture from '../assets/race-asphalt-packed.webp'
import {courseRails} from './barrier'
import {guardrailGeometry} from './guardrail-model'
import {landGLSL,sunVector} from './track-visuals'
import {TrackScenery} from './track-scenery'
import {roadside,sectorSize,type Course,type CoursePoint} from './course'

// Poly Haven Asphalt Track, CC0; packed normal X/Y, linear-use diffuse
// luma and roughness. Decode once. A 2 m scan tile matches world road metres;
// mipmaps avoid distant shimmer. No network fetch at runtime.
const asphaltScan=new T.TextureLoader().load(asphaltTexture)
asphaltScan.wrapS=asphaltScan.wrapT=T.RepeatWrapping;asphaltScan.colorSpace=T.NoColorSpace;asphaltScan.magFilter=T.LinearFilter;asphaltScan.minFilter=T.LinearMipmapLinearFilter;asphaltScan.anisotropy=4

// One texture for the three distance boards, shared by the whole road.
function brakeSigns(){
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=384
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#edf3ff';ctx.fillRect(0,0,256,384)
  ctx.textAlign='center';ctx.font='italic 900 112px Arial'
  for(let i=0;i<3;i++){
    ctx.fillStyle='#15212f';ctx.fillRect(0,i*128,256,9)
    ctx.fillText(String(50*(i+1)),125,128*i+108)
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

// A strip aligned to the sampled centreline. Lateral coordinates in metres
// keep the kerbs at the same distance as the four contact-patch queries.
export class Road {
  private points?:CoursePoint[]
  private signs=brakeSigns()
  private stripe=new T.ShaderMaterial({
    uniforms:{signs:{value:this.signs},asphaltScan:{value:asphaltScan},wet:{value:0},rain:{value:0},snow:{value:0},service:{value:0},day:{value:1},dusk:{value:0},sun:{value:sunVector(14)}},
    side:T.DoubleSide,transparent:true,depthWrite:true,
    vertexShader:`varying vec2 road,world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        road=uv;world=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec2 road,world;
      uniform sampler2D signs,asphaltScan;
      uniform float wet,rain,snow,service,day,dusk;
      uniform vec3 sun;
      ${landGLSL}
      float line(float d,float w){
        float edge=max(fwidth(d),.012);
        return 1.-smoothstep(w-edge,w+edge,d);
      }
      void main(){
        float x=road.x,z=abs(road.y);
        float grain=tvGrain(road,100.);
        vec4 scan=texture2D(asphaltScan,road*.5);
        // A second rotated UV breaks repetitive periodic marks on long straights.
        vec4 rotatedScan=texture2D(asphaltScan,mat2(.819,-.574,.574,.819)*road*.47+.37);
        scan=mix(scan,rotatedScan,.42);
        float mixgrain=tvNoise(road*vec2(.063,.31));
        vec3 asphalt=vec3(.077,.075,.072)*(.96+.10*mixgrain+.055*(grain-.5)+1.65*(scan.b-.12));
        // Photographed micro-relief receives the same directional sunlight;
        // with no direct sun the normal response smoothly recedes.
        vec2 microNormal=(scan.rg*2.-1.);
        asphalt*=1.+dot(microNormal,normalize(vec2(sun.x+.0001,sun.z)))*.25*day*(1.-rain*.88);
        // A faint racing groove and two narrow rubber paths: not a repeating
        // centre dash in circuit races, nor a harsh screen-space pattern.
        float ideal=.70*sin(x*.013)+.28*sin(x*.037);
        float rubber=exp(-pow((road.y-ideal-.86)*2.1,2.))+exp(-pow((road.y-ideal+.86)*2.1,2.));
        asphalt*=1.-.23*rubber-.15*exp(-pow((road.y-ideal)*.67,2.));
        asphalt*=.985+.045*tvNoise(road*vec2(.75,2.8));
        float aggregate=tvNoise(road*vec2(6.,14.));
        asphalt*=1.+.075*(aggregate-.5)*(1.-smoothstep(.16,.65,max(fwidth(road.x),fwidth(road.y))));
        vec3 color=asphalt;
        color=mix(color,vec3(.042,.045,.039)*(.84+.24*mixgrain),smoothstep(5.55,6.1,z));
        color=mix(color,tvGrass(vec2(x,road.y),day,dusk,wet),smoothstep(6.05,6.75,z));
        float distanceToEye=length(world);
        float detail=1.-smoothstep(.55,2.6,fwidth(x));
        float stripe=mix(.5,step(.5,fract(x/3.)),detail);
        float dash=line(abs(mod(x+6.,12.)-6.),.65)*line(z,.043)*(1.-service);
        color=mix(color,vec3(.7,.72,.66),max(line(abs(z-4.7),.065),dash*.38*detail));
        vec3 kerb=mix(vec3(.44,.026,.031),vec3(.50,.48,.42),stripe);
        kerb*=.94+.055*sin((z-4.8)*48.)*detail;
        color=mix(color,kerb,line(abs(z-5.17),.34));
        float spot=line(abs(mod(x+6.,12.)-6.),.13)*line(abs(z-5.74),.085);
        color+=vec3(.56,.78,1.1)*spot*detail*(1.-day);
        // A marked right-margin service strip, near the start sector. Only
        // enabled by race strategy; painted cues are aligned to the existing road.
        if(service>.5&&road.y<0.&&x>=12.&&x<=118.){
          float edge=line(abs(z-2.60),.06)*step(.45,fract(x/3.));
          float box=step(46.,x)*step(x,112.)*(line(abs(z-2.60),.10)+line(abs(z-4.25),.10)+line(min(abs(x-46.),abs(x-112.)),.10)*step(2.6,z)*step(z,4.25));
          color=mix(color,vec3(.15,.31,.32),min(1.,edge+box)*.83);
        }
        // Water film collects in low road texture and changes the BRDF.
        // Schlick Fresnel preserves the dark dry/wet distinction at normal
        // incidence, while a GGX-like microfacet lobe gives grazing sheen.
        if(z<6.7){
          float paved=1.-smoothstep(5.7,6.6,z);
          float relief=tvNoise(road*vec2(.036,.82))*.70+tvNoise(road*vec2(.24,1.75))*.30;
          float pools=smoothstep(relief-.075,relief+.035,wet*.82+.05)*smoothstep(.18,.58,wet);
          float film=smoothstep(0.,.48,wet);
          vec3 viewDir=normalize(cameraPosition-vec3(world.x,-.008,world.y));
          float grit=tvGrain(road,41.);
          float detailFade=1.-smoothstep(.025,.28,max(fwidth(road.x),fwidth(road.y)));
          vec2 scanN=(scan.rg*2.-1.)*detailFade*.30;
          vec3 n=normalize(vec3(scanN.x+(grit-.5)*.025*detailFade,1.,scanN.y+(aggregate-.5)*.03*detailFade));
          n=mix(n,vec3(0.,1.,0.),pools*.84);
          float rough=mix(clamp(scan.a,.52,.95),mix(.35,.12,pools),film);
          float cosV=max(.02,dot(n,viewDir)),fresnel=.022+.978*pow(1.-cosV,5.);
          vec3 reflected=reflect(-viewDir,n),halfDir=normalize(viewDir+sun);
          float nh=max(0.,dot(n,halfDir)),a=rough*rough,a2=a*a;
          float distribution=a2/(3.14159*pow(max(.014,nh*nh*(a2-1.)+1.),2.));
          float cloud=max(rain*.94,wet*.26),direct=(day+.35*dusk)*(1.-cloud*.92);
          vec3 sky=mix(vec3(.025,.042,.075),mix(vec3(.39,.51,.68),vec3(.66,.35,.16),dusk*.72),day+.22*dusk);
          sky=mix(sky,vec3(.37,.43,.48)*(.12+.88*day),cloud*.83);
          sky*=.62+.38*exp(-max(0.,reflected.y)*2.6);
          vec3 sunlight=mix(vec3(1.,.88,.68),vec3(1.,.47,.18),dusk*.78);
          color*=1.-paved*film*(.21+.25*pools);
          color+=paved*(sky*fresnel*(.024+film*(.23+.29*pools)) + sunlight*min(.42,distribution*.023)*direct*(.09+film*.52));
          // On the lit track at night, wet patches pick up narrow lamp glints
          // without adding a painted reflection to every square of asphalt.
          float lampGlint=exp(-pow((mod(x+32.,64.)-32.)/7.5,2.));
          color+=vec3(.18,.26,.36)*lampGlint*fresnel*film*(1.-day)*paved*(.3+pools*.7);
        }
        if(z>59.){
          // A canopy, tiers of spectators and a lit pit building share
          // the track draw call. All patterns are in track metres.
          float bay=fract(x/6.);
          float v=fract(z/10.);
          if(z>=100.){
            color=mix(vec3(.015,.02,.03),vec3(.97),mod(floor(x*2.)+floor((z-100.)*2.),2.));
          }else if(z>=90.){
            color=mix(vec3(.018,.026,.037),vec3(1.,.08,.035),step(.72,v));
            color+=vec3(.55,.65,.72)*line(abs(v-.1),.03);
          }else if(z>=80.){
            float windows=step(.045,bay)*step(.12,v)*step(v,.87);
            color=mix(vec3(.185,.187,.171),vec3(.045,.076,.101),windows);
            color+=vec3(.30,.38,.42)*windows*step(.8,v);
            color+=vec3(.1,.16,.21)*step(.61,v)*step(.22,bay)*step(bay,.76);
          }else if(z>=70.){
            vec2 seat=vec2(x*1.9,v*14.);
            float tone=fract(47.83*fract(dot(floor(seat),vec2(.12,.137))));
            color=mix(vec3(.09,.10,.11),vec3(.37,.33,.28),tone);
            color=mix(color,vec3(.49,.047,.032),step(.90,tone));
            color=mix(color,vec3(.04,.15,.36),step(.78,tone)*step(tone,.85));
            color*=.57+.43*step(.22,fract(seat.y));
            color=mix(color,vec3(.034,.045,.063),step(.942,bay));
          }else{
            color=mix(vec3(.06,.075,.085),vec3(.39,.43,.46),step(.36,v));
            color*=.72+.28*step(.44,fract(v*4.));
            color+=vec3(.85,.14,.06)*step(.77,v)*step(.72,bay);
          }
        }else if(z>39.){
          color=gl_FrontFacing?vec3(.085):texture2D(signs,vec2(x,z-40.)).rgb;
        }else if(z>29.){
          float bulbs=step(.07,fract(x*4.))*step(.08,fract((z-30.)*2.));
          color=z>=30.?vec3(1.2,1.65,2.1)*mix(.42,1.,bulbs):vec3(.066,.082,.099);
        }else if(z>20.){
          // Only the approach side should display a driving instruction.
          float v=z-24.;
          if(v<0.){
            color=mix(vec3(.04,.06,.086),vec3(.8,.9,1.),step(-.28,v));
          }else{
            float u=road.y<0.?1.-x:x;
            float arrow=abs(fract(u*2.)-.26-abs(v-.5)*.78);
            color=gl_FrontFacing?vec3(.085):mix(vec3(.008,.012,.019),vec3(1.,.54,.065),line(arrow,.105));
          }
        }
        // Daytime is a warmer, legible road, not a brightened night palette.
        if(z<6.05){
          float lamp=exp(-pow((mod(x+32.,64.)-32.)/13.5,2.));
          float cloud=max(rain*.90,wet*.26);
          color*=.35+.93*day*(1.-cloud*.29)+.31*dusk+.62*lamp*(1.-day)*(1.-dusk*.5);
        }
        if(z>20.)color*=.38+day*.92+dusk*.28;
        if(z<8.)color=mix(color,color*vec3(1.14,1.02,.83),dusk*.38);
        // Snow accumulation is continuous; the main racing line wears thinner
        // than runoff and shoulders. Filter subpixel crystal grain at speed.
        if(snow>.001&&z<8.){
          float drift=.62*tvNoise(road*vec2(.025,.33))+.27*tvNoise(road*vec2(.18,1.47))+.11*tvNoise(road*vec2(2.1,3.3));
          float laneWear=exp(-pow((road.y-ideal)*.42,2.));
          float masses=snow*(.76+.43*drift)*(1.-.33*laneWear);
          float cover=smoothstep(.021,.73,masses);float crystals=tvGrain(road,116.);
          float compact=smoothstep(.36,.85,snow)*laneWear;
          vec3 snowColor=mix(vec3(.66,.70,.75),vec3(.41,.47,.54),compact*.42);
          snowColor*=.91+.13*drift+.12*(crystals-.5);
          snowColor*=.26+.97*day*(1.-rain*.27)+.24*dusk;
          color=mix(color,snowColor,cover);
        }
        color=mix(color,tvHaze(day,dusk,wet),.77*smoothstep(75.,660.,distanceToEye));
        float fade=1.-smoothstep(425.,680.,distanceToEye);
        float alpha=z>20.?fade:fade*(1.-smoothstep(6.2,8.,z));
        if(alpha<.003)discard;
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  readonly mesh=new T.Mesh(new T.BufferGeometry(),this.stripe)
  private guardMesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.35,side:T.DoubleSide}))
  private origin=0
  private scenery:TrackScenery
  constructor(scene:T.Object3D){
    this.mesh.renderOrder=-5
    this.mesh.frustumCulled=false
    this.guardMesh.frustumCulled=false
    this.mesh.add(this.guardMesh)
    this.scenery=new TrackScenery(this.mesh)
    scene.add(this.mesh)
  }
  weather(wet:number,service:boolean,day=1,dusk=0,sun=sunVector(14),rain=0,snow=0){this.stripe.uniforms.wet.value=wet;this.stripe.uniforms.rain.value=rain;this.stripe.uniforms.snow.value=snow;this.stripe.uniforms.service.value=+service;this.stripe.uniforms.day.value=day;this.stripe.uniforms.dusk.value=dusk;this.stripe.uniforms.sun.value.copy(sun);this.scenery.weather(sun,day,wet)}
  sync(course:Course,x:number,z:number){
    const points=course.points
    if(this.points!==points){
      this.points=points
      this.origin=points[0].x
      const pos:number[]=[],uv:number[]=[],index:number[]=[]
      // Close the stripe period at each sector seam so regenerating the
      // surrounding window never moves existing road paint.
      const seams=course.lap?[points[0],points.at(-1)!]:points.filter(p=>p.x%sectorSize===0)
      let start=0,base=0
      for(let i=0;i<points.length;i++){
        const p=points[i]
        if(start+2<seams.length&&p===seams[start+1]){
          base+=Math.round((p.at-seams[start].at)/12)*12;start++
        }
        const length=seams[start+1].at-seams[start].at
        const along=base+(p.at-seams[start].at)/length*Math.round(length/12)*12
        for(const side of [-8,8]){
          pos.push(p.x-this.origin+side*Math.sin(p.heading),0,p.z+side*Math.cos(p.heading))
          uv.push(along,side)
        }
        const k=i*2
        if(i)index.push(k-2,k,k+1,k-2,k+1,k-1)
      }
      const board=(p:CoursePoint,side:number,w:number,bottom:number,h:number,v:number,span:number)=>{
        const k=pos.length/3
        for(const up of [0,1])for(const dx of [-w,w]){
          const at=roadside(p,side+dx)
          pos.push(at.x-this.origin,bottom+h*up,at.z)
          uv.push(dx<0?1:0,v+up*span)
        }
        index.push(k,k+1,k+2,k+2,k+1,k+3)
      }
      if(course.lap){
        const start=points[0]
        for(const side of [-1,1])board(start,side*8,.24,0,6.9,29,.98)
        board(start,0,8.24,5.72,1.18,100,1.99)
        board(start,0,3,5.36,.36,90,9.9)
        const k=pos.length/3
        for(const x of [-.5,.5])for(const z of [-4.7,4.7]){
          pos.push(x,.012,z);uv.push(z,100+x+.5)
        }
        index.push(k,k+1,k+2,k+2,k+1,k+3)
      }
      let last=-30,light=-65
      // Mark actual distances before a bend, on the outside of its entry.
      // Place a board only when the whole run-up is straight.
      for(let i=1;i<points.length;i++){
        const bend=points[i]
        if(!bend.curve||points[i-1].curve)continue
        let j=i-1
        for(let n=1;n<=3;n++){
          while(j>=0&&!points[j].curve&&points[j].at>bend.at-n*50)j--
          if(j<0||points[j].curve)break
          const p=points[j],d=bend.at-n*50-p.at
          const at={...p,x:p.x-d*Math.cos(p.heading),z:p.z+d*Math.sin(p.heading)}
          const side=-8.7*Math.sign(bend.curve)
          board(at,side,.07,0,.51,29.1,.78)
          board(at,side,1.08,.51,1.08,41-n/3+.005,1/3-.01)
        }
      }
      for(const p of points){
        // Re-anchor the spacing as well as the paint at sector boundaries.
        if(!course.lap&&p.x%sectorSize===0){last=p.at-30;light=p.at-26}
        if(p.at-light>=64&&(!course.lap||course.lap-p.at>36)){
          light=p.at
          for(const side of [-1,1]){
            board(p,side*11.8,.108,0,6.87,29.1,.84)
            board(p,side*11.8,1.26,6.87,.66,30,1)
          }
        }
        const turn=Math.abs(p.curve)>.004
        if(course.lap&&course.lap-p.at<10)continue
        if(p.at-last<(turn?15:29))continue
        last=p.at
        if(turn){
          const side=-Math.sign(p.curve)
          board(p,side*8.1,.055,0,.48,29.1,.78)
          // UV runs right-to-left on the driver's approach. Mirror it for
          // right turns, keeping the board on the outside of the bend.
          board(p,side*8.1,.94,.48,.82,-24*side,-side)
        }else for(const side of [-1,1])board(p,side*6.67,.07,0,.58,23,.98)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setIndex(index)
      this.mesh.geometry.dispose()
      this.mesh.geometry=geo
      this.guardMesh.geometry.dispose()
      this.guardMesh.geometry=guardrailGeometry(courseRails(points),this.origin)
      this.scenery.replace(points,this.origin,!!course.lap)
    }
    this.mesh.position.set(this.origin-x,-.008,-z)
  }
  dispose(){
    this.scenery.dispose()
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.guardMesh.geometry.dispose()
    this.guardMesh.material.dispose()
    this.stripe.dispose()
    this.signs.dispose()
  }
}

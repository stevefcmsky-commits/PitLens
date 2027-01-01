import * as T from 'three'
import type {Car} from './car'
import type {Pursuit} from './pursuit'

export class PursuitDash{
  private screen?:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private elapsed=1
  constructor(car:Car){
    const dash=car.assemblies.dash
    if(!dash)return
    const canvas=document.createElement('canvas')
    canvas.width=384;canvas.height=216
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.generateMipmaps=false;map.minFilter=T.LinearFilter
    const {frame,bounds}=dash,size=bounds.getSize(new T.Vector3())
    const screen=this.screen=new T.Mesh(new T.PlaneGeometry(size.z*.98,size.y*.96),new T.MeshBasicMaterial({map,toneMapped:false}))
    bounds.getCenter(screen.position);screen.position.x=bounds.max.x+.0012
    screen.rotation.y=Math.PI/2;frame.add(screen)
  }
  update(dt:number,race:Pursuit,gas:number,brake:number){
    this.elapsed+=dt
    const map=this.screen?.material.map
    if(!map||this.elapsed<.065)return
    this.elapsed=0
    const g=(map.image as HTMLCanvasElement).getContext('2d')!
    const speed=Math.round(race.speed*3.6),limits=[111,140,175,210,245,283,319,359]
    const gear=limits.findIndex(v=>speed<v)+1||8
    const rpm=Math.min(12000,Math.max(3200,speed/limits[gear-1]*11800))
    g.fillStyle='#070d15';g.fillRect(0,0,384,216)
    for(let i=0;i<16;i++){
      g.fillStyle=i<rpm/12000*16?(i<8?'#42ed98':i<13?'#ff4554':'#599fff'):'#26303e'
      g.fillRect(4+i*23.6,4,20,14)
    }
    g.textAlign='center';g.fillStyle='#edf7fb'
    g.font='bold 145px Arial';g.fillText(String(gear),193,151)
    g.font='bold 46px Arial';g.fillText(String(speed),65,105)
    g.font='bold 37px Arial';g.fillText((race.energy*2.45).toFixed(1),315,105)
    g.fillStyle='#a3b3ca';g.font='bold 19px Arial'
    g.fillText('KM/H',65,61);g.fillText('BOOST S',315,61)
    g.fillStyle=race.active?'#4fe7af':'#a3b3ca'
    g.fillText(race.active?'DEPLOY':'AUTO',315,153)
    g.fillStyle='#27313c';g.fillRect(6,181,179,16);g.fillRect(199,181,179,16)
    g.fillStyle='#fa4151';g.fillRect(185,181,-179*brake,16)
    g.fillStyle='#29e394';g.fillRect(199,181,179*gas,16)
    map.needsUpdate=true
  }
  dispose(){
    const s=this.screen
    if(!s)return
    s.removeFromParent();s.material.map?.dispose();s.material.dispose();s.geometry.dispose()
  }
}

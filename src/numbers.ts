import {CanvasTexture,Mesh,MeshStandardMaterial,type Object3D,type Texture} from 'three'
import {seasonNumbers,teamById,type Team,type TeamID} from './teams.ts'

type Driver={number:number,abbr:string,driver:string}

// The eight separate decal sheets use different UV islands. Coordinates
// below are measured on a 310-unit reference square, not in screen space.
function artwork(team:Team,d:Driver,original:Texture,field=false){
  const c=document.createElement('canvas')
  const atlas=['wil','alp','haa'].includes(team.id)
  // Field atlas copies retain the same normalized UVs at 256px. Render only
  // the local decal update at twice that resolution, not a full-size GLB.
  c.width=field?512:atlas?original.image.width:1024
  c.height=field?Math.round(512*original.image.height/original.image.width):atlas?original.image.height:1024
  const g=c.getContext('2d')!
  const white='#f7f8f7',black='#0d1018',n=String(d.number)
  function print(s:string,x:number,y:number,w:number,h:number,fill:string,stroke='',italic=false){
    g.save()
    g.font='900 120px "Arial Black", Arial, sans-serif'
    const m=g.measureText(s)
    g.translate(x,y)
    g.scale(w/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight),h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
    if(italic)g.transform(1,0,-.16,1,0,0)
    const a=(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,b=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2
    if(stroke){g.lineWidth=8;g.strokeStyle=stroke;g.lineJoin='round';g.strokeText(s,a,b)}
    if(fill){g.fillStyle=fill;g.fillText(s,a,b)}
    g.restore()
  }
  if(atlas){
    g.drawImage(original.image,0,0,c.width,c.height)
    g.scale(c.width/4087,c.height/3504)
    const s=730,alp=team.id==='alp',wil=team.id==='wil'
    // Patch only the flat paint under the original number. Both sides
    // have their own upright UVs. The nose is rotated 90 degrees.
    g.save();g.translate((3.05+(alp?-1.544:wil?-1.457:-1.7))*s,3.74*s);g.rotate(Math.PI/2)
    g.fillStyle=alp?'#fc6fae':wil?'#006cc8':white
    g.fillRect(-72,-49,144,98)
    print(n,0,0,alp?107:wil?128:119,alp?76:wil?86:82,wil?white:black)
    g.restore()
    if(!wil)for(const side of [1,-1]){
      g.save()
      g.translate(((side>0?3.05:2.55)+side*((alp?1.353:1.378)-2.99))*s,((side>0?1.34:2.68)-.26-(alp?.761:.756))*s)
      if(alp)g.rotate(.085*side)
      g.fillStyle=alp?black:white
      g.fillRect(-49,alp?-34:-20,98,alp?68:40)
      print(n,0,0,85,alp?60:34,alp?white:black)
      g.restore()
    }
  }else{
    g.scale(c.width/310,c.height/310)
    const last=d.driver.split(' ').at(-1)!.toUpperCase()
    switch(team.id){
      case 'fer':
        g.drawImage(original.image,0,0,original.image.width,original.image.height,0,0,310,310)
        g.clearRect(228,8,74,41);g.clearRect(0,50,310,260)
        print(n,257,30,46,26,white,'',true)
        for(const x of [77,234]){
          print('CHARLES',x+19,61,80,12,white,'',true)
          print(last,x,77,114,12,white,'',true)
        }
        print(n,147,207,190,111,white,'',true)
        break
      case 'rbr':
        print(d.driver.toUpperCase(),155,88,222,26,white)
        print(d.abbr+'  '+n,155,41,142,24,white)
        print(n,155,228,n.length===1?88:94,108,'#e81c2a',white)
        break
      case 'mcl':
        print(last,125,30,176,30,white);print(last,125,75,176,30,black)
        print(n,265,54,40,35,white);print(n,151,201,132,134,'#151515')
        break
      case 'amr':
        print('LANCE',67,9,64,8,white);print(last,54,24,82,14,white)
        print('STR18',241,17,74,17,white);print(n,151,203,178,148,'#d6e956',black)
        break
      case 'mer':
        print('Kimi',78,36,95,43,white)
        g.fillStyle='#0c0d0e';g.fillRect(176,9,122,59);print('Kimi 12',237,38,96,22,white)
        for(const x of [77,232])print(n,x,203,103,145,'',x===77?'#101010':'#80b8cb')
        break
      case 'aud':
        g.drawImage(original.image,0,0,original.image.width,original.image.height,0,0,310,310)
        g.clearRect(0,0,125,60);g.clearRect(182,0,128,60);g.clearRect(0,65,310,245)
        print(n+'  GABRIEL',80,23,75,9,white);print(last,249,23,98,9,white)
        print(last,155,94,245,24,black);print(n,155,200,109,132,'#ec4800')
        break
      case 'cad':
        g.fillStyle='#0c0d0e';g.fillRect(57,10,196,40)
        print('V.BOTTAS',155,30,186,33,white);print(n,148,155,141,138,white)
        break
      case 'vca':
        print(last,157,44,108,21,black,'',true)
        print(n,62,194,52,118,'#0400de','',true)
        print(n,236,194,70,83,'#e40003',white,true)
    }
  }
  const map=new CanvasTexture(c)
  map.flipY=original.flipY;map.colorSpace=original.colorSpace
  map.wrapS=original.wrapS;map.wrapT=original.wrapT;map.anisotropy=original.anisotropy
  map.offset.copy(original.offset);map.repeat.copy(original.repeat);map.center.copy(original.center)
  map.rotation=original.rotation;map.channel=original.channel
  return map
}

// The regular second-driver identity is fixed independently of historical
// qualifying substitutions; race decals must never inherit a substitute.
const second:Record<TeamID,Driver>={
 fer:{number:16,abbr:'LEC',driver:'Charles LECLERC'},mcl:{number:81,abbr:'PIA',driver:'Oscar PIASTRI'},
 mer:{number:12,abbr:'ANT',driver:'Kimi ANTONELLI'},rbr:{number:6,abbr:'HAD',driver:'Isack HADJAR'},
 amr:{number:18,abbr:'STR',driver:'Lance STROLL'},wil:{number:55,abbr:'SAI',driver:'Carlos SAINZ'},
 alp:{number:43,abbr:'COL',driver:'Franco COLAPINTO'},haa:{number:31,abbr:'OCO',driver:'Esteban OCON'},
 vca:{number:30,abbr:'LAW',driver:'Liam LAWSON'},aud:{number:5,abbr:'BOR',driver:'Gabriel BORTOLETO'},
 cad:{number:77,abbr:'BOT',driver:'Valtteri BOTTAS'}
}
const numberMaterial=(m:MeshStandardMaterial)=>!!m.map&&/number|^paint-atlas$|^a526_nose_paint$/i.test(m.name)

// GLTF field instances share meshes, materials and original texture images.
// Never mutate or dispose any of those on a teammate switch; each variant
// only owns the cloned number-bearing materials and its small CanvasTexture.
export function fitFieldNumber(root:Object3D,id:TeamID,number:number){
 const team=teamById(id)
 if(!seasonNumbers[id].includes(number)||number===team.no)return
 const driver=second[id]
 if(driver.number!==number)throw Error('Field number has no matching roster identity')
 let original:Texture|undefined,variant:CanvasTexture|undefined
 const clones=new Map<MeshStandardMaterial,MeshStandardMaterial>()
 const restore:{mesh:Mesh,material:Mesh['material']}[]=[]
 root.traverse(obj=>{
  if(!(obj instanceof Mesh))return
  const replace=(m:MeshStandardMaterial)=>{
   if(!(m instanceof MeshStandardMaterial)||!numberMaterial(m))return m
   if(!original){original=m.map!;variant=artwork(team,driver,original,true)}
   if(m.map!==original)throw Error('Field team has more than one number atlas')
   let clone=clones.get(m)
   if(!clone){clone=m.clone();clone.map=variant!;clones.set(m,clone)}
   return clone
  }
  const old=obj.material
  const next=Array.isArray(old)?old.map(m=>replace(m as MeshStandardMaterial)):replace(old as MeshStandardMaterial)
  if(Array.isArray(old)?old.some((m,i)=>m!==(next as MeshStandardMaterial[])[i]):old!==next){restore.push({mesh:obj,material:old});obj.material=next}
 })
 if(!variant)throw Error('Field model missing number-bearing material: '+id)
 return ()=>{for(const {mesh,material} of restore)mesh.material=material;for(const m of clones.values())m.dispose();variant?.dispose()}
}

export class DriverDecals{
  private original?:Texture
  private variant?:CanvasTexture
  private current?:number
  get number(){return this.current}
  private materials:MeshStandardMaterial[]=[]
  register(m:MeshStandardMaterial){
    // A526 nose has its own surface material but shares the same atlas.
    // Repaint it too; otherwise Colapinto gets a 43 fin and a 10 nose.
    if(!numberMaterial(m))return
    this.original??=m.map!
    this.materials.push(m)
  }
  apply(team:Team,d:Driver){
    if(!this.original||this.current===d.number)return
    this.current=d.number
    this.variant?.dispose()
    this.variant=d.number===team.no?undefined:artwork(team,d,this.original)
    if(this.variant)this.original.dispose()
    for(const m of this.materials)m.map=this.variant??this.original
  }
  dispose(){
    if(this.variant)this.original?.image.close?.()
  }
}
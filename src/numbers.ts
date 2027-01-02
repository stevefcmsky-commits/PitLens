import {CanvasTexture,type MeshStandardMaterial,type Texture} from 'three'
import type {Team} from './teams'

type Driver={number:number,abbr:string,driver:string}

// The eight separate decal sheets use different UV islands. Coordinates
// below are measured on a 310-unit reference square, not in screen space.
function artwork(team:Team,d:Driver,original:Texture){
  const c=document.createElement('canvas')
  const atlas=['wil','alp','haa'].includes(team.id)
  c.width=atlas?original.image.width:1024
  c.height=atlas?original.image.height:1024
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
    g.drawImage(original.image,0,0)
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
  return map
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
    if(!m.map||!/number|^paint-atlas$|^a526_nose_paint$/i.test(m.name))return
    this.original??=m.map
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
import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
// An independently drawn flank strip, never a photographic decal. Main
// deck numbering remains on the existing paint-atlas.
export function haasNoseCheek(){
  const width=2048,height=1408,c=document.createElement('canvas')
  c.width=width;c.height=height
  const g=c.getContext('2d')
  g.fillStyle='#11151a';g.fillRect(0,0,width,height)
  const sx=width/1.735,sy=height*.47/.6,ink='#ed172f',white='#ebebeb'
  const crown=[[-2.758,.233],[-2.748,.246],[-2.721,.257],[-2.66,.281],[-2.44,.353],[-2.23,.428],[-1.928,.52],[-1.705,.602],[-1.291,.69],[-1.078,.704]]
  for(const hand of [1,-1]){
    const offset=(hand===1?.015:.515)*height
    g.save()
    g.setTransform(sx,0,0,-sy,2.80*sx,offset+.745*sy)
    g.beginPath();g.rect(-2.80,.145,1.735,.6);g.clip()
    const base=g.createLinearGradient(0,.18,0,.72)
    base.addColorStop(0,'#0d1116');base.addColorStop(.7,'#15181c');base.addColorStop(1,'#202027')
    g.fillStyle=base;g.fillRect(-2.8,.145,1.735,.6)
    g.strokeStyle='rgba(110,115,123,.14)';g.lineWidth=.001
    for(let k=-3.5;k<-1.03;k+=.006){g.beginPath();g.moveTo(k,.145);g.lineTo(k+.6,.745);g.stroke()}
    const strip=(hi,lo,fill)=>{
      g.fillStyle=fill;g.beginPath()
      const pts=[...crown.map(([x,y])=>[x,y-hi]),...crown.slice().reverse().map(([x,y])=>[x,y-lo])]
      g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);g.closePath();g.fill()
    }
    // Narrow red lip below the nose deck; most of the flank is exposed
    // carbon as evidenced by the side and close track views.
    strip(.007,.014,white);strip(.014,.037,ink)
    function mark(label,x,y,w,h,angle=0){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(hand,-1)
      g.font='900 100px Arial';g.fillStyle=white
      const m=g.measureText(label),hh=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent
      g.scale(w/m.width,h/hh)
      g.fillText(label,-m.width/2,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);g.restore()
    }
    mark('FIA',-1.93,.459,.065,.036,.19)
    mark('UCM',-2.12,.384,.118,.027,.25)
    mark('SINGHA',-1.78,.489,.14,.026,.12)
    g.restore()
  }
  return c.toDataURL().split(',')[1]
}
// Low-gloss carbon and sponsor marks mapped to the thinner fixed profile,
// rather than reusing the oversized launch-wing atlas island.
export function haasMainplane(){
 const c=document.createElement('canvas');c.width=1024;c.height=2048
 const g=c.getContext('2d'),w=c.width,h=c.height
 g.fillStyle='#101317';g.fillRect(0,0,w,h)
 for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
  const flip=((x>>3)+(y>>3))%4<2
  g.fillStyle=flip?'rgba(40,43,47,.26)':'rgba(7,9,11,.32)'
  g.fillRect(x,y,8,8)
  g.strokeStyle='rgba(70,73,78,.13)';g.lineWidth=1
  g.beginPath();g.moveTo(x,y+(flip?1:6));g.lineTo(x+8,y+(flip?6:1));g.stroke()
 }
 for(const hand of [1,-1]){
  const y=h*(.5+.25*hand)
  g.save();g.translate(w*.59,y);g.rotate(Math.PI/2);g.scale(hand,1)
  const stamp=(txt,cx,cy,w,h,font)=>{
   g.save();g.translate(cx,cy);g.font=font+' 100px Arial';const m=g.measureText(txt)
   g.fillStyle='#e9e9e9';g.textAlign='center';g.scale(w/m.width,h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));g.fillText(txt,0,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);g.restore()
  }
  stamp('IC',0,0,280,115,'italic 900')
  stamp('Your Trading Edge',0,125,342,30,'400')
  g.restore()
 }
 return c.toDataURL().split(',')[1]
}

// Keep the preparation reproducible from source. Called only when this
// file is a CLI entry point; importers may also reuse the draw function.
if(process.argv[1]&&process.argv[1].replaceAll('\\','/').endsWith('/vf26-livery.mjs')){
 const browser=await chromium.launch({channel:'msedge'})
 try{
  const page=await browser.newPage()
  writeFileSync('cache/haa-nose-cheek.png',Buffer.from(await page.evaluate(haasNoseCheek),'base64'))
  writeFileSync('cache/haa-mainplane.png',Buffer.from(await page.evaluate(haasMainplane),'base64'))
 }finally{await browser.close()}
}

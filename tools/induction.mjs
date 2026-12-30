import * as T from 'three'
import {returns} from './coolers.mjs'

// Only the fitted cooler connections and the exposed features described in
// CREDITS have external references. Castings are illustrative sections.
// Do not invent charge-pipe connections for an unphotographed installation.
export function induction({begin,add,box,pipe,cyl,ring,sleeve,iron,silver,dark,rubber,bright},teams){
  function chamber(m,z,depth,outline){
    const path=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)))
    path.closePath()
    const g=new T.ExtrudeGeometry(path,{depth:depth-.012,bevelSize:.006,bevelThickness:.006,bevelSegments:3})
    add(g,m,0,0,z-depth/2+.006)
  }
  for(const {id,pu} of teams){
    begin('v6_intake_'+id)
    if(pu==='Red Bull Ford'){
      for(const s of [-1,1]){
        chamber(dark,s*.049,.083,[[-.165,.284],[.147,.284],[.162,.309],[.119,.342],[-.152,.353]])
        for(let i=-2;i<=2;i++)box(iron,i*.059,.353-i*.0024,s*.049,.008,.007,.064,0,0,-.04,.003)
      }
    }else if(pu==='Honda'){
      for(const s of [-1,1]){
        chamber(rubber,s*.055,.077,[[-.152,.287],[.149,.287],[.146,.323],[.106,.34],[-.116,.351],[-.153,.338]])
        box(iron,-.007,.313,s*.094,.287,.011,.004,0,0,-.018,.002)
        for(const x of [-.092,.05])box(iron,x,.317,s*.055,.011,.077,.08,0,0,-.051,.004)
      }
      box(dark,0,.304,0,.115,.045,.046,0,0,0,.014)
    }else if(pu==='Mercedes'){
      chamber(silver,0,.159,[[-.158,.285],[.155,.285],[.146,.31],[.08,.332],[-.083,.352],[-.141,.347]])
      for(const s of [-1,1])for(const x of [-.086,0,.086]){
        pipe(iron,.003,[[x,.289,s*.081],[x,.325-x*.1,s*.078],[x-.014,.351-x*.12,s*.027]],7)
      }
    }else if(pu==='Ferrari'){
      chamber(dark,0,.15,[[-.151,.287],[.163,.287],[.163,.34],[.117,.349],[-.108,.336],[-.154,.309]])
      for(const s of [-1,1]){
        box(iron,.002,.305,s*.075,.308,.006,.008,0,0,0,.003)
        box(iron,-.014,.345,s*.043,.22,.006,.01,0,0,.058,.003)
      }
    }else if(pu==='Audi'){
      chamber(iron,0,.152,[[-.154,.285],[.154,.285],[.137,.315],[.069,.346],[-.069,.346],[-.137,.315]])
      box(dark,0,.353,0,.149,.009,.132,0,0,0,.004)
      for(const s of [-1,1])for(const x of [-.059,0,.059])cyl(bright,x,.359,s*.054,.004,.006,0,0,6)
    }else throw Error('Missing inlet shape for '+pu)
    for(const [x,y,z,axis,r] of returns[id]??[]){
      // The metal clamp straddles the joint, the boot reaches into the casting.
      const neck=axis==='x'?[x+.012,y,z]:[x,y-.012,z]
      sleeve(rubber,...neck,r-.004,r+.003,.031,axis)
      ring(silver,x,y,z,r+.003,.002,axis)
      ring(iron,...neck,r+.003,.002,axis)
    }
    begin('v6_covers_'+id)
    for(const s of [-1,1]){
      const a=s*Math.PI/4,h=Math.SQRT1_2
      const at=(x,t,d=.302)=>[x,h*(d-t),s*h*(d+t)]
      const plate=(m,x,t,w,b,d=.29,height=.021)=>box(m,...at(x,t,d),w,height,b,a,0,0,.005)
      const rib=(x,t,u,v)=>pipe(iron,.003,[at(x,t),at((x+u)/2,(t+v)/2),at(u,v)],3)
      if(pu==='Honda'){
        plate(dark,0,0,.356,.106)
        for(let i=-3;i<3;i++){
          const x=.054*i
          rib(x,-.042,x+.027,.042)
          rib(x+.027,.042,x+.054,-.042)
        }
        for(const t of [-.05,.05])plate(silver,0,t,.354,.008,.298,.012)
      }else if(pu==='Ferrari'){
        plate(iron,0,0,.354,.098,.288,.017)
        for(const t of [-.032,.032])plate(dark,0,t,.346,.038,.298,.011)
        for(const x of [-.15,-.052,.052,.15])plate(silver,x,0,.008,.091,.302,.007)
      }else if(pu==='Mercedes'){
        plate(dark,0,0,.354,.103)
        plate(iron,0,.023,.326,.048,.299,.01)
        for(const t of [-.039,.019,.032])rib(-.16,t,.16,t)
      }else if(pu==='Red Bull Ford'){
        plate(iron,0,0,.353,.108,.288,.018)
        for(const x of [-.104,0,.104]){
          plate(dark,x,0,.087,.094,.299,.013)
          plate(rubber,x,0,.07,.064,.305,.009)
        }
      }else{
        plate(silver,0,0,.354,.1)
        for(const t of [-.031,.031])plate(dark,0,t,.324,.024,.303,.011)
        for(const x of [-.138,-.069,0,.069,.138])rib(x,-.045,x,.045)
      }
    }
  }
}

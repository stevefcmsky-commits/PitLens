import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js'
import {BufferGeometry,BufferAttribute,CanvasTexture,DataTexture,RGBAFormat,SRGBColorSpace,LinearMipmapLinearFilter,LinearFilter} from 'three'
import {helmetData} from './racer-helmet-data.ts'
const decode=(s:string)=>unzlibSync(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))
const n=helmetData.size
const bytes=decode(helmetData.atlas),rgb=decode(helmetData.diffuse),orm=decode(helmetData.orm),normal=decode(helmetData.normal)
function map(data:Uint8Array){const t=new DataTexture(data,n,n,RGBAFormat);t.generateMipmaps=true;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;t.anisotropy=8;t.needsUpdate=true;return t}
export const authoredNormal=map(normal)
export const authoredHelmet=new BufferGeometry()
authoredHelmet.setAttribute('position',new BufferAttribute(new Float32Array(decode(helmetData.p).buffer),3))
authoredHelmet.setAttribute('normal',new BufferAttribute(new Float32Array(decode(helmetData.n).buffer),3))
authoredHelmet.setAttribute('uv',new BufferAttribute(new Float32Array(decode(helmetData.u).buffer),2))
authoredHelmet.setIndex(new BufferAttribute(new Uint16Array(decode(helmetData.i).buffer),1))
authoredHelmet.computeBoundingSphere()
export function authoredPaint(number:number,palette:[string,string,string,number]){
 const [base,band,accent,pattern]=palette
 const cs=[base,band,accent].map(c=>{const h=c.slice(1);return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]})
 const c=document.createElement('canvas');c.width=c.height=n
 const g=c.getContext('2d')!,im=g.createImageData(n,n)
 const p=document.createElement('canvas');p.width=p.height=n;const pg=p.getContext('2d')!,properties=pg.createImageData(n,n)
 // Repaint the actual authored texture atlas via baked directional coordinates.
 for(let i=0;i<bytes.length;i+=4){
  const u=((bytes[i]<<4)|(bytes[i+3]>>4))/4095,v=((bytes[i+1]<<4)|(bytes[i+3]&15))/4095,a=u*Math.PI*2,vis=bytes[i+2]>128
  const stripe=v+.032*Math.sin(a*2+pattern*.8)+.015*Math.sin(a*5)
  const main=pattern===0?(stripe>.67&&stripe<.78||stripe>.15&&stripe<.19):pattern===1?(stripe>.60&&stripe<.89):pattern===2?(stripe>.27&&stripe<.40||stripe>.72&&stripe<.83):(stripe>.43&&stripe<.57)
  const trim=Math.abs(stripe-.21)<.008||Math.abs(stripe-.81)<.008||Math.abs(stripe-.665)<.004
  const col=cs[trim?2:main?1:0]
  const lum=(rgb[i]+rgb[i+1]+rgb[i+2])/3
  const detail=Math.max(.65,Math.min(1.12,lum/124))
  const tint=vis?0:Math.max(.88,Math.min(1,(lum-16)/25))
  const grain=(((i*1664525+1013904223)>>>24)-128)/255
  for(let j=0;j<3;j++)im.data[i+j]=vis?rgb[i+j]*.75+4:(col[j]*detail*.88+grain*1.3)*tint+rgb[i+j]*(1-tint)
  im.data[i+3]=255;properties.data[i]=orm[i];properties.data[i+1]=vis?Math.min(95,orm[i+1]):Math.max(109,orm[i+1]);properties.data[i+2]=vis?Math.max(70,orm[i+2]):Math.min(62,orm[i+2]);properties.data[i+3]=255
 }
 g.putImageData(im,0,0);pg.putImageData(properties,0,0)
 // Render real numbered decal into atlas via directional coordinate mask, not flat floating text.
 const label=document.createElement('canvas');label.width=1024;label.height=512;const lg=label.getContext('2d')!
 lg.font='bold 42px Arial';lg.textAlign='center';lg.textBaseline='middle';lg.strokeStyle='#1a1b1e';lg.fillStyle='#eeeeea';lg.lineWidth=2
 for(const a of [.30,.70]){lg.strokeText(String(number),a*1024,.30*512);lg.fillText(String(number),a*1024,.30*512)}
 const mark=lg.getImageData?.(0,0,1024,512).data ?? new Uint8ClampedArray(1024*512*4)
 for(let i=0;i<bytes.length;i+=4){if(bytes[i+2]>128)continue;const k=(Math.min(511,Math.round(bytes[i+1]/255*511))*1024+Math.min(1023,Math.round(bytes[i]/255*1023)))*4,alpha=mark[k+3]/255;if(alpha>0)for(let j=0;j<3;j++)im.data[i+j]=im.data[i+j]*(1-alpha)+mark[k+j]*alpha}
 g.putImageData(im,0,0)
 const paint=new CanvasTexture(c);paint.flipY=false;paint.colorSpace=SRGBColorSpace;paint.anisotropy=8
 const surface=new CanvasTexture(p);surface.flipY=false;surface.anisotropy=8
 return {paint,properties:surface}
}






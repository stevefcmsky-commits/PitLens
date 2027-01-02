export const photoShots={
  hero:{title:['发布主图','Launch hero'],caption:['低机位三分之四视角','Low three-quarter'],yaw:-.72,elevation:.19,zoom:.94,x:-.29,y:.51,z:0,mm:50,ap:5.6},
  side:{title:['侧面轮廓','Side profile'],caption:['比较车身比例与轴距','Proportions and wheelbase'],yaw:0,elevation:.045,zoom:.94,x:-.29,y:.53,z:0,mm:85,ap:9},
  front:{title:['前翼与鼻锥','Front elevation'],caption:['观察前翼、前悬与轮胎','Front aero and suspension'],yaw:-Math.PI/2,elevation:.09,zoom:.89,x:-.27,y:.55,z:0,mm:70,ap:9},
  rear:{title:['尾翼与扩散器','Rear elevation'],caption:['后翼与尾部空气动力学','Rear aero and exhaust'],yaw:Math.PI/2,elevation:.11,zoom:.88,x:-.25,y:.56,z:0,mm:70,ap:9},
  top:{title:['俯视布局','Plan view'],caption:['比较翼面与底盘布置','Wing planform and packaging'],yaw:0,elevation:Math.PI/2-.002,zoom:.91,x:-.29,y:.48,z:0,mm:55,ap:9},
  cockpit:{title:['座舱特写','Cockpit portrait'],caption:['聚焦方向盘、Halo 与碳纤维','Halo and cockpit details'],yaw:-.65,elevation:.54,zoom:2.9,x:-.52,y:.65,z:0,mm:70,ap:4}
} as const
export type PhotoShot=keyof typeof photoShots
export const shotKeys=Object.keys(photoShots) as PhotoShot[]
export const referenceShots=['side','top','front','rear'] as const

// Preserve the intended framing across focal lengths. A wider portrait film
// plane needs additional zoom, while the actual Studio aspect still fits
// the long chassis. Detail cards are intentionally cropped.
export function shotRig(key:PhotoShot,aspect:number,mm:number){
  const {yaw,elevation,zoom,x,y,z}=photoShots[key]
  return {yaw,elevation,x,y,z,zoom:zoom*(44/mm)*(aspect<.8?1.56:aspect<1.1?1.06:1)}
}
import * as T from 'three'

// Driver's view, millimetres relative to the column. The Alpine reference is
// a team show car. The Ocon test photo obscures the lower row of the Haas.
export const controls={
  alp:{
    outline:[[-145,26],[-140,52],[-131,66],[-112,68],[-77,67],[-62,71],[62,71],[77,67],[112,68],[131,66],[140,52],[145,26],[99,21],[85,8],[80,-25],[54,-54],[-54,-54],[-80,-25],[-85,8],[-99,21]],
    buttons:[[-123,52,'TK','#ff801a'],[-94,52,'KO','#181921'],[-81,31,'+10','#ed59c5'],[-61,-29,'PIT','#ffd824'],[61,-29,'C','#19b4e1'],[81,31,'+1','#ed59c5'],[94,52,'E','#ed2036'],[123,52,'N','#43e180']],
    knobs:[[-40,-39,12,'STRAT',0x181b20,.14],[-14,-29,14,'',0xffc613,-.11],[14,-29,14,'',0x118ae3,.02],[40,-39,12,'MODE',0x181b20,-.28]],
    rollers:[[-107,35,0],[-89,10,-.23],[89,10,.23],[107,35,0]],
    grip:[[-10,45,128],[-4,25,136],[6,0,135],[7,-27,126],[5,-53,114],[-2,-58,106],[-4,-51,78],[-6,-44,56]],
    dash:[16,103,52,12],paddles:[24,-21,-51]
  },
  haa:{
    outline:[[-143,34],[-137,57],[-129,66],[-116,67],[-101,61],[-92,62],[-64,73],[-43,75],[43,75],[64,73],[92,62],[101,61],[116,67],[129,66],[137,57],[143,34],[124,27],[105,30],[90,26],[83,8],[82,-45],[63,-62],[34,-65],[-34,-65],[-63,-62],[-82,-45],[-83,8],[-90,26],[-105,30],[-124,27]],
    buttons:[[-125,51,'Boost','#f1ec27'],[-107,40,'−10','#3262bf'],[-89,40,'+1','#3262bf'],[-71,36,'N','#4fda80'],[71,36,'P','#ff9427'],[89,40,'BB','#28a67f'],[107,40,'BB','#28a67f'],[125,51,'SLM','#f0efec']],
    knobs:[[-46,-37,17,'',0x252a31,.34],[0,-42,18,'',0x901e23,0],[46,-37,17,'',0x252a31,-.41]],
    rollers:[[-125,26,-1.27],[-80,21,0],[80,21,0],[125,26,1.27],[-79,-22,0],[79,-22,0]],
    grip:[[-8,46,128],[-3,22,130],[4,9,126],[8,-13,123],[5,-45,127],[0,-62,113],[-3,-61,93],[-5,-49,71]],
    dash:[21,96,53,15],paddles:[36,2,-39]
  }
}

// Coordinates for the front laminate and round switch caps use the same
// projection as the physical controls. No source photographs are embedded.
export function laminate([id,{buttons,knobs}]){
  const c=document.createElement('canvas'),g=c.getContext('2d')
  c.width=1536;c.height=864
  for(let i=0;i<384;i++)for(let j=0;j<216;j++){
    const p=(i+j)%4
    g.fillStyle=['#26282d','#3a3c40','#17191d','#212327'][p]
    g.fillRect(i*4,j*4,4,4)
  }
  g.translate(768,432);g.scale(4.8,4.8)
  const label=(s,u,y,size,col='#f7f8fc')=>{
    g.font='900 '+size+'px Arial'
    g.fillStyle=col;g.textAlign='center';g.textBaseline='middle';g.fillText(s,u,-y)
  }
  for(const [u,y,t,fill] of buttons){
    const r=id==='haa'&&Math.abs(u)===71?7:5.1
    g.fillStyle=fill;g.beginPath();g.arc(u,-y,r+.3,0,Math.PI*2);g.fill()
    if(id==='haa'&&[89,107].includes(Math.abs(u))){
      g.fillStyle=u>0?'#b6fb64':'#ffdd1b';g.beginPath();g.arc(u,-y,r,Math.PI,2*Math.PI);g.fill()
      label(t.slice(0,1),u,y+2.5,4,'#141518');label(t.slice(1),u,y-2.5,4.1)
    }else label(t,u,y+.2,t.length>3?3.2:t.length>2?4.2:r*1.27,t==='SLM'?'#d01529':['TK','Boost','PIT','C','N','P'].includes(t)?'#11141a':'#fff')
  }
  for(const [u,y,r,t] of knobs){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      g.strokeStyle=['#f4d234','#f14054','#3dd490','#52a5fb'][Math.floor(i/3)]
      g.lineWidth=1.2;g.beginPath();g.arc(u,-y,r-.9,a+.027,a+.49);g.stroke()
      label(String(i+1),u+(r-3.2)*Math.sin(a),y+(r-3.2)*Math.cos(a),r/4.4)
    }
    label(t,u,y+r+2.7,3.9)
  }
  if(id==='haa'){label('ENT',-119,31,4.4);label('MID',119,31,4.4)}
  else {label('EXIT',-107,23,3.6);label('BAL',107,23,3.6)}
  return c.toDataURL().split(',')[1]
}

export function steering(w,team,wx,wy,leather){
  const {add,box,tube,shaft,material}=w
  const {outline,buttons,knobs,grip,paddles,dash,rollers}=controls[team]
  const key='cockpit',alp=team==='alp',mm=.001
  const at=(u,y,d)=>[wx+mm*d,wy+mm*y,-mm*u]
  const surface=(_,y,z)=>[.5-z/.32,.5-(y-wy)/.18]
  const shell=material('steering_body',0x1b1e23),rubber=material('steering_grip',leather)
  const weave=material('steering_laminate',0xffffff,team+'-laminate')
  const rim=material('steering_metal',0x93979b),dial=material('steering_dial',alp?0x434850:0xd49836)
  const bezel=material('dash_lcd_frame',0x303339),lcd=material('dash_lcd',0xffffff,team+'-dash')
  const stud=(mat,u,y,d,r,len,n=24)=>shaft(key,mat,at(u,y,d),at(u,y,d+len),r*mm,n)
  const strip=(mat,u,y,d,a,b,c,r,rot)=>box(key,mat,at(u,y,d),[c*mm,b*mm,a*mm],r*mm,rot)
  const shape=new T.Shape(outline.map(([u,y])=>new T.Vector2(-u*mm,y*mm)))
  const plate=new T.ExtrudeGeometry(shape,{depth:.031,bevelSegments:3,bevelSize:.002,bevelThickness:.002})
  add(key,shell,plate.rotateY(-Math.PI/2).translate(wx,wy,0))
  add(key,weave,new T.ShapeGeometry(shape).rotateY(-Math.PI/2).translate(wx+.00217,wy,0),surface)
  stud(rim,0,0,-69,28,39,36)
  for(const x of [-61,-47,-40])stud(shell,0,0,x,29,3,36)
  const [cy,width,height,count]=dash
  strip(bezel,0,cy+2,4.6,width+26,height+29,5,2)
  add(key,lcd,new T.PlaneGeometry(width*mm,height*mm).rotateY(Math.PI/2).translate(wx+.0073,wy+cy*mm,0),
    (_,y,z)=>[.5-z/(width*mm),.5-((y-wy)*1000-cy)/height])
  const lamp=material('indicator_lens',0xe0e6e4)
  for(let i=0;i<count;i++)stud(lamp,(i-(count-1)/2)*(alp?7.6:6.05),cy+height/2+8,7,1.86,1.4,14)
  const pin=(u,y,d)=>{
    stud(rim,u,y,d,2.25,1.2,14);stud(shell,u,y,d+1.21,1.02,.24,6)
  }
  for(const s of [-1,1]){
    for(const y of [-8,0,8])stud(lamp,s*(width/2+5),cy+y,7,1.7,1.4,14)
    for(const y of [cy-30,cy+30])stud(bezel,s*(width/2+9),y,7,1.8,1.4,6)
    pin(s*(alp?77:67),alp?64:58,2);pin(s*(alp?139:133),alp?42:40,2)
    tube(key,rubber,alp?.0145:.0155,grip.map(([d,y,u])=>at(u*s,y,d)),false,39)
    for(const [i,h] of paddles.entries()){
      const u=alp?85:93
      strip(shell,s*u,h,-51,i===2?49:57,i===2?18:25,7,2,[.12*s,s*.32,0])
      shaft(key,rim,at(s*40,h*.66,-34),at(s*(u-16),h,-48),.004)
      stud(rim,s*(u-19),h,-50,3,9,8)
    }
  }
  for(const [u,y] of buttons){
    const r=!alp&&Math.abs(u)===71?7:5.1
    stud(shell,u,y,1,r+3,6)
    stud(rim,u,y,6.8,r+1.6,1.5)
    stud(shell,u,y,8,r+.45,2)
    add(key,weave,new T.CircleGeometry(r*mm,32).rotateY(Math.PI/2).translate(...at(u,y,10.12)),surface)
  }
  for(const [u,y,r,,colour,angle] of knobs){
    const mould=material('steering_cap_'+colour,colour)
    stud(shell,u,y,1,r-4.4,7,36)
    stud(mould,u,y,8,r-5,7,20)
    strip(mould,u,y,16,7,1.39*r,8,2,[angle,0,0])
    strip(material('steering_pointer',0xf4f5ee),u,y,20.1,1.35,1.1*r,1,.3,[angle,0,0])
  }
  for(const [u,y,t] of rollers){
    const pos=d=>at(u+d*Math.sin(t),y+d*Math.cos(t),!alp&&Math.abs(u)>110?14:5)
    if(!alp&&Math.abs(u)>110)strip(shell,u,y,7,21,13,12,3,[t+Math.PI/2,0,0])
    shaft(key,dial,pos(-8),pos(8),.006,16)
    for(let i=-3;i<=3;i++)shaft(key,shell,pos(i*2.25-.36),pos(i*2.25+.36),.0064,16)
  }
}

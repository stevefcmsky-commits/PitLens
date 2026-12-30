// Separate charge-air paths interpreted from 2026 test photographs (CREDITS).
// Photographs establish architecture only. The cores and connections are
// sectional illustrations, drawn relative to the engine crank centre.
// Local centre of each removable coupling, its axis and hose radius. The
// plenum and the heat exchanger use the same joint even when separated.
export const returns={
  rbr:[[-.17,.322,-.049,'x',.026],[-.17,.322,.049,'x',.026]],
  amr:[[-.159,.319,-.055,'x',.023],[-.159,.319,.055,'x',.023]],
  mer:[[-.116,.357,0,'y',.023]],
  fer:[[.142,.358,0,'y',.032]],
  cad:[[.071,.357,0,'y',.031]]
}
const end=(team,i=0)=>returns[team][i].slice(0,3)
export function coolers({begin,box,pipe,ring,sleeve,iron,silver,dark,rubber,bronze,bright}){
  function matrix(x,y,z,length,width,height,slope){
    const pose=(a,b,c)=>[x+a*Math.cos(slope)-b*Math.sin(slope),y+a*Math.sin(slope)+b*Math.cos(slope),z+c]
    box(dark,...pose(0,0,0),length,height*.63,width,0,0,slope)
    for(let i=-length/2;i<=length/2;i+=.004)box(iron,...pose(i,0,0),.0014,height,width,0,0,slope)
    for(let i=-width/2;i<=width/2;i+=.011)box(silver,...pose(0,0,i),length,height,.002,0,0,slope)
    for(const s of [-1,1]){
      box(silver,...pose((length*.5+.016)*s,0,0),.034,height+.005,width+.008,0,0,slope,.009)
      box(iron,...pose(0,0,s*width/2),length,height+.003,.006,0,0,slope)
      for(let j=-2;j<=2;j++)box(bright,...pose((length*.5+.004)*s,height/2+.003,width*j*.204),.006,.004,.006,0,0,slope)
    }
  }
  function coolant(x,y,z,route){
    sleeve(bronze,x,y,z,.008,.013,.026,'z',12)
    ring(bright,x,y,z,.013,.0018,'z')
    pipe(rubber,.01,[[x,y,z],...route])
    ring(silver,...route.at(-1),.011,.002,'z')
  }
  function jacket(x,y,z,length,height,width){
    box(dark,x,y,z,length,height,width,0,0,0,.016)
    for(let i=-height*.4;i<=height*.4;i+=.006)box(silver,x,y+i,z,length+.006,.002,width+.006,0,0,0,.001)
    for(const s of [-1,1]){
      box(iron,x+s*.48*length,y,z,.014,height+.006,width+.008,0,0,0,.005)
      for(const d of [-1,1])box(bright,x+s*.48*length,y+height*.51,z+d*width*.34,.006,.004,.006)
    }
  }
  // Red Bull's single overhead matrix with two short return bends.
  begin('v6_cooler_rbr')
  matrix(.004,.411,0,.312,.239,.054,-.068)
  pipe(dark,.029,[[.38,.175,.162],[.326,.218,.174],[.303,.34,.151],[.233,.395,.059],[.178,.399,.034]],28)
  for(const s of [-1,1]){
    pipe(iron,.026,[[-.174,.42,s*.067],[-.218,.413,s*.067],[-.239,.376,s*.061],[-.209,.335,s*.055],end('rbr',Number(s>0))],28)
    ring(silver,-.185,.42,s*.067,.027,.003)
  }
  // Honda overhead heat exchanger. Exposed inlet and front collector.
  begin('v6_cooler_amr')
  matrix(-.017,.412,0,.269,.278,.063,-.101)
  pipe(iron,.028,[[.38,.175,.162],[.319,.203,.179],[.245,.327,.162],[.222,.379,.106],[.143,.398,.095]],24)
  pipe(dark,.032,[[-.176,.426,0],[-.219,.418,0],[-.237,.38,0],[-.229,.352,0]],20)
  for(const s of [-1,1])pipe(dark,.023,[[-.229,.352,0],[-.218,.331,s*.031],[-.194,.32,s*.052],end('amr',Number(s>0))],14)
  for(const z of [-.118,.118])box(rubber,-.016,.448,z,.27,.009,.014,0,0,-.101)
  // Mercedes low air/water exchanger between the banks, upturned outlet.
  begin('v6_cooler_mer')
  jacket(.017,.212,0,.247,.069,.064)
  pipe(dark,.027,[[.38,.175,.162],[.303,.19,.137],[.222,.214,.035],[.135,.21,0]],24)
  pipe(iron,.023,[[-.108,.212,0],[-.185,.225,0],[-.207,.294,0],[-.192,.367,0],[-.142,.392,0],[-.117,.378,0],end('mer')],30)
  for(const s of [-1,1])coolant(.091,.216,s*.039,[[.149,.246,s*.082],[.203,.265,s*.111],[.206,.273,s*.153]])
  // Ferrari: liquid circuit. Packaging is illustrative. There is no attempt
  // to infer the CAD of a customer from the works team's intake tract.
  begin('v6_cooler_fer')
  jacket(.253,.29,.068,.118,.11,.119)
  pipe(iron,.028,[[.38,.175,.162],[.356,.233,.159],[.342,.295,.103],[.307,.297,.079]])
  pipe(dark,.032,[[.252,.332,.052],[.248,.366,.021],[.205,.398,0],[.148,.39,0],end('fer')])
  for(const s of [-1,1])coolant(.251,.285+s*.029,.137,[[.247,.282+s*.03,.165],[.214,.279+s*.036,.198],[.189,.263+s*.032,.228]])
  // Cadillac: short compressor delivery pipe, top plenum entry and rear lines.
  begin('v6_cooler_cad')
  jacket(.236,.248,.091,.082,.102,.144)
  pipe(dark,.027,[[.38,.175,.162],[.327,.19,.142],[.292,.242,.12],[.273,.25,.106]])
  pipe(iron,.031,[[.241,.283,.045],[.225,.351,.024],[.145,.387,0],[.078,.383,0],end('cad')])
  for(const s of [-1,1])coolant(.236,.249+s*.025,.165,[[.24,.252+s*.025,.196],[.305,.282+s*.029,.217],[.394,.309+s*.028,.239]])
}
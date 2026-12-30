import {bodyDrop} from './stance.ts'
// Left front inboard pickups measured on the packed display meshes, mm.
// The arm endpoints are model coordinates, never factory measurements.
type XYZ=[number,number,number]
export const sourceAxle:Record<string,{pull:boolean,rod:XYZ,rack:XYZ}>={
  fer:{pull:false,rod:[-1573,651,189],rack:[-1751,420,132]},
  mcl:{pull:false,rod:[-1588,651,146],rack:[-1760,452,125]},
  mer:{pull:false,rod:[-1541,647,153],rack:[-1764,442,81]},
  rbr:{pull:false,rod:[-1635,633,126],rack:[-1775,463,49]},
  amr:{pull:false,rod:[-1629,646,158],rack:[-1770,457,163]},
  wil:{pull:true,rod:[-1616,392,170],rack:[-1772,393,150]},
  alp:{pull:true,rod:[-1537,290,75],rack:[-1811,439,75]},
  haa:{pull:false,rod:[-1513,621,96],rack:[-1881,456,97]},
  vca:{pull:false,rod:[-1602,572,182],rack:[-1823,372,175]},
  aud:{pull:false,rod:[-1624,595,218],rack:[-1798,379,164]},
  cad:{pull:true,rod:[-1557,413,142],rack:[-1736,629,108]}
}

function installed(id:string,[x,y,z]:XYZ):XYZ{
  return [x,y-Math.round(bodyDrop(id)*1000),z]
}
export const frontAxle:typeof sourceAxle=Object.fromEntries(Object.entries(sourceAxle).map(([id,{pull,rod,rack}])=>
  [id,{pull,rod:installed(id,rod),rack:installed(id,rack)}]))

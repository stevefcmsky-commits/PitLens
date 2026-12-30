export const width=128,height=36,depth=28
export type Grid=[Uint8Array,Uint8Array]
export function unpackGrid(bytes:Uint8Array):Grid{
  const n=width*height*depth*4
  if(bytes.length!==2*n+4||String.fromCharCode(...bytes.subarray(0,4))!=='PLV1')throw Error('Invalid volume')
  const corner=bytes.slice(4,n+4),straight=bytes.slice(n+4)
  for(let i=0;i<n;i++)straight[i]+=corner[i]
  return [corner,straight]
}

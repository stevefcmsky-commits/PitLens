// Offsets in metres from the original model frames to a static exhibition pose.
// These are not setup values. Match body, mechanisms and inspection cameras.
const drop:Record<string,number>={fer:.082,mcl:.048,mer:.048,rbr:.043,amr:.056,aud:.048,cad:.046}
export const bodyDrop=(team:string)=>drop[team]??0

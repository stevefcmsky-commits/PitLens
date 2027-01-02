declare module '*.glb' {
  const bytes: Uint8Array<ArrayBuffer>
  export default bytes
}
declare module '*.hdr' {
  const bytes:Uint8Array<ArrayBuffer>
  export default bytes
}
declare module '*.txt' {
  const text: string
  export default text
}
declare const __LICENSES__:string

declare module '*.wav' {
  const bytes:Uint8Array<ArrayBuffer>
  export default bytes
}

declare module '*.webp' { const url:string; export default url }

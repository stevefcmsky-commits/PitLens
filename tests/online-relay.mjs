// Exercise the real current Worker protocol with a private in-memory DB and loopback HTTP only.
import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {relay} from '../relay/worker.mjs'
import {spawn} from 'node:child_process'
const sqlite=new DatabaseSync(':memory:')
sqlite.exec(await readFile(new URL('../relay/schema.sql',import.meta.url),'utf8'))
const DB={prepare(sql){const q=sqlite.prepare(sql);return {bind:(...a)=>({first:()=>q.get(...a),run:()=>q.columns().length?{results:q.all(...a)}:{meta:q.run(...a)}})}},batch(commands){return commands.map(x=>x.run())}}
const root=new URL('../dist/',import.meta.url)
const server=createServer(async(req,res)=>{
 try{
   const url=new URL(req.url,'http://'+req.headers.host)
   if(url.pathname==='/api/pitlink'&&req.method==='POST'){
     const chunks=[];for await(const b of req)chunks.push(b)
     const body=Buffer.concat(chunks)
     const response=await relay(new Request(url.href,{method:'POST',headers:{origin:req.headers.origin??url.origin},body}),{DB})
     res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return
   }
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
   if(!/^(?:index\.html|cars\/[\w-]+\.js|intro\/[\w-]+\.m4a)$/.test(file)){res.writeHead(404);res.end();return}
   const path=new URL(file,root);await stat(path)
   res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':file.endsWith('.m4a')?'audio/mp4':'text/html; charset=utf-8'})
   res.end(await readFile(path))
 }catch(e){res.writeHead(500);res.end(String(e))}
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const address='http://127.0.0.1:'+server.address().port+'/'
try{
 const code=await new Promise(resolve=>spawn(process.execPath,['tests/online-race.mjs',address,'cache/online-relay','relay'],{stdio:'inherit'}).on('exit',resolve))
 process.exitCode=code??1
}finally{
 await new Promise(ok=>server.close(ok));sqlite.close()
}


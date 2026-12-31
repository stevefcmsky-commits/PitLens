// Opt-in, single-network controller. Same pairing protocol as the hosted Worker.
import {networkInterfaces} from 'node:os'
import {createServer} from 'node:http'
import {existsSync,readFileSync,createReadStream} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {relay} from '../relay/worker.mjs'

const privateIP=/^(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\./
const cards=Object.entries(networkInterfaces()).flatMap(([name,addresses])=>
 addresses.filter(a=>a.family==='IPv4'&&!a.internal&&privateIP.test(a.address)).map(a=>({...a,name})))
const address=process.argv.find(v=>privateIP.test(v))
const card=address?cards.find(a=>a.address===address):
 cards.find(a=>!/vpn|virtual|quickfox|wsl|tailscale|vEthernet|tun\d/i.test(a.name))??cards[0]
if(!card)throw Error('Connect this computer and the phone to the same private Wi-Fi.')
const root=new URL(existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url)
const sqlite=new DatabaseSync(':memory:')
sqlite.exec(readFileSync(new URL('../relay/schema.sql',import.meta.url),'utf8'))
const DB={
 prepare(sql){
   const statement=sqlite.prepare(sql)
   return {bind:(...values)=>({
     first:()=>statement.get(...values),
     run:()=>statement.columns().length?{results:statement.all(...values)}:{meta:statement.run(...values)}
   })}
 },
 batch(commands){return commands.map(s=>s.run())}
}
const local=ip=>ip.split('.').every((v,i)=>((+v^+card.address.split('.')[i])&+card.netmask.split('.')[i])===0)
const server=createServer(async(req,res)=>{
 const stop=status=>{res.writeHead(status);res.end()}
 try{
   const host=card.address+':'+server.address().port
   const origin='http://'+host
   if(req.headers.host!==host||!local(req.socket.remoteAddress)||(req.headers.origin&&req.headers.origin!==origin))return stop(403)
   const path=req.url.split('?')[0]
   if(req.method==='POST'&&path==='/api/pitlink'){
     if(req.headers.origin!==origin)return stop(403)
     const n=Number(req.headers['content-length'])
     if(!n||n>6400)return stop(413)
     const chunks=[]
     for await(const b of req)chunks.push(b)
     const result=await relay(new Request(origin+path,{method:'POST',headers:{origin},body:Buffer.concat(chunks)}),{DB})
     res.writeHead(result.status,Object.fromEntries(result.headers))
     return res.end(Buffer.from(await result.arrayBuffer()))
   }
   if(req.method!=='GET'||!/^\/(?:index\.html|remote\.html|cars\/[a-z0-9_-]+\.js)?$/.test(path))return stop(404)
   const file=new URL(path.slice(1)||'index.html',root)
   if(!existsSync(file))return stop(404)
   res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'})
   createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 }catch{if(!res.headersSent)stop(500);else res.destroy()}
})
server.listen(0,card.address,()=>{
 const url='http://'+card.address+':'+server.address().port+'/#fer/lab/phone'
 console.log(card.name,url,'\nTrusted LAN only. Close this window to stop pairing.')
 if(process.argv.includes('--open')&&process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})
})

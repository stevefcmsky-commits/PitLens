// The relay is only a fallback. One latest reading per room/seat, no stream
// history. Host and phone secrets stay out of URLs and are stored as digests.
const utf8=new TextEncoder()
const valid=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
const isRole=r=>r==='driver'||r==='engineer'
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
const hostTTL=25000,seatTTL=7000
const publicOrigins=['https://stevefcmsky-commits.github.io','https://pitlens.nicehyssop4096.chatgpt.site']

export async function relay(request,env,now=Date.now()){
  const origin=request.headers.get('Origin'),url=new URL(request.url)
  if(origin&&origin!==url.origin&&!publicOrigins.includes(origin))return new Response(null,{status:403})
  const headers={'Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':origin||url.origin,
    'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}
  const answer=(status,data={})=>Response.json({status,...data},{headers})
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers})
  if(request.method!=='POST'||!env.DB)return answer('unavailable')
  if(!request.body||Number(request.headers.get('content-length'))>6400)return answer('invalid')
  const reader=request.body.getReader(),decoder=new TextDecoder()
  let size=0,raw=''
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>6400){await reader.cancel();return answer('invalid')}
    raw+=decoder.decode(value,{stream:true})
  }
  let m
  try{m=JSON.parse(raw+decoder.decode())}catch{return answer('invalid')}
  if(!valid(m?.secret)||typeof m.code!=='string'||!/^[a-z0-9]{10}$/.test(m.code))return answer('invalid')
  const {code,op,role}=m,auth=await hash(m.secret)
  const db=env.DB
  const sql=(s,...params)=>db.prepare(s).bind(...params)
  if(op==='open'){
    if(!valid(m.driver)||!valid(m.engineer))return answer('invalid')
    const [driver,engineer]=await Promise.all([hash(m.driver),hash(m.engineer)])
    const [,created]=await db.batch([
      sql('DELETE FROM pl_rooms WHERE code IN (SELECT code FROM pl_rooms WHERE touched<? ORDER BY touched LIMIT 64)',now-hostTTL),
      sql('INSERT OR IGNORE INTO pl_rooms (code,host,driver,engineer,touched) VALUES (?,?,?,?,?)',code,auth,driver,engineer,now)
    ])
    if(created.meta.changes)return answer('ok')
    return answer(await sql('SELECT 1 FROM pl_rooms WHERE code=? AND host=?',code,auth).first()?'ok':'busy')
  }
  if(op==='stop'){
    await sql('DELETE FROM pl_rooms WHERE code=? AND host=?',code,auth).run()
    return answer('closed')
  }
  if(op==='sync'){
    if(!Number.isInteger(m.direct)||m.direct<0||m.direct>3)return answer('invalid')
    const statements=[sql('UPDATE pl_rooms SET touched=?,state=?,direct=? WHERE code=? AND host=? AND touched>=?',
      now,m.state?JSON.stringify(m.state):null,m.direct,code,auth,now-hostTTL)]
    const owner='EXISTS (SELECT 1 FROM pl_rooms WHERE code=? AND host=? AND touched>=?)'
    for(const r of (Array.isArray(m.replies)?m.replies.slice(0,2):[])){
      if(!r||!isRole(r.role)||typeof r.client!=='string'||!['online','reject','busy'].includes(r.status))continue
      const ack=Number.isSafeInteger(r.ack)&&r.ack>0?r.ack:0
      statements.push(sql('UPDATE pl_seats SET status=?,ack=max(ack,?) WHERE code=? AND role=? AND client=? AND '+owner,
        r.status,ack,code,r.role,r.client,code,auth,now-hostTTL))
    }
    statements.push(sql('SELECT role,client,stamp,pin,status,seq,ack,input,command FROM pl_seats WHERE code=? AND stamp>=? AND '+owner,code,now-seatTTL,code,auth,now-hostTTL))
    const batch=await db.batch(statements)
    if(!batch[0].meta.changes)return answer('offline')
    const seats=batch.at(-1).results.map(s=>({...s,age:Math.max(0,now-s.stamp),input:JSON.parse(s.input),command:JSON.parse(s.command)}))
    return answer('ok',{seats})
  }
  if(!isRole(role))return answer('invalid')
  if(op==='leave'){
    await sql('DELETE FROM pl_seats WHERE code=? AND role=? AND client=?',code,role,auth).run()
    return answer('closed')
  }
  const room=await sql('SELECT driver,engineer,direct,state FROM pl_rooms WHERE code=? AND touched>=?',code,now-hostTTL).first()
  if(!room)return answer('offline')
  if(room.direct&(role==='driver'?1:2))return answer('busy')
  if(op==='join'){
    const manual=m.key===undefined
    if(!manual&&(!valid(m.key)||await hash(m.key)!==room[role]))return answer('expired')
    // The first reply may have been lost. Only the original phone may
    // resume a live seat and it must retain the original manual challenge.
    const current=await sql('SELECT status,pin FROM pl_seats WHERE code=? AND role=? AND client=? AND stamp>=?',code,role,auth,now-seatTTL).first()
    if(current)return answer(current.status==='online'?'ready':current.status,{pin:current.pin})
    const pin=manual?String(crypto.getRandomValues(new Uint32Array(1))[0]%10000).padStart(4,'0'):''
    const status=manual?'confirm':'ready'
    const result=await sql(`INSERT INTO pl_seats (code,role,client,stamp,pin,status) VALUES (?,?,?,?,?,?)
      ON CONFLICT(code,role) DO UPDATE SET client=excluded.client,stamp=excluded.stamp,pin=excluded.pin,status=excluded.status,
      seq=0,ack=0,input=NULL,command=NULL WHERE stamp<? OR status IN ('reject','busy')`,code,role,auth,now,pin,status,now-seatTTL).run()
    return result.meta.changes?answer(status,{pin}):answer('busy')
  }
  if(op!=='tick'||!Number.isSafeInteger(m.seq)||m.seq<1)return answer('invalid')
  const seat=await sql(`UPDATE pl_seats SET stamp=?,seq=?,input=?,command=?
    WHERE code=? AND role=? AND client=? AND seq<? AND stamp>=? RETURNING status,pin,ack`,
    now,m.seq,m.input?JSON.stringify(m.input):null,m.command?JSON.stringify(m.command):null,code,role,auth,m.seq,now-seatTTL).first()
  if(!seat)return answer('expired')
  if(seat.status!=='online')return answer(seat.status,{pin:seat.pin})
  return answer('online',{ack:seat.ack,state:JSON.parse(room.state)})
}

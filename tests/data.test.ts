import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {teams,type TeamID} from '../src/teams.ts'
import {guide,groups} from '../src/parts.ts'
import {reports,venue,component,example,sourceUrl,mergeReports,type Report} from '../src/filings.ts'
import laps from '../data/monza.json' with {type:'json'}
import thumbs from '../data/thumbs.json' with {type:'json'}
import credits from '../data/credits.json' with {type:'json'}

function model(file:string){
  const b=readFileSync(new URL('../assets/'+file,import.meta.url))
  assert.equal(b.toString('ascii',0,4),'glTF')
  assert.equal(b.readUInt32LE(4),2)
  assert.equal(b.readUInt32LE(8),b.length)
  const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))
  assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'))
  assert.ok(!gltf.images?.some((i:{uri?:string})=>i.uri))
  return (gltf.nodes as {name:string}[]).map(n=>n.name)
}

test('each car supports the 26 documented part groups, both moving wings and all four brakes',()=>{
  assert.equal(teams.length,11)
  const keys=groups.flatMap(g=>g[2])
  assert.equal(keys.length,27)
  assert.deepEqual([...keys].sort(),Object.keys(guide).sort())
  const kit=model('assemblies.glb')
  for(const part of ['v6_crank','turbo_rotor','brakes_disc','electric_rotor','gearbox_drive','battery_case'])assert.ok(kit.includes(part))
  for(const {id} of teams){
    const names=model('cars/'+id+'.glb')
    const present=new Set([...names,...kit].map(n=>n.split('_')[0]))
    // Ferrari's 27th item, FTM, is generated at runtime by ExhaustWing.
    assert.deepEqual([...present].sort(),keys.filter(k=>k!=='ftm').sort(),id)
    for(const extra of ['front-wing_F','rear-wing_F','brakes_LF','brakes_RF','brakes_LR','brakes_RR'])assert.ok(names.includes(extra),id+' '+extra)
    assert.ok(thumbs[id].startsWith('data:image/webp;base64,'))
    const site=id==='haa'?'www.haasf1team.com/season/':id==='alp'?'www.formula1.com/en/':'sketchfab.com/3d-models/'
    assert.ok(credits[id].url.startsWith('https://'+site))
  }
})

test('all archived rows have a team, an assembly, bilingual text and a page reference',()=>{
  const covered=new Set(),kinds=new Set()
  let entries=0,illustrations=0
  assert.equal(reports.length,23)
  for(const [i,r] of reports.entries()){
    if(i)assert.ok(r.date>reports[i-1].date)
    assert.match(r.hash,/^[a-f0-9]{64}$/)
    assert.ok(venue(r.file,false).endsWith('站'))
    assert.deepEqual(Object.keys(r.teams).sort(),teams.map(t=>t.id).sort())
    for(const {id} of teams){
      let ordinal=0
      for(const row of r.teams[id]){
        const [page,no,part,reason,zh,en]=row
        assert.ok(no>ordinal&&page>=2&&reason&&zh&&en)
        ordinal=no
        const url=new URL(sourceUrl(r,page))
        assert.equal(url.origin,'https://www.fia.com')
        assert.equal(url.hash,'#page='+page)
        assert.ok(component(part).part,part)
        const kind=example(id,r,row)
        if(kind){covered.add(id);kinds.add(kind);illustrations++}
        entries++
      }
    }
  }
  assert.equal(entries,486)
  assert.equal(illustrations,37)
  assert.equal(covered.size,11)
  assert.equal(kinds.size,10)
})
test('a revised filing supersedes the matching event, without inheriting editorial content',()=>{
  const base=reports.find(r=>r.date==='2026-07-24')!
  const changed:Report=structuredClone(base)
  changed.file=base.file.replace('.pdf','_v2.pdf')
  changed.hash=createHash('sha256').update('demo revision').digest('hex')
  const row=changed.teams.fer[0]
  row.length=4
  try{
    mergeReports([changed])
    assert.equal(reports.length,23)
    assert.ok(!reports.includes(base))
    assert.equal(example('fer',changed,row),undefined)
    changed.matches={fer:{1:'twin'}}
    assert.equal(example('fer',changed,row),'twin')
    mergeReports([{...changed,file:'../untrusted.pdf'}])
    assert.ok(reports.includes(base))
  }finally{mergeReports([])}
})

test('twenty-two Monza laps have all sectors, monotone times and usable signals',()=>{
  const drivers=new Set<number>()
  let samples=0
  for(const t of teams){
    const set=laps[t.id as TeamID]
    assert.equal(set.length,2)
    assert.ok(set.some(l=>l.number===t.no))
    for(const lap of set){
      drivers.add(lap.number)
      assert.equal(lap.sectors.length,3)
      assert.ok(Math.abs(lap.sectors.reduce((a,b)=>a+b)-lap.duration)<.001)
      assert.ok(lap.samples[0][0]<1&&lap.samples.at(-1)![0]>lap.duration-1)
      for(const [i,r] of lap.samples.entries()){
        const [time,speed,throttle,brake,gear,rpm]=r
        if(i)assert.ok(time>lap.samples[i-1][0])
        assert.ok(time>=0&&time<=lap.duration&&speed>=0&&speed<400)
        assert.ok(throttle>=0&&throttle<=104&&[0,100,104].includes(brake))
        assert.ok(gear>=0&&gear<=8&&rpm>=0)
        samples++
      }
    }
  }
  assert.equal(drivers.size,22)
  assert.equal(samples,6833)
})

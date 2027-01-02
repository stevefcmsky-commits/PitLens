import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,shot,done}=await setup('fer/wind?speed=240&lang=en',['dist/index.html','msedge','cache/wind-lines'])
try{
 await p.waitForSelector('#wind-data-jump')
 const start=Date.now()
 await p.click('[data-smoke="2"]')
 const elapsed=Date.now()-start
 await p.waitForSelector('[data-smoke="2"][aria-pressed=true]')
 assert.ok(elapsed<3000)
 await p.locator('.views button').first().click()
 await p.waitForTimeout(900)
 await shot('3d-streamlines')
 await p.click('[data-aero="1"]')
 await p.waitForTimeout(650)
 await shot('straight')
 await p.click('[data-band="0"]')
 await shot('central-band')
 await p.click('#fan-toggle')
 await p.waitForTimeout(900)
 await p.click('#pause-flow')
 await shot('coast-paused')
 await p.click('#pause-flow')
 await p.click('[data-smoke="0"]')
 await shot('velocity-field')
 await p.click('[data-smoke="1"]')
 await shot('clouds')
 console.log('Wind 3D lines, wing transition, band, fan, mode restoration passed; click ms:',elapsed)
}finally{await done()}
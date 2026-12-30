import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,act,shot,share,click,done}=await setup('alp/lab/build')
try{
 await p.waitForSelector('.build-list')
 await act('select','9')
 await p.waitForSelector('#toast:not([hidden])')
 await act('select','2')
 await act('fit')
 await p.waitForSelector('[data-act=select][data-value="1"]:disabled')
 await act('fit')
 await p.waitForSelector('[data-act=select][data-value="2"]:disabled')
 await shot('v6')
 await act('undo')
 await act('auto')
 await p.waitForSelector('[data-act=select][data-value="10"]:disabled',{timeout:50000})
 await shot('done')
 assert.match(await share(),/built=0.1.2.3.4.5.6.7.8.9.10/)
 await act('reset')
 await click('nav [data-mode=studio]')
 await shot('exit')
 console.log('Dependencies, fit, undo, auto, share and exit passed')
}finally{await done()}

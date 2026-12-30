import {setup} from './lab-browser.mjs'
import assert from 'node:assert/strict'
const {p,act,shot,done}=await setup('rbr/lab/chase?lead=fer')
try{
  await p.waitForSelector('#chase-map i')
  await act('challenge')
  await shot('ready')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>+document.querySelector('[data-stat=time]').textContent>1)
  console.log('draft',await p.textContent('[data-stat=draft]'),'gap',await p.textContent('[data-stat=gap]'))
  await p.keyboard.press('x')
  await p.waitForFunction(()=>+document.querySelector('[data-stat=gap]').textContent<9.8||document.querySelector('.trial-result'))
  await p.keyboard.down('d')
  await p.waitForFunction(()=>parseFloat(document.querySelector('.trial-detail').textContent.match(/[\d.]+/)?.[0])>2.35||document.querySelector('.trial-result'))
  await p.keyboard.up('d')
  await shot('attack')
  await p.waitForSelector('.trial-result',{timeout:51000})
  await p.keyboard.up('w')
  await shot('finish')
  console.log(await p.textContent('.trial-result'),await p.textContent('.trial-call'))
  assert.equal(await p.textContent('.trial-call'),'超车完成')
  await act('quit')
  await p.waitForSelector('#chase-map i')
}finally{await done()}

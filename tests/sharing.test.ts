import test from 'node:test'
import assert from 'node:assert/strict'
import {shareBase,mirror} from '../src/scene-link.ts'

test('Pages links retain the project path without copying the incoming session',()=>{
  const root='https://example.github.io/PitLens/'
  for(const entry of ['','index.html','?v=38#alp/lab/phone','index.html?x=1#abc']){
    const base=shareBase(root+entry)
    assert.equal(base,root)
    assert.equal(new URL('remote.html',base).href,root+'remote.html')
  }
})

test('offline and private hosts never appear in public QR links',()=>{
  for(const url of ['file:///tmp/demo.html','http://127.0.0.1:4197/','https://localhost/',
    'https://example.github.io.invalid/','http://example.github.io/']){
    assert.equal(shareBase(url),shareBase())
  }
  assert.equal(shareBase(mirror+'?v=38'),mirror)
})

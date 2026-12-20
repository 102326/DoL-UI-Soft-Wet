import assert from 'node:assert/strict'
import { defaults, preferences, preferenceChanges } from './ui/preferences.ts'

// Narrow store boundary: an edit in progress cannot drag an unrelated setting
// back to the snapshot it opened with, including after a failed first write.
const original = {accent:'future',palette:'__proto__',line:999,metadata:{version:3,presets:['a','b']},['__proto__']:'opaque'}
let record = JSON.stringify(original), writes = 0, blocked = false
const storage = () => ({
  getItem: () => record,
  setItem(_key:string,text:string) {
    if (blocked) throw Error('full')
    record=text
    writes++
  }
})
const session = preferences(storage)
assert.deepEqual(session.read(),defaults)
const base = session.read()
const draft = {...base,font:110,controls:125}
const sizes: number[][] = []
const stop = session.subscribe(['font','controls'],p=>sizes.push([p.font,p.controls]))
for (let i=1;i<=10;i++) session.commit({edgeY:i/100})
session.commit({edgeSide:'left',edgeY:.30})
assert.deepEqual(sizes,[[100,100]])
const before = record
blocked = true
assert.throws(()=>session.commit(preferenceChanges(base,draft)),/full/)
assert.equal(record,before)
assert.equal(session.read().font,100)
assert.deepEqual(sizes,[[100,100]])
blocked = false
session.commit(preferenceChanges(base,draft))
assert.deepEqual(sizes,[[100,100],[110,125]])
assert.deepEqual(JSON.parse(record),{...original,edgeSide:'left',edgeY:.30,font:110,controls:125})
assert.deepEqual(preferences(storage).read(),{...draft,edgeSide:'left',edgeY:.30})
session.commit({font:110,accent:'tide'})
session.commit({})
assert.throws(()=>session.commit({font:115,edgeY:NaN}),/Invalid/)
assert.throws(()=>session.commit({font:102}),/Invalid/)
for (const font of [45,49,52,155]) assert.throws(()=>session.commit({font}),/Invalid/)
assert.equal(writes,12)
assert.equal(session.read().font,110)
assert.equal(JSON.parse(record).accent,'future')
assert.equal(JSON.parse(record).palette,'__proto__')
assert.throws(()=>session.commit(JSON.parse('{"palette":"constructor"}')),/Invalid/)
assert.throws(()=>session.commit({typeface:'some arbitrary file'}),/Invalid/)
assert.equal(writes,12)
stop()
session.commit({font:115})
assert.deepEqual(sizes,[[100,100],[110,125]])
let late:unknown
session.subscribe(['font','edgeY'],p=>{late=p})()
assert.deepEqual(late,{font:115,edgeY:.3})
console.log('PASS preference editing: filtered notifications, failed save and retry, no-op, validation, future values, remount')

const other=preferences(storage)
let initCalls=0, nested=0, skipped=0, errors=0
const blockReentry=()=>{
  try {other.commit({font:120})} catch {nested++}
}
assert.throws(()=>other.subscribe(['font'],()=>{
  initCalls++
  blockReentry()
  throw Error('initial failure')
}),/initial failure/)
const seen:number[]=[]
let cancel:()=>void = ()=>{}
other.subscribe(['font'],p=>{
  if(p.font===110) {
    cancel()
    blockReentry()
    throw Error('view unavailable')
  }
})
cancel=other.subscribe(['font'],()=>{skipped++})
other.subscribe(['font'],p=>seen.push(p.font))
const report = console.error
try {
  console.error = ()=>{errors++}
  other.commit({font:110})
} finally { console.error=report }
assert.deepEqual({initCalls,nested,skipped,errors,seen},{initCalls:1,nested:2,skipped:1,errors:1,seen:[115,110]})
assert.equal(JSON.parse(record).font,110)
other.commit({font:125})
assert.deepEqual(seen,[115,110,125])
// A temporary read denial must not cause a later edit to overwrite the record.
blocked=true
const retry=preferences(()=>{if(blocked)throw Error('read denied');return storage()})
assert.deepEqual(retry.read(),defaults)
assert.throws(()=>retry.commit({font:130}),/read denied/)
blocked=false
retry.commit({font:130})
assert.equal(retry.read().edgeY,.30)
assert.deepEqual(JSON.parse(record).metadata,original.metadata)
console.log('PASS preference ownership: no synchronous reentry, first and later exceptions, unsubscribe, recovery')

// Two independently mounted pages may have taken their snapshots before
// either one saved. Only the edited fields belong to the writer.
let shared=JSON.stringify({future:{mode:4}})
let reads=0,puts=0
const common=()=>({
  getItem(){reads++;return shared},
  setItem(_key:string,text:string){puts++;shared=text}
})
const a=preferences(common),b=preferences(common)
const observed:number[]=[]
b.subscribe(['font'],p=>observed.push(p.font))
a.commit({font:120})
b.commit({edgeSide:'left'})
assert.deepEqual(JSON.parse(shared),{future:{mode:4},font:120,edgeSide:'left'})
assert.deepEqual(b.read(),{...defaults,font:120,edgeSide:'left'})
assert.deepEqual(observed,[100,120])
a.commit({controls:105})
a.commit({controls:105})
assert.deepEqual({reads,puts},{reads:5,puts:3})
assert.deepEqual(preferences(common).read(),{...defaults,font:120,edgeSide:'left',controls:105})

const damaged='{"font":120,'
shared=damaged
const recover=preferences(common)
assert.deepEqual(recover.read(),defaults)
recover.commit({})
assert.equal(shared,damaged)
assert.equal(puts,3)
recover.commit({palette:'pine'})
assert.deepEqual(JSON.parse(shared),{palette:'pine'})
assert.deepEqual(preferences(common).read(),{...defaults,palette:'pine'})

// Losing read access after initialization must not turn a stale copy into
// a successful overwrite. A retry observes the intervening edit.
let deny=false
const lateRead=preferences(()=>({
  ...common(),
  getItem(){if(deny)throw Error('storage unavailable');return shared}
}))
deny=true
recover.commit({font:130})
assert.throws(()=>lateRead.commit({glass:false}),/storage unavailable/)
assert.deepEqual(lateRead.read(),{...defaults,palette:'pine'})
assert.deepEqual(JSON.parse(shared),{palette:'pine',font:130})
deny=false
lateRead.commit({glass:false})
assert.deepEqual(lateRead.read(),{...defaults,palette:'pine',font:130,glass:false})
console.log('PASS preference saves: two stale snapshots, corrupt JSON, late read denial and retry')

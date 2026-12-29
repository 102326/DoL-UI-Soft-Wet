import {readableAccent} from './ui/accent.ts'
import {palettes} from './ui/preferences.ts'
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

shared=JSON.stringify({font:120,column:72,next2:{future:'retained',column:38,customColor:'#abc;',choiceAlign:'right',shopEnabled:'false'}})
const two=preferences(common),otherView=preferences(common)
assert.deepEqual(two.read(),{...defaults,font:120,column:38})
two.commit({shopEnabled:false,shopType:'masculine',column:40,choiceAlign:'center',fontName:'Microsoft YaHei',customColor:'#000000'})
otherView.commit({wardrobeEnabled:false,edgeSide:'left'})
const latest=JSON.parse(shared)
assert.equal(latest.column,72)
assert.deepEqual(latest.next2,{future:'retained',column:40,customColor:'#000000',choiceAlign:'center',
  shopEnabled:false,shopType:'masculine',fontName:'Microsoft YaHei',wardrobeEnabled:false})
assert.deepEqual(otherView.read(),{...two.read(),edgeSide:'left',wardrobeEnabled:false})
for(const fontName of ['A";color:red','@import',' var(thing)','a'.repeat(81),'a\nb','swn-private'])
  assert.throws(()=>two.commit({fontName}),/Invalid/)
for(const customColor of ['#abc','#abc1234','#12345g','rgb(0,0,0)'])
  assert.throws(()=>two.commit({customColor}),/Invalid/)
assert.throws(()=>two.commit({column:39}),/Invalid/)
assert.throws(()=>two.commit({shopType:'__proto__' as never}),/Invalid/)
assert.deepEqual(JSON.parse(shared),latest)
for(const next2 of [null,1,[],{column:26.1,shopType:'constructor',overlaysEnabled:'maybe',fontName:'a;}'},'invalid']){
  shared=JSON.stringify({font:120,next2})
  assert.deepEqual(preferences(common).read(),{...defaults,font:120})
}
console.log('PASS separate Next fields, old settings, malformed values and interleaved commits')

shared='{"next2":{"future":7}}'
const first=preferences(common),second=preferences(common)
const shortcutOrder='mirror,settings,wardrobe,-character,immersion,journal,-history'
first.commit({shortcutOrder})
second.commit({shortcutLayout:'bottom',edgeSide:'left'})
assert.deepEqual(preferences(common).read(),{...defaults,shortcutOrder,shortcutLayout:'bottom',edgeSide:'left'})
assert.deepEqual(JSON.parse(shared).next2,{future:7,shortcutOrder,shortcutLayout:'bottom'})
for(const bad of ['',null,{},true,shortcutOrder+',items',shortcutOrder.slice(7),shortcutOrder.replace('journal','character'),
  shortcutOrder.replace('settings','-settings'),shortcutOrder.replace('mirror','constructor'),'-'.repeat(1024)]){
  assert.throws(()=>first.commit({shortcutOrder:bad as never}),/Invalid/)
  shared=JSON.stringify({next2:{shortcutOrder:bad,shortcutLayout:'fan',column:48}})
  assert.deepEqual(preferences(common).read(),{...defaults,column:48})
}
console.log('PASS shared order, hidden entries, settings recovery and invalid or duplicate shortcuts')

// Check independent sRGB samples including the pressed (16% black) state.
const channels=(hex:string)=>hex.slice(1).match(/../g)!.map(h=>parseInt(h,16)/255)
const luminance=(values:number[])=>.05+values.reduce((l,n,i)=>
  l+[.2126,.7152,.0722][i]!*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4),0)
for(const {raised,ink} of Object.values(palettes)){
  const base=channels(raised)
  for(const red of ['00','40','80','c0','ff'])for(const green of ['00','40','80','c0','ff'])for(const blue of ['00','40','80','c0','ff']){
    const color=channels(readableAccent('#'+red+green+blue,raised,ink))
    assert.ok(luminance(color.map(c=>c*.84))/luminance(channels('#16181a'))>=4.5)
    assert.ok(luminance(color)/luminance(base.map((c,i)=>c*.77+color[i]!*.23))>=4.5)
  }
}
console.log('PASS 375 custom accents across all three palettes, including pressed text contrast')

// Adopt an earlier test installation without changing its fallback ZIP or
// handing optional game settings to the standalone review workbench.
{
  const key='soft-wet.next.game.v1',legacy='soft-wet.weather.v1'
  const records=new Map<string,string>()
  const store=()=>({getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>{records.set(k,v)}})
  for(const bad of ['{','null','{"mode":"toString","strength":60}','{"mode":"light","strength":101}',
    '{"mode":"light","strength":17}','{"mode":false,"strength":60}']){
    records.set(legacy,bad)
    assert.deepEqual(preferences(store,key).read(),defaults)
  }
  const prior=JSON.stringify({mode:'light',strength:95})
  records.set(legacy,prior)
  assert.deepEqual(preferences(store).read(),defaults)
  const a=preferences(store,key),b=preferences(store,key)
  assert.deepEqual(a.read(),{...defaults,weatherMode:'light',weatherStrength:95})
  assert.equal(records.size,1)
  a.commit({weatherStrength:40})
  b.commit({weatherMode:'off'})
  assert.deepEqual(preferences(store,key).read(),{...defaults,weatherStrength:40})
  assert.equal(records.get(legacy),prior)
  assert.throws(()=>b.commit({weatherMode:'mist' as never}),/Invalid/)
  assert.throws(()=>b.commit({weatherStrength:12}),/Invalid/)
  assert.equal(defaults.rainFlow,false)
  assert.equal(defaults.prismMotion,false)
  assert.throws(()=>a.commit({prismMotion:'false' as never}),/Invalid/)
  assert.throws(()=>a.commit({rainFlow:'true' as never}),/Invalid/)
  a.commit({rainFlow:true})
  b.commit({weatherMode:'light'})
  assert.deepEqual(preferences(store,key).read(),{...defaults,weatherMode:'light',weatherStrength:40,rainFlow:true})
  a.commit({prismMotion:true})
  b.commit({glass:false})
  assert.equal(preferences(store,key).read().prismMotion,true)
  assert.equal(records.get(legacy),prior)
  records.set(key,'{')
  assert.deepEqual(preferences(store,key).read(),defaults)
  assert.equal(records.get(key),'{')
  console.log('PASS embedded weather: legacy read only, scopes, combined edits and corrupt records')
}

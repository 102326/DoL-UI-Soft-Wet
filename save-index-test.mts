import assert from 'node:assert/strict'
import {summaries,sameRecord,byDate,vacancy,matching} from './ui/save-index.ts'

const now=Date.now()
const item=(slot:number,days:number)=>({
  slot,data:{id:'degrees-of-lewdity',date:now-days*86400000,
    title:'位于书房。',metadata:{saveName:'Test #'+slot,saveId:42}}
})
const rows=[item(3,8),item(0,0),item(1,2)]
const index=summaries(rows)!
assert.equal(vacancy(index,10),2)
assert.equal(vacancy(index,1),undefined)
assert.equal(vacancy(index,Infinity),undefined)
assert.equal(vacancy(summaries([])!,200),1)
assert.deepEqual(byDate(index).map(r=>r.slot),[0,1,3])
assert.deepEqual(matching(byDate(index),'书房 Test',3,now).map(r=>r.slot),[0,1])
assert.deepEqual(matching(byDate(index),'#1',1,now),[])
assert.ok(sameRecord(index.get(1),summaries(structuredClone(rows))!.get(1)))
for(const change of [{date:now},{slot:2},{name:'A'},{id:43},{title:'other'}])
  assert.ok(!sameRecord(index.get(1),{...index.get(1)!,...change}))
assert.ok(sameRecord(undefined,undefined))
assert.ok(!sameRecord(index.get(1)))
for(const invalid of [item(1,0),item(-1,0),item(NaN,0),item(4,NaN),{},null,
  {...item(2,0),data:{...item(2,0).data,id:'other'}},{slot:'cloud',data:item(2,0).data}])
  assert.equal(summaries([...rows,invalid]),undefined)
console.log('PASS save metadata: ordered history, cross-page vacancy, invalid, duplicate and changed records')

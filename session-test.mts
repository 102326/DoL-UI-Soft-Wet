import assert from 'node:assert/strict'
import {watchSession,type StoryWindow} from './ui/session.ts'

const signals=new Map<string,()=>void>()
const state={active:{},passage:'Start',variables:{saveId:undefined as number|undefined}}
const resets:string[]=[]
const events={
  on:(name:string,fn:()=>void)=>{assert.ok(!signals.has(name));signals.set(name,fn)},
  off:(name:string,fn:()=>void)=>{assert.equal(signals.get(name),fn);signals.delete(name)}
}
const win:StoryWindow={
  document:{} as Document,jQuery:()=>events,
  SugarCube:{State:state,Save:{onLoad:{add:fn=>events.on('load',fn),delete:fn=>events.off('load',fn)}}}
}
const send=(event:string)=>signals.get(event)!()
function normal(passage:string,id?:number){
  send(':passageinit')
  state.passage=passage
  state.active={}
  send(':historyupdate')
  if(id!==undefined)state.variables.saveId=id
  send(':passageend')
}
const stop=watchSession(win,reason=>resets.push(reason))
normal('Start2',123)
normal('Bedroom')
assert.deepEqual(resets,['new'])
send('load')
normal('Wardrobe')
send('load')
send(':historyupdate') // no change
normal('Bedroom')
assert.deepEqual(resets,['new'])
send('load')
state.active={}
send(':historyupdate')
send(':passageinit')
assert.deepEqual(resets,['new'])
send(':passageend')
send(':passageend')
assert.deepEqual(resets,['new','load'])
stop()
assert.equal(signals.size,0)
watchSession({...win,SugarCube:{}},()=>assert.fail())()
assert.equal(signals.size,0)
const late:StoryWindow={...win,SugarCube:{}}
const unbind=watchSession(late,reason=>resets.push(reason))
assert.equal(signals.size,0)
late.SugarCube=win.SugarCube!
await Promise.resolve()
assert.ok(unbind.refresh())
assert.ok(unbind.refresh())
assert.equal(signals.size,4)
send('load')
state.active={}
send(':historyupdate')
send(':passageinit')
send(':passageend')
assert.deepEqual(resets,['new','load','load'])
unbind()
assert.equal(unbind.refresh(),false)
assert.equal(signals.size,0)
const disposedEarly:StoryWindow={...win,SugarCube:{}}
watchSession(disposedEarly,()=>assert.fail())()
disposedEarly.SugarCube=win.SugarCube!
await Promise.resolve()
assert.equal(signals.size,0)
console.log('PASS new game, aborted load, same-slot load committed once, late API, early disposal and callback cleanup')

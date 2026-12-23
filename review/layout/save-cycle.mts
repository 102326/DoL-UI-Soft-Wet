// Opt-in disposable profiles only. The random name, SugarCube id, sole IDB
// slot and original timestamp must all still match before each overwrite.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import type {Page,Locator} from 'playwright'
import {bedroom} from './native-clothes.mts'
import {action,one} from './visual-style.mts'

const stock={upper:14,lower:14,head:12,neck:9,feet:12,hands:5,face:7,legs:11}
export async function makeInventory(p:Page){
  const name='Q'+randomBytes(4).toString('hex')
  const input=p.locator('#passage-start #textbox-savename')
  assert.ok(await p.evaluate(async()=>{
    const g=Reflect.get(window,'SugarCube'),db=Reflect.get(window,'idb')
    return g.State.passage==='Start' && !g.Save.slots.count() && db.active && !db.lock &&
      (await db.getSaveDetails()).length===0
  }),'This run needs an empty isolated profile')
  assert.equal(await p.locator('#modHubConfirmOverlay:visible').count(),0)
  await input.fill(name)
  await input.blur()
  await bedroom(p)
  const id=await p.evaluate(({name,stock})=>{
    const g=Reflect.get(window,'SugarCube'),v=g.State.variables,w=v.wardrobe
    const catalog=Reflect.get(window,'setup').clothes,clone=Reflect.get(window,'clone')
    if(g.State.passage!=='Bedroom'||v.money!==500||v.timeStamp!==0||w.upper.length!==2||w.space!==20||
       v.worn.upper.name!=='sundress'||v.saveName!==name||!Number.isSafeInteger(v.saveId)||v.ironmanmode)
      throw Error('Unexpected initial state')
    // A synthetic collection, with no imported data or story progression.
    // Keep the starting outfit. Only add individual store items, within capacity.
    for(const [slot,count] of Object.entries(stock)){
      const list=w[slot],names=new Set(list.map((q:{name:string})=>q.name))
      for(const item of catalog[slot]){
        if(list.length===count)break
        if(!item?.index||!item.name||names.has(item.name)||item.cursed||item.one_piece||!(item.cost>0)||
           !item.shop?.includes('clothing')||item.outfitPrimary||item.outfitSecondary||item.type?.includes('event')||item.temp)continue
        const next=clone(item)
        for(const key of ['colour','accessory_colour']){
          const choices=item[key+'_options']
          if(Array.isArray(choices)&&choices.length)next[key]=choices.find(c=>c!=='custom'&&c!=='random')||item[key]
        }
        next.location='wardrobe'
        list.push(next)
        names.add(next.name)
      }
      if(list.length!==count||count>w.space)throw Error('Unexpected inventory '+slot)
    }
    return v.saveId as number
  },{name,stock})
  return {id,name}
}

export async function inventory(p:Page){
  return p.evaluate(slots=>{
    const state=Reflect.get(window,'SugarCube').State,v=state.variables
    return {
      passage:state.passage,money:v.money,time:v.timeStamp,worn:v.worn.upper.name,
      items:slots.map(slot=>v.wardrobe[slot].map((c:{index:number;colour:string})=>[c.index,c.colour]))
    }
  },Object.keys(stock))
}

// Count completed native operations without storing a payload or replacing
// the game's save/load handlers. Restore both IDB methods on every exit.
export async function observe(p:Page){
  return p.evaluateHandle(()=>{
    const proto=IDBObjectStore.prototype,add=proto.add,put=proto.put
    const db=Reflect.get(window,'idb'),$=Reflect.get(window,'jQuery')
    let saves=0,details=0,displays=0
    const show=()=>{displays++}
    $(document).on(':passageend',show)
    for(const key of ['add','put'] as const){
      const original=proto[key]
      proto[key]=function(...args:Parameters<IDBObjectStore['add']>){
        const result=Reflect.apply(original,this,args)
        if(this.transaction.db.name===db.dbName&&['saves','details'].includes(this.name)){
          const store=this.name
          result.addEventListener('success',()=>this.transaction.addEventListener('complete',()=>{
            if(store==='saves')saves++
            else details++
          },{once:true}),{once:true})
        }
        return result
      }
    }
    return {
      stats:()=>({saves,details,displays}),
      close:()=>{
        $(document).off(':passageend',show)
        proto.add=add
        proto.put=put
      }
    }
  })
}

// One trusted activation of the existing element, including when its
// handler synchronously replaces the element or the entire passage.
export async function once(target:Locator){
  const seen=await target.evaluateHandle(n=>{
    let count=0
    const listener=()=>{count++}
    n.addEventListener('click',listener,true)
    return ()=>{n.removeEventListener('click',listener,true);return count}
  })
  let hits:number
  try{
    await target.tap()
  }finally{
    hits=await seen.evaluate(read=>read())
    await seen.dispose()
  }
  assert.equal(hits,1,String(target))
}

export async function saveCycle(p:Page,owner:Awaited<ReturnType<typeof makeInventory>>){
  const panel=p.locator('#customOverlayContainer:not(.hidden) #customOverlay[data-overlay=saves]')
  const list=panel.locator('#saveList > #saves-list-container')
  const slot=list.locator('.savesListRow').filter({has:p.locator('.saveId').filter({hasText:/^1$/})})
  const cards=panel.locator('[data-swn-saves]')
  const card=cards.locator('article[data-slot="1"]')
  const loadButton=card.getByRole('button',{name:'读取',exact:true})
  const saveButton=card.getByRole('button',{name:'保存',exact:true})
  const compare=card.locator('.swn-replace')
  const confirm=panel.locator('#saveList .saveBorder > input.saveMenuConfirm')
  const cancel=panel.locator('#saveList .saveBorder > button.saveMenuConfirm')
  const writes=await observe(p)
  let stamp=0
  const stats=()=>writes.evaluate(r=>r.stats())
  async function verify(changed=false){
    const date=await p.evaluate(async({owner,stamp,changed})=>{
      const db=Reflect.get(window,'idb'),g=Reflect.get(window,'SugarCube'),v=g.State.variables
      if(!db.active||db.lock||v.ironmanmode||v.saveName!==owner.name||v.saveId!==owner.id)
        throw Error('Profile or database changed')
      const rows=await db.getSaveDetails()
      if(!stamp&&!changed){
        if(rows.length||g.Save.slots.count())throw Error('Expected fresh storage')
        return 0
      }
      const record=rows[0],data=record?.data
      if(rows.length!==1||record.slot!==1||data.metadata?.saveName!==owner.name||data.metadata?.saveId!==owner.id||
         !Number.isSafeInteger(data.date)||(changed?data.date<=stamp:data.date!==stamp))
        throw Error('This is not the test slot or it changed unexpectedly')
      return data.date as number
    },{owner,stamp,changed})
    stamp=date
  }
  async function open(){
    await verify()
    await once(p.locator('#overlayButtons button').filter({hasText:/^存档$/}))
    await card.waitFor()
    assert.equal(await list.isVisible(),false)
    await p.locator('#passages[data-swn-window=saves]').waitFor()
    assert.equal(await slot.count(),1)
    assert.equal(await slot.locator('.saveButton button').last().isEnabled(),!!stamp)
    assert.equal(await loadButton.count(),Number(!!stamp))
    if(stamp)assert.ok(await loadButton.isEnabled())
    assert.equal(await slot.locator('button.deleteButton').isEnabled(),!!stamp)
    assert.equal(!!(await slot.locator('.datestamp').textContent())?.trim(),!!stamp)
    if(stamp)assert.ok((await slot.locator('.saveName').textContent())?.trim())
  }
  async function question(key:'覆盖'|'读取',expected:boolean){
    const box=panel.locator('#saveList > ul.buttons label').filter({hasText:new RegExp('^'+key+'$')}).locator('input')
    if(await box.isChecked()!==expected)await once(box)
    assert.equal(await box.isChecked(),expected)
  }
  async function inspect(){
    await confirm.waitFor()
    const yes=await one(confirm),no=await one(cancel)
    const size=(await one(p.locator('#sw-next-settings'))).size
    for(const item of [yes,no])action(item,size)
    assert.equal(yes.color,'ffb0a8ff')
    assert.notEqual(no.color,yes.color)
    assert.notEqual(no.fill,yes.fill)
    assert.ok(no.x>=yes.x+yes.width+3)
    assert.ok(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  }
  async function finished(){
    await panel.waitFor({state:'hidden'})
    await p.waitForFunction(()=>!Reflect.get(window,'idb').lock)
    await p.locator('#passage-bedroom:not(.passage-out)').waitFor()
    await p.locator('.grip').waitFor()
  }
  async function save(withConfirmation=false,acrossPages=false){
    const before=await stats()
    await open()
    if(stamp)await question('覆盖',withConfirmation)
    await verify()
    async function submit(){
      if(!stamp && acrossPages){
        const input=panel.locator('#pageNum')
        await input.fill('3')
        await input.blur()
        await cards.locator('[data-slot="21"]').waitFor()
        await verify()
        return once(cards.locator('.swn-create'))
      }
      if(!stamp){
        assert.ok(await saveButton.isEnabled())
        return once(saveButton)
      }
      await once(compare)
      const diff=card.locator('.swn-slot-diff')
      await diff.waitFor()
      assert.ok((await diff.innerText()).includes(owner.name))
      await verify()
      assert.deepEqual(await stats(),before)
      await once(diff.getByRole('button',{name:'覆盖此槽'}))
    }
    await submit()
    if(withConfirmation){
      await inspect()
      await once(cancel)
      await card.waitFor()
      await verify()
      assert.deepEqual(await stats(),before)
      await submit()
      await inspect()
      await verify()
      await once(confirm)
    }
    await finished()
    await verify(true)
    const after=await stats()
    assert.equal(after.saves,before.saves+1)
    assert.equal(after.details,before.details+1)
  }
  async function load(mode:'direct'|'confirmed'|'interrupt'){
    assert.ok(stamp>0)
    const before=await stats()
    if(mode==='interrupt'){
      // Exercise a load during a live overlay, which blocks access to the
      // ordinary rail. Use the same read-only loader as the native button.
      await verify()
      await p.evaluate(async()=>{await Reflect.get(window,'idb').loadState(1)})
    }else{
      await open()
      await question('读取',mode==='confirmed')
      await verify()
      await once(loadButton)
      if(mode==='confirmed'){
        await inspect()
        await once(confirm)
      }
    }
    await finished()
    await verify()
    assert.deepEqual(await stats(),{...before,displays:before.displays+1},'One passage render per load, no writes')
  }
  return {save,load,stats,close:async()=>{
    await writes.evaluate(r=>r.close())
    await writes.dispose()
  }}
}

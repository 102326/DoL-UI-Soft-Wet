import assert from 'node:assert/strict'
import type {Locator,Page} from 'playwright'
import {rail} from './visual-title.mts'
import {settle} from './desk-settings.mts'
import {once} from './save-cycle.mts'
import {checkShopCompare} from './shop-compare.mts'
import {wholeTabs} from './phone-fit.mts'

const active='.clothing-shop-page:not(.hidden,[hidden]) > .clothing-item.div-link:visible'
async function cards(rows:Locator){
  const failures=await rows.evaluateAll(els=>{
    const failures:string[]=[]
    for(const [index,n] of els.entries()){
      const box=n.getBoundingClientRect()
      const visible=[...n.querySelectorAll('.clothing-icon,.clothing-name,.clothing-price,.clothing-traits img,[data-swn-meter]')]
        .filter(n=>n.getClientRects().length)
      for(const [i,a] of visible.entries()){
        const r=a.getBoundingClientRect()
        if(r.left<box.left-1 || r.right>box.right+1 || r.top<box.top-1 || r.bottom>box.bottom+1)
          failures.push(index+' bounds '+a.className)
        for(const b of visible.slice(0,i)){
          const s=b.getBoundingClientRect()
          if(Math.min(s.right,r.right)-Math.max(s.left,r.left)>1 && Math.min(s.bottom,r.bottom)-Math.max(s.top,r.top)>1)
            failures.push(index+' overlap '+a.className+' / '+b.className+' at '+innerWidth+' px '+
              JSON.stringify([r.left,r.top,r.width,r.height,s.left,s.top,s.width,s.height].map(Math.round)))
        }
      }
    }
    return failures
  })
  assert.deepEqual(failures,[])
}

// Time only the in-page click-to-second-frame interval. It is a sample,
// never a pass threshold. Scrolling into view and the test driver stay out.
async function browseAgain(rows:Locator){
  const times:number[]=[]
  for(const i of [1,3,6,7,0,8,5,2,4,0,6,1]){
    const row=rows.nth(i)
    const probe=await row.evaluateHandle(el=>{
      let sample:Promise<number[]>|undefined
      function click(){
        const start=performance.now(),{x,y}=el.getBoundingClientRect()
        const back=()=>document.querySelector('#clothes-list > .button-back-to-shop > a')
        const before=back()
        const width=before?.getBoundingClientRect().width
        const sameAction=!!document.querySelector('#clothes-list .try-buttons')
        sample=new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
          const next=el.getBoundingClientRect()
          const delta=sameAction ? back()!.getBoundingClientRect().width-width! : 0
          resolve([performance.now()-start,next.x-x,next.y-y,delta])
        })))
      }
      el.addEventListener('click',click,{capture:true,once:true})
      return {el,read:()=>sample,clear:()=>el.removeEventListener('click',click,true)}
    })
    try{
      await once(row)
      const result=await probe.evaluate(r=>r.read())
      assert.ok(result && result.length===4 && result.slice(1).every(d=>Math.abs(d)<2),JSON.stringify(result))
      assert.ok(await probe.evaluate(r=>r.el.isConnected && r.el.hasAttribute('data-swn-chosen')))
      times.push(result[0]!)
    }finally{
      await probe.evaluate(r=>r.clear())
      await probe.dispose()
    }
  }
  times.sort((a,b)=>a-b)
  return ((times[5]!+times[6]!)/2).toFixed(1)
}

// Start before the host replaces the tab. Waiting for settle alone misses
// the native skew and the first frames of the catalogue sliding upwards.
async function switchCategory(tab:Locator){
  const probe=await tab.evaluateHandle(el=>{
    let sample:Promise<number[]>|undefined
    function click(){
      sample=new Promise(resolve=>{
        const offsets:number[]=[]
        const start=performance.now()
        function frame(){
          const top=(s:string)=>document.querySelector(s)?.getBoundingClientRect().top ?? NaN
          offsets.push(top('#shop-list-pages')-top('#shopCategories'))
          if(offsets.length<2 || performance.now()-start<400)requestAnimationFrame(frame)
          else resolve(offsets)
        }
        requestAnimationFrame(frame)
      })
    }
    el.addEventListener('click',click,{capture:true,once:true})
    return {read:()=>sample,clear:()=>el.removeEventListener('click',click,true)}
  })
  try{
    await once(tab)
    const offsets=await probe.evaluate(r=>r.read())
    assert.ok(offsets && Math.max(...offsets)-Math.min(...offsets)<2,JSON.stringify(offsets))
  }finally{
    await probe.evaluate(r=>r.clear())
    await probe.dispose()
  }
}

// The final socks page in the pinned build has five products, plus seven
// native padding nodes. Keep the nodes, but never reserve a grid row for each.
async function shortPage(root:Locator,complete:()=>Promise<void>,fixed:boolean){
  const p=root.page()
  const list=root.locator('#clothes-list')
  const live=list.locator('#shop-list-pages > .clothing-shop-page:not(.hidden,[hidden])')
  const products=live.locator(':scope > .clothing-item.div-link:visible')
  const pads=live.locator(':scope > .clothing-item-spacer')
  const pages=list.locator('#shop-pagination .shop-pages > .page')
  const category=async(name:string)=>{
    await once(list.locator('.category-tab[title="'+name+'"]'))
    await list.locator('.category-tab.active[title="'+name+'"]').waitFor()
    await complete()
  }
  const check=async()=>{
    await settle(p)
    assert.equal(await products.count(),5)
    assert.equal(await pads.count(),7)
    assert.equal(await pads.filter({visible:true}).count(),0)
    const gap=await live.evaluate(n=>{
      const end=Math.max(...[...n.querySelectorAll(':scope > .clothing-item')].map(el=>el.getBoundingClientRect().bottom))
      return document.getElementById('shop-pagination')!.getBoundingClientRect().top-end
    })
    assert.ok(gap>=0 && gap<32,'Unexpected gap before pagination: '+gap)
  }
  await complete()
  await category('袜子')
  assert.equal(await products.count(),12)
  assert.equal(await pages.count(),5)
  await once(pages.last())
  await check()
  // Extensions can fill an existing slot or claim it before inserting a child.
  assert.deepEqual(await pads.first().evaluate(n=>{
    const child=document.createElement('button')
    child.textContent='Test'
    const visible=()=>n.getClientRects().length>0
    try{
      n.append(child)
      const filled=child.getClientRects().length>0
      child.remove()
      n.setAttribute('data-sf-owner','qa')
      const claimed=visible()
      n.removeAttribute('data-sf-owner')
      return [filled,claimed,visible()]
    }finally{child.remove();n.removeAttribute('data-sf-owner')}
  }),[true,true,false])
  if(!fixed){
    await p.setViewportSize({width:390,height:740})
    await check()
    await p.setViewportSize({width:1363,height:876})
    await check()
  }
  await once(pages.first())
  await settle(p)
  assert.equal(await products.count(),12)
  // Keep a tall detail from page one open while navigating to the short page.
  await once(products.filter({hasText:/护士长筒袜/}))
  const detail=list.locator('.clothing-details > .try-buttons')
  await detail.waitFor()
  await once(pages.last())
  await check()
  assert.ok(await detail.isVisible())
  await once(list.locator('[data-swn-shop-tools] button').filter({hasText:'原始布局'}))
  assert.equal(await pads.filter({visible:true}).count(),7)
  await once(p.locator('[data-swn-shop-restore]'))
  await list.locator('[data-swn-shop-tools]').waitFor()
  await check()
  await once(list.locator(':scope > .button-back-to-shop'))
  await list.locator('[data-swn-fitting]').waitFor()
  await category('头饰')
}

export async function checkCatalog(p:Page,report:(s:string)=>void,fixed=false){
  // From a new Bedroom, as in enterStore. Never grant money or clothes.
  if(!fixed)await p.setViewportSize({width:1363,height:876})
  await p.evaluate(()=>{Reflect.get(window,'SugarCube').Engine.play('Shopping Centre Top')})
  await once(p.locator('#passage-shopping-centre-top a[data-passage="Clothing Shop"]'))
  await rail(p,true,once)
  const root=p.locator('#clothingShop-div')
  const entry=root.locator(':scope > a').filter({hasText:/查看头饰$/})
  const title=p.locator('[data-swn-store-title]')
  await title.waitFor()
  assert.match(await title.innerText(),/余额\s*£5/)
  await once(entry)
  const list=root.locator('#clothes-list[data-swn-catalog][data-swn-rack]')
  const rows=list.locator(active)
  const detail=list.locator('.clothing-details')
  const back=list.locator(':scope > .button-back-to-shop')
  async function completePages(){
    // Thalia emits one more page per 100 ms after an initial delay. For
    // the normal return path allow the final repeat to terminate as well.
    const snapshot=()=>root.evaluate(n=>({
      expected:n.querySelectorAll('#shop-pagination .shop-pages > .page').length,
      order:[...n.querySelectorAll('#shop-list-pages > div')].map(el=>el.className.match(/page-(\d+)/)?.[1])
    }))
    for(let i=0;i<35;i++){
      const {expected,order}=await snapshot()
      if(order.length===Math.max(1,expected) && order.every((a,i)=>a===String(i))){
        await p.waitForTimeout(expected>1?155:380)
        return
      }
      await p.waitForTimeout(140)
    }
    assert.fail('Expected a single ordered set of pages '+JSON.stringify(await snapshot()))
  }
  await list.locator('[data-swn-fitting] figure img').first().waitFor()
  await settle(p)
  assert.ok(await rows.count()>=9)
  assert.equal(await rows.first().locator('[data-swn-meter]').count(),3)
  await cards(rows)
  await checkShopCompare(p,report,fixed)
  if(!fixed){
    // Comparing across a desktop-to-phone rotation folds the sidebar.
    // Restore the desktop column for the subsequent scroll-anchor test.
    await rail(p,true,once)
    await p.keyboard.press('3')
    await detail.locator(':scope > .try-buttons').waitFor()
    assert.equal(await list.locator('[data-swn-chosen]').count(),1)
    await once(back)
    await list.locator('[data-swn-fitting]').waitFor()
    report('Clothing Shop · native number key opens a product after comparison closes')
  }
  await shortPage(root,completePages,fixed)
  report('Clothing Shop · 12 → 5 → 12 → 5, no blank rows below the last product, original slots and extension controls retained')
  const ledger=await list.evaluateHandle(n=>{
    const game=Reflect.get(window,'SugarCube')
    const renderer=game.Macro.get('updateclotheslist').handler
    const nodes=['#shop-list-pages','#shopCategories','.optionsBar','.searchBar input','.clothing-details',
      '[data-swn-shop-tools]','.clothing-shop-page:not(.hidden)'].map(s=>n.querySelector(s))
    const v=game.State.variables
    const state=()=>[v.money,v.worn.head?.name,v.tryOn.tryingOn.head?.name,v.shopPage]
    const initial=state()
    const jq=Reflect.get(window,'jQuery')
    type Handler={handler:unknown}
    const handlers=(node:Window|Element,type:'click'|'resize'):Handler[]=>jq._data(node,'events')?.[type]??[]
    const items=[...n.querySelectorAll('.clothing-shop-page:not(.hidden,[hidden]) > .clothing-item.div-link')]
    const targets=items.flatMap(row=>[row,row.querySelector('.clothing-name > a')!])
    const unchanged=(get:()=>Handler[])=>{
      const original=get().map(s=>s.handler)
      return ()=>{
        const current=get()
        return original.length>0 && current.length===original.length && current.every((s,i)=>s.handler===original[i])
      }
    }
    const clicks=targets.map(el=>unchanged(()=>handlers(el,'click')))
    const pager=unchanged(()=>handlers(window,'resize').filter(s=>String(s.handler).includes('#shop-pagination')))
    const stable=()=>pager() && targets.length>0 && targets.every((el,i)=>el.isConnected && clicks[i]!())
    let paints=0
    const watch=new MutationObserver(entries=>{
      for(const entry of entries)for(const node of entry.addedNodes)
        if(node instanceof HTMLElement && node.matches('.try-buttons'))paints++
    })
    watch.observe(n.querySelector('.clothing-details')!,{childList:true})
    return {watch,stable,read:()=>({
      live:nodes.every(el=>el?.isConnected),safe:game.Macro.get('updateclotheslist').handler===renderer,
      unchanged:JSON.stringify(initial)===JSON.stringify(state()),paints
    })}
  })
  const read=()=>ledger.evaluate(l=>l.read())
  try{
    for(const [i,target] of ['image','name','key','row'].entries()){
      const row=rows.nth([1,3,2,0][i]!)
      const name=row.locator('.clothing-name > a')
      const position=()=>row.evaluate(n=>{const r=n.getBoundingClientRect();return [r.x,r.y] as const})
      await row.scrollIntoViewIfNeeded()
      const [x,y]=await position()
      if(target==='key')await name.press('Enter')
      else if(target==='row')await once(row)
      else if(target==='name')await once(name)
      else await once(row.locator('.clothing-icon'))
      await row.and(p.locator('[data-swn-chosen]')).waitFor()
      await detail.locator(':scope > .try-buttons').waitFor()
      await settle(p)
      const [left,top]=await position()
      assert.ok(Math.abs(left-x)<2 && Math.abs(top-y)<2,JSON.stringify({target,x,y,left,top}))
      assert.equal(await row.getAttribute('data-swn-chosen'),'')
      assert.ok((await name.innerText()).endsWith((await detail.getAttribute('data-swn-product'))!))
      assert.deepEqual(await read(),{live:true,safe:true,unchanged:true,paints:i+1})
    }
    await cards(rows)
    await once(back)
    await list.locator('[data-swn-fitting]').waitFor()
    assert.deepEqual(await read(),{live:true,safe:true,unchanged:true,paints:4})
    report('Clothing Shop · four native entries, four detail renders, same catalogue, controls and row position. Back kept list and balance')
    const median=await browseAgain(rows)
    await once(back)
    await list.locator('[data-swn-fitting]').waitFor()
    const expected={live:true,safe:true,unchanged:true,paints:16}
    assert.deepEqual(await read(),expected)
    assert.ok(await ledger.evaluate(l=>l.stable()),'row clicks or pagination listeners changed during selection')
    report('Clothing Shop · 12 more selections, same rows, click and pagination handlers, one detail each. Click to second animation frame median '+median+' ms')
    const tab=(name:string)=>root.locator('#shopCategories .category-tab[title="'+name+'"]')
    for(const name of ['套装','上装','内衣套装']){
      await switchCategory(tab(name))
      const activeTab=root.locator('.category-tab.active[title="'+name+'"]')
      await activeTab.waitFor()
      await settle(p)
      const first=await rows.first().elementHandle()
      await once(rows.first())
      await detail.locator(':scope > .try-buttons').waitFor()
      assert.ok(await first!.evaluate(n=>n.isConnected),name)
      assert.ok(await activeTab.isVisible())
      await first!.dispose()
      await once(back)
      await list.locator('[data-swn-fitting]').waitFor()
      if(!fixed)await completePages()
    }
    await once(tab('头饰'))
    await root.locator('.category-tab.active[title="头饰"]').waitFor()
    report('Clothing Shop · independent outfit and single-piece tabs retained on selection')
    if(!fixed){
      const local=root.getByLabel('本页筛选')
      const resume=p.locator('[data-swn-revisit]')
      const pageNumber=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.shopPage)
      async function part(name:string){
        await root.locator('.category-tab.active[title="'+name+'"]').waitFor()
        await completePages()
      }
      await part('头饰')
      await once(tab('上装'))
      await part('上装')
      const second=root.locator('#shop-pagination .shop-pages > .page').nth(1)
      await once(second)
      await settle(p)
      assert.equal(await pageNumber(),1)
      await local.selectOption('integrity')
      await once(tab('下装'))
      await part('下装')
      assert.equal(await local.inputValue(),'')
      await once(tab('上装'))
      await part('上装')
      assert.equal(await local.inputValue(),'integrity')
      assert.equal(await pageNumber(),0)
      await resume.waitFor({timeout:3000})
      await once(resume)
      await settle(p)
      assert.equal(await pageNumber(),1)
      assert.equal(await resume.count(),0)
      const again=async()=>{
        await once(tab('下装'))
        await part('下装')
        await once(tab('上装'))
        await part('上装')
        await resume.waitFor({timeout:3000})
      }
      await again()
      // A foreign owner can claim the previous target after the offer appears.
      const other=root.locator('#shop-list-pages > .page-1')
      await other.evaluate(n=>n.setAttribute('data-sw-owner','external'))
      await once(resume)
      assert.equal(await pageNumber(),0)
      await other.evaluate(n=>n.removeAttribute('data-sw-owner'))
      await once(second)
      await settle(p)
      await again()
      await local.selectOption('')
      assert.equal(await resume.count(),0)
      await p.evaluate(()=>window.scrollTo({top:62,behavior:'instant'}))
      const y=await p.evaluate(()=>scrollY)
      assert.ok(y>0)
      await once(tab('下装'))
      await part('下装')
      await once(tab('上装'))
      await part('上装')
      await settle(p)
      const after=await p.evaluate(()=>scrollY)
      assert.ok(Math.abs(after-y)<2,JSON.stringify({after,y}))
      await once(tab('头饰'))
      await part('头饰')
      report('Clothing Shop · category filter, explicit page two, stale and edited targets discarded, anchor '+y+' → '+after)
    }
    if(!fixed){
      // Fold a desktop rail, switch to the bottom sheet, then grow back
      // to a three-column rack without opening the sheet in between.
      for(const width of [864,390,864,320]){
        await p.setViewportSize({width,height:width===320?480:760})
        await rail(p,false,once)
        await settle(p)
        if(width<480)await wholeTabs(root.locator('#shopCategories'),'.category-tab')
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        if(width===864){
          const inset=await list.evaluate(n=>{
            const bar=document.getElementById('ui-bar')!
            const right=bar.getBoundingClientRect().right
            const left=n.querySelector('#shop-list-pages')!.getBoundingClientRect().left
            return {right,left,reserved:n.style.getPropertyValue('--swn-shop-rail'),
              sliding:bar.getAnimations().some(a=>a instanceof CSSTransition && a.transitionProperty==='left')}
          })
          assert.ok(!inset.sliding && inset.right<=inset.left && !inset.reserved,JSON.stringify(inset))
        }
        // The wide preview rack is absent at phone widths. Inspect its
        // original catalogue through the shop root at every width.
        const displayed=root.locator(active)
        assert.ok(await displayed.count()>=9,'Missing cards at '+width+'px')
        await cards(displayed)
      }
      // Enter from another tab. The native pager can expose all 46 links
      // here even when entering All directly would use a numeric counter.
      await once(tab('全部'))
      const pager=root.locator('#shop-pagination')
      const arrows=pager.locator('.btn-pagination')
      await pager.locator('.shop-pages > .page:nth-child(12)').waitFor({state:'attached'})
      const currentPage=()=>p.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.shopPage)
      for(const index of [1,0]){
        await settle(p)
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        await once(arrows.nth(index))
        await settle(p)
        assert.equal(await currentPage(),index)
        await cards(root.locator(active))
      }
      await once(tab('头饰'))
      await root.locator('.category-tab.active[title="头饰"]').waitFor()
      await p.setViewportSize({width:1363,height:876})
      await settle(p)
    }
    // A foreign control opts the item out of the local repaint.
    const before=await rows.first().elementHandle()
    await rows.first().evaluate(n=>{
      const marker=document.createElement('span')
      marker.dataset.sfOwner='qa'
      n.append(marker)
    })
    // The native div-link forwards clicks from its name, with pointer-events
    // disabled on the nested anchor. Do not force a click through the name.
    await once(rows.first().locator('.clothing-name'))
    await detail.locator(':scope > .try-buttons').waitFor()
    assert.equal(await before!.evaluate(n=>n.isConnected),false)
    await before!.dispose()
    assert.deepEqual(await read(),{...expected,live:false})
    await once(list.locator('[data-swn-shop-tools] button').filter({hasText:'原始布局'}))
    assert.equal(await p.locator('[data-swn-store-title],[data-swn-catalog],[data-swn-meter],[data-swn-fitting],[data-swn-shop-tools],[data-swn-shop]').count(),0)
    assert.ok(await root.locator('.clothing-details > .try-buttons').isVisible())
    await once(p.locator('[data-swn-shop-restore]'))
    await title.waitFor()
    assert.equal(await p.locator('#passages .error').count(),0)
    report('Clothing Shop · card bounds, foreign control fell back to full native render, original layout and return')
  }finally{
    await ledger.evaluate(l=>l.watch.disconnect())
    await ledger.dispose()
  }
  if(!fixed){
    await once(back)
    await list.locator('[data-swn-fitting]').waitFor()
    await checkNativeRoutes(list,entry)
    report('Clothing Shop · an extra click subscriber ran once. Always return to shop reopened the department menu')
  }
}

// In the disposable desktop profile, also cover changes that leave the
// catalogue DOM intact. Neither case can use the local detail repaint.
async function checkNativeRoutes(list:Locator,entry:Locator){
  const row=list.locator(active).first()
  const trial=list.locator('.clothing-details > .try-buttons')
  const back=list.locator(':scope > .button-back-to-shop')
  const probe=await row.evaluateHandle(el=>{
    let calls=0
    const target=Reflect.get(window,'jQuery')(el)
    const listener=()=>{calls++}
    target.on('click.catalogAudit',listener)
    return {read:()=>[calls,el.isConnected],clear:()=>{target.off('click.catalogAudit',listener)}}
  })
  try{
    await once(row)
    await trial.waitFor()
    assert.deepEqual(await probe.evaluate(p=>p.read()),[1,false])
  }finally{
    await probe.evaluate(p=>p.clear())
    await probe.dispose()
  }
  await once(back)
  await trial.waitFor({state:'hidden'})
  await once(list.locator('.clothingshop-options-button'))
  const options=list.locator('#shop-options')
  const field=options.locator('input[type=checkbox][id$="alwaysbacktoshopbutton"]')
  assert.equal(await field.isChecked(),false)
  await once(field)
  await once(options.locator('#options-buttons .button-apply'))
  await options.waitFor({state:'hidden'})
  assert.equal(await list.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.shopDefaults.alwaysBackToShopButton),true)
  await settle(list.page())
  const before=await row.elementHandle()
  try{
    await once(row)
    await trial.waitFor()
    assert.equal(await before!.evaluate(el=>el.isConnected),false)
  }finally{await before?.dispose()}
  assert.match(await back.innerText(),/返回到商店/)
  await once(back)
  await entry.waitFor()
  assert.equal(await list.page().locator('#clothes-list,#passages .error').count(),0)
  assert.equal(await entry.evaluate(()=>Reflect.get(window,'SugarCube').State.variables.money),500)
}

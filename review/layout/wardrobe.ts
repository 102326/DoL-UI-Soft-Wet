import {fabrics} from './portrait'

// Source document only. Keep the observed container lifetimes separate from
// the optional, deliberately adversarial controls below. No garment API.
const jackets=['航标夹克','观潮夹克','雾港短衣','巡林外套','返航夹克'] as const

export function dutyWardrobe(page:HTMLElement,log:HTMLElement,paint:(id:number,hold?:Promise<void>)=>void,exit:()=>void){
  page.id='passage-wardrobe'
  page.innerHTML=`<header><h1>值班衣柜</h1><button>回到栈道</button></header>
    <div id="clotheson"></div>
    <div id="wardrobeLinks"></div>
    <div id="wardrobeList"></div>
    <div id="listoutfits">
      <label>值班套装 <select><option>看潮</option><option>巡夜</option></select></label>
      <output>观潮夹克 · 海风衫</output>
    </div>
    <details><summary>构造反例</summary>
      <p>同名叠穿只改这里的穿搭记录。点「暂存」，连换两件外套，再放行第一件，观察侧栏立绘。</p>
      <div class="layers"></div>
      <button class="undo" disabled>撤销取下</button>
      <button class="withdraw">撤走首行</button>
      <button class="hold">暂存下一笔绘制</button>
      <button class="deliver" disabled>放行旧绘制</button>
    </details>`
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>page.querySelector<T>(selector)!
  const wear=find('#clotheson'), tabs=find('#wardrobeLinks'), list=find('#wardrobeList')
  const hold=find<HTMLButtonElement>('.hold'), deliver=find<HTMLButtonElement>('.deliver')
  const withdraw=find<HTMLButtonElement>('.withdraw')
  // A neutral, read-only outfit picker. Its state and events belong to
  // the page even when the UI presents this region on the top layer.
  const sets=find<HTMLSelectElement>('#listoutfits select')
  sets.onchange=()=>{
    find('#listoutfits output').textContent=sets.selectedIndex?'返航夹克 · 值班背心':'观潮夹克 · 海风衫'
  }
  let release:(()=>void)|undefined
  let current=0, actions=0
  const count=()=>{log.textContent='换装 '+actions+' 次'}
  count()
  find('header button').onclick=()=>{release?.();exit()}

  function link(label:string,run:()=>void){
    const a=document.createElement('a')
    a.className='link-internal'
    a.href='#wardrobe'
    a.textContent=label
    a.onclick=e=>{
      e.preventDefault()
      if(!a.isConnected)throw Error('Action on a retired wardrobe control')
      run()
    }
    return a
  }
  function rows(ids:number[]){
    list.replaceChildren(...ids.map(id=>{
      const row=document.createElement('div')
      row.className='wardrobeItem'
      const a=link(jackets[id]!,()=>{
        current=id
        actions++
        count()
        const pending=hold.disabled && !release ? new Promise<void>(resolve=>{
          release=resolve
          deliver.disabled=false
        }) : undefined
        paint(id,pending)
        rows(ids)
      })
      a.style.setProperty('--swatch',fabrics[id]!)
      row.append(a,id===current?'已穿上':'')
      return row
    }))
    wear.textContent='当前穿搭　'+jackets[current]
    withdraw.disabled=!ids.length
    withdraw.onclick=()=>rows(ids.slice(1))
  }
  function category(all:boolean){
    const recent=link('值班服',()=>category(false)), coats=link('外套',()=>category(true))
    const active=all?coats:recent
    active.setAttribute('aria-current','true')
    tabs.replaceChildren(recent,coats)
    rows(all?jackets.map((_,i)=>i):[0])
  }
  category(false)

  // A manually released paint makes late delivery reproducible without timers.
  hold.onclick=()=>{hold.disabled=true}
  deliver.onclick=()=>{
    release?.()
    release=undefined
    deliver.disabled=true
    hold.disabled=false
  }
  const layers=find('.layers'),undo=find<HTMLButtonElement>('.undo')
  const names=['海风衫','海风衫','值班背心']
  const removed:number[]=[]
  function stack(){
    layers.replaceChildren()
    names.forEach((name,i)=>{
      if(removed.includes(i))return
      const row=document.createElement('div')
      row.append(['内层','中层','外层'][i]+'　'+name,link('取下',()=>{removed.push(i);stack()}))
      layers.append(row)
    })
    undo.disabled=!removed.length
  }
  undo.onclick=()=>{removed.pop();stack()}
  stack()
}

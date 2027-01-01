import {html,nothing} from 'lit'
import {segments as optionsView,toggle as switchView} from './controls'
import {repeat} from 'lit/directives/repeat.js'
import {defaults,shopTypes,type Preferences} from './preferences'
import {shortcuts} from './shortcuts'

type Tools={draft:Preferences;patch:(change:Partial<Preferences>)=>void}

export function revealSetting(field:HTMLElement){
  const details=field.closest('details')
  if(details)details.open=true
}

export function tools(p:Preferences,patch:Tools['patch']){
  const edge=p.shortcutLayout==='edge'
  const rows=shortcuts(p.shortcutOrder)
  function edit(i:number,step:-1|0|1,event:MouseEvent){
    if(!rows[i+step])return
    const button=event.currentTarget as HTMLButtonElement
    const entries=p.shortcutOrder.split(',')
    if(step)entries.splice(i+step,0,entries.splice(i,1)[0]!)
    else{
      const row=rows[i]!
      if(row.id==='settings')return
      entries[i]=(row.shown?'-':'')+row.id
    }
    patch({shortcutOrder:entries.join(',')})
    if(step)queueMicrotask(()=>{
      if(!button.isConnected)return
      if(!event.detail)button.focus({preventScroll:true})
      button.scrollIntoView({block:'nearest'})
    })
  }
  function toggle(key:{[K in keyof Preferences]:Preferences[K] extends boolean?K:never}[keyof Preferences],
    id:string,label:string,disabled=false){
    return switchView(id,label,p[key],value=>patch({[key]:value}),disabled)
  }
  function segments<K extends 'shortcutLayout'|'edgeSide'>(key:K,name:string,label:string,
    options:[Preferences[K],string][],disabled=false){
    return optionsView(name,label,options,p[key],value=>patch({[key]:value}),disabled)
  }
  return html`
    <div class="position"><span>入口布局</span>
      ${segments('shortcutLayout','shortcut-layout','入口布局',[['edge','侧边工具柄'],['bottom','底栏']])}
    </div>
    ${toggle('edgeEnabled','enabled',edge?'显示贴边工具柄':'显示底栏')}
    ${edge?nothing:html`<p class="hint">点「更多」打开完整面板。输入文字或底部空间不足时，暂用工具柄。</p>`}
    <fieldset class="module-options">
      <legend>阅读辅助</legend>
      ${toggle('choicesEnabled','choices','正文指令区')}
      <p class="hint">长文的选项还在屏幕下方时，可用「前往选项」和「回到原段」往返。不会代选。</p>
    </fieldset>
    <fieldset class="module-options">
      <legend>快捷项与排序</legend>
      <p class="hint">点名称显示或隐藏，用箭头调整顺序。底栏展示当前可用的前三项。衣柜和镜子只在卧室有原生入口时出现。</p>
      <ol class="shortcut-order">
        ${repeat(rows,r=>r.id,({id,name,shown},i)=>html`
          <li data-key=${id}>
            ${id==='settings'?html`<span>${name}<small>常驻</small></span>`:html`
              <button class="sw-action inclusion" type="button" aria-pressed=${shown} aria-label=${'显示快捷项'+name}
                @click=${(e:MouseEvent)=>edit(i,0,e)}>${name}<small>${shown?'显示':'隐藏'}</small></button>`}
            ${([-1,1] as const).map(step=>html`
              <button class="sw-action reorder" type="button" aria-disabled=${!rows[i+step]}
                aria-label=${(step===-1?'上移':'下移')+name} @click=${(e:MouseEvent)=>edit(i,step,e)}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d=${step===-1?'M5 15l7-7 7 7':'M5 9l7 7 7-7'}/></svg>
              </button>`)}
          </li>`)}
      </ol>
    </fieldset>
    <details class="module-options"><summary>页面增强</summary>
      ${toggle('compactStats','compact','侧栏紧凑状态条')}
      ${toggle('shopEnabled','shop','商店')}
      <label class="shop-type">进店默认服装类型
        <select ?disabled=${!p.shopEnabled} @change=${(e:Event)=>patch({shopType:(e.target as HTMLSelectElement).value as Preferences['shopType']})}>
          ${Object.entries(shopTypes).map(([id,title])=>html`<option value=${id} .selected=${id===p.shopType}>${title}</option>`)}
        </select>
      </label>
      ${toggle('wardrobeEnabled','wardrobe','衣柜')}
      ${toggle('roundEnabled','round','战斗')}
      ${toggle('overlaysEnabled','overlays','原生弹窗')}
      <p class="hint">关闭后该页恢复游戏原有布局。关闭原生弹窗适配也会收起相关快捷入口。</p>
    </details>
    ${edge?html`<details class="module-options"><summary>手势与停靠</summary>
      ${toggle('edgeSwipe','swipe','向内轻扫开合',!p.edgeEnabled)}
      <div class="position">
        <span>停靠在${p.edgeSide==='left'?'左':'右'}侧</span>
        ${segments('edgeSide','edge-side','停靠位置',[['left','左侧'],['right','右侧']],!p.edgeEnabled)}
        <button class="sw-action" type="button" @click=${()=>patch({edgeSide:defaults.edgeSide,edgeY:defaults.edgeY})}
          ?disabled=${p.edgeSide===defaults.edgeSide && p.edgeY===defaults.edgeY}>恢复位置</button>
      </div>
      <p class="hint">点按开合，上下拖动调位置。拖过屏幕中线可以换边。键盘聚焦后用方向键移动，按 Esc 收起。</p>
    </details>`:nothing}
  `
}

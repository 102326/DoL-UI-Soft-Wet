import {currentPassage} from './passage'
import type {Preferences} from './preferences'

export type Report={revealPicker?:()=>boolean;versions:[string,string][];layout:[string,string][];adapters:string[];note:string}
type Loader={
  version?:unknown
  getModListName():unknown
  getMod(id:string):{version:unknown;bootJson?:{name?:unknown;version?:unknown;scriptFileList?:unknown}}|undefined
}
const unknown='未确认'
function version(raw:unknown){
  return typeof raw==='string' && /^\d{1,5}(?:\.\d{1,5}){1,4}(?:-(?:alpha|beta|rc)\.\d{1,4})?$/.test(raw)?raw:unknown
}

// Only accept fixed codes. No partner text, thrown messages or DOM content in the report.
const states=new Map([
  ['active','已命中 · 增强已生效'],
  ['waiting','尚未观察 · 请打开目标界面'],
  ['detached','页面未知 · 未挂载，请检查主界面和适配包'],
  ['missing','未命中 · 目标包未加载，请核对启用清单'],
  ['yielded','已命中 · 已让位，其他界面占用，请先关闭它'],
  ['shape','已命中 · 结构不匹配，保留原版，请核对版本'],
  ['conflict','发生冲突 · 目标重名或标记被占用，请检查重复安装'],
  ['off','已命中 · 对应功能已关闭，请检查设置']
])
function diagnosis(name:string,v:string,root:HTMLElement){
  try{
    const session=Reflect.get(window,Symbol.for('soft-wet.compat.'+name))
    const inspect=session?.[Symbol.for('soft-wet.compat.inspect.v1')]
    if(typeof inspect!=='function')return '页面与效果未知 · 无状态回报，请核对适配包版本'
    const code=inspect(v,root)
    if(states.has(code))return states.get(code)!
  }catch{/* One unavailable adapter must not mask the others. */}
  return '效果未知 · 证据不足，请在目标界面复查'
}

function extensions(root:HTMLElement,loader?:Loader){
  const adapters:string[]=[]
  let note='无法读取加载清单'
  try{
    const names=loader?.getModListName()
    if(!loader || !Array.isArray(names) || names.length>2048)return {adapters,note}
    let incomplete=false
    for(const name of names){
      if(typeof name!=='string' || name.length>80)continue
      const [family,id,...rest]=name.split('-')
      if(family!=='SoftWetCompat')continue
      if(!id || !/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(id) || rest.length ||
         names.indexOf(name)!==names.lastIndexOf(name) || adapters.length>=32){incomplete=true;continue}
      const mod=loader.getMod(name)
      const boot=mod?.bootJson
      const scripts=boot?.scriptFileList
      const v=version(mod?.version)
      if(!boot || boot.name!==name || v===unknown || boot.version!==v || !Array.isArray(scripts) ||
         scripts.length!==1 || scripts[0]!=='soft-wet-compat-'+id.toLowerCase()+'.js'){
        incomplete=true
        continue
      }
      adapters.push(id+' '+v+'  已加载 · '+diagnosis(name,v,root))
    }
    note=incomplete?'部分条目无法核实，已略过':adapters.length?'':'未发现已加载的可选适配'
  }catch{note=adapters.length?'加载清单读取不完整':note}
  return {adapters,note}
}

export function feedback(passages:HTMLElement,p:Preferences,ui:string,host:string,legacy:boolean):Report{
  let loader:Loader|undefined,game=unknown,engine=unknown
  try{
    loader=Reflect.get(window,'modUtils') as Loader|undefined
    engine=version(loader?.version)
    game=version(Reflect.get(window,'StartConfig')?.version)
  }catch{/* Optional host metadata can disappear during a reload. */}
  const versions:Report['versions']=[
    ['Soft & Wet Next',version(ui)],['Stone Free',version(host)],['DoL',game],['ModLoader',engine]
  ]
  const page=currentPassage(passages)
  const on=(enabled:boolean,here:boolean,active:boolean,manual=false,anchor?:Element|null)=>
    !enabled?'设置已关闭':!page?'未知 · 请等待切页完成':!here?'尚未观察 · 当前未进入':manual?'已切回原版':active?'正在使用':
    anchor?.closest('[data-sw-owner],[data-sf-owner]')?'已让位 · 其他界面占用':'效果未知 · 未识别到可用布局'
  const shop=page?.matches('#passage-clothing-shop,#passage-furniture-shop-catalogue,#passage-furniture-shop-papers,#passage-supermarket,#passage-farmers-centre-produce-sale,#passage-stall-manage')
  const panel=shop && page?.querySelector('#supermarketDisplay,#marketStockDisplay,#furnitureContainer,#paperContainer')
  const catalogue=!!panel && getComputedStyle(panel).getPropertyValue('--swn-catalogue-active').trim()==='1'
  const wardrobe=page?.id==='passage-wardrobe'
  const combat=!!page?.querySelector('#listContainer,[data-swn-round-summary],[data-swn-round-restore]')
  const overlay=passages.hasAttribute('data-swn-window')
  const layout:Report['layout']=[
    ['商店',on(p.shopEnabled,!!shop,catalogue || !!page?.querySelector('[data-swn-store],[data-swn-shop]'),
      !!page?.querySelector('[data-swn-shop-restore]:not(#shop-pagination *)'),panel || page)],
    ['衣柜',on(p.wardrobeEnabled,wardrobe,!!(page?.matches('[data-swn-wardrobe]') || page?.querySelector('[data-swn-wardrobe]')),
      !!page?.querySelector('[data-swn-wardrobe-tools]:not(:has([data-swn-original]))'),page)],
    ['战斗',on(p.roundEnabled,combat,!!page?.querySelector('[data-swn-round-summary]'),
      !!page?.querySelector('[data-swn-round-restore]'),page?.querySelector('#listContainer'))],
    ['原生弹窗',on(p.overlaysEnabled,overlay || !!document.querySelector('#customOverlayContainer[open]'),overlay)]
  ]
  if(legacy)layout.push(['窗边天气','旧独立包已加载，请先停用并重载'])
  return {versions,layout,...extensions(passages,loader)}
}

export function reportText(data:Report){
  return [...data.versions,...data.layout].map(([name,value])=>name+'  '+value)
    .concat('可选适配',...data.adapters,data.note).filter(Boolean).join('\n')
}

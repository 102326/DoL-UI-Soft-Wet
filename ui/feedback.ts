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

// The Compat repository ships a family of single-script packages. Inspect
// only public metadata on request. Never look up a missing optional target.
function extensions(loader?:Loader){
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
      adapters.push(id+' '+v)
    }
    note=incomplete?'部分条目无法核实，已略过':adapters.length?'':'未发现已加载的可选适配'
  }catch{note=adapters.length?'加载清单读取不完整':note}
  return {adapters,note}
}

export function feedback(passages:HTMLElement,p:Preferences,ui:string,host:string,legacy:boolean):Report{
  let loader:Loader|undefined,game=unknown,engine=unknown,platform='浏览器'
  try{
    loader=Reflect.get(window,'modUtils') as Loader|undefined
    engine=version(loader?.version)
    game=version(Reflect.get(window,'StartConfig')?.version)
    if(Reflect.get(window,'cordova')?.platformId==='android')platform='Android 应用'
  }catch{/* Optional host metadata can disappear during a reload. */}
  const versions:Report['versions']=[
    ['Soft & Wet Next',version(ui)],['Stone Free',version(host)],['DoL',game],['ModLoader',engine],
    ['打开时窗口',platform+' · '+innerWidth+' × '+innerHeight]
  ]
  const page=currentPassage(passages)
  const on=(enabled:boolean,here:boolean,active:boolean,manual=false)=>
    !enabled?'设置已关闭':!here?'已开启，当前未进入':manual?'已切回原版':active?'正在使用':'未识别到可用布局'
  const shop=page?.matches('#passage-clothing-shop,#passage-furniture-shop-catalogue,#passage-furniture-shop-papers,#passage-supermarket,#passage-farmers-centre-produce-sale,#passage-stall-manage')
  const panel=shop && page?.querySelector('#supermarketDisplay,#marketStockDisplay,#furnitureContainer,#paperContainer')
  const catalogue=!!panel && getComputedStyle(panel).getPropertyValue('--swn-catalogue-active').trim()==='1'
  const wardrobe=page?.id==='passage-wardrobe'
  const combat=!!page?.querySelector('#listContainer,[data-swn-round-summary],[data-swn-round-restore]')
  const overlay=passages.hasAttribute('data-swn-window')
  const layout:Report['layout']=[
    ['商店',on(p.shopEnabled,!!shop,catalogue || !!page?.querySelector('[data-swn-store],[data-swn-shop]'),
      !!page?.querySelector('[data-swn-shop-restore]:not(#shop-pagination *)'))],
    ['衣柜',on(p.wardrobeEnabled,wardrobe,!!(page?.matches('[data-swn-wardrobe]') || page?.querySelector('[data-swn-wardrobe]')),
      !!page?.querySelector('[data-swn-wardrobe-tools]:not(:has([data-swn-original]))'))],
    ['战斗',on(p.roundEnabled,combat,!!page?.querySelector('[data-swn-round-summary]'),
      !!page?.querySelector('[data-swn-round-restore]'))],
    ['原生弹窗',on(p.overlaysEnabled,overlay || !!document.querySelector('#customOverlayContainer[open]'),overlay)]
  ]
  if(legacy)layout.push(['窗边天气','旧独立包已加载，请先停用并重载'])
  return {versions,layout,...extensions(loader)}
}

export function reportText(data:Report){
  return [...data.versions,...data.layout].map(([name,value])=>name+'  '+value)
    .concat('可选适配（仅确认加载）',...data.adapters,data.note).filter(Boolean).join('\n')
}

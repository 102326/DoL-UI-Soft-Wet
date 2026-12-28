// Read only. Retain scalar display data and a weak object ID, never a live
// inventory entry, save object, setter, or reference to a catalogue array.
export const labels:Readonly<Record<string,string>>={
  head:'头饰',face:'面饰',neck:'颈部',upper:'上装',lower:'下装',under_upper:'内衣（上装）',
  under_lower:'内衣（下装）',hands:'手饰',handheld:'手持物品',handheld_left:'左手物品',
  legs:'腿饰',feet:'鞋子',over_upper:'外套（上装）',over_lower:'外套（下装）',over_head:'外套（头饰）',genitals:'私密饰品'
}
export const partName=(s:string)=>Object.hasOwn(labels,s)?labels[s]!:s
const colors:Record<string,string>={white:'白色',black:'黑色',red:'红色',blue:'蓝色',green:'绿色',grey:'灰色',
  gray:'灰色',pink:'粉色',purple:'紫色',orange:'橙色',brown:'棕色',yellow:'黄色',gold:'金色',silver:'银色',
  'light blue':'浅蓝色','dark blue':'深蓝色',denim:'牛仔蓝','pale white':'浅白色',tan:'浅棕色',teal:'青色',navy:'藏青色',wine:'酒红色',custom:'自定义'}
const swatches:Record<string,string>={
  white:'#f5f6fc',black:'#16181d',red:'#d84951',blue:'#5c91e5',green:'#55a877',grey:'#90949f',gray:'#90949f',
  pink:'#f5a2c6',purple:'#ad80d0',orange:'#ef9142',brown:'#916544',yellow:'#f2d567',gold:'#d9b454',
  silver:'#c0c9d4','light blue':'#9cd2f8','dark blue':'#274582',denim:'#4777a8','pale white':'#e2e2dd',
  tan:'#c09b71',teal:'#2c969d',navy:'#293661',wine:'#9c3349'
}
export const swatch=(name:string)=>Object.hasOwn(swatches,name)?swatches[name]:undefined
const categories:Record<string,string>={school:'校服',normal:'日常',formal:'正式',business:'商务',
  swim:'泳装',athletic:'运动',sleep:'睡衣',event:'活动',dance:'舞蹈',costume:'扮装',rainproof:'防雨',
  bellyShow:'露腹',constricting:'贴身',hatshade:'遮阳',glasses:'眼镜',mask:'面罩',face_covering:'遮面',
  stealthy:'隐蔽',unstealthy:'显眼',eerie:'诡异',fetish:'特殊服饰',sticky_fingers:'巧手',bookbag:'书包',heels:'高跟',
  cool:'清凉',rugged:'耐磨',serving:'服务',uniform:'制服',diving:'潜水',maid:'女仆',cute:'可爱'}
export const colorName=(name:string)=>Object.hasOwn(colors,name)?colors[name]!:name
export const categoryName=(name:string)=>Object.hasOwn(categories,name)?categories[name]!:name

export interface Piece {
  id:number
  slot:string
  name:string
  title:string
  color:string
  types:string[]
  warmth?:number
  reveal?:number
  integrity?:number
  set?:boolean
  primaryId?:number
}
export type Order='native'|'recent'|'warmth'|'reveal'|'integrity'|'color'|'set'
export interface Closet {
  slot:string
  worn?:Piece
  items:Piece[]
  capacity?:number
  wear:boolean
}
type Data=Record<string,unknown>
const isData=(n:unknown):n is Data=>!!n && typeof n==='object' && !Array.isArray(n)
const value=(n:unknown)=>typeof n==='number' && Number.isFinite(n)?n:undefined
const text=(s:unknown)=>typeof s==='string' && s.length<160?s.trim():''

// A split keeps both outfit fields. Resolve only reciprocal, unambiguous
// pairs within this read. The game remains responsible for equipping them.
function pairPieces(entries:Map<Piece,Data>){
  const primary=new Map<string,Piece[]>()
  const key=(slot:string,name:string)=>JSON.stringify([slot,name])
  for(const [item,node] of entries){
    if(!isData(node.outfitPrimary) || !item.set)continue
    const k=key(item.slot,item.name)
    const group=primary.get(k)??[]
    group.push(item)
    primary.set(k,group)
  }
  if(!primary.size)return
  const paired=new Map<string,Piece|undefined>()
  for(const [part,node] of entries){
    const ref=node.outfitSecondary
    if(!part.set || !Array.isArray(ref) || ref.length!==2 || ref[0]===part.slot ||
      !Object.hasOwn(labels,text(ref[0])) || !text(ref[1]))continue
    const matches=primary.get(key(ref[0],ref[1]))?.filter(item=>{
      const main=entries.get(item)!
      if(!isData(main.outfitPrimary) || main.outfitPrimary[part.slot]!==part.name ||
        item.color!==part.color || (main.pattern && node.pattern && main.pattern!==node.pattern))return false
      const same=(k:string)=>main[k]===node[k] && (node[k]!=='custom' ||
        (main[k+'Custom']!==undefined && main[k+'Custom']===node[k+'Custom']))
      return same('colour') && (node.accessory===0 || same('accessory_colour'))
    })
    if(matches?.length!==1)continue
    const main=matches[0]!
    const id=main.id+':'+part.slot
    if(paired.has(id)){
      const other=paired.get(id)
      if(other)delete other.primaryId
      paired.set(id,undefined)
      continue
    }
    paired.set(id,part)
    part.primaryId=main.id
  }
}

export function wardrobeIndex(){
  const keys=new WeakMap<object,number>()
  let next=1
  function describe(node:unknown,slot:string):Piece|undefined{
    if(!isData(node))return
    const name=text(node.name)
    if(!name || name==='naked')return
    let id=keys.get(node)
    if(!id){id=next++;keys.set(node,id)}
    const types=Array.isArray(node.type)?node.type.map(text).filter(Boolean):[]
    const separated=(v:unknown)=>v==='split'||v==='broken'
    const set=separated(node.one_piece) || (Array.isArray(node.outfitSecondary) && separated(node.outfitSecondary[1]))?false:
      node.outfitPrimary || node.outfitSecondary || node.one_piece===1?true:
      node.one_piece===0?false:undefined
    return {id,slot,name,title:text(node.cn_name_cap)||text(node.cn_name)||text(node.name_cap)||name,
      color:text(node.colour),types,warmth:value(node.warmth),reveal:value(node.reveal),
      integrity:value(node.integrity),set}
  }
  return (variables:unknown):Closet|undefined=>{
    if(!isData(variables))return
    const {wardrobe,worn,lastWardrobeSlot:slot}=variables
    if(!isData(wardrobe) || !isData(worn) || typeof slot!=='string' ||
       !Object.hasOwn(labels,slot) || !Array.isArray(wardrobe[slot]))return
    const items:Piece[]=[]
    const pairs=new Map<Piece,Data>()
    const seen=new Set<number>()
    for(const [part,list] of Object.entries(wardrobe)){
      if(!Array.isArray(list) || !/^[a-z_]{1,40}$/.test(part))continue
      for(const entry of list){
        const item=describe(entry,part)
        if(!item || seen.has(item.id))return
        seen.add(item.id)
        if(item.set && isData(entry) && (entry.outfitPrimary || entry.outfitSecondary))pairs.set(item,entry)
        items.push(item)
      }
    }
    pairPieces(pairs)
    const space=value(wardrobe.space)
    return {slot,worn:describe(worn[slot],slot),items,
      capacity:space && Number.isSafeInteger(space) && space>0?space:undefined,
      wear:variables.wardrobeOption==='wear'}
  }
}

export function removedPiece(previous:Closet|undefined,current:Closet){
  const worn=previous?.worn
  if(!previous || !worn || previous.slot!==current.slot || !previous.wear || !current.wear ||
     current.worn?.name===worn.name)return
  const match=(item:Piece)=>item.slot===current.slot && item.name===worn.name
  if(previous.items.some(match))return
  const fresh=current.items.filter(match)
  if(fresh.length===1 && fresh[0]?.color===worn.color)return fresh[0].id
}

export interface Filter {
  search:string
  color:string
  category:string
  all:boolean
  order:Order
  reverse:boolean
}
export function choosePieces(view:Closet,filter:Filter,recent:ReadonlySet<number>){
  const tokens=filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const selected=view.items.filter(i=>(filter.all || i.slot===view.slot) &&
    (!filter.color || i.color===filter.color) &&
    (!filter.category || i.types.includes(filter.category)) &&
    (!tokens.length || tokens.every(t=>[i.title,i.name,partName(i.slot),i.color,colorName(i.color),
      ...i.types,...i.types.map(categoryName)].join(' ').toLowerCase().includes(t))))
  const {order}=filter
  if(order==='native')return selected
  if(order==='recent'){
    const rank=new Map([...recent].map((key,index)=>[key,index+1]))
    return selected.sort((a,b)=>(rank.get(b.id)??0)-(rank.get(a.id)??0))
  }
  return selected.sort((a,b)=>{
    const x=a[order],y=b[order]
    if(x===undefined || x==='')return y===undefined || y===''?0:1
    if(y===undefined || y==='')return -1
    const delta=typeof x==='string' && typeof y==='string'?colorName(x).localeCompare(colorName(y),'zh'):Number(x)-Number(y)
    return filter.reverse?-delta:delta
  })
}

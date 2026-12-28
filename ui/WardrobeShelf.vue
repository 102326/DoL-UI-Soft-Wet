<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,onUpdated,reactive,ref,shallowRef,watch} from 'vue'
import {revealWardrobeSearch} from './keyboard-band'
import {categoryName,choosePieces,colorName,partName,swatch,type Filter,type Piece} from './wardrobe-index'
import type {Shelf} from './wardrobe-shelf'

const props=defineProps<{view:Shelf;tint:()=>void;activate:(id:number)=>void;original:()=>void}>()
const defaults=():Filter=>({search:'',all:false,color:'',category:'',order:'recent',reverse:false})
const filter=reactive(defaults())
const search=ref<HTMLInputElement>()
let releaseKeyboard:(()=>void)|undefined
onMounted(()=>{if(search.value)releaseKeyboard=revealWardrobeSearch(search.value)})
onBeforeUnmount(()=>releaseKeyboard?.())
onMounted(props.tint)
onUpdated(props.tint)
const page=ref(0)
// Keep the same page boundaries during a fold, keyboard or rotation.
const pageSize=matchMedia('(min-width:960px) and (min-height:700px)').matches?18:12
const filtersOpen=ref(false)
const filtered=computed(()=>!!filter.color || !!filter.category || filter.order!=='recent')
const rack=ref<HTMLElement>()
const pin=shallowRef<Piece>(),compare=shallowRef<Piece>()
const caption=computed(()=>partName(props.view.slot))
const total=computed(()=>props.view.items.filter(item=>item.slot===props.view.slot).length)
const colors=computed(()=>[...new Set(props.view.items.map(i=>i.color).filter(Boolean))])
const kinds=computed(()=>[...new Set(props.view.items.flatMap(i=>i.types))])
const matching=computed(()=>choosePieces(props.view,filter,props.view.recent))
const last=computed(()=>Math.max(0,Math.ceil(matching.value.length/pageSize)-1))
const visible=computed(()=>matching.value.slice(page.value*pageSize,(page.value+1)*pageSize))
const metrics={warmth:'保暖',reveal:'暴露度',integrity:'耐久',color:'颜色',set:'套装'} as const
type Metric=keyof typeof metrics
function show(i:Piece,key:Metric){
  const n=i[key]
  if(n===undefined || n==='')return '未知'
  return typeof n==='boolean'?(n?'套装':'单件'):typeof n==='string'?colorName(n):n
}
function delta(a:Piece,b:Piece,key:Metric){
  const x=a[key],y=b[key]
  if(typeof x!=='number'||typeof y!=='number'||x===y)return ''
  return ' ('+(y>x?'+':'')+Number((y-x).toFixed(2))+')'
}
function mark(item?:Piece){
  pin.value=item
  compare.value=undefined
}
function home(){
  if(rack.value)rack.value.scrollTop=0
}
function reset(){
  Object.assign(filter,defaults())
}
function compareTo(item:Piece){
  if(!pin.value)mark(item)
  else if(pin.value.id===item.id)mark()
  else compare.value=item
}
function compareLabel(item:Piece){
  return !pin.value?'固定 A':pin.value.id===item.id?'取消固定 A':'对比 B'
}
watch(filter,()=>{page.value=0;home()},{flush:'sync'})
watch(page,home,{flush:'sync'})
const byId=computed(()=>new Map(props.view.items.map(i=>[i.id,i])))
function primary(item:Piece){
  return item.primaryId===undefined?undefined:byId.value.get(item.primaryId)
}
function action(item:Piece){
  if(item.slot!==props.view.slot)return props.view.parts.has(item.slot)?'转到部位':'查看原生'
  if(props.view.available.has(item.id))return '穿上'
  const main=primary(item)
  if(!main || !props.view.parts.has(main.slot))return '查看原生'
  return main.slot==='under_upper'||main.slot==='upper'?'前往上装':'前往主件'
}
function choose(item:Piece){
  const here=item.slot===props.view.slot
  if(here && props.view.available.has(item.id))return props.activate(item.id)
  const target=here?primary(item):item
  if(!target || !props.view.parts.has(target.slot))return props.original()
  // This is a navigation hint, never a queued wear action.
  const hint={slot:target.slot,id:target.id,paired:here}
  jump=hint
  props.activate(item.id)
  void nextTick(()=>{if(jump===hint)jump=undefined})
}

// Scoped to this mounted wardrobe. Keep scalar hints only. Weak inventory
// IDs disambiguate identical names and disappear when an item is replaced.
type Spot={filter:Filter;id?:number;offset:number}
const spots=new Map<string,Spot>()
let jump:{slot:string;id:number;paired:boolean}|undefined
function changePart(scroll:HTMLElement,old:string,slot:string,turn:number){
  const {fromTop}=props.view
  if(!filter.all){
    const top=fromTop?0:scroll.getBoundingClientRect().top
    const first=fromTop?scroll.querySelector<HTMLElement>('[data-piece]'):
      [...scroll.querySelectorAll<HTMLElement>('[data-piece]')].find(n=>n.getBoundingClientRect().bottom>top)
    spots.set(old,{filter:{...filter},id:first?Number(first.dataset.piece):undefined,
      offset:first && !fromTop?first.getBoundingClientRect().top-top:0})
  }
  const destination=jump?.slot===slot?jump:undefined
  jump=undefined
  const saved=spots.get(slot)
  const next=destination?.paired?defaults():destination?{...filter,all:false}:{...(saved?.filter??defaults())}
  if(next.color && !colors.value.includes(next.color))next.color=''
  if(next.category && !kinds.value.includes(next.category))next.category=''
  Object.assign(filter,next)
  const id=destination?.id??saved?.id
  const index=matching.value.findIndex(i=>i.id===id)
  page.value=index<0?0:Math.floor(index/pageSize)
  if(!fromTop)home()
  if(index<0 || (!destination && index%pageSize===0 && saved?.offset===0))return
  void nextTick(()=>{
    if(turn!==revision || !scroll.isConnected || scroll.scrollTop)return
    const target=scroll.querySelector<HTMLElement>('[data-piece="'+id+'"]')
    if(!target)return
    if(destination?.paired)target.querySelector<HTMLButtonElement>('.swn-wear')?.focus({preventScroll:true})
    const offset=destination?0:Math.max(1-target.offsetHeight,saved!.offset)
    scroll.scrollTop=target.getBoundingClientRect().top-scroll.getBoundingClientRect().top-offset
  })
}

// Use the actual visible row (or its neighbour) as the anchor. The game
// may change both the selected item and the number of new rows above it.
let revision=0
watch(()=>props.view,async (next,old)=>{
  const scroll=rack.value
  const turn=++revision
  if(!scroll)return
  if(next.slot!==old.slot)return changePart(scroll,old.slot,next.slot,turn)
  const box=scroll.getBoundingClientRect()
  const list=[...scroll.querySelectorAll<HTMLElement>('[data-piece]')]
  const focused=document.activeElement
  const focus=list.find(n=>n.contains(focused))
  const active=focus ?? list.find(n=>n.getBoundingClientRect().bottom>box.top)
  if(!active)return
  const at=list.indexOf(active)
  const points=[active,list[at+1],list[at-1]].filter((n):n is HTMLElement=>!!n)
    .map(node=>({node,top:node.getBoundingClientRect().top}))
  await nextTick()
  if(turn!==revision || !scroll.isConnected || (document.activeElement!==focused && document.activeElement!==document.body))return
  const kept=points.find(n=>n.node.isConnected)
  if(kept)scroll.scrollTop+=kept.node.getBoundingClientRect().top-kept.top
  if(focus && !focus.isConnected && document.activeElement===document.body){
    const target=kept?.node ?? scroll.querySelector<HTMLElement>('[data-piece]')
    ;(target?.querySelector<HTMLButtonElement>('button:enabled') ?? scroll).focus({preventScroll:true})
  }
})
watch(last,n=>{page.value=Math.min(page.value,n)})
</script>

<template>
  <div class="swn-shelf-head">
    <strong>{{caption}}</strong>
    <span :class="{warning:view.capacity && total*10>=view.capacity*9}">
      {{total}}{{view.capacity?' / '+view.capacity:' 件'}}<b v-if="view.capacity && total*10>=view.capacity*9" aria-label="容量将满"> !</b>
    </span>
  </div>
  <div class="swn-worn">
    <div class="swn-worn-text">
      <span>已穿戴</span>
      <strong>{{view.worn?.title || '无'}}</strong>
      <small v-if="view.worn?.color">{{colorName(view.worn.color)}}</small>
    </div>
    <button type="button" v-if="view.worn" aria-label="固定 A" title="固定 A" @click="mark(view.worn)">
      <span>固定 A</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 3 6 6-3 1-4 5v4l-9-9h4l5-4zM4 20l6-6"/></svg>
    </button>
    <button type="button" v-if="view.takeOff" :disabled="view.pending" @click="activate(0)">脱掉</button>
  </div>
  <div class="swn-ref" v-if="pin">
    <header><b>A　{{pin.title}}</b><button type="button" @click="mark()">清除对比</button></header>
    <table v-if="compare">
      <thead><tr><th>属性</th><th>A　{{pin.title}}</th><th>B　{{compare.title}}</th></tr></thead>
      <tbody><tr v-for="(name,key) in metrics" :key="key">
        <th>{{name}}</th><td>{{show(pin,key)}}</td>
        <td :class="{changed:show(pin,key)!==show(compare,key)}">{{show(compare,key)}}{{delta(pin,compare,key)}}</td>
      </tr></tbody>
    </table>
    <small v-else>点另一件右侧的对比图标，查看两件衣物的差异。</small>
  </div>
  <div class="swn-find">
    <input type="search" ref="search" v-model="filter.search" maxlength="100" aria-label="搜索衣物" :placeholder="filter.all?'搜索所有部位':'搜索'+caption"/>
    <button type="button" :aria-pressed="filter.all" @click="filter.all=!filter.all">全部部位</button>
    <button type="button" class="swn-refine" :aria-expanded="filtersOpen" :class="{filtered}" @click="filtersOpen=!filtersOpen">
      筛选与排序<span aria-hidden="true"></span>
    </button>
  </div>
  <div class="swn-order" v-if="filtersOpen">
    <select v-model="filter.color" aria-label="衣物颜色">
      <option value="">颜色</option><option v-for="c in colors" :key="c" :value="c">{{colorName(c)}}</option>
    </select>
    <select v-model="filter.category" aria-label="衣物类别">
      <option value="">类别</option><option v-for="t in kinds" :key="t" :value="t">{{categoryName(t)}}</option>
    </select>
    <select v-model="filter.order" aria-label="衣物排序">
      <option value="recent">最近脱下</option><option value="native">原顺序</option>
      <option v-for="(name,key) in metrics" :key="key" :value="key">{{name}}</option>
    </select>
    <button type="button" :disabled="filter.order==='recent'||filter.order==='native'" @click="filter.reverse=!filter.reverse">{{filter.reverse?'降序':'升序'}}</button>
    <button type="button" class="swn-weak" aria-label="清除衣物筛选" @click="reset">清除</button>
  </div>
  <p v-if="view.notice" role="status">{{view.notice}}</p>
  <section class="swn-rack" aria-label="衣物清单" ref="rack" tabindex="-1" :aria-busy="view.pending">
    <article v-for="item in visible" :key="item.id" :data-piece="item.id">
      <span class="swn-art" aria-hidden="true">
        <img v-if="view.icons.has(item.id)" :src="view.icons.get(item.id)!.src" :class="view.icons.get(item.id)!.tone"
          width="30" height="30" alt="" draggable="false"/>
        <svg v-else viewBox="0 0 24 24"><path d="M10 6a2 2 0 1 1 2 2v2l9 6v2H3v-2l9-6"/></svg>
        <i :style="{backgroundColor:swatch(item.color)}"></i>
      </span>
      <div class="swn-card-text">
        <div class="swn-name">
          <small v-if="filter.all">{{partName(item.slot)}}</small>
          <strong>{{item.title}}</strong>
          <small v-if="primary(item)">套装部件 · {{primary(item)?.title}}</small>
          <small v-if="item.color">{{colorName(item.color)}}</small>
          <span v-if="view.recent.has(item.id)" class="swn-recent">最近脱下</span>
        </div>
        <small class="swn-values">
          <span>保暖 {{show(item,'warmth')}}</span><span>暴露 {{show(item,'reveal')}}</span><span>耐久 {{show(item,'integrity')}}</span>
        </small>
      </div>
      <div class="swn-card-actions">
        <button type="button" class="swn-wear" :disabled="view.pending" @click="choose(item)">{{action(item)}}</button>
        <button type="button" class="swn-compare" :aria-pressed="pin?.id===item.id || compare?.id===item.id"
          :aria-label="compareLabel(item)" :title="compareLabel(item)" @click="compareTo(item)">
          <span v-if="pin?.id===item.id">A</span><span v-else-if="compare?.id===item.id">B</span>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8 6H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4M16 7h4a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-4"/></svg>
        </button>
      </div>
    </article>
    <div v-if="!visible.length && !view.pending" class="swn-empty">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 6a2 2 0 1 1 2 2v2l9 6v2H3v-2l9-6"/></svg>
      <span role="status" v-if="filter.search || filter.color || filter.category">没有符合条件的衣物</span>
      <span role="status" v-else>{{filter.all?'衣柜里暂无衣物':'没有存放的'+caption}}</span>
      <button v-if="filter.search || filter.color || filter.category" type="button" @click="reset">重置条件</button>
      <small v-else-if="view.worn && !filter.all">正在穿戴的{{view.worn.title}}不占用存放位置</small>
    </div>
  </section>
  <footer v-if="matching.length">
    <span role="status">共 {{matching.length}} 件</span>
    <template v-if="last">
      <button type="button" :disabled="page===0" @click="page--">上一页</button>
      <span>{{page+1}} / {{last+1}}</span>
      <button type="button" :disabled="page===last" @click="page++">下一页</button>
    </template>
  </footer>
</template>

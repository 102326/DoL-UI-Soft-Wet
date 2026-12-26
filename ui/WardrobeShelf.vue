<script setup lang="ts">
import {computed,nextTick,reactive,ref,shallowRef,watch} from 'vue'
import {categoryName,choosePieces,colorName,partName,swatch,type Filter,type Piece} from './wardrobe-index'
import type {Shelf} from './wardrobe-shelf'

const props=defineProps<{view:Shelf;activate:(id:number)=>void;original:()=>void}>()
const filter=reactive<Filter>({search:'',all:false,color:'',category:'',order:'recent',reverse:false})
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
  filter.search=filter.color=filter.category=''
  filter.all=false
  filter.order='recent'
  filter.reverse=false
}
function compareTo(item:Piece){
  if(!pin.value)mark(item)
  else if(pin.value.id===item.id)mark()
  else compare.value=item
}
function compareLabel(item:Piece){
  return !pin.value?'固定 A':pin.value.id===item.id?'取消固定 A':'对比 B'
}
watch(filter,()=>{page.value=0;home()})
watch(()=>props.view.slot,()=>{page.value=0;filter.all=false;home()})
watch(last,n=>{page.value=Math.min(page.value,n)})
watch(page,home)
function action(item:Piece){
  if(item.slot!==props.view.slot)return props.view.parts.has(item.slot)?'转到部位':'查看原生'
  return props.view.available.has(item.id)?'穿上':'查看原生'
}
function choose(item:Piece){
  if(item.slot!==props.view.slot?props.view.parts.has(item.slot):props.view.available.has(item.id))props.activate(item.id)
  else props.original()
}

// Use the actual visible row (or its neighbour) as the anchor. The game
// may change both the selected item and the number of new rows above it.
let revision=0
watch(()=>props.view,async (next,old)=>{
  const scroll=rack.value
  const turn=++revision
  if(!scroll || next.slot!==old.slot)return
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
</script>

<template>
  <div class="swn-shelf-head">
    <strong>{{caption}}</strong>
    <span :class="{warning:view.capacity && total*10>=view.capacity*9}">
      {{total}}{{view.capacity?' / '+view.capacity:' 件'}}<b v-if="view.capacity && total*10>=view.capacity*9" aria-label="容量将满"> !</b>
    </span>
  </div>
  <div class="swn-worn">
    <span>已穿戴</span>
    <strong>{{view.worn?.title || '无'}}</strong>
    <span v-if="view.worn?.color">{{colorName(view.worn.color)}}</span>
    <button type="button" v-if="view.worn" @click="mark(view.worn)">固定 A</button>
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
    <input type="search" v-model="filter.search" maxlength="100" aria-label="搜索衣物" :placeholder="filter.all?'搜索所有部位':'搜索'+caption"/>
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
        <img v-if="view.icons.has(item.id)" :src="view.icons.get(item.id)!.src"
          :style="{filter:view.icons.get(item.id)!.filter}" width="30" height="30" alt="" draggable="false"/>
        <svg v-else viewBox="0 0 24 24"><path d="M10 6a2 2 0 1 1 2 2v2l9 6v2H3v-2l9-6"/></svg>
        <i :style="{backgroundColor:swatch(item.color)}"></i>
      </span>
      <div class="swn-card-text">
        <div class="swn-name">
          <small v-if="filter.all">{{partName(item.slot)}}</small>
          <strong>{{item.title}}</strong>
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

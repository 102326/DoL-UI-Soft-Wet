<script setup lang="ts">
import {computed,nextTick,onMounted,ref,watch} from 'vue'
import type {CardView,Action} from './save-cards'
import {matching} from './save-index'
const props=defineProps<{
  view:CardView
  activate:(action:Action,slot?:number)=>void
  lock:()=>void
  original:()=>void
  reveal:(on:boolean)=>void
}>()
const root=ref<HTMLElement>()
const query=ref(''),days=ref(0),more=ref<number>(),compare=ref<number>(),advanced=ref(false)
const active=computed(()=>!!query.value.trim() || !!days.value)
const picked=computed(()=>matching(props.view.records,query.value,days.value))
const shown=computed(()=>{
  const local=props.view.cards
  if(!active.value)return local
  const map=new Map(local.map(c=>[c.slot,c]))
  return picked.value.map(data=>map.get(data.slot)??{
    slot:data.slot,name:data.name,date:new Date(data.date).toLocaleString(),data,
    save:false,load:false,erase:false,remote:true
  })
})
const groups=computed(()=>[
  {title:'自动存档',rows:shown.value.filter(c=>!c.slot)},
  {title:'手动存档',rows:shown.value.filter(c=>c.slot)}
])
const latest=computed(()=>props.view.records[0]?.slot)
function brief(text:string){
  const end=text.search(/[。！？!?]/u)
  if(end>0 && end<64)return text.slice(0,end+1)
  return text.length>60?text.slice(0,59)+'…':text
}
function focus(slot:number,part=''){
  const row=root.value?.querySelector<HTMLElement>('[data-slot="'+slot+'"]')
  const target=part?row?.querySelector<HTMLElement>(part):row
  if(target){
    target.focus({preventScroll:true})
    target.scrollIntoView({behavior:'instant',block:'nearest'})
  }
}
function toggle(slot?:number){
  const last=compare.value
  compare.value=slot
  if(slot!==undefined){
    more.value=undefined
    void nextTick(()=>focus(slot,'.swn-cancel'))
  }else if(last!==undefined)void nextTick(()=>focus(last,'.swn-replace'))
}
function expand(slot:number){
  more.value=more.value===slot?undefined:slot
  compare.value=undefined
}
watch([days,query,()=>props.view.locked],()=>{
  compare.value=more.value=undefined
  advanced.value=false
})
watch(advanced,value=>props.reveal(value))
onMounted(()=>{
  const slot=props.view.focus
  if(slot!==undefined)void nextTick(()=>focus(slot))
})
</script>

<template>
  <div ref="root" class="swn-slot-deck" :aria-busy="view.busy">
    <header>
      <button type="button" class="swn-create" :disabled="!view.allow||view.locked||view.busy" @click="activate('create')">＋ 新建存档</button>
      <button type="button" :aria-pressed="view.locked" :disabled="view.busy" @click="lock">{{ view.locked?'已锁定 · 只读':'只读锁' }}</button>
      <button type="button" @click="original">原始布局</button>
    </header>
    <div v-if="view.locked" class="swn-info">本次会话内锁定卡片写入和删除。自动存档和原始布局仍由游戏控制。</div>
    <div class="swn-slot-filters">
      <input v-model="query" type="search" aria-label="筛选存档" placeholder="地点、摘要或存档名" autocomplete="off" />
      <div class="swn-time-filter">
        <select v-model="days" aria-label="存档时间">
          <option :value="0">全部时间</option><option :value="1">24 小时内</option>
          <option :value="7">7 天内</option><option :value="30">30 天内</option>
        </select>
      </div>
      <button v-if="active" type="button" @click="days=0;query=''">清除</button>
    </div>
    <div role="status" class="swn-info">
      <span v-if="view.notice">{{ view.notice }}</span>
      <span v-else-if="active">全部本地存档中找到 {{ shown.length }} 条</span>
    </div>
    <template v-for="section of groups" :key="section.title">
      <template v-if="section.rows.length">
        <h3>{{ section.title }}<small v-if="!active && section.title==='手动存档'">第 {{ view.page }} 页</small></h3>
        <article v-for="c of section.rows" :key="c.slot" :data-slot="c.slot" tabindex="-1"
          :class="{latest:c.slot===latest,empty:!c.data,expanded:more===c.slot||compare===c.slot}">
          <div class="swn-slot-copy">
            <div class="swn-slot-line"><strong>{{ c.slot?'#'+c.slot:'A' }}</strong>
              <span>{{ c.name || (c.data?'未命名':'空槽') }}</span>
              <b v-if="c.slot===latest">最近保存</b>
            </div>
            <time v-if="c.data">{{ c.date }}</time>
            <div v-if="c.data && compare!==c.slot" class="swn-slot-text">{{ c.data.title }}</div>
          </div>
          <div class="swn-slot-actions">
            <template v-if="'remote' in c">
              <button type="button" :disabled="view.busy || c.slot>view.limit" @click="activate('jump',c.slot)">定位到槽位</button>
              <small v-if="c.slot>view.limit">请调大每页存档个数</small>
            </template>
            <template v-else>
              <button v-if="c.data" type="button" class="swn-read" :disabled="view.busy||!c.load" @click="activate('load',c.slot)">读取</button>
              <button v-if="c.slot && !c.data" type="button" :disabled="view.busy||!view.allow||view.locked||!c.save" @click="activate('save',c.slot)">保存</button>
              <button v-if="c.slot && c.data" type="button" class="swn-replace" :aria-expanded="compare===c.slot"
                :disabled="view.busy||!view.allow||view.locked||!c.save" @click="toggle(compare===c.slot?undefined:c.slot)">对比覆盖</button>
              <button v-if="c.data" type="button" class="swn-slot-more" :aria-expanded="more===c.slot" :disabled="view.busy" @click="expand(c.slot)">更多</button>
            </template>
          </div>
          <div v-if="more===c.slot" class="swn-slot-extra">
            <button type="button" class="swn-destructive" :disabled="view.busy||view.locked||!c.erase" @click="activate('erase',c.slot)">删除此槽</button>
          </div>
          <div v-if="compare===c.slot && c.data" class="swn-slot-diff">
            <div><strong>原槽 #{{c.slot}}</strong> · {{c.name||'未命名'}}<br>{{c.date}}<br>{{brief(c.data.title)}}</div>
            <div><strong>当前进度</strong> · {{view.current.name||'未命名'}}<br>{{view.current.location}}<br>{{brief(view.current.title)}}</div>
            <footer>
              <button type="button" class="swn-cancel" @click="toggle()">取消</button>
              <button type="button" class="swn-destructive" :disabled="view.busy||view.locked" @click="activate('save',c.slot)">覆盖此槽</button>
            </footer>
          </div>
        </article>
      </template>
    </template>
    <button type="button" :disabled="view.locked||view.busy" :aria-expanded="advanced" @click="advanced=!advanced">{{advanced?'收起批量删除':'显示批量删除入口'}}</button>
  </div>
</template>

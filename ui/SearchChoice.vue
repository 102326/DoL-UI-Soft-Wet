<script setup lang="ts">
import {computed,nextTick,ref,watch} from 'vue'

// A choice owned by our form. Never replace a select or a menu in the host page.
const props=defineProps<{
  id:string
  label:string
  panel:HTMLDialogElement
  options:readonly {id:string;label:string}[]
}>()
const selected=defineModel<string>({required:true})
const wrap=ref<HTMLElement>()
const input=ref<HTMLInputElement>()
const list=ref<HTMLElement>()
const expanded=ref(false)
const query=ref('')
const index=ref(0)
const savedLabel=computed(()=>props.options.find(o=>o.id===selected.value)?.label ?? '')
const term=computed(()=>query.value.trim())
const matches=computed(()=>props.options.filter(o=>o.label.includes(term.value)))
const active=computed(()=>matches.value[index.value])
const composing=ref(false)
function reveal(){
  const menu=list.value
  const item=menu?.querySelector<HTMLElement>('[data-active=true]')
  if(!menu || !item)return
  const slot=menu.getBoundingClientRect()
  const row=item.getBoundingClientRect()
  if(row.top<slot.top)menu.scrollTop+=row.top-slot.top-4
  else if(row.bottom>slot.bottom)menu.scrollTop+=row.bottom-slot.bottom+4
}
function dismiss(){
  expanded.value=false
  query.value=''
  composing.value=false
}
function show(){
  if(expanded.value)return
  index.value=Math.max(0,props.options.findIndex(o=>o.id===selected.value))
  expanded.value=true
}
function update(event:Event){
  show()
  query.value=(event.target as HTMLInputElement).value
  index.value=0
  nextTick(position)
}
function choose(id:string,event?:MouseEvent){
  if(!expanded.value || composing.value || (event && !list.value?.contains(event.currentTarget as Node)))return
  if(!matches.value.some(o=>o.id===id))return
  selected.value=id
  dismiss()
  input.value?.focus({preventScroll:true})
}
function key(event:KeyboardEvent){
  if(event.defaultPrevented)return
  if(event.isComposing || composing.value || event.keyCode===229){
    if(event.key==='Escape')event.preventDefault()
    event.stopPropagation()
    return
  }
  if(event.key==='Tab'){dismiss();return}
  if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)return
  if(event.key==='Escape' && expanded.value){
    event.preventDefault()
    if(!event.repeat)dismiss()
  }else if(event.key==='Enter' && expanded.value){
    event.preventDefault()
    if(active.value)choose(active.value.id)
  }else if(event.key==='ArrowDown' || event.key==='ArrowUp'){
    event.preventDefault()
    if(!expanded.value){show();return}
    index.value=Math.max(0,Math.min(matches.value.length-1,index.value+(event.key==='ArrowUp'?-1:1)))
    nextTick(reveal)
  }
}

// Position inside the owning top-layer dialog, outside the form's scroll clip.
// Never scroll the page to follow the active option.
function position(){
  const menu=list.value, field=wrap.value
  if(!menu || !field || !expanded.value)return
  const rect=field.getBoundingClientRect()
  const dialog=props.panel.getBoundingClientRect()
  const vp=window.visualViewport
  const area=field.closest('[data-sw-scroll]')?.getBoundingClientRect() ?? dialog
  const top=Math.max(area.top,vp?.offsetTop??0)+6
  const bottom=Math.min(area.bottom,(vp?.offsetTop??0)+(vp?.height??innerHeight))-6
  const before=rect.top-top-5, after=bottom-rect.bottom-5
  if(rect.top>=bottom || rect.bottom<=top || Math.max(before,after)<48){dismiss();return}
  const up=after<160 && before>after
  const width=Math.min(dialog.width-16,Math.max(rect.width,280))
  menu.style.width=width+'px'
  const budget=Math.min(248,up?before:after)
  // Measure the few visible rows after wrapping. A fixed menu height clips
  // the last line of long names and may cover the action bar on a phone.
  const first=menu.firstElementChild as HTMLElement
  let height=2*(menu.clientTop+first.offsetTop)
  for(const row of menu.children){
    const next=height+row.getBoundingClientRect().height
    if(next>budget){
      if(row===first)height=budget
      break
    }
    height=next
  }
  Object.assign(menu.style,{
    maxHeight:Math.ceil(height)+'px',
    left:Math.max(8,Math.min(rect.left-dialog.left,dialog.width-width-8))+'px',
    top:up?'auto':(rect.bottom-dialog.top+5)+'px',
    bottom:up?(dialog.bottom-rect.top+5)+'px':'auto'
  })
  reveal()
}
watch(expanded,(open,_,cleanup)=>{
  if(!open || !wrap.value)return
  const events=new AbortController()
  const options={signal:events.signal,capture:true}
  const outside=(e:Event)=>{
    const path=e.composedPath()
    if(!path.includes(wrap.value!) && !path.includes(list.value!))dismiss()
  }
  // A second modal can be opened from the keyboard while the list is up.
  // Focus moves to the sibling, so it will never bubble through this panel.
  const root=props.panel.getRootNode()
  root.addEventListener('pointerdown',outside,options)
  root.addEventListener('focusin',outside,options)
  props.panel.addEventListener('scroll',e=>{if(e.target!==list.value)position()},options)
  window.addEventListener('resize',position,options)
  window.visualViewport?.addEventListener('resize',position,options)
  window.visualViewport?.addEventListener('scroll',position,options)
  const observer=new ResizeObserver(position)
  observer.observe(wrap.value)
  observer.observe(props.panel)
  cleanup(()=>{observer.disconnect();events.abort()})
  position()
},{flush:'post'})
</script>

<template>
  <div ref="wrap" class="sw-choice">
    <input ref="input" :id="id" role="combobox" :aria-label="label" aria-autocomplete="list" autocomplete="off"
      :aria-expanded="expanded" :aria-controls="expanded?id+'-list':undefined"
      :aria-activedescendant="expanded && active?id+'-row-'+index:undefined"
      :value="expanded?query:savedLabel" :placeholder="expanded?'输入关键词搜索':label"
      @focus="input?.select()" @click="show" @input="update" @keydown="key"
      @compositionstart="composing=true" @compositionend="composing=false">
    <small v-if="expanded" role="status">{{matches.length}} 项 <span aria-hidden="true">↕</span></small>
    <button type="button" tabindex="-1" :aria-label="(expanded?'收起':'展开')+label" @mousedown.prevent
      @click="input?.focus({preventScroll:true});expanded?dismiss():show()">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>
    </button>
    <Teleport :to="panel">
      <div v-if="expanded" ref="list" :id="id+'-list'" role="listbox" :aria-label="label" class="sw-options" @mousedown.prevent>
        <div v-for="(item,i) in matches" :key="item.id" :id="id+'-row-'+i" role="option"
          :aria-selected="item.id===selected" :data-active="index===i" @click="choose(item.id,$event)">
          <span v-if="term">{{item.label.slice(0,item.label.indexOf(term))}}<mark>{{term}}</mark>{{item.label.slice(item.label.indexOf(term)+term.length)}}</span>
          <span v-else>{{item.label}}</span>
          <span v-if="item.id===selected" aria-hidden="true">✓</span>
        </div>
        <div v-if="!matches.length" role="status">没有匹配的{{label}}</div>
      </div>
    </Teleport>
  </div>
</template>

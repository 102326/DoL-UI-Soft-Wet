<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import {findSettings,sections,type Setting} from './settings-search'
import {watchKeyboard} from './keyboard-band'

const props=defineProps<{index:Setting[]}>()
const emit=defineEmits<{choose:[item:Setting];back:[]}>()
const field=ref<HTMLInputElement>()
const list=ref<HTMLElement>()
const query=ref('')
const results=computed(()=>findSettings(props.index,query.value))
const active=ref(0)
watch(results,()=>{active.value=0;if(list.value)list.value.scrollTop=0})
function keys(e:KeyboardEvent){
  if(e.isComposing || e.keyCode===229 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)return
  const n=results.value.length
  if(!n)return
  if(e.key==='Enter'){
    e.preventDefault()
    if(!e.repeat)emit('choose',results.value[active.value]!)
  }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    active.value=(active.value+(e.key==='ArrowDown'?1:-1)+n)%n
    void nextTick(()=>{
      const container=list.value
      const row=container?.children[active.value]
      if(!row || !container)return
      const box=container.getBoundingClientRect(),item=row.getBoundingClientRect()
      if(item.top<box.top)container.scrollTop+=item.top-box.top
      else if(item.bottom>box.bottom)container.scrollTop+=item.bottom-box.bottom
    })
  }
}
let release:(()=>void)|undefined
onMounted(()=>{
  const input=field.value
  const panel=input?.closest('dialog')
  if(!input || !panel)return
  input.focus({preventScroll:true})
  const stop=watchKeyboard(input,(top,bottom)=>{
    panel.style.setProperty('--find-top',top+'px')
    panel.style.setProperty('--find-height',(bottom-top)+'px')
  })
  release=()=>{
    stop()
    panel.style.removeProperty('--find-top')
    panel.style.removeProperty('--find-height')
  }
})
onBeforeUnmount(()=>release?.())
</script>

<template>
  <div class="settings-find">
    <div class="find-bar">
      <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.5 5.5"/></svg>
      <input ref="field" v-model="query" role="combobox" aria-label="搜索设置" maxlength="56"
        aria-expanded="true" aria-autocomplete="list" aria-controls="setting-hits"
        :aria-activedescendant="results.length?'setting-hit-'+active:undefined" autocomplete="off" spellcheck="false"
        placeholder="搜索设置，如天气" enterkeyhint="go" @keydown="keys">
      <button class="sw-action" type="button" @click="emit('back')">返回</button>
    </div>
    <div ref="list" id="setting-hits" role="listbox" aria-label="匹配的设置">
      <button v-for="(item,i) in results" :id="'setting-hit-'+i" :key="item.selector"
        type="button" role="option" tabindex="-1" :aria-selected="i===active"
        @mousedown.prevent @click="emit('choose',item)">
        <span>{{item.label}}<small v-if="item.reason">{{item.reason}}</small></span>
        <small>{{item.fonts?'字体与列宽':sections[item.section]}}</small>
      </button>
    </div>
    <p v-if="!results.length" class="find-none" role="status">没有匹配的设置，试试「字号」或「商店」。</p>
  </div>
</template>

<script setup lang="ts">
import {computed,nextTick} from 'vue'
import {shortcuts} from './shortcuts'

const order=defineModel<string>({required:true})
const rows=computed(()=>shortcuts(order.value))

function edit(i:number,step:-1|0|1,event:Event){
  const entries=order.value.split(',')
  if(i+step<0 || i+step>=entries.length)return
  const target=event.currentTarget as HTMLButtonElement
  if(step)entries.splice(i+step,0,entries.splice(i,1)[0]!)
  else {
    const row=rows.value[i]!
    if(row.id==='settings')return
    entries[i]=(row.shown?'-':'')+row.id
  }
  order.value=entries.join(',')
  if(step)nextTick(()=>{
    if(event instanceof MouseEvent && !event.detail)target.focus({preventScroll:true})
    target.scrollIntoView({block:'nearest'})
  })
}
</script>
<template>
  <fieldset class="module-options">
    <legend>快捷项与排序</legend>
    <p class="hint">点名称显示或隐藏，用箭头调整顺序。底栏展示当前可用的前三项。衣柜和镜子只在卧室有原生入口时出现。</p>
    <ol class="shortcut-order">
      <li v-for="({id,name,shown},i) in rows" :key="id" :data-key="id">
        <span v-if="id==='settings'">{{name}}<small>常驻</small></span>
        <button v-else class="sw-action inclusion" type="button" :aria-pressed="shown" :aria-label="'显示快捷项'+name" @click="edit(i,0,$event)">
          {{name}}<small>{{shown?'显示':'隐藏'}}</small>
        </button>
        <button v-for="step in ([-1,1] as const)" :key="step" class="sw-action reorder" type="button"
          :aria-disabled="!rows[i+step]" :aria-label="(step===-1?'上移':'下移')+name" @click="edit(i,step,$event)">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path :d="step===-1?'M5 15l7-7 7 7':'M5 9l7 7 7-7'"/></svg>
        </button>
      </li>
    </ol>
  </fieldset>
</template>

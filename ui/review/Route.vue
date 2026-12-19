<script setup lang="ts">
import {onBeforeUnmount,reactive} from 'vue'
import type {PreferenceStore} from '../preferences'
import {material,materialFields} from '../material'
import SearchChoice from '../SearchChoice.vue'
import Segments from '../Segments.vue'
import Switch from '../Switch.vue'

type Plan={point:string; mode:string; returning:boolean}
const props=defineProps<{initial:Plan;panel:HTMLDialogElement;store:PreferenceStore;settings:(from:HTMLElement)=>void}>()
const emit=defineEmits<{close:[]; save:[plan:Plan]}>()
const draft=reactive({...props.initial})
const travel=[['步行','步行'],['骑行','骑行'],['乘船','乘船']] as const
const locations=['白塔岬','旧船坞','观潮长堤','南湾渡口','松林湾','风铃岛','潮汐观测站','落日栈桥']
for(const bay of ['北岸','灯塔','西港','海岬','渡口','盐田','白沙湾','潮间带','新堤','渔村','风帆岛','澄海']){
  for(const stop of ['旧时的港口气象观测站与信号塔','候船厅','观景台','栈道入口','海堤','北门','老街','小码头',
    '石阶','沙洲','海鸟观测点','钟楼','高地','石桥','集市','潮水监测站'])locations.push(bay+' · '+stop)
}
const choices=locations.map((label,i)=>({id:String(i),label}))
const stop=props.store.subscribe(['controls','font',...materialFields],p=>{
  const style=props.panel.style
  for(const [key,value] of Object.entries(material(p)))style.setProperty(key,value)
  style.setProperty('--swn-action-size',15*p.controls/100+'px')
  style.setProperty('--swn-copy-size',16*p.font/100+'px')
})
onBeforeUnmount(stop)
</script>

<template>
  <section class="sw-surface sw-glass">
    <header>
      <h1 id="route-title">路线手记</h1>
      <button class="sw-action" @click="settings($event.currentTarget as HTMLButtonElement)">界面设置</button>
      <button class="sw-action" autofocus aria-label="关闭" @click="emit('close')">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="m6 6 12 12M6 18 18 6" stroke="currentColor" stroke-width="1.65"/></svg>
      </button>
    </header>
    <div class="itinerary" data-sw-scroll>
      <label for="destination">目的地</label>
      <SearchChoice id="destination" label="目的地" :panel="panel" :options="choices" v-model="draft.point"/>
      <span>出行方式</span>
      <Segments name="travel" label="出行方式" :options="travel" v-model="draft.mode"/>
      <Switch v-model="draft.returning">安排返程</Switch>
      <p>旧码头 <span aria-hidden="true">{{draft.returning?'⇄':'→'}}</span> {{locations[Number(draft.point)]}}</p>
    </div>
    <footer>
      <small>仅保留到刷新</small>
      <button class="sw-action" @click="emit('close')">取消</button>
      <button class="sw-action" @click="emit('save',{...draft})">记下路线</button>
    </footer>
  </section>
</template>

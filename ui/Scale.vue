<script setup lang="ts">
import { defaults, limits, type Scale } from './preferences'
const props = defineProps<{field: Scale; label: string; unit: string; disabled?: boolean}>()
const value = defineModel<number>({required:true})
const [min,max,step] = limits[props.field]
const percent=(n:number)=>(n-min)*100/(max-min)+'%'
// No need for 101 marks on the clarity slider. The input retains its 1% step.
const ticks=(max-min)/(props.field==='clarity'?5:step)
</script>

<template>
  <div class="scale" :data-field="field">
    <label :for="'scale-'+field">{{label}}</label>
    <button type="button" class="sw-action step minus" :aria-label="'减小'+label" :disabled="disabled || value<=min" @click="value=Math.max(min,value-step)">
      <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12"/></svg>
    </button>
    <output v-if="field==='column' && value===max" :for="'scale-'+field">铺满</output>
    <output v-else :for="'scale-'+field">{{value}}<small>{{unit}}</small></output>
    <button type="button" class="sw-action step plus" :aria-label="'增大'+label" :disabled="disabled || value>=max" @click="value=Math.min(max,value+step)">
      <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12"/></svg>
    </button>
    <div class="track">
      <span class="indices" aria-hidden="true">
        <i v-for="n in ticks+1" :key="n" :class="{major:(n-1)%5===0 || n===ticks+1}"></i>
        <b :style="{left:percent(defaults[field])}"></b>
      </span>
      <input :id="'scale-'+field" type="range" :aria-label="label" :aria-valuetext="field==='column' && value===max ? '铺满': value + unit" :min="min" :max="max" :step="step"
        :disabled="disabled" v-model.number="value" :style="{'--progress':percent(value)}">
    </div>
  </div>
</template>

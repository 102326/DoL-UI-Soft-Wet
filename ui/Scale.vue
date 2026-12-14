<script setup lang="ts">
import { limits, type Scale } from './preferences'
const props = defineProps<{field: Scale; label: string; unit: string; disabled?: boolean}>()
const value = defineModel<number>({required:true})
const [min,max,step] = limits[props.field]
</script>

<template>
  <label class="scale">
    <span>{{label}}</span>
    <output>{{value}}{{unit}}</output>
    <input type="range" :aria-label="label" :aria-valuetext="value + unit" :min="min" :max="max" :step="step"
      :disabled="disabled" v-model.number="value" :style="{'--progress': (value-min)*100/(max-min)+'%'}">
  </label>
</template>

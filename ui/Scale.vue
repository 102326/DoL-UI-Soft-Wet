<script setup lang="ts">
import { limits, type Scale } from './preferences'
const props = defineProps<{field: Scale; label: string; unit: string; disabled?: boolean; fine?:boolean}>()
const value = defineModel<number>({required:true})
const [min,max,step] = limits[props.field]
</script>

<template>
  <div class="scale">
    <label :for="'scale-'+field">{{label}}</label>
    <output>{{value}}{{unit}}</output>
    <button v-if="fine" class="sw-action step" :aria-label="'减小'+label" :disabled="disabled || value<=min" @click="value-=step">−</button>
    <input :id="'scale-'+field" type="range" :aria-label="label" :aria-valuetext="value + unit" :min="min" :max="max" :step="step"
      :disabled="disabled" v-model.number="value" :style="{'--progress': (value-min)*100/(max-min)+'%'}">
    <button v-if="fine" class="sw-action step" :aria-label="'增大'+label" :disabled="disabled || value>=max" @click="value+=step">+</button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import {vRadioGroup} from './radio'
defineProps<{name:string; label:string; options:ReadonlyArray<readonly [T,string]>; disabled?:boolean}>()
const selected=defineModel<T>({required:true})
</script>

<template>
  <div class="segments" role="radiogroup" :aria-label="label">
    <label v-for="[key,text] of options" :key="key">
      <input v-radio-group v-model="selected" type="radio" :name="name" :value="key" :disabled="disabled">{{text}}
    </label>
  </div>
</template>

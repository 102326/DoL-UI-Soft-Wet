<script setup lang="ts">
defineProps<{disabled?:boolean}>()
const checked=defineModel<boolean>({required:true})
</script>

<template>
  <label class="toggle">
    <slot/>
    <input v-model="checked" type="checkbox" role="switch" :disabled="disabled">
  </label>
</template>

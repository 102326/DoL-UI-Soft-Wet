<script setup lang="ts">
import {nextTick,ref} from 'vue'
import {reportText,type Report} from './feedback'

const props=defineProps<{data:Report}>()
defineEmits<{back:[]}>()
const plain=reportText(props.data)
const manual=ref<HTMLTextAreaElement>()
const result=ref<'ready'|'copying'|'copied'|'manual'>('ready')
async function copy(){
  if(result.value==='copying')return
  result.value='copying'
  try{
    await navigator.clipboard.writeText(plain)
    result.value='copied'
  }catch{
    result.value='manual'
    await nextTick()
    manual.value?.focus({preventScroll:true})
    manual.value?.select()
  }
}
</script>

<template>
  <div class="feedback" role="region" aria-label="版本与兼容">
    <div class="report-head">
      <button type="button" class="sw-action" @click="$emit('back')">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>返回
      </button>
      <h2>版本与兼容</h2>
      <button class="sw-action" type="button" :disabled="result==='copying'" @click="copy">
        {{result==='copied'?'已复制':'复制摘要'}}
      </button>
    </div>
    <div class="report-body">
      <p>只在本机查看。复制内容不含剧情、存档、字体名或文件路径。</p>
      <p v-if="result==='manual'" role="status">系统未允许自动复制。请选中下方文字手动复制。</p>
      <textarea v-if="result==='manual'" ref="manual" aria-label="可手动复制的摘要" :value="plain" readonly spellcheck="false"/>
      <template v-else>
        <dl><div v-for="([key,value]) in data.versions" :key="key"><dt>{{key}}</dt><dd>{{value}}</dd></div></dl>
        <h3>页面布局</h3>
        <p>按已保存的设置和当前页面判断。</p>
        <dl class="layout"><div v-for="([key,value]) in data.layout" :key="key">
          <dt>{{key}}</dt><dd :class="{current:value==='正在使用'}">{{value}}</dd>
        </div></dl>
        <h3>可选适配</h3>
        <p>这里只能确认加载情况，实际效果请到对应界面查看。</p>
        <ul v-if="data.adapters.length"><li v-for="item in data.adapters" :key="item">{{item}}</li></ul>
        <p v-if="data.note" class="report-note">{{data.note}}</p>
      </template>
    </div>
  </div>
</template>

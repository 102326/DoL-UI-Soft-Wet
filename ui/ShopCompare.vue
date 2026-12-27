<script setup lang="ts">
import {computed,nextTick,onMounted,ref} from 'vue'
import type {Offer,Reference} from './shop-comparison'

const props=defineProps<{products:Offer[];selected:number;references:Reference[];section:string;outfit:boolean}>()
defineEmits<{locate:[i:number];close:[]}>()
const strip=ref<HTMLElement>()
const selected=ref(props.selected)
const pinned=ref<number>()
const picked=computed(()=>props.products[selected.value]!)
const base=computed(()=>pinned.value===undefined?undefined:props.products[pinned.value])
const paired=computed(()=>!!base.value && pinned.value!==selected.value)
const details=ref<HTMLElement>()
function reveal(){
  const n=strip.value?.children[selected.value]
  n?.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'})
}
onMounted(()=>{void nextTick(reveal)})
function choose(i:number){
  selected.value=i
  reveal()
  if(details.value)details.value.scrollTop=0
}
function pin(){
  pinned.value=base.value?undefined:selected.value
  if(details.value)details.value.scrollTop=0
}
const labels={warmth:'保暖',reveal:'暴露',integrity:'耐久'} as const
type Key=keyof typeof labels
function difference(key:Key){
  const first=base.value??props.references[0]
  if(!first || selected.value===pinned.value)return ''
  if(!base.value && (props.outfit || props.references[0]?.set || key==='integrity'))return ''
  const a=first[key],b=picked.value[key]
  if(a===undefined || b===undefined || a===b)return ''
  return (b>a?'+':'')+Number((b-a).toFixed(2))
}
</script>

<template>
  <section class="sw-surface sw-glass comparison-sheet">
    <header>
      <h2 id="compare-title">款式对比</h2><span>{{section}} · 本页 {{products.length}} 件</span>
      <button type="button" class="sw-action dismiss" autofocus aria-label="关闭对比" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <div ref="strip" class="choices" role="group" aria-label="本页商品">
      <button v-for="(item,i) of products" :key="i" type="button" class="sw-action choice"
        :aria-pressed="selected===i" @click="choose(i)">
        <span v-if="item.art.length" class="art" aria-hidden="true">
          <img v-for="(layer,j) of item.art" :key="j" :src="layer.url" :style="{filter:layer.filter}" alt="">
        </span>
        <span class="caption">{{item.title}}<small>{{item.price??'—'}} <b v-if="i===pinned">已固定</b></small></span>
      </button>
    </div>
    <div ref="details" class="details" aria-live="polite" aria-atomic="true">
      <template v-if="base">
        <article class="base">
          <div class="product"><span class="tag">已固定</span><strong>{{base.title}}</strong><span>{{base.price??'—'}}</span></div>
          <dl><div v-for="(label,k) of labels" :key="k"><dt>{{label}}{{k==='integrity'?'上限':''}}</dt><dd>{{base[k]??'—'}}</dd></div></dl>
        </article>
      </template>
      <template v-else-if="references.length">
        <article v-for="item of references" :key="item.part" class="base">
          <div class="product"><span class="tag">身上 · {{item.part}}</span><strong>{{item.title}}</strong></div>
          <dl><div v-for="(label,k) of labels" :key="k"><dt>{{k==='integrity'?'剩余':''}}{{label}}</dt><dd>{{item[k]??'—'}}</dd></div></dl>
        </article>
      </template>
      <p v-else class="empty">没有可核实的同部位穿戴，可固定一件商品作参照。</p>
      <article class="current">
        <div class="product">
          <span v-if="picked.art.length" class="art" aria-hidden="true">
            <img v-for="(layer,j) of picked.art" :key="j" :src="layer.url" :style="{filter:layer.filter}" alt="">
          </span>
          <strong>{{picked.title}}</strong><span>{{picked.price??'—'}}</span>
        </div>
        <dl>
          <div v-for="(label,k) of labels" :key="k" :data-metric="k">
            <dt>{{label}}{{k==='integrity'?'上限':''}}</dt>
            <dd>{{picked[k]??'—'}}<small v-if="difference(k)">{{difference(k)}}</small></dd>
          </div>
        </dl>
      </article>
      <p v-if="base && !paired">已固定这件商品。再选一件查看差值。</p>
      <p v-else-if="!base && (outfit || references[0]?.set)">身上衣物按部位列出，套装数值沿用商品标注。</p>
      <p v-else-if="paired || references.length">差值按下方商品减去上方参照计算。缺失项用「—」表示。</p>
    </div>
    <footer>
      <button class="sw-action pin" type="button" :aria-pressed="!!base" @click="pin">{{base?'取消固定':'固定作参照'}}</button>
      <button class="sw-action locate" type="button" @click="$emit('locate',selected)">定位商品</button>
    </footer>
  </section>
</template>

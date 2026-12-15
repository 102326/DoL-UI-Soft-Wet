<script setup lang="ts">
import {computed,useId} from 'vue'
const props=defineProps<{id:number}>()
const tag=useId()
const paints=[
 ['#344461','#bd8b83','#ffd294','#556578','#26384b','#152233','#ffe1a3'],
 ['#20334d','#528791','#bed5bf','#356b75','#204555','#142d40','#f6e9b9'],
 ['#2b3054','#827594','#ecada0','#595978','#373857','#222339','#ffdfb9'],
 ['#4d6975','#b0bbc0','#d4cfb9','#647e87','#3e535c','#242f39','#fff1ce'],
 ['#181d35','#404676','#af8492','#363e69','#262f4a','#11182c','#eef5ff'],
 ['#4c4352','#e98360','#ffd292','#865960','#463648','#242239','#ffe7b0']
] as const
const c=computed(()=>paints[(props.id+(props.id>=6?1:0))%6]??paints[0])
const type=computed(()=>props.id%6)
</script>
<template>
<svg class="scene" viewBox="0 0 520 214" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
 <linearGradient :id="tag+'s'" x2="0" y2="1"><stop :stop-color="c[0]"/><stop offset=".65" :stop-color="c[1]"/><stop offset="1" :stop-color="c[2]"/></linearGradient>
 <linearGradient :id="tag+'w'" x2="0" y2="1"><stop :stop-color="c[3]"/><stop offset="1" :stop-color="c[5]"/></linearGradient>
 <radialGradient :id="tag+'g'"><stop :stop-color="c[6]" stop-opacity=".84"/><stop offset="1" :stop-color="c[6]" stop-opacity="0"/></radialGradient>
 <path :id="tag+'p'" d="M0 0l-5 10 2-1-5 9 2-1-6 13h10v6h4v-6h10l-6-13 2 1-5-9 2 1Z"/>
</defs>
<g :transform="id>=6?'translate(520 0) scale(-1 1)':''">
<path :fill="'url(#'+tag+'s)'" d="M0 0h520v139H0z"/>
<g fill="#ffeedd" opacity=".23"><path d="M0 41l82 8 24 6 41 5-65 1-34-7-48-1zm520-17-117 26-59 6 78 2 98-12zM52 90l84-5 32 1 46 5-100-1zm221-13 54-6 23 4-55 1z"/></g>
<g fill="white"><circle v-for="n in 27" :cx="n*127%518" :cy="n*n*3.35%77" :r=".48+(n%4)*.12" :opacity=".24+(n%3)*.16"/></g>
<g :transform="'translate(211 '+(type===4?56:105)+')'">
<ellipse :fill="'url(#'+tag+'g)'" rx="97" ry="76" opacity=".67"/><circle r="14" :fill="c[6]"/></g>
<path :fill="c[3]" opacity=".52" d="M0 96l79 12 37-11 40 7 27 11 57 10 61-21 19-2 45-24 13 7 28 3 29 26 85-17v50H0Z"/>
<path :fill="c[4]" opacity=".78" d="M0 83l43 13 78 31 53 3 27 8 80-9 22-9 88-12 129-29v65H0Z"/>
<path :fill="'url(#'+tag+'w)'" d="M0 136h520v78H0Z"/>
<g :fill="c[6]">
 <path d="M186 136h45l-9 3 12 2-30 2 14 2-24 2 35 2-8 4-38 1 23-4-9-3 6-6-22-3Z" opacity=".57"/>
 <path v-for="n in 48" :d="'M'+(164+n*61%72)+' '+(137+n*1.5)+'h'+(5+15*Math.sin(n*5))+'l-6 1.1z'" :opacity=".7-n/80"/>
</g>
<path v-for="n in 50" fill="#c9e6e9" :d="'M'+(n*73%541)+' '+(138+n*23%73)+'h'+(9+n%18)+'l-7 1z'" opacity=".24"/>
<g :fill="c[5]">
 <path d="M0 120l52 12 34 20 48 9 16 7-62 13 55 8 41 25H0zm520 4-39 7-56 25-50 13-18 8 42 8-45 12-19 17h185Z"/>
 <path d="M116 62q6-3 12 2 3-5 11-6-9 4-10 9ZM133 55q4-3 8 0 3-4 8-3l-8 6Zm23 14q6-4 10 0 3-4 7-4l-7 7Z"/>
</g>
<g v-if="type===0">
 <path :fill="c[4]" d="m284 154 29-10 14-13 26-9 32 5 39-9 19 9 77-12v50Z"/>
 <path fill="#f9d5a1" d="M336 124l7-64h13l6 64Z"/>
 <path :fill="c[4]" d="M347 65h9l6 59h-14zM337 55l12-10 13 10Zm1 8h23v4h-23ZM339 78h19l1 7h-21zm-3 24h24v6h-24Z"/>
 <path fill="#ffedb5" d="M342 55h15v8h-15Z"/><path fill="#fff1d5" opacity=".23" d="M350 58 74 28v43Z"/>
 <circle cx="349" cy="59" r="24" :fill="'url(#'+tag+'g)'"/>
 <path :fill="c[5]" d="M301 143l24-18 23-3 20-8 35 10 10-6 24 1 11 15 72 2v23l-145-20zM361 125v-11l10-8 13 8v11Z"/>
 <path fill="#ffcb79" d="M368 114h5v5h-5zM324 131h4v3h-4zM303 145h3v2h-3Z"/>
</g>
<g v-if="type===1||type===5" :fill="c[5]">
 <path d="m257 155 78-2-16 12h-49zm37 5V65h2v95Z"/>
 <path fill="#f3ddbc" d="m290 78-34 69h34z"/><path fill="#d59365" d="m300 95 4 54 28-2Z"/>
 <path d="M0 160h170v7H0zm147-8h5v35h-5zm-50 0h5v42h-5z"/>
 <path v-if="type===5" d="M406 146h7v-38h-7zm-11-38h30l-15-17Z"/>
</g>
<g v-if="type===2||type===4" :fill="c[5]">
 <path d="M285 170l50-32 35-2 66-27 84 4v53Z"/>
 <use v-for="n in 18" :href="'#'+tag+'p'" :transform="'translate('+(327+n*12)+' '+(122-n*2-n%4*9)+')scale('+(1+n%3*.23)+')'"/>
 <path d="M309 148v-21l21-17 21 17v21Z"/><path fill="#fdc491" d="M316 128h6v8h-6zm13 0h6v8h-6Z"/>
</g>
<g v-if="type===3" :fill="c[5]"><path fill-rule="evenodd" d="M227 181q40-88 107-105l108 14 78 72v23l-175-17zm65-18 80-5q-51-91-80 5Z"/><path d="M0 159l93 8 72 47H0Z"/></g>
</g></svg>
</template>

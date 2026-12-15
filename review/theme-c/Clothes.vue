<script setup lang="ts">
import {computed} from 'vue'
const props=defineProps<{outfit?:number[],slot?:number,item?:number,colors:string[]}>()
const full=computed(()=>props.slot===undefined)
const id=(s:number)=>(full.value?props.outfit?.[s]:props.item)??-1
const visible=(s:number)=>(full.value||props.slot===s)&&id(s)>=0
const tint=(s:number)=>props.colors[id(s)]
const bounds=['16 64 168 144','28 60 144 130','25 148 150 145','29 231 142 117','39 58 122 105','35 65 130 120','0 36 200 156','64 27 72 55','13 100 174 158','102 126 78 82','45 0 65 65','99 90 55 55']
</script>
<template>
<svg :class="full?'figure':'piece'" :viewBox="full?'0 0 200 324':bounds[slot??0]" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
 <g stroke="#15202c" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
 <g v-if="full">
  <ellipse cx="100" cy="312" rx="91" ry="8" fill="#0f1a27" stroke="none" opacity=".6"/>
  <path d="M49 103l15 6-19 74q3 17-11 15-8-1-4-20zM151 103l-15 6 19 74q-3 17 11 15 8-1 4-20z" fill="#f2bf98"/>
  <path d="M90 63h21l2 18 10 3-23 23-22-22 10-4z" fill="#cd8a67"/>
 </g>
 <g v-if="visible(2)" :fill="tint(2)" data-layer="2">
  <use href="#trousers"/><use href="#trousers" fill="url(#lit)" stroke="none"/>
  <path d="m58 205 11-24 1 44 13-6-10 9 10 56H64zm43-6 8-28 5 24-4 23 15 5-11 7 9 53h-14z" fill="#102031" stroke="none" opacity=".36"/>
  <path d="M64 169h72m-69 0-5 92m70-92 4 91m-71 2h26m18 0h26" fill="none" stroke="#e9dab4" opacity=".66" stroke-width="1.2"/>
  <path v-if="id(2)%2" d="M60 193h16v25H60zm64 0h16v25h-16zM60 199h16m48 0h16"/>
 </g>
 <g v-if="visible(3)" :fill="tint(3)" data-layer="3">
  <use href="#shoe"/><use href="#shoe" fill="url(#lit)" stroke="none"/>
  <path d="M37 305h56v8H37zm70 0h56v8h-56z" fill="#202938"/>
  <path d="m60 277 14 3m-15 3 14 4m-17 2 13 4m71-16-14 3m15 3-14 4m17 2-13 4" stroke="#e4dbbf"/>
  <path v-if="id(3)%2===0" d="M61 264h33v10H61zm45 0h33v10h-33z" fill="#dfc69b"/>
 </g>
 <g v-if="visible(1)" :fill="tint(1)" data-layer="1">
  <use href="#shirt"/><use href="#shirt" fill="url(#lit)" stroke="none"/>
  <path d="M82 79q18 30 36 0m-54 80h72M46 114l14 5m80 0 14-5" fill="none" opacity=".58"/>
  <path v-if="id(1)%2===0" d="M65 117h70m-70 10h70m-70 10h70" stroke="#f6ead4" stroke-width="4" opacity=".86"/>
  <path v-else d="M109 111h17v13l-8 3-9-3z" fill="none"/>
  <path d="M66 124l11 19 33 4-26 4 34 5-55 1z" stroke="none" fill="#11263a" opacity=".22"/>
 </g>
 <g v-if="visible(5)" :fill="tint(5)" data-layer="5">
  <path d="M77 81 58 91l9 35-3 44 29 3 7-9 8 9 28-3-4-44 10-35-19-10-23 39z"/>
  <path d="m80 90 20 36 21-36m-21 36v37" fill="none" stroke="#f8dcac"/>
  <path d="M70 145h17v11H70zm43 0h17v11h-17z"/><circle cx="96" cy="137" r="2" fill="#fed38a"/><circle cx="96" cy="151" r="2" fill="#fed38a"/>
 </g>
 <g v-if="visible(0)" :fill="tint(0)" data-layer="0">
  <use href="#jacket"/><use href="#jacket" fill="url(#lit)" stroke="none"/>
  <path d="M57 100l-9 73 12-47 5 11-10 48 15 3 3-62zm87 0 9 73-13-47-5 11 10 48-15 3-3-62z" fill="#102132" stroke="none" opacity=".32"/>
  <path d="M73 73 53 82l11 17-5 5 30 29 2-16zM127 73l20 9-11 17 5 5-30 29-2-16Z"/>
  <path d="M48 96l-11 50m113-50 9 50M65 83l21 35-3 68m52-103-21 35 3 68" stroke="#fff0cc" opacity=".8" stroke-width="1.4" fill="none"/>
  <path d="m28 165 21 5m102 0 21-5M56 181l31 3m26 0 31-3" fill="none"/>
  <path v-if="id(0)%2===0" d="M61 139h19v30H61zm59 0h19v30h-19zM61 146l9 4 10-4m40 0 9 4 10-4"/>
  <path v-else d="m74 136-13 22 5 3 13-22zm52 0 13 22-5 3-13-22Z" fill="#283343"/>
  <path d="m121 120 5-6 5 6-5 6Z" fill="#f9dc91"/>
 </g>
 <g v-if="visible(6)" :fill="tint(6)" data-layer="6">
  <path d="M73 75 36 91 7 154 55 139 96 95 103 95 146 139 193 154 164 91 127 75 100 90Z"/>
  <path d="M73 75 36 91 7 154 55 139 96 95 103 95 146 139 193 154 164 91 127 75 100 90Z" fill="url(#lit)"/>
  <path d="M17 143 52 131 84 97M183 143 148 131 116 97" stroke="#f6d59d" fill="none"/>
 </g>
 <use v-if="full" href="#head" transform="translate(34 0) scale(.66)"/>
 <g v-if="visible(4)" :fill="tint(4)" data-layer="4">
  <use href="#scarfwrap"/><use href="#scarfwrap" fill="url(#lit)" stroke="none"/>
  <path d="M72 81q22 19 55 0m-30 23 21-7m-24 37 17 5m-17-11 18 5" fill="none" stroke="#132236" opacity=".5"/>
  <path d="m93 140-2 6m8-4-1 6m7-4-1 6m7-4-1 5" stroke="currentColor" :style="{color:tint(4)}" stroke-width="3"/>
  <path v-if="id(4)%2===0" d="m98 110 16 5m-17 1 16 5" stroke="#fff0cb" stroke-width="3"/>
 </g>
 <g v-if="visible(7)" data-layer="7" :stroke="tint(7)" stroke-width="2.5" fill="#324559" fill-opacity=".22">
  <circle cx="93" cy="56" r="8"/><circle cx="114" cy="56" r="8"/><path d="M101 54h5M84 55l-6-3m45 3 4-2"/>
 </g>
 <g v-if="visible(8)" data-layer="8" :fill="tint(8)">
  <path d="M28 170l21 4-4 10q1 17-10 16-14 0-7-30zm144 0-21 4 4 10q-1 17 10 16 14 0 7-30z"/>
  <path d="M29 178l15 3m112 0 15-3" stroke="#fde4ab"/>
 </g>
 <g v-if="visible(9)" data-layer="9" :fill="tint(9)">
  <path v-if="full" d="M59 93l75 66" stroke="#493731" stroke-width="7"/>
  <rect x="114" y="148" width="53" height="41" rx="6"/><path d="M115 160l26 9 25-9" fill="none"/><rect x="137" y="163" width="8" height="10" fill="#ffda8a"/>
 </g>
 <g v-if="visible(10)" data-layer="10" :fill="tint(10)"><path d="m74 21 4 9 10 3-10 3-4 10-4-10-10-3 10-3z" stroke="#fbe0a8"/></g>
 <g v-if="visible(11)" data-layer="11" :fill="tint(11)"><path d="m119 114 12 1 3 16-8-4-6 5z"/><circle cx="125" cy="114" r="8" stroke="#fbe0a8"/><circle cx="125" cy="114" r="3" fill="#fbe0a8"/></g>
 </g>
</svg>
</template>

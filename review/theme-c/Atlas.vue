<script setup lang="ts">
import {computed,ref,nextTick} from 'vue'
import Scene from './Scene.vue'
import Clothes from './Clothes.vue'
import {names,fields,presets,parent,isAction,load,initial,swatches,surface,action,key,type Area,type Draft,type Field,type Palette} from './paint.ts'
const saved=ref(load()),draft=ref(saved.value)
const before=ref<Draft[]>([]),after=ref<Draft[]>([])
const area=ref<Area>('global'),field=ref<Field>('accent'),compare=ref(false),notice=ref('')
const visible=computed(()=>compare.value?saved.value:draft.value)
const dirty=computed(()=>JSON.stringify(saved.value)!==JSON.stringify(draft.value))
const zones=computed(()=>Object.keys(draft.value.local) as Area[])
const color=computed(()=>isAction(area.value)?action(draft.value,area.value):surface(draft.value,area.value))
const values=computed(()=>color.value.raw as Palette)
const actual=computed(()=>color.value.actual as Palette)
const explicit=computed(()=>draft.value.local[area.value]??{})
const origin=computed(()=>area.value==='global'?(presets[draft.value.preset]??presets[0])[0]:names[parent(area.value)])
const scene=ref('read')
const baseStyle=(id:Area)=>surface(visible.value,id).style
const buttonStyle=(id:Area)=>action(visible.value,id).style
const cards=[{area:'closet',button:'wear',label:'穿上',name:'赤陶短风衣',slot:0,item:0,info:'外套 · 已收纳'},{area:'shop',button:'buy',label:'购买',name:'琥珀色围巾',slot:4,item:4,info:'配饰 · 80 枚'}] as const
const dyes=['#bf684e','#eee1bf','#445d74','#89533b','#edb054','#749878']
const editor=ref<HTMLElement>(),controls=ref<HTMLElement>()
function inspect(id:Area){
 select(id)
 nextTick(()=>{
  if(!editor.value||!controls.value||!matchMedia('(max-width:820px)').matches)return
  editor.value.scrollTop+=controls.value.getBoundingClientRect().top-editor.value.getBoundingClientRect().top-2
 })
}
function select(id:Area,f?:Field){
 if(id!=='global')scene.value=['closet','shop','wear','buy'].includes(id)?'windows':'read'
 area.value=id;field.value=f??(isAction(id)?'normal':'accent')
 notice.value=''
}
function change(next:Draft){
 compare.value=false;notice.value=''
 if(JSON.stringify(next)===JSON.stringify(draft.value))return
 before.value=[...before.value.slice(-59),draft.value]
 draft.value=next;after.value=[]
}
function travel(redo=false){
 const [from,to]=redo?[after,before]:[before,after]
 if(!from.value.length)return
 to.value.push(draft.value)
 draft.value=from.value.pop()!
 compare.value=false;notice.value=''
}
function apply(value?:string,all=false){
 const local={...draft.value.local},id=area.value,f=field.value
 const target:Palette={...local[id]}
 if(value)target[f]=value.toLowerCase()
 else delete target[f]
 if(!all&&Object.keys(target).length)local[id]=target
 else delete local[id]
 change({...draft.value,local})
}
function preset(i:number){
 const local={...draft.value.local};delete local.global
 change({preset:i,local});select('global')
}
function hex(e:Event){
 const el=e.target as HTMLInputElement
 const c=el.value.trim().replace(/^#/,'')
 if(/^[a-f0-9]{6}$/i.test(c))apply('#'+c)
 else {el.value=values.value[field.value]!;notice.value='请输入六位十六进制色值'}
}
function save(){
 try{
  localStorage.setItem(key,JSON.stringify(draft.value))
  saved.value=draft.value;compare.value=false;notice.value='已保存到本机预览'
 }catch{notice.value='未能保存，草稿仍在'}
}
function cancel(){change(saved.value);compare.value=false;notice.value='已回到保存时的配色'}
function reset(){scene.value='read';change(initial());select('global');if(editor.value)editor.value.scrollTop=0}
</script>
<template>
<header class="mast">
 <div class="brand">
 <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M2 20Q12 7 21 16T34 15Q25 28 16 20T2 20ZM4 25Q15 23 19 27T32 25"/><path fill="currentColor" stroke="none" d="M22 1Q23 8 30 9 23 10 22 17 21 10 14 9 21 8 22 1Z"/></svg>
 <b>墨线</b><span>主题工坊</span></div>
 <div class="actions">
 <button class="icon" title="撤销" aria-label="撤销" :disabled="!before.length" @click="travel()"><svg viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M3 11h11q7 0 7 8"/></svg></button>
 <button class="icon" title="重做" aria-label="重做" :disabled="!after.length" @click="travel(true)"><svg viewBox="0 0 24 24"><path d="m15 5 6 6-6 6m6-6H10q-7 0-7 8"/></svg></button>
 <button id="cancel" :disabled="!dirty&&!compare" @click="cancel">放弃</button>
 <button id="save" :disabled="!dirty" @click="save">保存</button>
 </div>
</header>
<main>
 <section class="preview">
  <div class="legend"><span class="desktop">点选预览中的区域或按钮来调色</span>
   <div class="mobile"><button :aria-pressed="scene==='read'" @click="inspect('reading')">主界面</button><button :aria-pressed="scene==='windows'" @click="area==='global'?scene='windows':select('closet')">窗口</button></div>
   <button id="compare" :aria-pressed="compare" @click="compare=!compare">{{compare?'返回草稿':'对照已保存'}}</button>
  </div>
  <div class="stage" :data-scene="scene" :data-active="compare?'':area" :class="{comparing:compare}">
   <section class="book">
    <button class="pane rail" data-area="rail" :style="baseStyle('rail')" @click="inspect('rail')">
     <span class="smallcaps">西 岸</span>
     <Clothes :colors="dyes" :outfit="[0,1,2,3,4]"/>
     <strong>守塔人</strong>
     <span class="meter"><i/></span><small>体力　76 / 100</small>
    </button>
    <button class="pane reading" data-area="reading" :style="baseStyle('reading')" @click="inspect('reading')">
     <Scene :id="0"/>
     <span class="prose">
      <small><span class="trim">◆</span>　白塔岬　 /　 17:40</small>
      <strong>灯火初上</strong>
      <span>海风穿过松林，最后一班渡船正缓缓靠岸。<span class="more">灯塔上的铜铃响了两声。</span></span>
      <span class="links">沿着石阶去灯塔　→</span>
      <span class="links">返回小镇　→</span>
     </span>
    </button>
   </section>
   <section class="windows">
    <div v-for="card in cards" :key="card.area" class="pane product" :data-area="card.area" :style="baseStyle(card.area)">
     <button class="pick" @click="inspect(card.area)">
      <span class="caption">{{names[card.area]}}<i class="trim">◆</i></span>
      <span class="item"><Clothes :colors="dyes" :slot="card.slot" :item="card.item"/><span><strong>{{card.name}}</strong><small>{{card.info}}</small></span></span>
     </button>
     <button class="primary" :class="area===card.button&&!compare?field:''" :data-area="card.button" :style="buttonStyle(card.button)" @click="inspect(card.button)">{{card.label}}</button>
    </div>
   </section>
  </div>
 </section>
 <aside>
  <div class="inside" ref="editor">
   <div class="heading"><h2>主题预设</h2><button id="reset" @click="reset">恢复默认</button></div>
   <div class="presets">
    <button v-for="(p,i) in presets" :key="i" :aria-pressed="draft.preset===i" @click="preset(i)" :title="p[0]">
     <i :style="{background:'linear-gradient(135deg,'+p[1]+' 48%,'+p[3]+' 49% 76%,'+p[4]+' 77%)'}"/>{{p[0]}}
    </button>
   </div>
   <div class="info">切换预设会重置全局颜色，保留局部修改。</div>
   <div class="line"></div>
   <div class="heading" ref="controls"><h2>调整范围</h2><button id="inherit" :disabled="!draft.local[area]" @click="apply(undefined,true)">{{area==='global'?'恢复预设':'恢复继承'}}</button></div>
   <select aria-label="调整范围" :value="area" @change="select(($event.target as HTMLSelectElement).value as Area)">
    <option v-for="(name,id) in names" :key="id" :value="id">{{name}}{{draft.local[id]?'　· 已修改':''}}</option>
   </select>
   <div class="fields">
    <button v-for="(value,id) in values" :key="id" :data-key="id" :aria-pressed="field===id" @click="field=id as Field;notice=''">
     <i :style="{background:value}"/>{{fields[id]}}<b v-if="explicit[id]">•</b>
    </button>
   </div>
   <div class="pickers">
    <label :style="{background:values[field]}" title="打开取色器"><input type="color" aria-label="打开取色器" :value="values[field]" @change="apply(($event.target as HTMLInputElement).value)"></label>
    <input class="hex" aria-label="十六进制颜色" :key="area+field+values[field]" :value="values[field]" @change="hex" @keydown.enter="($event.target as HTMLInputElement).blur()" spellcheck="false"/>
    <button class="single" :disabled="!explicit[field]" @click="apply()">还原此色</button>
   </div>
   <div class="swatches">
    <button v-for="c in swatches" :key="c" :aria-label="c" :aria-pressed="values[field]===c" @click="apply(c)"><i :style="{background:c}"/></button>
   </div>
   <p class="source">{{explicit[field]?'已单独指定':isAction(area)&&field!=='normal'?'由常态派生':'跟随'+origin}}<span v-if="actual[field]!==values[field]"> · 为可读性调整为 {{actual[field]}}</span></p>
   <div v-if="zones.length" class="overrides">
    <button v-for="id in zones" :key="id" @click="select(id)">{{names[id]}} · {{Object.keys(draft.local[id]!).length}}</button>
   </div>
  </div>
  <footer role="status"><i :class="{dirty}"/>{{notice||(compare?'正在查看已保存的配色':dirty?'正在试色，尚未保存':'仅保存在本机预览中')}}</footer>
 </aside>
</main>
</template>

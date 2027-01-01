import assert from 'node:assert/strict'
import {ownedSummary} from './ui/shop-owned.ts'

const pin={name:'pin',cn_name_cap:'发卡',index:1,variable:'pin',slot:'head',one_piece:0,
  colour_options:['blue','white','custom'],accessory_colour_options:['red','green'],pattern_options:['plain','dot']}
const blue={...pin,colour:'blue',accessory_colour:'red',pattern:'plain'}
const vars={clothingShopSlot:'head',clothes_choice:1,colouraction:'blue',accessorycolouraction:'red',
  patternaction:'plain',wardrobes:{shopReturn:'wardrobe'},tryOn:{tryingOn:{head:null}}}
function read(rows:unknown[],more={},item=pin){
  return ownedSummary({...vars,wardrobe:{head:rows},...more},{head:[{},item]})
}
assert.equal(read([null,{},...['slot','name','variable','index','one_piece'].map(field=>({...blue,[field]:'foreign'}))]),undefined)
assert.deepEqual(read([blue,blue,{...blue,colour:'white'}],{worn:{head:blue}}),
  {text:'身上 · 蓝色　衣柜 · 蓝色、白色',exact:true})
for(const patch of [{colour:'white'},{pattern:'dot'},{accessory_colour:'green'},{pattern:undefined}]){
  assert.equal(read([{...blue,...patch}])?.exact,false)
}
assert.deepEqual(read([{...blue,colour:'custom'}],{colouraction:'custom'}),{text:'衣柜 · 已有同款',exact:false})
assert.equal(read([],{worn:{head:blue},tryOn:{tryingOn:{head:blue}}}),undefined)
assert.equal(read([blue],{wardrobes:{shopReturn:'missing'}}),undefined)
assert.equal(read([],{wardrobes:{shopReturn:'flat',flat:{head:[blue]}}})?.text,'目标衣柜 · 蓝色')
const set={...pin,one_piece:1,outfitPrimary:{lower:'skirt'}}
assert.equal(read([{...blue,...set,one_piece:'split'}],{},set),undefined)
assert.equal(read([{...blue,...set,outfitPrimary:{lower:'broken'}}],{},set),undefined)
assert.equal(read([{...blue,outfitSecondary:['upper','coat']}]),undefined)
assert.equal(read([blue],{clothes_choice:NaN}),undefined)
assert.equal(read([blue],{clothingShopSlot:'all'}),undefined)
const all={...vars,clothingShopSlot:'all',clothes_choice:2,wardrobe:{head:[blue]}}
assert.equal(ownedSummary(all,{all:[{},null,pin],head:[{},pin]})?.exact,true)
assert.equal(ownedSummary(all,{all:[{},null,pin],head:[{},{...pin,name:'foreign'}]}),undefined)
assert.deepEqual(read([{...blue,colour:undefined}]),{text:'衣柜 · 已有同款',exact:false})
assert.equal(read([blue],{colouraction:'random'})?.exact,false)
assert.equal(read([blue],{worn:{head:blue},tryOn:undefined})?.text,'衣柜 · 蓝色')
console.log('PASS shop ownership: source, identity, split, colours, trim, pattern, custom, trial and unknown')

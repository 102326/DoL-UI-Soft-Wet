import assert from 'node:assert/strict'
import {wardrobeIndex,choosePieces,removedPiece,type Filter} from './ui/wardrobe-index.ts'

const index=wardrobeIndex()
const shirt={name:'shirt',cn_name_cap:'衬衫',colour:'blue',warmth:2,type:['school'],integrity:8,reveal:20,one_piece:0}
const dress={name:'dress',cn_name_cap:'连衣裙',colour:'white',warmth:6,type:['formal'],integrity:4,reveal:50,one_piece:1}
const unlisted={name:'other',cn_name_cap:'贴花',type:[]}
const tie={name:'tie',cn_name_cap:'领带',colour:'white',type:['school']}
const data={wardrobeOption:'wear',lastWardrobeSlot:'upper',worn:{upper:dress},wardrobe:{space:20,upper:[shirt,unlisted],neck:[tie]}}
const before=JSON.stringify(data)
const a=index(data)!
const b=index({...data,worn:{upper:shirt},wardrobe:{space:20,upper:[unlisted,{...dress}],neck:[tie]}})!
const fresh=removedPiece(a,b)!
assert.equal(fresh,b.items[1]!.id)
const duplicate={...data,wardrobe:{upper:[shirt,{...shirt}],neck:[tie]}}
assert.equal(removedPiece(b,index(duplicate)!),undefined)
const filter:Filter={order:'recent',all:false,color:'',category:'',search:'',reverse:false}
assert.deepEqual(choosePieces(b,filter,new Set([fresh])).map(i=>i.title),['连衣裙','贴花'])
filter.all=true
filter.search='领带 白色'
assert.deepEqual(choosePieces(a,filter,new Set()).map(i=>i.title),['领带'])
filter.search=''
filter.category='school'
filter.color='blue'
assert.deepEqual(choosePieces(a,filter,new Set()).map(i=>i.title),['衬衫'])
const sample=index({...data,wardrobe:{upper:[shirt,unlisted,dress]}})!
for(const key of ['warmth','integrity','reveal','color','set'] as const){
  const sort={...filter,category:'',color:'',order:key}
  const forward=choosePieces(sample,sort,new Set())
  const reversed=choosePieces(sample,{...sort,reverse:true},new Set())
  assert.equal(forward[2]?.title,'贴花')
  assert.equal(reversed[2]?.title,'贴花')
  assert.deepEqual(forward.slice(0,2),reversed.slice(0,2).reverse())
}
assert.equal(index(undefined),undefined)
assert.equal(index({...data,wardrobe:{upper:[shirt,shirt]}}),undefined)
assert.equal(index({...data,wardrobe:{upper:[{}]}}),undefined)
assert.equal(JSON.stringify(data),before)
assert.equal(a.items[0]!.id,index(data)!.items[0]!.id)
const main={name:'suit',colour:'blue',outfitPrimary:{under_lower:'bottom'},one_piece:1}
const part={name:'bottom',colour:'blue',outfitSecondary:['under_upper','suit'],one_piece:1}
const pair=(tops:unknown[],bottoms:unknown[])=>index({...data,lastWardrobeSlot:'under_lower',
  wardrobe:{under_lower:bottoms,under_upper:tops}})!.items
const linked=pair([main],[part])
assert.equal(linked[0]!.primaryId,linked[1]!.id)
for(const tops of [[],[main,{...main}],[{...main,colour:'red'}],[{...main,outfitPrimary:{under_lower:'other'}}]]){
  assert.equal(pair(tops,[part])[0]!.primaryId,undefined)
}
assert.ok(pair([main],[part,{...part}]).every(i=>i.primaryId===undefined))
for(const status of ['split','broken']){
  const separate=pair([{...main,one_piece:status,outfitPrimary:{under_lower:status}}],
    [{...part,one_piece:status,outfitSecondary:['under_upper',status]}])
  assert.ok(separate.every(i=>i.primaryId===undefined && i.set===false))
}
assert.equal(pair([main],[part])[0]!.primaryId,linked[1]!.id)
console.log('PASS wardrobe snapshots, stable IDs, same name, all-slot search, missing fields and sorted read-only projections')

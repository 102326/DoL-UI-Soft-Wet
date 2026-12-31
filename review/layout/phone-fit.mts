import assert from 'node:assert/strict'
import type {Locator} from 'playwright'

// A centre hit alone can pass while the end of a tab is under its
// neighbour. Off-screen tabs are fine. A resting edge must be in a gap.
export async function wholeTabs(strip:Locator,selector:string){
  const result=await strip.evaluate((row,selector)=>{
    const box=row.getBoundingClientRect()
    const left=box.left+row.clientLeft,right=left+row.clientWidth
    let seen=0
    const clipped:number[]=[]
    for(const [i,tab] of [...row.querySelectorAll(selector)].entries()){
      const r=tab.getBoundingClientRect()
      if(Math.min(right,r.right)-Math.max(left,r.left)<=1)continue
      if(r.width<44 || r.height<44 || r.left<left-1 || r.right>right+1)clipped.push(i)
      seen++
    }
    return {seen,clipped}
  },selector)
  assert.ok(result.seen>=2 && !result.clipped.length,'Partial phone strip '+strip+' '+JSON.stringify(result))
}

// Count the actual baselines, even when the control grows vertically
// enough to hide a bad one-character-per-line wrap from scrollHeight.
export async function fitText(items:Locator,maxLines:number){
  const counts=await items.evaluateAll(nodes=>nodes.map(node=>{
    const range=document.createRange()
    // Walk text only. A radio, an icon and the wrapper of a translated
    // name all have separate boxes even on the very same line.
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
    const lines=new Set<number>()
    for(let text=walker.nextNode();text;text=walker.nextNode()){
      if(!text.textContent?.trim())continue
      range.selectNodeContents(text)
      for(const r of range.getClientRects()){
        if(r.width>1 && r.height>1)lines.add(Math.round(r.top))
      }
    }
    return lines.size
  }))
  assert.ok(counts.length && counts.every(n=>n>0 && n<=maxLines),'Text lines '+items+' '+counts.join(','))
}

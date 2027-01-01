import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import type {Browser} from 'playwright'
import {build} from 'vite'
import {ownedElement} from './ui/owned-element.ts'

export async function checkOwnership(browser:Browser){
  // Exercise a real Lit view in the existing isolated registration cases.
  const bundle=await build({configFile:false,envDir:false,logLevel:'error',
    define:{'process.env.NODE_ENV':'"production"'},
    build:{write:false,lib:{entry:fileURLToPath(import.meta.resolve('lit')),name:'TestLit',formats:['iife']}}})
  if(!Array.isArray(bundle))throw Error('Missing Lit test bundle')
  const lit=bundle[0]!.output[0].code
  for(const mode of ['fresh','same','foreign','old','throws','mismatch','late'] as const){
    const page=await browser.newPage({offline:true})
    try{
      const warnings:string[]=[],errors:string[]=[]
      page.on('console',m=>{if(m.type()==='warning')warnings.push(m.text())})
      page.on('pageerror',e=>errors.push(e.message))
      await page.addScriptTag({content:lit+'\n'+ownedElement.toString()})
      const result=await page.evaluate(async mode=>{
        const {LitElement,html}=(window as typeof window & {TestLit:typeof import('lit')}).TestLit
        const tag='swn-test-choice',registry=customElements
        let created=0,writes=0,foreignHits=0,hits=0,nativeHits=0
        let updates=0
        class Choice extends LitElement{
          static properties={state:{type:Number}}
          declare state:number
          constructor(){
            super()
            const update=()=>{updates++;this.state++}
            const hit=()=>{hits++}
            this.addController({
              hostConnected:()=>{
                this.addEventListener('click',hit)
                window.addEventListener('swn-test-change',update)
              },
              hostDisconnected:()=>{
                this.removeEventListener('click',hit)
                window.removeEventListener('swn-test-change',update)
              }
            })
          }
          render(){return html`<button>${this.state}</button>`}
        }
        class Other extends HTMLElement{
          constructor(){super();created++;this.onclick=()=>foreignHits++}
          set state(_value:number){writes++}
        }
        const define=registry.define.bind(registry)
        if(mode==='same')define(tag,Choice)
        if(mode==='foreign'||mode==='old'){
          if(mode==='old')Object.defineProperty(Other,'name',{value:Choice.name})
          define(tag,Other)
        }
        if(mode==='throws'||mode==='mismatch'||mode==='late')registry.define=()=>{
          if(mode==='mismatch')define(tag,Other)
          if(mode==='late')define(tag,Choice)
          throw Error('registration interrupted')
        }
        const make=ownedElement(tag,Choice,'查找')
        const button=document.createElement('button')
        document.body.append(button)
        button.onclick=()=>nativeHits++
        let mounts=0
        for(let i=0;i<3;i++){
          const node=make()
          if(!node){button.click();continue}
          mounts++
          node.state=i
          button.hidden=true
          document.body.append(node)
          await node.updateComplete
          const action=node.shadowRoot!.querySelector('button')!
          action.focus()
          window.dispatchEvent(new Event('swn-test-change'))
          await node.updateComplete
          if(node.shadowRoot!.activeElement!==action||action.textContent!==String(i+1))throw Error('Lost focus or stale count')
          action.click()
          node.remove()
          window.dispatchEvent(new Event('swn-test-change'))
          action.click()
          button.hidden=false
          button.focus()
          if(document.activeElement!==button)throw Error('Native focus did not return')
        }
        button.click()
        const before=[created,writes,foreignHits]
        if(registry.get(tag)===Other){
          const external=document.createElement(tag)
          document.body.append(external)
          external.click()
          external.remove()
        }
        return {before,mounts,hits,updates,nativeHits,foreignHits,clean:!button.hidden&&
          button.isConnected&&!document.querySelector(tag)}
      },mode)
      const ok=['fresh','same','late'].includes(mode)
      assert.deepEqual(result,{before:[0,0,0],mounts:ok?3:0,hits:ok?3:0,updates:ok?3:0,nativeHits:ok?1:4,
        foreignHits:['foreign','old','mismatch'].includes(mode)?1:0,clean:true},mode)
      assert.deepEqual(errors,[])
      assert.equal(warnings.length,ok?0:1,mode)
      if(!ok)assert.match(warnings[0]!,/查找.*swn-test-choice.*保留原生入口/)
    }finally{await page.close()}
  }
}

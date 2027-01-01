// Offline example. The extension owns its draft, the host owns its surface.
import {centerResult,resultIndex} from '../sdk/results'
import {connect} from '../sdk/connect'

declare const __NEXT_BUILD__:string
const host=connect('SFPostcard',__NEXT_BUILD__)
let draft='愿潮水替我捎来一封回信。'

const panel=host?.registerPanel({
  id:'sf-postcard',title:'写一张明信片',
  render({element,close,signal}){
    const template=document.querySelector<HTMLTemplateElement>('#postcard')
    const mailbox=document.getElementById('message')
    if(!template||!mailbox)throw Error('Missing postcard template')
    element.append(template.content.cloneNode(true))
    const input=element.querySelector('textarea')!
    const save=element.querySelector<HTMLButtonElement>('[data-keep]')!
    const list=element.querySelector<HTMLElement>('[data-lines]')!
    let current:HTMLButtonElement|undefined
    function move(step:number){
      const rows=[...list.querySelectorAll('button')]
      const index=resultIndex(rows,current,step)
      current?.removeAttribute('aria-current')
      current=rows[index]
      current?.setAttribute('aria-current','true')
      element.querySelector('output')!.value=(index+1)+'/'+rows.length
      if(current)centerResult(current,{scroller:list})
    }
    element.querySelector('details')!.addEventListener('toggle',()=>move(0),{signal})
    element.querySelector('[data-prev]')!.addEventListener('click',()=>move(-1),{signal})
    element.querySelector('[data-next]')!.addEventListener('click',()=>move(1),{signal})
    list.addEventListener('click',event=>{
      if(!(event.target instanceof HTMLButtonElement))return
      const line=event.target.textContent
      if(input.value.length+line.length>input.maxLength)return
      input.value+=line
      input.dispatchEvent(new Event('input'))
    },{signal})
    input.value=draft
    input.addEventListener('input',()=>{
      draft=input.value
      save.disabled=!draft.trim()
    },{signal})
    save.disabled=!draft.trim()
    save.addEventListener('click',()=>{
      mailbox.textContent=draft
      close()
    },{signal})
  }
})
const withdraw=document.querySelector<HTMLButtonElement>('#withdraw-postcard')
if(panel && withdraw)withdraw.addEventListener('click',()=>{
  panel.dispose()
  withdraw.disabled=true
},{once:true})

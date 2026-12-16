// The source owns each radio, the Next link and every outcome. The two
// native identifiers are structural inputs from E45. Everything the reader
// sees here is a local exercise in choosing duties at the lighthouse.
export function lighthouseShift(page:HTMLElement,log:HTMLElement,leave:()=>void){
  const scenery=page.querySelector('.view')!
  const title=document.createElement('header')
  title.innerHTML='<h1>灯塔值守</h1><button type="button">回到栈道</button>'
  title.querySelector('button')!.onclick=leave
  const status=document.createElement('div')
  status.className='byline'
  const form=document.createElement('div')
  form.className='duties'
  const entry=document.createElement('details')
  entry.innerHTML=`<summary>构造反例</summary>
    <button type="button">暂停所选</button><button type="button">撤走所选</button>
    <button type="button">恢复本轮</button>`
  page.id='passage-lighthouse'
  page.dataset.passage='Possessed Fight'
  page.replaceChildren(scenery,status,title,form,entry)
  let rounds=0
  const count=()=>{log.textContent='已交班 '+rounds+' 次'}
  const chosen=()=>form.querySelector<HTMLInputElement>('input:checked')
  function render(){
    const early=rounds%2===0
    const jobs=early
      ? ['校准雾钟','点亮北岬灯塔','检查备用电源','沿东岸栈道逐盏核对航标灯与值班簿上的记录']
      : ['观察港口能见度','记录潮位','检查备用电源']
    status.innerHTML='<span>第 '+(rounds+1)+' 轮</span><time>'+(early?'17:40　暮色':'18:05　入夜')+'</time>'
    const group=document.createElement('fieldset')
    group.innerHTML='<legend>选择一项值班任务</legend>'
    jobs.forEach((job,i)=>{
      const label=document.createElement('label')
      const option=document.createElement('input')
      option.type='radio'
      option.name='radiobutton-leftaction'
      option.id=option.name+'-'+(i+1)
      option.disabled=i===2
      label.append(option,job)
      if(option.disabled){
        const reason=document.createElement('small')
        reason.textContent='维护中'
        label.append(reason)
      }
      group.append(label)
    })
    const next=document.createElement('div')
    next.id='next'
    const link=document.createElement('a')
    link.href='#next'
    link.dataset.passage=page.dataset.passage!
    link.textContent='交班，进入下一轮'
    next.append(link)
    const eligible=()=>!!chosen()?.matches(':enabled')
    function update(){link.setAttribute('aria-disabled',String(!eligible()))}
    group.onchange=update
    link.onclick=e=>{
      e.preventDefault()
      if(!link.isConnected || !eligible())return
      rounds++
      // Synchronous redraw, including reuse of the same numeric option ids.
      render()
    }
    const [disable,withdraw,again]=entry.querySelectorAll('button')
    disable!.onclick=()=>{const input=chosen();if(input)input.disabled=true;update()}
    withdraw!.onclick=()=>{chosen()?.closest('label')?.remove();update()}
    again!.onclick=render
    form.replaceChildren(group,next)
    update()
    count()
  }
  render()
}

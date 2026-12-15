// An independent document for the desk. Filtering replaces the list, picking
// a garment replaces its contents, and changing a colour redraws the preview.
// No presentation behaviour, game text, artwork or purchase logic lives here.
const coats=[
  ['岸线夹克','苔绿','#86988a'],['巡夜夹克','黛蓝','#6287a6'],['雾港风衣','岩灰','#989293'],
  ['航标夹克','落日橙','#cb8462'],['北岬雨衣','芥黄','#c7a261'],['旧码头短外套','玫棕','#a67076'],
  ['观潮夹克','礁蓝','#538987'],['领航员大衣','雾紫','#857d9b'],['远洋夹克','浅沙','#b09a86'],
  ['早班夹克','海盐白','#b5bdbb'],['灯塔风衣','赤陶','#a0644a'],['返航夹克','群青','#626e9d']
] as const
type Coat=typeof coats[number]

function stitch(canvas:HTMLCanvasElement,base:string,long:boolean){
  canvas.width=384
  canvas.height=400
  const pen=canvas.getContext('2d')!
  pen.scale(2,2)
  const shape=(d:string,c:string|CanvasGradient)=>{pen.fillStyle=c;pen.fill(new Path2D(d))}
  const hem=long?189:164
  const fabric=pen.createLinearGradient(38,0,151,182)
  fabric.addColorStop(0,base)
  fabric.addColorStop(.53,base)
  fabric.addColorStop(1,'#363d49')
  shape('M68 36L29 51 7 145 32 154 65 74H127L160 154 185 145 163 51 124 36Z',base)
  shape('M20 149L45 60 62 79H130L147 60 172 149 155 160 118 86H74L37 160Z','#151a2440')
  shape(`M73 18H119L125 36 148 46 141 87 147 ${hem}H45L51 87 44 46 67 36Z`,fabric)
  shape('M73 18Q96 25 119 18L96 52Z','#252d37')
  shape('M73 18L96 50 71 44 63 35ZM119 18L96 50 121 44 129 35Z','#dbe8f442')
  shape('M45 65L95 85 147 65 147 72 95 92 45 72Z','#f7eadc99')
  shape('M54 105H84V133H54ZM108 105H138V133H108Z','#141d2729')
  shape('M54 105H84V110H54ZM108 105H138V110H108Z','#c5dcea50')
  pen.fillStyle='#1c2536a0'
  pen.fillRect(94,49,4,hem-49)
  pen.fillRect(45,hem-7,102,7)
  pen.fillStyle='#f3d8a7'
  pen.fillRect(95,51,3,9)
}

export function coastalShop(page:HTMLElement,log:HTMLElement,exit:()=>void){
  page.id='passage-clothing-shop'
  page.innerHTML='<div id="clothingShop-div" class="main-shop-div"></div>'
  const shop=page.firstElementChild!
  // The original can be set to skip the list and leave the department.
  // This sample uses the normal single-step Back option.
  const sample={State:{variables:{shopDefaults:{alwaysBackToShopButton:false}}}}
  Reflect.set(window,'SugarCube',sample)
  let chosen:Coat|undefined, trying='',filter='',tries=0,visits=0
  function draw(replace=false){
    if(replace)shop.innerHTML='<div class="clothes-list" id="clothes-list"></div>'
    const list=shop.firstElementChild!
    list.innerHTML=`<br><div class="button-back-to-shop div-link"><a class="link-internal macro-link" role="link" tabindex="0"></a></div>
      <div class="clothing-details"></div>
      <div id="shopCategories" class="shop-category-tabs"><strong>海岸衣铺</strong><small>外套</small></div>
      <span class="optionsBar"><span class="searchGroup"><label class="searchBar">搜索<input id="textbox--shopnamefiltertextbox" placeholder="输入衣名"></label><button>清空</button></span></span>
      <div id="shop-list-pages" class="shop-list-pages"><div class="clothing-shop-page page-0"></div></div>
      <div id="shop-pagination"></div>`
    const back=list.querySelector<HTMLAnchorElement>('.button-back-to-shop a')!
    back.textContent=chosen?'返回':'离开衣铺'
    back.onclick=()=>{
      if(!chosen){
        if(Reflect.get(window,'SugarCube')===sample)Reflect.deleteProperty(window,'SugarCube')
        exit()
        return
      }
      chosen=undefined
      draw()
    }
    const input=list.querySelector('input')!
    input.value=filter
    function search(){
      if(!input.isConnected || filter===input.value)return
      filter=input.value
      chosen=undefined
      draw(true)
      shop.querySelector('input')!.focus()
    }
    input.oninput=e=>{if(!(e instanceof InputEvent && e.isComposing))search()}
    input.addEventListener('compositionend',search)
    list.querySelector('button')!.onclick=()=>{input.value='';search()}
    const grid=list.querySelector('.clothing-shop-page')!
    for(const coat of coats.filter(([name])=>name.includes(filter))){
      const [name,tone,tint]=coat
      const row=document.createElement('div')
      row.className='clothing-item div-link'
      row.innerHTML=`<div class="clothing-icon"><canvas></canvas></div>
        <div class="clothing-body"><span class="clothing-name"><a class="link-internal macro-link" tabindex="0" role="link"></a></span><small></small></div>`
      row.querySelector('a')!.textContent=name
      row.querySelector('small')!.textContent=tone+(trying===name?' · 试穿中':'')
      stitch(row.querySelector('canvas')!,tint,!name.includes('夹克'))
      row.onclick=()=>{chosen=coat;visits++;window.scrollTo(0,0);draw()}
      grid.append(row)
    }
    list.querySelector('#shop-pagination')!.textContent=grid.childElementCount?'共 '+grid.childElementCount+' 件':'换个词试试'
    log.textContent='选看 '+visits+'　试穿 '+tries
    if(!chosen)return
    const [name,tone,tint]=chosen
    const card=list.querySelector<HTMLElement>('.clothing-details')!
    card.innerHTML=`<h2></h2><div class="clothing-colours-div">
      <div class="mannequin"><div class="mannequin-inner"><canvas class="canvas-mannequin"></canvas></div></div>
      <label>配色<select><option></option><option>松针</option><option>石板蓝</option></select></label></div>
      <p>斜纹帆布，肩背有一道反光织带。两侧的风琴袋能放下海图和钥匙。</p>
      <div class="try-buttons"><div class="try-button div-link"><a role="link" tabindex="0" class="link-internal macro-link">试穿</a></div></div>`
    card.querySelector('h2')!.textContent=name
    const color=card.querySelector('select')!
    color.options[0]!.text=tone
    const paint=()=>stitch(card.querySelector('canvas')!,[tint,'#658f79','#536a8a'][color.selectedIndex]!,!name.includes('夹克'))
    color.onchange=paint
    paint()
    card.querySelector<HTMLElement>('.try-button')!.onclick=()=>{tries++;trying=name;draw()}
  }
  page.addEventListener('keydown',e=>{
    if(e.key==='Enter' && e.target instanceof HTMLAnchorElement){e.preventDefault();e.target.click()}
  })
  draw(true)
}

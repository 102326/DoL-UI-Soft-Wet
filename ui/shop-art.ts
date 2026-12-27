// Only the native decorative layers. Do not copy interactive rows, HTML,
// tooltips or canvases. Inside a shadow root the native tint rules aren't in
// scope, so use only simple colour filters on the already loaded raster.
export function shopArt(item:Element,tint=false){
  const layers:{url:string;classes:string[];filter?:string}[]=[]
  for(const origin of item.querySelectorAll<HTMLImageElement>(':scope > .clothing-icon > img.icon,:scope > .clothing-icon > .spanIcon > img.accIcon')){
    const url=origin.currentSrc || origin.src
    if(origin.srcset || (!/^(?:data:image\/(?:png|webp|jpeg|gif);base64,|blob:)/i.test(url) &&
       !/^img\/(?:clothes|clothing|misc\/icon)\/[^?#]+\.png$/i.test(origin.getAttribute('src')??'')))continue
    if(tint && (!origin.complete || !origin.naturalWidth))continue
    const classes=[...origin.classList].filter(name=>/^icon-[a-z0-9_-]+$/i.test(name))
    const filter=tint?getComputedStyle(origin).filter:''
    const simple=/^(?:(?:brightness|contrast|hue-rotate|invert|saturate|sepia|grayscale)\([-.\d]+(?:deg|%)?\)\s*)+$/
    layers.push({url,classes,filter:simple.test(filter)?filter:undefined})
  }
  return layers
}

export function artwork(item:Element,box:HTMLElement){
  box.replaceChildren()
  for(const layer of shopArt(item)){
    const image=document.createElement('img')
    image.src=layer.url
    image.alt=''
    image.classList.add(...layer.classes)
    box.append(image)
  }
}

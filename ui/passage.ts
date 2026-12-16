// A retained outgoing copy can share ids with the live page. With two
// possible owners, wait for the host to settle rather than guessing by order.
export function currentPassage(passages:HTMLElement){
  if(!passages.isConnected)return
  const pages=passages.querySelectorAll<HTMLElement>(':scope > .passage:not(.passage-out)')
  return pages.length===1 ? pages[0] : undefined
}

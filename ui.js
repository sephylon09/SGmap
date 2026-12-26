import {lines,normal,findStations,stationPoint} from './places.js?v=2'

const paths = {
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  back:'M21 5H9L2 12l7 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Zm-4.5 4.5-5 5m0-5 5 5',
  lock:'M5.5 10h13a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-8A1.5 1.5 0 0 1 5.5 10ZM7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3',
  settings:'M10 3h4l.8 2.5 1.6.9 2.5-.5 2 3.5-1.7 1.9v1.6l1.7 1.9-2 3.4-2.5-.5-1.6.9L14 21h-4l-.8-2.4-1.6-.9-2.5.5-2-3.4 1.7-1.9v-1.6L3.1 9.4l2-3.5 2.5.5 1.6-.9ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0Z',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'M6 6l12 12M6 18 18 6',up:'m6 15 6-6 6 6',next:'m9 6 6 6-6 6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  train:'M8 3h8q4 0 4 4v7q0 4-4 4H8q-4 0-4-4V7q0-4 4-4ZM4 11h16M8 14.5h.1m7.9 0h.1M8 18l-3 3m11-3 3 3M12 3v8',
  down:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',upload:'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5',
  focus:'M9 4H5a1 1 0 0 0-1 1v4M15 4h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  edit:'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4',
  check:'m5 12 5 5L20 7',
  all:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  folded:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15'
}
export const $=id=>document.getElementById(id)
export function el(tag,className='',text='') {
  const node=document.createElement(tag)
  node.className=className
  if (text) node.textContent=text
  return node
}
export function icon(name) {
  const box=el('span','glyph')
  box.innerHTML='<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
  return box
}
document.querySelectorAll('[data-icon]').forEach(node=>node.append(icon(node.dataset.icon)))
export function button(cls,label,click) {
  const b=el('button',cls,label)
  b.type='button'
  b.onclick=click
  return b
}
export function badges(s) {
  const box=el('span','badges')
  for (const code of s.codes) {
    const chip=el('b','',code)
    chip.style.background=lines[code.slice(0,2)]
    box.append(chip)
  }
  return box
}
export function search(host,id,source,choose,edit=false) {
  const input=el('input'), results=el('div','results')
  const reset=button('icon','',()=>{clear();input.focus()})
  reset.append(icon('x'))
  reset.setAttribute('aria-label','Clear search')
  input.type='text'
  input.id=id
  input.placeholder=edit?'Station, postal code or address':'Search MRT, address or saved pins'
  input.autocomplete='off'
  input.enterKeyHint='search'
  input.maxLength=160
  input.setAttribute('aria-label',input.placeholder)
  input.setAttribute('aria-expanded','false')
  input.setAttribute('aria-controls',id+'List')
  input.setAttribute('role','combobox')
  input.setAttribute('aria-autocomplete','list')
  results.id=id+'List'
  results.setAttribute('role','listbox')
  host.append(icon('search'),input,reset,results)
  let focus=-1, choices=[], timer
  function close() {
    clearTimeout(timer)
    results.hidden=true
    results.replaceChildren()
    focus=-1
    choices=[]
    input.removeAttribute('aria-activedescendant')
    input.setAttribute('aria-expanded','false')
  }
  function clear() {
    close()
    input.value=''
    reset.hidden=true
  }
  function add(label,desc,item,shape,station) {
    const b=button('result','',()=>{clear();input.blur();choose(item)})
    b.id=id+'Option'+choices.length
    b.setAttribute('role','option')
    const name=el('span','match')
    name.append(el('strong','',label))
    if (desc) name.append(el('small','',desc))
    b.append(icon(shape),name)
    if (station) b.append(badges(station))
    choices.push(b)
    results.append(b)
  }
  function render() {
    const {stations,addresses,pins}=source()
    close()
    const q=normal(input.value)
    if (!q && !edit) return
    input.setAttribute('aria-expanded','true')
    results.hidden=false
    if (q && !edit) {
      for (const p of pins.filter(p=>normal([p.name,p.location.label,p.note].join(' ')).includes(q)).slice(0,5))
        add(p.name||p.location.label,p.name?p.location.label:'Saved pin',p,'pin')
    }
    const hits=findStations(stations,q)
    for (const s of hits.slice(0, q && q!=='mrt'?8:stations.length))
      add(s.name+' MRT','',stationPoint(s),'train',s)
    if (q.length>=2 && addresses && !/^(cc|cg|dt|ew|ne|ns|te)\s*\d+$/.test(q)) {
      for (const place of addresses(q)) {
        const [name,...detail]=place.label.split(', ')
        add(name,detail.join(', '),place,'pin')
      }
    }
    if (!choices.length) {
      const msg=addresses===null?'Loading addresses…':addresses===false?
        'Address data unavailable. Try a station or tap the map.':'No match. Try a postal code or tap the map.'
      results.append(el('p','noMatch',msg))
    }
    if (q.length>=2 && addresses && !/^(cc|cg|dt|ew|ne|ns|te)\s*\d+$/.test(q)) {
      const data=el('a','credit','OneMap 2023 · Singapore Open Data Licence')
      data.href='https://www.onemap.gov.sg/legal/opendatalicence.html'
      data.target='_blank'
      data.rel='noopener'
      results.append(data)
    }
  }
  input.oninput=()=>{
    close()
    reset.hidden=!input.value
    timer=setTimeout(render,110)
  }
  input.onfocus=render
  input.onclick=()=>{if(results.hidden) render()}
  input.onkeydown=e=>{
    if (e.key==='Escape') {close();input.blur();return}
    if (!['ArrowUp','ArrowDown','Enter'].includes(e.key)) return
    e.preventDefault()
    if (results.hidden) render()
    if (!choices.length) return
    if (e.key==='Enter') {choices[Math.max(0,focus)].click();return}
    choices[focus]?.classList.remove('hot')
    focus=e.key==='ArrowDown'?(focus+1)%choices.length:focus<=0?choices.length-1:focus-1
    input.setAttribute('aria-activedescendant',choices[focus].id)
    choices[focus].classList.add('hot')
    choices[focus].scrollIntoView({block:'nearest'})
  }
  document.addEventListener('pointerdown',e=>{if (!host.contains(e.target)) close()})
  host.onfocusout=e=>{if (e.relatedTarget && !host.contains(e.relatedTarget)) close()}
  clear()
  return {clear,close,refresh:()=>{if(document.activeElement===input)render()}}
}

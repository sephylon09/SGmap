import {authenticate,unlock,STORE} from './vault.js'
import {indexAddresses,nearest} from './places.js?v=2'
import {buildMap} from './atlas.js?v=2'
import {$,el,icon,button,search,badges} from './ui.js?v=2'

let vault, map, pin='', busy=false, idle, lastActivity, toastTimer
let stations=[], addresses=null
let filter='', editId='', locationDraft, catId='', sorted=false, choosing=false
const colors={'Coral':'#eb4d38','Orange':'#d57610','Green':'#29965c','Teal':'#008486','Blue':'#2770da','Purple':'#8350ce','Pink':'#c53679','Navy':'#21405a'}
const mobile=matchMedia('(max-width: 760px)')
const gate=$('gate'), workspace=$('workspace'), side=$('side'), form=$('edit')
const uuid=()=>crypto.randomUUID()
const getCategory=id=>vault.data.categories.find(c=>c.id===id)
const notice=(text)=>{
  clearTimeout(toastTimer)
  $('toast').textContent=text
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,3200)
}
function dots(){
  Array.from($('digits').children).forEach((d,i)=>d.classList.toggle('filled',i<pin.length))
}
function lock(){
  if (!vault) return
  workspace.hidden=true
  gate.hidden=false
  vault=null
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  // Discard the key, DOM containing pin details and all pending searches.
  location.reload()
}
function activity(){
  if (!vault) return
  if (Date.now()-lastActivity>900000) return lock()
  lastActivity=Date.now()
  clearTimeout(idle)
  idle=setTimeout(lock,900000)
}
for (const event of ['pointerdown','keydown','wheel','input']) document.addEventListener(event,activity,{passive:true})
document.addEventListener('visibilitychange',()=>{
  if (vault && Date.now()-lastActivity>900000) lock()
})
window.addEventListener('pageshow',e=>{ if (e.persisted && vault) lock() })
window.addEventListener('storage',e=>{if (vault && (e.key===STORE || !e.key)) lock()})
$('lock').onclick=lock

async function key(value) {
  if (busy || vault) return
  $('message').textContent=''
  $('digits').classList.remove('wrong')
  if (value==='clear') pin=''
  else if (value==='back') pin=pin.slice(0,-1)
  else if (/^\d$/.test(value)) pin+=value
  dots()
  if (pin.length!==6) return
  busy=true
  let match
  try {
    if (!window.crypto?.subtle) throw Error('secure')
    match=await authenticate(pin)
    pin=''
    if (!match) {
      $('message').textContent='Incorrect PIN. Try again.'
      $('digits').classList.add('wrong')
      return
    }
    vault=await unlock(match)
  } catch (e) {
    $('message').textContent=e.message==='secure'?'Open SGmap over HTTPS.':'Cannot open local storage. Check browser settings.'
    return
  } finally {
    pin=''
    dots()
    busy=false
  }
  document.activeElement?.blur()
  gate.hidden=true
  workspace.hidden=false
  lastActivity=Date.now()
  activity()
  start()
}
document.querySelectorAll('.keys button').forEach(b=>b.onclick=()=>key(b.id||b.textContent))
window.addEventListener('keydown',e=>{
  if (vault || e.altKey || e.ctrlKey || e.metaKey) return
  if (/^\d$/.test(e.key)) key(e.key)
  else if (e.key==='Backspace') key('back')
  else if (e.key==='Escape' || e.key==='Delete') key('clear')
})
async function json(file) {
  const res=await fetch(file)
  if (!res.ok) throw Error('Data missing')
  return res.json()
}
async function start() {
  render()
  json('addresses.json').then(rows=>addresses=indexAddresses(rows)).catch(()=>addresses=false)
    .finally(()=>{bar.refresh();place.refresh()})
  try { stations=await json('stations.json') } catch { notice('Could not load MRT stations. Reload to try again.') }
  if (!vault) return
  bar.refresh()
  place.refresh()
  try {
    map=buildMap(stations,selectPoint,openPin,p=>begin(null,p),()=>choosing)
    showPins()
    if (locationDraft) setPoint(locationDraft,true)
  } catch {
    $('mapError').hidden=false
    $('mapError').textContent='Map unavailable. You can still search and save places. Reload to retry.'
  }
}

const source=()=>({stations,addresses,pins:vault?.data.pins||[]})
const bar=search($('mapSearch'),'query',source,x=>x.id?openPin(x):selectPoint(x,true))
const place=search($('placeSearch'),'placeQuery',source,x=>setPoint(x,true),true)

function expand(show) {
  side.classList.toggle('expanded',show)
  $('expand').setAttribute('aria-expanded',String(show))
}
$('expand').onclick=()=>expand(!side.classList.contains('expanded'))
$('sort').onclick=()=>{ sorted=!sorted;render() }
const filtered=()=>vault.data.pins.filter(p=>!filter || p.category===filter)
function showPins(){
  map?.pins(filtered().filter(p=>p.id!==editId),vault.data.categories)
}
function render() {
  const {categories,pins}=vault.data
  if (!getCategory(filter)) filter=''
  $('total').textContent=pins.length
  $('filters').replaceChildren()
  for (const cat of [{id:'',name:'All pins'},...categories]) {
    const row=el('div','filter'+(filter===cat.id?' active':''))
    const select=button('filterButton','',()=>{filter=cat.id;render()})
    select.setAttribute('aria-pressed',String(filter===cat.id))
    const dot=cat.id?el('span','dot'):icon('all')
    if (cat.id) dot.style.background=cat.color
    select.append(dot,el('span','categoryName',cat.name),el('span','count',String(cat.id?pins.filter(p=>p.category===cat.id).length:pins.length)))
    row.append(select)
    if (cat.id) {
      const edit=button('icon editCat','',()=>categoryDialog(cat))
      edit.append(icon('edit'))
      edit.setAttribute('aria-label','Edit category '+cat.name)
      row.append(edit)
    }
    $('filters').append(row)
  }
  const visible=filtered()
  $('cards').replaceChildren()
  $('listTitle').textContent=filter?getCategory(filter).name:'Saved pins'
  $('sort').textContent=sorted?'A to Z':'Newest first'
  $('sort').hidden=visible.length<2
  if (sorted) visible.sort((a,b)=>(a.name||a.location.label).localeCompare(b.name||b.location.label))
  for (const p of visible) {
    const cat=getCategory(p.category)
    const item=button('card','',()=>openPin(p))
    const badge=el('span','badge')
    badge.style.setProperty('--tint',cat.color)
    badge.append(icon('pin'))
    const title=el('div','cardText')
    title.append(el('strong','',p.name||p.location.label))
    if (p.name) title.append(el('span','',p.location.label))
    if (p.note) title.append(el('small','',p.note))
    item.append(badge,title,icon('next'))
    $('cards').append(item)
  }
  if (!visible.length) {
    const empty=el('div','empty')
    empty.append(icon('folded'),el('strong','',filter?'No pins in this category':'No pins yet'),
      el('p','','Tap an MRT station or search for an address to add a pin.'))
    $('cards').append(empty)
  }
  showPins()
}
function selectPoint(p,move) {
  if (form.hidden) begin(null,p,move)
  else setPoint(p,move)
}
function openPin(p) {
  if (!form.hidden) {
    if (choosing) setPoint(p.location,true)
    else notice('Save or close the current pin first.')
    return
  }
  if (filter && filter!==p.category) filter=''
  begin(p,p.location)
}
function categoryOptions(selected){
  const options=vault.data.categories.map(c=>new Option(c.name,c.id))
  $('category').replaceChildren(...options)
  if (!options.length) $('category').add(new Option('Create a category first',''))
  if (getCategory(selected)) $('category').value=selected
}
function begin(p=null,point=null,move=true){
  editId=p?.id||''
  locationDraft=null
  bar.clear()
  place.clear()
  $('formError').textContent=''
  $('formTitle').textContent=p?'Edit pin':'Add pin'
  $('remove').hidden=!p
  $('person').value=p?.name||''
  $('note').value=p?.note||''
  $('address').value=''
  $('library').hidden=true
  form.hidden=false
  side.classList.add('editing')
  categoryOptions(p?.category||filter)
  showPins()
  setPoint(point,move)
  form.querySelector('.formBody').scrollTop=0
  if (!mobile.matches && point && !p) $('person').focus({preventScroll:true})
}
function picking(enable) {
  choosing=enable
  side.classList.toggle('picking',enable)
  $('resume').hidden=!enable
  $('map').classList.toggle('picking',enable)
}
function showSearch(show) {
  $('placeSearch').hidden=!show
  $('selected').hidden=show
  $('custom').hidden=show || locationDraft?.type!=='custom'
  $('pick').hidden=!!locationDraft && !show
}
function setPoint(point,move) {
  picking(false)
  bar.clear()
  place.clear()
  $('formError').textContent=''
  locationDraft=point?{...point}:null
  showSearch(!point)
  map?.preview(point,getCategory($('category').value)?.color||'#eb4d38',move)
  if (!point) return
  const chosen=$('selected')
  const station=point.type==='station'?stations.find(s=>s.name+' MRT'===point.label):null
  const change=button('text','Change',()=>{
    showSearch(true)
    $('placeQuery').focus()
  })
  const body=el('div','placeText')
  body.append(el('strong','',point.type==='custom'?'Dropped pin':point.label))
  if (station) body.append(badges(station))
  else if (stations.length) body.append(el('small','','Nearest · '+nearest(stations,point)))
  if (point.type==='custom') {
    $('address').value=point.label==='Dropped pin'?'':point.label
    body.append(el('small','',point.lat.toFixed(5)+', '+point.lng.toFixed(5)))
  }
  chosen.replaceChildren(icon(station?'train':'pin'),body,change)
}
$('category').onchange=()=>map?.preview(locationDraft,getCategory($('category').value)?.color,false)
$('pick').onclick=()=>{
  place.close()
  picking(true)
  notice('Tap the map or an MRT station.')
}
$('resume').onclick=()=>{picking(false);showSearch(!locationDraft)}
$('add').onclick=()=>begin()
function leave() {
  picking(false)
  editId=''
  locationDraft=null
  form.hidden=true
  side.classList.remove('editing')
  $('library').hidden=false
  expand(false)
  place.clear()
  map?.preview(null)
  render()
}
$('cancel').onclick=leave
async function commit(patch) {
  try {
    await vault.save({...vault.data,...patch})
    return true
  } catch (e) {
    const issue=e.message==='conflict'?'Map changed in another tab. Reload before saving.':'Save failed. Check storage space and browser permissions.'
    const target=document.querySelector('dialog[open] .error')||(!form.hidden?$('formError'):null)
    if (target) target.textContent=issue
    else notice(issue)
    return false
  }
}
form.onsubmit=async e=>{
  e.preventDefault()
  if (!locationDraft || !$('placeSearch').hidden) {
    $('formError').textContent='Choose a search result or tap a spot on the map.'
    if (locationDraft && !$('placeQuery').value) showSearch(false)
    return
  }
  const location={...locationDraft}
  if (location.type==='custom') location.label=$('address').value.trim()||'Dropped pin'
  const entry={id:editId||uuid(),category:$('category').value,location,name:$('person').value.trim(),note:$('note').value.trim()}
  const pins=editId?vault.data.pins.map(p=>p.id===editId?entry:p):[entry,...vault.data.pins]
  $('save').disabled=true
  if (await commit({pins})) {
    if (filter) filter=entry.category
    leave()
    notice('Pin saved')
  }
  $('save').disabled=false
}

function ask(title,info,yes='Delete') {
  $('question').textContent=title
  $('detail').textContent=info
  $('yes').textContent=yes
  $('ask').returnValue=''
  $('ask').showModal()
  return new Promise(resolve=>$('ask').onclose=()=>resolve($('ask').returnValue==='yes'))
}
$('yes').onclick=()=>$('ask').close('yes')
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close('cancel'))
$('remove').onclick=async()=>{
  if (await ask('Delete this pin?','The pin and its note will be removed from this browser.')) {
    if (await commit({pins:vault.data.pins.filter(p=>p.id!==editId)})) {leave();notice('Pin deleted')}
  }
}
function categoryDialog(c) {
  catId=c?.id||''
  $('catTitle').textContent=c?'Edit category':'New category'
  $('catSave').textContent=c?'Save changes':'Create category'
  $('catDelete').hidden=!c
  $('catError').textContent=''
  $('catName').value=c?.name||''
  $('palette').replaceChildren()
  const selected=c?.color||Object.values(colors).find(color=>!vault.data.categories.some(a=>a.color===color))||colors.Coral
  for (const [name,color] of Object.entries(colors)) {
    const label=el('label','swatch')
    const radio=el('input')
    radio.name='color'
    radio.type='radio'
    radio.checked=selected===color
    radio.required=true
    radio.value=color
    radio.setAttribute('aria-label',name)
    label.title=name
    label.style.setProperty('--tint',color)
    label.append(radio,icon('check'))
    $('palette').append(label)
  }
  $('catDialog').showModal()
}
$('newCategory').onclick=$('addCategory').onclick=()=>categoryDialog()
$('catForm').onsubmit=async e=>{
  e.preventDefault()
  const name=$('catName').value.trim()
  const current=vault.data.categories
  if (!name || current.some(c=>c.id!==catId && c.name.toLowerCase()===name.toLowerCase())) {
    $('catError').textContent=name?'This category already exists.':'Enter a name.'
    return
  }
  const category={id:catId||uuid(),name,color:document.querySelector('input[name=color]:checked').value}
  const categories=catId?current.map(c=>c.id===catId?category:c):[...current,category]
  if (await commit({categories})) {
    $('catDialog').close()
    if (form.hidden) {
      if (!catId) filter=category.id
      render()
    } else {
      categoryOptions(category.id)
      $('category').onchange()
    }
  }
}
$('catDelete').onclick=async()=>{
  if (vault.data.pins.some(p=>p.category===catId)) {
    $('catError').textContent='Move or delete this category’s pins first.'
    return
  }
  if (await ask('Delete category?',getCategory(catId).name+' has no saved pins.')) {
    if (await commit({categories:vault.data.categories.filter(c=>c.id!==catId)})) {
      $('catDialog').close()
      render()
    }
  }
}
$('settings').onclick=()=>{
  $('restoreError').textContent=''
  $('storage').showModal()
}
$('export').onclick=()=>{
  const file=new Blob([vault.backup()],{type:'application/json'})
  const url=URL.createObjectURL(file)
  const link=document.createElement('a')
  link.href=url
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'}).format()
  link.download='SGmap-'+date+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('import').onclick=()=>$('restoreFile').click()
$('restoreFile').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if (!file) return
  try {
    if (file.size>12000000) throw Error('Invalid size')
    const next=await vault.readBackup(await file.text())
    const pins=next.pins.length, cats=next.categories.length
    const summary=pins+(pins===1?' pin':' pins')+' and '+cats+(cats===1?' category':' categories')
    if (!await ask('Restore this map?','This will replace this browser’s map with '+summary+'.','Restore')) return
    if (await commit(next)) {
      $('storage').close()
      filter=''
      leave()
      notice('Map restored')
    }
  } catch {
    $('restoreError').textContent='Cannot read this backup. Choose a valid SGmap file for this PIN.'
  }
}

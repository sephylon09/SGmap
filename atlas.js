import {lines, stationPoint} from './places.js?v=2'

const $ = id => document.getElementById(id)
const overview = [[1.249,103.627],[1.462,104.008]]
const tiles = [
  ['https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png',
   '<img width="16" height="16" alt="" src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png"> <a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener">OneMap</a> © contributors | <a href="https://www.sla.gov.sg/" target="_blank" rel="noopener">Singapore Land Authority</a>'],
  ['https://tile.openstreetmap.org/{z}/{x}/{y}.png',
   '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>']
]

function addBase(map, index=0) {
  const [url,attribution] = tiles[index]
  const layer = L.tileLayer(url, {attribution,maxNativeZoom:18,maxZoom:19,noWrap:true})
  let errors=0, successes=0, replaced=false
  layer.on('tileload',()=>{ successes++; $('mapError').hidden=true })
  layer.on('tileerror',()=>{
    if (replaced || ++errors < 4 || successes) return
    if (!index) {
      replaced=true
      map.removeLayer(layer)
      addBase(map,1)
      map.fire('basemapfallback')
    } else {
      $('mapError').textContent='Map tiles unavailable. Search and saved pins still work.'
      $('mapError').hidden=false
    }
  })
  layer.addTo(map)
}

function markerIcon(color, count=1, preview=false) {
  const pin='<svg viewBox="0 0 36 46" aria-hidden="true"><path d="M18 44C14 39 2 27 2 18a16 16 0 0 1 32 0c0 9-12 21-16 26Z" stroke="white" stroke-width="2.5" fill="'+color+'"/>'+
    (count>1?'<text x="18" y="23" fill="white" font-size="14" font-weight="bold" text-anchor="middle">'+count+'</text>':'<circle cx="18" cy="18" r="6" fill="white"/>')+'</svg>'
  return L.divIcon({html:pin,iconAnchor:[18,44],iconSize:[36,46],className:preview?'mapPin preview':'mapPin'})
}

export function buildMap(stations, onPoint, onPin, onGroup, isPicking) {
  const map = L.map('map',{
    zoomControl:false,minZoom:10,maxZoom:19,zoomSnap:.25,zoomDelta:1,attributionControl:false,
    maxBounds:[[1.04,103.38],[1.62,104.37]],maxBoundsViscosity:1
  })
  L.control.attribution({prefix:false}).addTo(map)
  const home = () => {
    map.closePopup()
    const width=map.getSize().x
    // Let small screens open close enough to separate neighbouring stations.
    if (width<620) map.setView([1.343,103.835],11.75,{animate:false})
    else map.fitBounds(overview,{paddingTopLeft:[26,90],paddingBottomRight:[44,35],animate:false,maxZoom:12.75})
  }
  home()
  addBase(map)
  const ro = new ResizeObserver(()=>map.invalidateSize({animate:false}))
  ro.observe($('map'))
  const rail = L.layerGroup().addTo(map), saved = L.layerGroup().addTo(map)
  const byCode = new Map()
  for (const s of stations) for (const code of s.codes) byCode.set(code,s)
  const connectors = []
  for (const [prefix,color] of Object.entries(lines)) {
    const route = [...byCode.keys()].filter(code=>code.startsWith(prefix))
      .sort((a,b)=>Number(a.slice(2))-Number(b.slice(2)))
    if (prefix==='CC') route.push('CC4')
    if (route.length>1) {
      const points=route.map(code=>byCode.get(code))
      connectors.push(L.polyline(points,{color,weight:3,opacity:0.68,interactive:false}))
    }
  }

  for (const s of stations) {
    const colors=[...new Set(s.codes.map(x=>lines[x.slice(0,2)]))]
    const fill=colors.length>1 ? 'conic-gradient('+colors.map((c,i)=>c+' '+(i*100/colors.length)+'% '+((i+1)*100/colors.length)+'%').join(',')+')' : colors[0]
    const html='<div class="railDot" style="background:'+fill+'"></div><span>'+s.name+'</span>'
    const icon=L.divIcon({html,className:'station',iconSize:[18,18],iconAnchor:[9,9]})
    const mark=L.marker(s,{icon,title:s.name+' MRT · '+s.codes.join(' / '),riseOnHover:true,zIndexOffset:-500})
    mark.bindTooltip(s.name+' MRT · '+s.codes.join(' / '), {direction:'top',offset:[0,-10]})
    mark.on('click',()=>onPoint(stationPoint(s),true))
    mark.addTo(rail)
  }
  let fallback=false
  const scale = () => {
    const zoom = map.getZoom()
    $('map').classList.toggle('near',zoom>=14)
    $('map').classList.toggle('mid',zoom>=12.5)
    connectors.forEach(line=>{
      // These straight segments show station order, not the exact track path.
      // OneMap already draws tracks. Avoid a second line on top.
      if (fallback && zoom < 14) rail.addLayer(line)
      else rail.removeLayer(line)
    })
  }
  scale()
  map.on('basemapfallback',()=>{fallback=true;scale()})
  map.on('zoomend',scale)
  map.on('click',e=>{
    const {lat,lng}=e.latlng
    if (lat<1.12 || lat>1.49 || lng<103.58 || lng>104.15) return
    onPoint({lat,lng,label:'Dropped pin',type:'custom'},false)
  })
  $('mrt').onclick=()=>{
    if (map.hasLayer(rail)) rail.remove()
    else rail.addTo(map)
    $('mrt').setAttribute('aria-pressed',String(map.hasLayer(rail)))
  }
  $('fit').onclick=home
  $('in').onclick=()=>map.zoomIn()
  $('out').onclick=()=>map.zoomOut()
  const center=point=>map.setView(point,Math.max(15,map.getZoom()),{animate:false})
  let draft
  return {
    preview(point,color,move) {
      draft?.remove()
      draft=null
      if (!point) return
      if (move) center(point)
      draft=L.marker(point,{icon:markerIcon(color,1,true),interactive:false,keyboard:false,zIndexOffset:3000}).addTo(map)
    },
    pins(pins, categories) {
      saved.clearLayers()
      map.closePopup()
      const groups=new Map()
      for (const p of pins) {
        const key=p.location.lat.toFixed(5)+','+p.location.lng.toFixed(5)
        if (!groups.has(key)) groups.set(key,[])
        groups.get(key).push(p)
      }
      for (const group of groups.values()) {
        const p=group[0], color=categories.find(c=>c.id===p.category).color
        const label=group.length===1?p.name||p.location.label:group.length+' pins here'
        const marker=L.marker(p.location,{icon:markerIcon(color,group.length),title:label,zIndexOffset:1000})
        const tooltip=document.createElement('span')
        tooltip.textContent=label
        marker.bindTooltip(tooltip,{direction:'top',offset:[0,-44],permanent:!!p.name && groups.size<=14,className:'savedLabel'})
        marker.on('click',()=>{
          if (isPicking()) return onPoint(p.location,true)
          if (group.length===1) return onPin(p)
          const list=document.createElement('div')
          list.className='pinGroup'
          for (const entry of group) {
            const row=document.createElement('button')
            row.textContent=entry.name||entry.location.label
            row.onclick=()=>onPin(entry)
            list.append(row)
          }
          const plus=document.createElement('button')
          plus.textContent='+ Add another pin here'
          plus.className='text'
          plus.onclick=()=>onGroup(p.location)
          list.append(plus)
          L.popup({offset:[0,-36],maxHeight:220}).setLatLng(p.location).setContent(list).openOn(map)
        })
        marker.addTo(saved)
      }
    },
    destroy() { ro.disconnect(); map.remove() }
  }
}

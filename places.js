export const lines = {NS:'#dd2339', EW:'#008c5d', CG:'#008c5d', NE:'#9141af', CC:'#e89207', DT:'#0768bd', TE:'#925b35'}
export const stationPoint = s => ({type:'station',lat:s.lat,lng:s.lng,label:s.name + ' MRT'})
export const normal = s => s.toLowerCase().replace(/['’]/g,'').replace(/[-.,/#()]+/g,' ').replace(/\s+/g,' ').trim()

export function findStations(stations, query) {
  let key = normal(query).replace(/\b(mrt|station|singapore)\b/g, '').replaceAll(' ','')
  const aliases = {amk:'angmokio',mbs:'bayfront',tpy:'toapayoh',cck:'choachukang',hbf:'harbourfront'}
  if (Object.hasOwn(aliases,key)) key=aliases[key]
  if (!key) return stations
  return stations.map(s => {
    const name = normal(s.name).replaceAll(' ','')
    const codes = s.codes.map(x => x.toLowerCase())
    const rank = name === key || codes.includes(key) ? 0 : name.startsWith(key) ? 1 :
      codes.some(x=>x.startsWith(key)) ? 2 : name.includes(key) ? 3 : 4
    return {s,rank}
  }).filter(x=>x.rank<4).sort((a,b)=>a.rank-b.rank).map(x=>x.s)
}

const short = {
  ave:'avenue', av:'avenue', rd:'road', st:'street', dr:'drive', cres:'crescent', cl:'close',
  pl:'place', sq:'square', ctrl:'central', ctr:'centre', centre:'centre', lor:'lorong', jln:'jalan',
  bt:'bukit', bkt:'bukit', kg:'kampong', upp:'upper', nth:'north', sth:'south', ter:'terrace',
  gdns:'gardens', pk:'park', pkwy:'parkway', blvd:'boulevard', hwy:'highway', mkt:'market',
  ind:'industrial', tg:'tanjong', pt:'point', cck:'choa chu kang',
  amk:'ang mo kio', tpy:'toa payoh'
}
function terms(s) {
  return normal(s).split(' ').filter(x=>x && !['blk','block','singapore','sg'].includes(x)).map(x =>
    Object.hasOwn(short,x) ? short[x] : x).join(' ')
}

export function indexAddresses(rows) {
  const keys = rows.map(([zip,street,building])=> terms(street+' '+building)+' '+zip)
  const postals = new Map(rows.map((r,i)=>[r[0],i]))
  function location(i) {
    const [zip,street,building,lat,lng] = rows[i]
    return {label:[building,street,zip].filter(Boolean).join(', '),type:'address',lat,lng}
  }
  return (query,limit=8) => {
    const key = terms(query)
    if (key.length < 2) return []
    if (/^\d{6}$/.test(key)) return postals.has(key) ? [location(postals.get(key))] : []
    const words = key.split(' ')
    const top = [], other = [], partial = []
    for (let i=0; i<keys.length; i++) {
      const full = keys[i]
      if (full.startsWith(key) || rows[i][0].startsWith(key)) top.push(i)
      else if (other.length < limit && full.includes(' '+key)) other.push(i)
      else if (partial.length < limit && words.every(w => full.includes(w))) partial.push(i)
      if (top.length === limit) break
    }
    return top.concat(other,partial).slice(0,limit).map(location)
  }
}

export function nearest(stations,point) {
  const rad = Math.PI/180
  let best = null
  for (const s of stations) {
    const a = Math.sin((s.lat-point.lat)*rad/2)**2 +
      Math.cos(s.lat*rad) * Math.cos(point.lat*rad) * Math.sin((s.lng-point.lng)*rad/2)**2
    const m = 12742000 * Math.asin(Math.sqrt(a))
    if (!best || m < best.m) best = {station:s, m}
  }
  if (!best) return ''
  const distance = best.m >= 1000 ? (best.m/1000).toFixed(1)+' km' : Math.round(best.m)+' m'
  return best.station.name + ' MRT · ' + distance
}

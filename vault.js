// No PIN, derived keys, or personal map data are shipped with the site.
export const STORE = 'sgmap.local.v1'
const encoder = new TextEncoder()
const bytes = n => crypto.getRandomValues(new Uint8Array(n))
function base64(array) {
  let str = ''
  for (let i = 0; i < array.length; i += 8192)
    str += String.fromCharCode(...array.subarray(i, i + 8192))
  return btoa(str)
}
const decode = str => Uint8Array.from(atob(str), c => c.charCodeAt(0))
const params = salt => ({name:'PBKDF2', salt, iterations:600000, hash:'SHA-256'})

export async function authenticate(pin) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits','deriveKey'])
  const verifier = await crypto.subtle.deriveBits(params(decode('nBwH5hBkZ372vmoIaQeXxA==')), material, 256)
  return base64(new Uint8Array(verifier)) === 'enHS+DqJ7dIUbtC8yedhJb2Rb0a2x+Qn2WTDWiySxcU=' ? material : null
}

function validate(data) {
  const ids = new Set()
  function unique(id) {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || ids.has(id)) throw Error('Invalid ID')
    ids.add(id)
  }
  const str = (value, limit) => typeof value === 'string' && value.length <= limit
  if (!Array.isArray(data.categories) || !Array.isArray(data.pins)) throw Error('Invalid data')
  for (const c of data.categories) {
    unique(c.id)
    if (!str(c.name, 42) || !c.name.trim() || !/^#[a-f0-9]{6}$/i.test(c.color)) throw Error('Invalid category')
  }
  const categories = new Set(ids)
  for (const p of data.pins) {
    unique(p.id)
    const l = p.location
    if (!categories.has(p.category) || !str(p.name,100) || !str(p.note,2000) ||
        !str(l.label,512) || !l.label.trim() || !['station','address','custom'].includes(l.type) ||
        !Number.isFinite(l.lat) || l.lat < 1.12 || l.lat > 1.49 ||
        !Number.isFinite(l.lng) || l.lng < 103.58 || l.lng > 104.15) throw Error('Invalid pin')
  }
  return data
}

async function getKey(material, salt) {
  return crypto.subtle.deriveKey(params(salt), material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt'])
}

async function open(material, raw) {
  const packet = JSON.parse(raw)
  if (packet?.sgmap !== 1 || decode(packet.salt).length !== 16 || decode(packet.iv).length !== 12) throw Error('Invalid file')
  const key = await getKey(material, decode(packet.salt))
  const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(packet.iv)}, key, decode(packet.payload))
  return {key, salt:packet.salt, data:validate(JSON.parse(new TextDecoder().decode(plaintext)))}
}

export async function unlock(material) {
  let last = localStorage.getItem(STORE)
  const salt = bytes(16)
  const record = last === null ? {
    salt:base64(salt), key:await getKey(material,salt),
    data:{categories:[{id:'colleague',name:'Colleague',color:'#eb4d38'}],pins:[]}
  } : await open(material,last)

  async function save(next) {
    const iv = bytes(12)
    const result = await crypto.subtle.encrypt({name:'AES-GCM',iv},record.key,encoder.encode(JSON.stringify(validate(next))))
    const raw = JSON.stringify({sgmap:1,salt:record.salt,iv:base64(iv),payload:base64(new Uint8Array(result))})
    if (localStorage.getItem(STORE) !== last) throw Error('conflict')
    localStorage.setItem(STORE,raw)
    record.data = next
    last = raw
  }
  if (last === null) await save(record.data)
  return {
    get data() { return record.data },
    save,
    backup: () => last,
    readBackup: async raw => (await open(material,raw)).data
  }
}

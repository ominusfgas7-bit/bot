// resource packs: pick a Java pack (.zip) and its textures replace the normal ones, on this device only
const pack = { name: '', files: new Map() }
const packStore = mode => new Promise((ok, fail) => {
  const open = indexedDB.open('pack', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('p')
  open.onerror = () => fail(open.error)
  open.onsuccess = () => ok(open.result.transaction('p', mode).objectStore('p'))
})
const done = req => new Promise((ok, fail) => { req.onsuccess = () => ok(req.result); req.onerror = () => fail(req.error) })
// the zip's table of contents: texture path -> where its bytes are
async function readZip (blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer())
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('that is not a zip file')
  const size = tail.getUint32(end + 12, true), from = tail.getUint32(end + 16, true)
  const dir = new DataView(await blob.slice(from, from + size).arrayBuffer()), files = new Map()
  for (let at = 0; at + 46 <= dir.byteLength;) {
    const nameLength = dir.getUint16(at + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, nameLength))
    const path = /(?:^|\/)assets\/minecraft\/textures\/(.+)\.png$/.exec(name)?.[1]
    if (path) files.set(path, { method: dir.getUint16(at + 10, true), length: dir.getUint32(at + 20, true), header: dir.getUint32(at + 42, true) })
    at += 46 + nameLength + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true)
  }
  if (!files.size) throw new Error('no textures found: is it a Java Edition resource pack?')
  return files
}
async function packImage (path) {
  const f = pack.files.get(path)
  if (!f) return null
  const head = new DataView(await pack.blob.slice(f.header, f.header + 30).arrayBuffer())
  const start = f.header + 30 + head.getUint16(26, true) + head.getUint16(28, true)
  let data = pack.blob.slice(start, start + f.length)
  if (f.method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
  return createImageBitmap(new Blob([data], { type: 'image/png' }))
}
const packReady = (async () => {
  try {
    const saved = await done((await packStore('readonly')).get('pack'))
    if (saved) Object.assign(pack, { name: saved.name, blob: saved.blob, files: await readZip(saved.blob) })
  } catch {} // no storage (private window): play with the normal textures
})()
// the pack's version of a texture, shaped like the normal one so the drawing code does not care.
// Blocks and items keep up to 32x32 detail
async function fromPack (paths, normal) {
  await packReady
  try {
    for (const path of paths) {
      const img = await packImage(path)
      if (!img) continue
      const square = /^(block|item)\//.test(path)
      const out = document.createElement('canvas'), g = out.getContext('2d')
      out.width = square ? Math.min(32, Math.max(16, img.width)) : normal.width
      out.height = square ? out.width : normal.height
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0, img.width, square ? img.width : img.height, 0, 0, out.width, out.height) // first frame of animated ones
      return out
    }
  } catch {}
  return null
}
async function usePack (file) {
  await readZip(file) // complain before saving something unusable
  await done((await packStore('readwrite')).put({ name: file.name, blob: file }, 'pack'))
  location.reload()
}
async function removePack () { await done((await packStore('readwrite')).delete('pack')); location.reload() }

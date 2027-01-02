// Java Edition inventory and container screens: real GUI textures, item icons, tooltips
let bag = false, quick = false, dropping = false, drawn = '', hover = -1, scaleGui = 2, rightHeld = false
let mouse = { x: innerWidth / 2, y: innerHeight / 2 }
const COLORS = { 0: '#000', 1: '#00a', 2: '#0a0', 3: '#0aa', 4: '#a00', 5: '#a0a', 6: '#fa0', 7: '#aaa', 8: '#555', 9: '#55f', a: '#5f5', b: '#5ff', c: '#f55', d: '#f5f', e: '#ff5', f: '#fff' }

// ---------- icons: flat items as they are, blocks as little 3D cubes like the game
const pictures = {}
const load = path => new Promise(done => image(path, done, () => done(null)))
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
function tinted (img, col, light) {
  const c = canvas(16, 16), g = c.getContext('2d')
  g.drawImage(img, 0, 0, img.width, img.width, 0, 0, 16, 16)
  const d = g.getImageData(0, 0, 16, 16)
  for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] *= col[k] * light
  g.putImageData(d, 0, 0)
  return c
}
function cube (out, top, left, right, h = 1) {
  const g = out.getContext('2d'), skip = (1 - h) * 16
  g.imageSmoothingEnabled = false
  g.setTransform(1, 0.5, -1, 0.5, 16, skip); g.drawImage(top, 0, 0)
  g.setTransform(1, 0.5, 0, 1, 0, 8); g.drawImage(left, 0, skip, 16, 16 - skip, 0, skip, 16, 16 - skip)
  g.setTransform(1, -0.5, 0, 1, 16, 16); g.drawImage(right, 0, skip, 16, 16 - skip, 0, skip, 16, 16 - skip)
}
// the chest has no block texture: put its faces together from the entity skin
async function chestFaces (name) {
  const img = await load('entity/chest/' + (name === 'ender_chest' ? 'ender' : name === 'trapped_chest' ? 'trapped' : 'normal'))
  if (!img) return null
  const face = (...parts) => { const c = canvas(16, 16), g = c.getContext('2d'); g.imageSmoothingEnabled = false; for (const p of parts) g.drawImage(img, ...p); return c }
  const front = face([42, 33, 14, 10, 1, 6, 14, 10], [42, 14, 14, 5, 1, 1, 14, 5], [1, 1, 2, 4, 7, 4, 2, 4])
  return [face([14, 0, 14, 14, 1, 1, 14, 14]), front, face([0, 33, 14, 10, 1, 6, 14, 10], [0, 14, 14, 5, 1, 1, 14, 5])]
}
async function makePicture (name) {
  const out = canvas(32, 32), g = out.getContext('2d'); g.imageSmoothingEnabled = false
  const flat = img => { g.drawImage(img, 0, 0, img.width, img.width, 0, 0, 32, 32); return out }
  if (name === 'shield') { // only drawn from the entity skin
    const img = await load('entity/shield_base_nopattern')
    if (img) { // turned a little, with its edge showing
      g.setTransform(1, 0.25, 0, 1, 7, 1); g.drawImage(img, 1, 1, 12, 22, 0, 0, 16, 26)
      g.drawImage(img, 0, 1, 1, 22, 16, 0, 3, 26); g.fillStyle = '#0007'; g.fillRect(16, 0, 3, 26)
      return out
    }
  }
  const alias = { compass: 'compass_16', recovery_compass: 'recovery_compass_16', clock: 'clock_00', crossbow: 'crossbow_standby' }[name]
  const item = await load('items/' + (alias || name))
  if (item) return flat(item)
  if (/chest$/.test(name)) { const f = await chestFaces(name); if (f) { cube(out, tinted(f[0], [1, 1, 1], 1), tinted(f[1], [1, 1, 1], 0.8), tinted(f[2], [1, 1, 1], 0.6)); return out } }
  const t = (models[name] || models[name + '_inventory'] || models[name + '_bottom'] || {}).textures || {}
  if (!t.cross) {
    const path = (...keys) => clean(keys.map(k => t[k]).find(Boolean) || Object.values(t)[0]) || 'blocks/' + name
    const [top, side, front] = await Promise.all([load(path('top', 'up', 'end', 'all')), load(path('front', 'north', 'side', 'all', 'end')), load(path('side', 'east', 'all', 'end'))])
    if (top && side && front && !/torch|rail|ladder|lever|_pane|iron_bars|chain/.test(name)) {
      cube(out, tinted(top, tint(name, 'top'), 1), tinted(front, tint(name, 'side'), 0.8), tinted(side, tint(name, 'side'), 0.6), /_slab$|trapdoor|carpet|pressure_plate/.test(name) ? 0.5 : 1)
      return out
    }
  }
  const last = await load(clean(t.cross || Object.values(t)[0]) || 'blocks/' + name) || await load('blocks/' + name)
  return last && flat(last)
}
// the icon if it is ready, otherwise start making it
function picture (name) {
  if (name in pictures) return pictures[name]
  if (!Object.keys(models).length) return null
  pictures[name] = null
  makePicture(name).then(p => { pictures[name] = p; drawn = '' })
  return null
}

// ---------- layouts: where each slot sits on the texture, as in the game
const row = (from, n, x, y) => Array.from({ length: n }, (_, i) => [from + i, x + i * 18, y])
const block = (from, cols, rows, x, y) => Array.from({ length: cols * rows }, (_, i) => [from + i, x + (i % cols) * 18, y + Math.floor(i / cols) * 18])
const at = (...list) => list.map(([x, y], i) => [i, x, y])
function layout (w) {
  const L = { inventory: ['inventory', 166], crafting: ['crafting_table', 166, at([124, 35]).concat(block(1, 3, 3, 30, 17))],
    furnace: ['furnace', 166, at([56, 17], [56, 53], [116, 35])], blast_furnace: ['blast_furnace', 166, at([56, 17], [56, 53], [116, 35])], smoker: ['smoker', 166, at([56, 17], [56, 53], [116, 35])],
    hopper: ['hopper', 133, row(0, 5, 44, 20)], generic_3x3: ['dispenser', 166, block(0, 3, 3, 62, 17)], crafter_3x3: ['dispenser', 166, block(0, 3, 3, 62, 17)],
    brewing_stand: ['brewing_stand', 166, at([56, 51], [79, 58], [102, 51], [79, 17], [17, 17])], anvil: ['anvil', 166, at([27, 47], [76, 47], [134, 47])],
    enchantment: ['enchanting_table', 166, at([15, 47], [35, 47])], smithing: ['smithing', 166, at([8, 48], [26, 48], [44, 48], [98, 48])],
    grindstone: ['grindstone', 166, at([49, 19], [49, 40], [129, 34])], stonecutter: ['stonecutter', 166, at([20, 33], [143, 33])],
    loom: ['loom', 166, at([13, 26], [33, 26], [23, 45], [143, 57])], cartography: ['cartography_table', 166, at([15, 15], [15, 52], [145, 39])],
    shulker_box: ['shulker_box', 166, block(0, 9, 3, 8, 18)] }
  const generic = /^generic_9x(\d)$/.exec(w.type)
  const [texture, height, own] = generic ? ['generic_54', 114 + generic[1] * 18, block(0, 9, +generic[1], 8, 18)]
    : L[w.type] || [null, 114 + Math.ceil(w.split / 9) * 18, block(0, 9, Math.ceil(w.split / 9), 8, 18).slice(0, w.split)] // an unknown screen
  const slots = [...(own || [])]
  if (w.type === 'inventory') slots.push(...at([154, 28], [98, 18], [116, 18], [98, 36], [116, 36], [8, 8], [8, 26], [8, 44], [8, 62]), [45, 77, 62])
  slots.push(...block(w.split, 9, 3, 8, height - 82), ...row(w.split + 27, 9, 8, height - 24))
  return { texture, height, rows: generic && +generic[1], slots }
}
const sheets = {}
function background (c, l) {
  const g = c.getContext('2d')
  const paint = img => {
    if (l.rows) { g.drawImage(img, 0, 0, 176, l.rows * 18 + 17, 0, 0, 176, l.rows * 18 + 17); g.drawImage(img, 0, 126, 176, 96, 0, l.rows * 18 + 17, 176, 96) } else g.drawImage(img, 0, 0, 176, l.height, 0, 0, 176, l.height)
    if (l.texture === 'inventory' && skin.arm) { // you, standing in the black box
      for (const [u, v, w, h, x, y] of [[8, 8, 8, 8, 8, 0], [20, 20, 8, 12, 8, 8], [44, 20, 4, 12, 4, 8], [36, 52, 4, 12, 16, 8], [4, 20, 4, 12, 8, 20], [20, 52, 4, 12, 12, 20]]) g.drawImage(skin.arm, u, v, w, h, 27 + x * 2, 11 + y * 2, w * 2, h * 2)
    }
  }
  if (!l.texture) { g.fillStyle = '#c6c6c6'; g.fillRect(0, 0, 176, l.height); g.fillStyle = '#8b8b8b'; for (const [, x, y] of l.slots) g.fillRect(x - 1, y - 1, 18, 18); return }
  if (sheets[l.texture]) return paint(sheets[l.texture])
  image('gui/container/' + l.texture, img => { sheets[l.texture] = img; paint(img) })
}

// ---------- items and tooltips
const el = (tag, cls, css) => Object.assign(document.createElement(tag), { className: cls || '' }, css && { style: css })
function itemInto (box, item, u) {
  if (!item) return
  const pic = picture(item.name)
  if (pic) {
    const c = canvas(32, 32); c.getContext('2d').drawImage(pic, 0, 0)
    c.style.cssText = `position:absolute;left:${u}px;top:${u}px;width:${16 * u}px;height:${16 * u}px;image-rendering:pixelated`
    box.appendChild(c)
    if (item.glint) { const g = el('span', 'glint'), url = `url(${pic.toDataURL()})`; g.style.cssText = `left:${u}px;top:${u}px;width:${16 * u}px;height:${16 * u}px;right:auto;bottom:auto;-webkit-mask-image:${url};mask-image:${url}`; box.appendChild(g) }
  } else {
    const t = el('span', '', 'position:absolute;inset:0;font-size:9px;overflow:hidden;color:#fff'); t.textContent = item.label; box.appendChild(t)
  }
  if (item.count > 1) { const n = el('b'); n.textContent = item.count; box.appendChild(n) }
  if (item.max && item.damage) {
    const left = 1 - item.damage / item.max, bar = el('u'), fill = el('s', '', `width:${Math.round(13 * left) / 13 * 100}%;background:hsl(${left * 120},100%,45%)`)
    bar.appendChild(fill); box.appendChild(bar)
  }
}
const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || n
function line (parent, textWith, colour, italic) {
  const p = el('div', '', `color:${colour};${italic ? 'font-style:italic' : ''}`)
  let now = colour
  for (const part of String(textWith).split(/(§.)/)) {
    if (part[0] === '§') { now = COLORS[part[1]] || (part[1] === 'r' ? colour : now); continue }
    if (part) { const s = el('span', '', `color:${now}`); s.textContent = part; p.appendChild(s) }
  }
  parent.appendChild(p)
}
function tooltip (item) {
  const tip = $('tip')
  if (!tip) return
  if (!item || state.window.cursor) { tip.style.display = 'none'; return }
  tip.textContent = ''
  line(tip, item.label, item.ench ? '#5ff' : '#fff', item.renamed)
  if (item.mob) line(tip, item.mob, '#aaa')
  for (const [name, level] of item.ench || []) line(tip, name + (level > 1 || /Sharpness|Protection|Efficiency|Unbreaking|Fortune|Looting|Power|Breach|Density/.test(name) ? ' ' + roman(level) : ''), '#aaa')
  for (const l of item.lore || []) line(tip, l, '#a0a', true)
  for (const l of item.contents || []) line(tip, l, '#aaa')
  if (item.max && item.damage) line(tip, `Durability: ${item.max - item.damage} / ${item.max}`, '#fff')
  line(tip, 'minecraft:' + item.name, '#555')
  tip.style.display = 'block'
  place()
}
function place () {
  const c = $('cursor'), tip = $('tip')
  if (c) { c.style.left = mouse.x + 'px'; c.style.top = mouse.y + 'px' }
  if (!tip || tip.style.display === 'none') return
  tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, mouse.x + 14)) + 'px'
  tip.style.top = Math.max(4, mouse.y - tip.offsetHeight - 10 < 4 ? mouse.y + 28 : mouse.y - tip.offsetHeight - 10) + 'px'
}

// ---------- clicks
const send = (slot, button, mode) => act({ type: 'click', slot, button, mode })
function slotEl (n, x, y, u) {
  const s = el('div', 'slot', `left:${(x - 1) * u}px;top:${(y - 1) * u}px;width:${18 * u}px;height:${18 * u}px`)
  s.dataset.n = n
  itemInto(s, state.window.slots[n], u)
  const here = () => state.window.slots[n]
  s.onpointerenter = e => { if (e.pointerType !== 'mouse') return; hover = n; tooltip(here()); if (rightHeld && state.window.cursor) send(n, 1, 0) } // right-drag: one in each
  s.onpointerleave = e => { if (e.pointerType !== 'mouse') return; hover = -1; tooltip(null) }
  s.onpointerdown = e => {
    e.preventDefault(); e.stopPropagation()
    mouse = { x: e.clientX, y: e.clientY }
    if (dropping) return send(n, 1, 4)
    if (e.pointerType === 'mouse') { if (e.button === 2) rightHeld = true; return quick || e.shiftKey ? send(n, 0, 1) : send(n, e.button === 2 ? 1 : 0, 0) }
    // finger: tap moves the stack, press and hold takes half or puts one
    hover = n; tooltip(here())
    let held = false
    const timer = setTimeout(() => { held = true; send(n, 1, 0); navigator.vibrate?.(20) }, 350)
    const end = up => { clearTimeout(timer); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!held && up.type === 'pointerup') send(n, 0, quick ? 1 : 0) }
    addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }
  return s
}
function drawWindow () {
  const w = state.window, show = w.open || bag, box = $('win')
  box.style.display = show ? 'block' : 'none'
  if (!show) { drawn = ''; hover = -1; return }
  if (document.pointerLockElement) document.exitPointerLock()
  const now = JSON.stringify([w, quick, dropping, innerWidth, innerHeight])
  if (now === drawn) return // redraw only on change, so taps are not lost
  drawn = now
  box.textContent = ''
  const l = layout(w)
  const u = scaleGui = Math.floor(Math.max(1, Math.min((innerWidth - 8) / 176, (innerHeight - 100) / l.height, 4)) * 4) / 4
  box.style.setProperty('--u', u + 'px')
  const gui = el('div', '', `width:${176 * u}px;height:${l.height * u}px;left:${(innerWidth - 176 * u) / 2}px;top:${Math.max(44, (innerHeight - l.height * u - 44) / 2)}px`)
  gui.id = 'gui'
  const c = canvas(176, l.height); background(c, l); gui.appendChild(c)
  const title = (text, x, y) => { const t = el('div', '', `position:absolute;left:${x * u}px;top:${y * u}px;font-size:${8 * u}px;line-height:1;color:#404040;white-space:nowrap;pointer-events:none`); t.textContent = text.replace(/§./g, ''); gui.appendChild(t) }
  if (w.type === 'inventory') title('Crafting', 97, 8)
  else { title(w.title, 8, 6); title('Inventory', 8, l.height - 94) }
  for (const [n, x, y] of l.slots) gui.appendChild(slotEl(n, x, y, u))
  box.appendChild(gui)
  const bar = el('div'); bar.id = 'winbar'
  const button = (text, on, fn) => { const b = el('button', on ? 'down' : ''); b.textContent = text; b.onpointerdown = e => e.stopPropagation(); b.onclick = fn; bar.appendChild(b) }
  button('Close', false, closeWindow)
  button('Quick move', quick, () => { quick = !quick; dropping = false; drawWindow() })
  button('Drop', dropping, () => { dropping = !dropping; quick = false; drawWindow() })
  box.appendChild(bar)
  if (w.cursor) { const held = el('div', 'slot', `width:${18 * u}px;height:${18 * u}px`); held.id = 'cursor'; itemInto(held, w.cursor, u); box.appendChild(held) }
  const tip = el('div'); tip.id = 'tip'; box.appendChild(tip)
  if (hover >= 0) { gui.querySelector(`[data-n="${hover}"]`)?.classList.add('sel'); tooltip(w.slots[hover]) }
  place()
}
function closeWindow () { bag = false; hover = -1; quick = dropping = false; act({ type: 'close' }); $('win').style.display = 'none' }
$('bag').onclick = () => { if (bag || state?.window.open) return closeWindow(); bag = true; drawn = ''; if (state) drawWindow() }
$('win').oncontextmenu = e => e.preventDefault()
// clicking outside the window throws what the cursor holds, like the game
$('win').onpointerdown = e => { if (e.target === $('win') && state?.window.cursor) send(-999, e.button === 2 ? 1 : 0, 0) }
addEventListener('pointermove', e => { mouse = { x: e.clientX, y: e.clientY }; place() })
addEventListener('pointerup', e => { if (e.button === 2) rightHeld = false })
addEventListener('pointerdown', e => { mouse = { x: e.clientX, y: e.clientY } }, true)
// over a slot: 1-9 swaps with the hotbar, Q throws one, Ctrl+Q the stack
addEventListener('keydown', e => {
  if ($('win').style.display !== 'block' || hover < 0 || /INPUT|SELECT/.test(e.target.tagName)) return
  const key = e.key.toLowerCase()
  if (key >= '1' && key <= '9') send(hover, key - 1, 2)
  else if (key === 'q') send(hover, e.ctrlKey ? 1 : 0, 4)
  else return
  e.preventDefault(); e.stopImmediatePropagation()
}, true)

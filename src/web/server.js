// play as the bot from a browser. Password protected, started with `.web <password>` in the console.
const http = require('http')
const fs = require('fs')
const net = require('net')
const recorder = require('../recorder')
const zlib = require('zlib')
const path = require('path')
const { Vec3 } = require('vec3')
const { log } = require('../util')

const CONFIG = path.join(__dirname, '../../data/web.json')
const R = 24, DOWN = 10, UP = 14 // size of the world slice sent to the browser
let bot = null, ctx = null, server = null, web = null, lastSeen = 0, lastInput = 0, fails = [], cache = null
const fleet = require('../fleet')
const items = require('./items')

const password = () => { try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')).password } catch { return null } }

function release () {
  if (!ctx?.manual) return
  ctx.manual = false
  try { if (bot?.currentWindow) bot.closeWindow(bot.currentWindow) } catch {} // it may have just left
  bot?.clearControlStates()
  log('web', 'bot is back on autopilot')
}
function takeOver () {
  if (ctx.manual) return
  ctx.combat?.end()
  ctx.interrupt?.()
  ctx.manual = true
  log('web', 'manual control from the browser')
}
// follow whichever bot is selected (or has just reconnected)
function follow () {
  const s = fleet.selected()
  if (s?.bot === bot) return
  release()
  bot = s?.bot || null; ctx = s?.ctx || null; cache = null
}
const botList = () => fleet.list().filter(s => s.status !== 'off' || s === fleet.selected()).map(s => ({ id: s.id, name: s.name, status: s.status, selected: s === fleet.selected() }))
// the blocks around the bot, with their real shapes (slabs, stairs...)
function world () {
  if (cache && Date.now() - cache.time < 800) return cache.data
  const o = bot.entity.position.floored().offset(-R, -DOWN, -R)
  const palette = [{ n: 'air', b: [] }], ids = new Map([['air', 0]]), cells = [], spawners = []
  const p = new Vec3(0, 0, 0)
  // look shapes up once per block state: building a Block for every cell would stall the bot
  const states = new Map()
  for (let y = 0; y < DOWN + UP; y++) {
    for (let z = 0; z <= R * 2; z++) {
      for (let x = 0; x <= R * 2; x++) {
        p.x = o.x + x; p.y = o.y + y; p.z = o.z + z
        const state = bot.world.getBlockStateId(p)
        let id = states.get(state)
        if (id === undefined) {
          const block = bot.blockAt(p, false)
          if (!block) { cells.push(0); continue } // chunk not loaded
          if (/(^|_)air$/.test(block.name)) id = 0
          else {
            const props = block.getProperties()
            const key = block.name + JSON.stringify(props) + JSON.stringify(block.shapes)
            if (!ids.has(key)) { ids.set(key, palette.length); palette.push({ n: block.name, b: block.shapes, p: props }) }
            id = ids.get(key)
          }
          states.set(state, id)
        }
        cells.push(id)
        if (/spawner$/.test(palette[id].n)) spawners.push({ at: [p.x, p.y, p.z], mob: items.spawnerMob(bot.blockAt(p)) })
      }
    }
  }
  const data = JSON.stringify({ origin: [o.x, o.y, o.z], size: [R * 2 + 1, DOWN + UP, R * 2 + 1], palette, cells, spawners })
  cache = { time: Date.now(), data }
  return data
}
// the open chest (or furnace, crafting table...), otherwise the bot's own inventory
const item = i => items.item(bot, i)
function windowView () {
  const w = bot.currentWindow || bot.inventory
  const type = bot.currentWindow ? String(w.type).replace('minecraft:', '') : 'inventory'
  return {
    open: !!bot.currentWindow, type, split: w.inventoryStart, cursor: item(w.selectedItem), slots: w.slots.map(item),
    title: bot.currentWindow ? items.text(bot, w.title) || type.replace(/^generic_.*/, 'Chest').replace(/_/g, ' ') : 'Inventory'
  }
}
let clicks = Promise.resolve() // one click at a time, in order

// how an entity should be drawn: hidden, small, sized, or wearing a player's skin
function looks (e) {
  const keys = bot.registry.entitiesByName[e.name]?.metadataKeys || [], meta = k => keys.includes(k) ? e.metadata?.[keys.indexOf(k)] : undefined
  const out = {}
  if ((e.metadata?.[0] || 0) & 0x20) out.invisible = true
  if (e.metadata?.[3]) out.showName = true
  if (meta('baby') === true) out.baby = true
  if (e.name === 'slime' || e.name === 'magma_cube') out.size = meta('size') || Math.max(1, Math.round((e.width || 0.52) / 0.52))
  const skin = e.type === 'player' && bot.players[e.username]?.skinData
  const hash = /\/texture\/([0-9a-f]{20,80})$/.exec(skin?.url || '')?.[1]
  if (hash) { out.skin = hash; out.slim = skin.model === 'slim' }
  // armour and what it holds: main hand, off hand, boots, leggings, chestplate, helmet
  if (e.equipment?.some(Boolean)) out.gear = e.equipment.map(i => i ? items.item(bot, i) : null)
  if (e.headYaw !== undefined) out.head = e.headYaw
  if (e.metadata?.[6] === 5 || e.metadata?.[6] === 'sneaking') out.sneak = true
  if (e.vehicle) out.sit = true
  const now = Date.now()
  if (now - e.swungAt < 300) out.swing = e.swungAt
  if (now - e.hurtAt < 450) out.hurt = true
  if (now - e.diedAt < 1500) out.dead = true
  // colours and professions
  if (e.name === 'sheep') { const wool = meta('wool') || 0; out.wool = wool & 15; if (wool & 16) out.sheared = true }
  if (e.name === 'villager' || e.name === 'zombie_villager') {
    const d = meta('villager_data')
    if (d) out.variant = `${d.villagerType ?? d.type ?? 2},${d.villagerProfession ?? d.profession ?? 0}`
  }
  const variant = meta({ horse: 'type_variant', axolotl: 'variant', parrot: 'variant', llama: 'variant', fox: 'type', mooshroom: 'type' }[e.name])
  if (typeof variant === 'number') out.variant = variant
  if (e.name === 'falling_block') out.block = bot.registry.blocksByStateId?.[e.objectData]?.name
  if (e.type === 'orb') out.orb = true
  return out
}
// remember swings, hits and deaths so the page can animate them
function watchMoves () {
  if (bot.webWatching) return
  bot.webWatching = true
  bot.on('entitySwingArm', e => { e.swungAt = Date.now() })
  bot.on('entityHurt', e => { e.hurtAt = Date.now() })
  bot.on('entityDead', e => { e.diedAt = Date.now() })
}
// a browser may not use skin pictures straight from Mojang's server, so they pass through here
const skinCache = new Map()
async function skinPicture (hash) {
  if (!/^[0-9a-f]{20,80}$/.test(hash)) throw new Error('bad skin')
  if (!skinCache.has(hash)) {
    const res = await fetch('https://textures.minecraft.net/texture/' + hash, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error('no skin')
    if (skinCache.size > 300) skinCache.clear()
    skinCache.set(hash, Buffer.from(await res.arrayBuffer()))
  }
  return skinCache.get(hash)
}
// everything that changes quickly
function snapshot () {
  watchMoves()
  const me = bot.entity.position
  return {
    pos: [me.x, me.y, me.z], time: /nether|end/.test(bot.game?.dimension) ? null : bot.time?.timeOfDay, rain: !!bot.isRaining, yaw: bot.entity.yaw, pitch: bot.entity.pitch, health: bot.health, food: bot.food,
    level: bot.experience?.level || 0, offhand: item(bot.inventory.slots[45]), xp: bot.experience?.progress || 0, sneak: !!bot.getControlState('sneak'),
    manual: !!ctx.manual, task: ctx.current || '', slot: bot.quickBarSlot, chat: fleet.selected().chat, window: windowView(), bots: botList(),
    hotbar: bot.inventory.slots.slice(36, 45).map(item),
    entities: Object.values(bot.entities).filter(e => e !== bot.entity && e.position.distanceTo(me) < R)
      .map(e => ({ id: e.id, pitch: e.pitch || 0, name: e.username || e.name, player: e.type === 'player', item: e.name === 'item', custom: items.text(bot, e.metadata?.[2]), ...looks(e), drop: e.name === 'item' ? item(e.getDroppedItem?.()) : undefined, h: e.height || 1.8, w: e.width || 0.6, yaw: e.yaw, pos: [e.position.x, e.position.y, e.position.z] }))
  }
}
const looking = () => bot.entityAtCursor?.(3.5)
async function action (a) {
  if (a.type === 'auto') return release()
  takeOver()
  lastInput = Date.now()
  if (a.type === 'keys') {
    for (const k of ['forward', 'back', 'left', 'right', 'jump', 'sneak', 'sprint']) bot.setControlState(k, !!a.keys?.[k])
  } else if (a.type === 'look') {
    const pitch = Math.max(-1.5, Math.min(1.5, bot.entity.pitch + Number(a.pitch || 0)))
    await bot.look(bot.entity.yaw + Number(a.yaw || 0), pitch, true)
  } else if (a.type === 'slot') {
    bot.setQuickBarSlot(Math.max(0, Math.min(8, a.slot | 0)))
  } else if (a.type === 'attack') {
    const target = looking()
    if (target) return bot.attack(target)
    const block = bot.blockAtCursor(4.5)
    if (block && !bot.targetDigBlock) await bot.dig(block, 'ignore').catch(() => {})
  } else if (a.type === 'click') {
    // modes as in the protocol: 0 click, 1 shift-click, 2 number key, 4 drop key. Slot -999 is outside the window
    const slot = a.slot | 0, mode = [0, 1, 2, 4].includes(a.mode) ? a.mode : 0
    const button = mode === 2 ? Math.max(0, Math.min(8, a.button | 0)) : a.button ? 1 : 0
    clicks = clicks.then(() => {
      const w = bot.currentWindow || bot.inventory
      if ((slot === -999 && mode === 0) || (slot >= 0 && slot < w.slots.length)) return bot.clickWindow(slot, button, mode)
    }).catch(e => log('web', 'click failed: ' + e.message))
  } else if (a.type === 'close') {
    if (bot.currentWindow) bot.closeWindow(bot.currentWindow)
  } else if (a.type === 'use') {
    const block = bot.blockAtCursor(4.5)
    // like the real game: chests and tables open even while holding a block, unless sneaking
    const opens = block && /chest|barrel|shulker_box|furnace|smoker|crafting_table|anvil|hopper|dispenser|dropper|brewing_stand|enchanting_table|smithing|stonecutter|grindstone|loom|cartography/.test(block.name)
    if (opens && !bot.getControlState('sneak')) {
      bot.clearControlStates()
      await bot.activateBlock(block).catch(e => log('web', 'could not open: ' + e.message))
    } else if (block && bot.heldItem && bot.registry.blocksByName[bot.heldItem.name]) {
      await bot.placeBlock(block, block.face !== undefined ? [new Vec3(0, -1, 0), new Vec3(0, 1, 0), new Vec3(0, 0, -1), new Vec3(0, 0, 1), new Vec3(-1, 0, 0), new Vec3(1, 0, 0)][block.face] : new Vec3(0, 1, 0)).catch(() => {})
    } else if (block && !bot.registry.foodsByName[bot.heldItem?.name]) {
      await bot.activateBlock(block).catch(() => {})
    } else {
      bot.activateItem()
      setTimeout(() => bot.deactivateItem(), 1700)
    }
  } else if (a.type === 'chat') {
    const text = String(a.text || '').slice(0, 200)
    if (text) bot.chat(text)
  }
}
// a few KB instead of a few hundred on the wire
function zipped (req, res, json) {
  const gzip = /gzip/.test(req.headers['accept-encoding'])
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...(gzip && { 'content-encoding': 'gzip' }) })
  res.end(gzip ? zlib.gzipSync(json, { level: 1 }) : json)
}
function receive (req, res, use) {
  let body = ''
  req.on('data', c => { body += c; if (body.length > 4000) req.destroy() })
  req.on('end', async () => {
    let out
    try { out = await use(JSON.parse(body)) } catch (e) { out = { error: e.message === 'Invalid URL' ? 'proxy must look like socks5://user:password@host:port' : e.message } }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(out || {}))
  })
}
function record (name) {
  const cfg = require('../config.json').server
  return recorder.start({
    name,
    target: { host: process.env.MC_HOST || cfg.host, port: Number(process.env.MC_PORT || cfg.port) },
    version: process.env.MC_VERSION || cfg.version,
    // water can only be told apart when bot 1 is close enough to have that chunk
    inWater: p => /water/.test(bot?.entity && bot.blockAt(new Vec3(p.x, p.y + 0.2, p.z), false)?.name || '')
  })
}
// start, stop and add bots, and the proxy list
function manage (a) {
  if (a.do === 'start') fleet.startBot(a.id)
  else if (a.do === 'stop') a.id === 'all' ? fleet.stopSlow() : fleet.stopBot(a.id)
  else if (a.do === 'forcestop') fleet.stopBot('all')
  else if (a.do === 'startall') fleet.startAll()
  else if (a.do === 'restart') fleet.restartBot(a.id)
  else if (a.do === 'auto') fleet.setAuto(a.id, a.on)
  else if (a.do === 'say') return fleet.say([].concat(a.id).map(Number), a.text)
  else if (a.do === 'testproxy') return fleet.testProxy(a.name)
  else if (a.do === 'settings') fleet.setSettings(a.settings)
  else if (a.do === 'natural') fleet.setNatural(a.natural)
  else if (a.do === 'addmany') return fleet.addMany(a.count, a.proxy)
  else if (a.do === 'rename') return fleet.renameBot(a.id, a.name)
  else if (a.do === 'record') return record(a.name)
  else if (a.do === 'recordstop') recorder.stop()
  else if (a.do === 'mode') { if (['practice', 'afk', 'survival'].includes(a.mode)) require('../modes').set(a.mode) }
  else if (a.do === 'add') return fleet.addBot(a.name, a.proxy)
  else if (a.do === 'proxy') { for (const id of [].concat(a.id)) fleet.assignProxy(id, a.proxy) } else if (a.do === 'addproxy') return { name: fleet.addProxy(String(a.url || '').trim(), a.name) }
  else if (a.do === 'removeproxy') fleet.removeProxy(a.name)
}
function handler (req, res) {
  const url = new URL(req.url, 'http://x')
  const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }
  if (url.pathname === '/panel.js' || url.pathname === '/inventory.js' || url.pathname === '/hand.js' || url.pathname === '/mobs.js' || url.pathname === '/gear.js' || url.pathname === '/pack.js' || url.pathname === '/blocks.js') return send(200, 'text/javascript', fs.readFileSync(path.join(__dirname, url.pathname.slice(1))))
  if (url.pathname === '/mobs.json') return send(200, 'application/json', fs.readFileSync(path.join(__dirname, 'mobs.json')))
  if (url.pathname === '/') return send(200, 'text/html', fs.readFileSync(path.join(__dirname, 'page.html')))
  fails = fails.filter(t => Date.now() - t < 60000)
  if (fails.length >= 10) return send(429, 'text/plain', 'too many wrong passwords, wait a minute')
  if (!password() || req.headers['x-password'] !== password()) { fails.push(Date.now()); return send(401, 'text/plain', 'wrong password') }
  follow()
  lastSeen = Date.now()
  // the bots page works even when nothing is in the server
  if (url.pathname === '/panel') return zipped(req, res, JSON.stringify(fleet.panel()))
  if (url.pathname === '/log') return zipped(req, res, JSON.stringify(fleet.events(url.searchParams.get('id')).slice(-100)))
  if (url.pathname === '/train') return zipped(req, res, JSON.stringify(recorder.status()))
  if (url.pathname === '/trainfile') {
    const file = recorder.file(url.searchParams.get('which'))
    if (!file || !fs.existsSync(file)) return send(404, 'text/plain', 'nothing recorded yet')
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' })
    return fs.createReadStream(file).pipe(res)
  }
  if (url.pathname === '/manage' && req.method === 'POST') return receive(req, res, manage)
  if (url.pathname === '/skin') return skinPicture(url.searchParams.get('h') || '').then(png => send(200, 'image/png', png), () => send(404, 'text/plain', 'no skin'))
  // choosing a bot works even while the current one is offline
  if (url.pathname === '/select' && req.method === 'POST') {
    release()
    fleet.use(url.searchParams.get('id'))
    follow()
    return send(200, 'text/plain', 'ok')
  }
  if (!bot?.entity) {
    if (url.pathname === '/state') return send(200, 'application/json', JSON.stringify({ offline: true, bots: botList() }))
    return send(503, 'text/plain', 'this bot is not in the server')
  }
  if (url.pathname === '/world') return zipped(req, res, world())
  if (url.pathname === '/state') return send(200, 'application/json', JSON.stringify(snapshot()))
  if (url.pathname === '/act' && req.method === 'POST') return receive(req, res, a => { action(a).catch(e => log('web', e.message)) })
  send(404, 'text/plain', 'not found')
}
function start () {
  if (server || !password()) return
  const port = Number(process.env.WEB_PORT || process.env.SERVER_PORT || 8080)
  web = http.createServer(handler)
  // one port for both: a Minecraft connection (for client training) starts differently from a browser
  server = net.createServer(socket => {
    socket.on('error', () => {})
    socket.setTimeout(20000, () => socket.destroy())
    socket.once('data', first => {
      socket.setTimeout(0)
      socket.pause()
      if (first[1] === 0) return recorder.accept(socket, first)
      socket.unshift(first)
      web.emit('connection', socket)
      socket.resume()
    })
  })
  server.on('error', e => { log('web', 'could not start: ' + e.message); server = null })
  server.listen(port, '0.0.0.0', () => log('web', `open http://<server-ip>:${port} in your browser`))
  // stop walking if the browser goes quiet, hand back to the bot if it is closed
  setInterval(() => {
    follow()
    if (!ctx?.manual) return
    if (Date.now() - lastInput > 1500) bot.clearControlStates()
    if (Date.now() - lastSeen > 20000) release()
  }, 500).unref()
}
function setPassword (pw) {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true })
  fs.writeFileSync(CONFIG, JSON.stringify({ password: pw }))
  start()
}
function stop () {
  web?.closeAllConnections()
  server?.close()
  server = null
}
module.exports = { setPassword, start, stop, record }

// play as the bot from a browser. Password protected, started with `.web <password>` in the console.
const http = require('http')
const fs = require('fs')
const path = require('path')
const { Vec3 } = require('vec3')
const { log } = require('../util')

const CONFIG = path.join(__dirname, '../../data/web.json')
const R = 16, DOWN = 5, UP = 10 // size of the world slice sent to the browser
let bot = null, ctx = null, server = null, lastSeen = 0, lastInput = 0, fails = []

const password = () => { try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')).password } catch { return null } }

function release () {
  if (!ctx?.manual) return
  ctx.manual = false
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
function snapshot () {
  const me = bot.entity.position
  const o = me.floored().offset(-R, -DOWN, -R)
  const palette = ['air'], ids = new Map([['air', 0]]), cells = []
  const p = new Vec3(0, 0, 0)
  for (let y = 0; y < DOWN + UP; y++) {
    for (let z = 0; z <= R * 2; z++) {
      for (let x = 0; x <= R * 2; x++) {
        p.x = o.x + x; p.y = o.y + y; p.z = o.z + z
        let name = bot.blockAt(p, false)?.name || 'air'
        if (name === 'cave_air') name = 'air'
        if (!ids.has(name)) { ids.set(name, palette.length); palette.push(name) }
        cells.push(ids.get(name))
      }
    }
  }
  return {
    origin: [o.x, o.y, o.z], size: [R * 2 + 1, DOWN + UP, R * 2 + 1], palette, cells,
    pos: [me.x, me.y, me.z], yaw: bot.entity.yaw, pitch: bot.entity.pitch, health: bot.health, food: bot.food,
    manual: !!ctx.manual, task: ctx.current || '', slot: bot.quickBarSlot,
    hotbar: bot.inventory.slots.slice(36, 45).map(i => i && `${i.name} ${i.count}`),
    entities: Object.values(bot.entities).filter(e => e !== bot.entity && e.position.distanceTo(me) < R)
      .map(e => ({ name: e.username || e.name, player: e.type === 'player', h: e.height || 1.8, pos: [e.position.x, e.position.y, e.position.z] }))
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
  } else if (a.type === 'use') {
    const block = bot.blockAtCursor(4.5)
    if (block && bot.heldItem && bot.registry.blocksByName[bot.heldItem.name]) {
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
function handler (req, res) {
  const url = new URL(req.url, 'http://x')
  const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }
  if (url.pathname === '/') return send(200, 'text/html', fs.readFileSync(path.join(__dirname, 'page.html')))
  fails = fails.filter(t => Date.now() - t < 60000)
  if (fails.length >= 10) return send(429, 'text/plain', 'too many wrong passwords, wait a minute')
  if (!password() || req.headers['x-password'] !== password()) { fails.push(Date.now()); return send(401, 'text/plain', 'wrong password') }
  if (!bot?.entity) return send(503, 'text/plain', 'bot is not in the server')
  lastSeen = Date.now()
  if (url.pathname === '/state') return send(200, 'application/json', JSON.stringify(snapshot()))
  if (url.pathname === '/act' && req.method === 'POST') {
    let body = ''
    req.on('data', c => { body += c; if (body.length > 2000) req.destroy() })
    req.on('end', () => {
      try { action(JSON.parse(body)).catch(e => log('web', e.message)) } catch {}
      send(200, 'text/plain', 'ok')
    })
    return
  }
  send(404, 'text/plain', 'not found')
}
function start () {
  if (server || !password()) return
  const port = Number(process.env.WEB_PORT || process.env.SERVER_PORT || 8080)
  server = http.createServer(handler)
  server.on('error', e => { log('web', 'could not start: ' + e.message); server = null })
  server.listen(port, '0.0.0.0', () => log('web', `open http://<server-ip>:${port} in your browser`))
  // stop walking if the browser goes quiet, hand back to the bot if it is closed
  setInterval(() => {
    if (!ctx?.manual) return
    if (Date.now() - lastInput > 1500) bot.clearControlStates()
    if (Date.now() - lastSeen > 20000) release()
  }, 500).unref()
}
function attach (newBot, newCtx) { bot = newBot; ctx = newCtx; start() }
function setPassword (pw) {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true })
  fs.writeFileSync(CONFIG, JSON.stringify({ password: pw }))
  start()
}
function stop () {
  server?.closeAllConnections()
  server?.close()
  server = null
}
module.exports = { attach, setPassword, start, stop }

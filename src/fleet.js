// runs up to 250 bots. Bot 1 is the full bot (modes), the others only stand there (AFK).
// Joins are one at a time, in random order, with a random gap (.startall uses a short one).
const fs = require('fs')
const path = require('path')
const mineflayer = require('mineflayer')
const { log, rand } = require('./util')

const ROOT = path.join(__dirname, '..')
const LIST = path.join(ROOT, 'bots.json') // yours to edit, updates never overwrite it
const MEMORY = path.join(ROOT, 'data/fleet.json') // stops and 24h waits survive restarts
const PROXY = path.join(ROOT, 'data/proxy.json') // saved with .proxy, never in git
const MAX = 250
const T = { gapMin: 10000, gapMax: 120000, fastMin: 1000, fastMax: 10000, retry: 30000, stable: 60000, rest: 24 * 3600000, tries: 3, tick: 5000 }

const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback } }
let slots = [], server = null, makeMain = null, chosen = 1, nextJoin = 0, timer = null, fastTimer = null

function loadList (mainName) {
  const line = i => ({ name: i ? `SoldanBot${i + 1}` : mainName, enabled: i === 0 })
  const write = list => fs.writeFileSync(LIST, '[\n' + list.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n')
  if (!fs.existsSync(LIST)) write(Array.from({ length: MAX }, (_, i) => line(i)))
  try {
    const list = JSON.parse(fs.readFileSync(LIST, 'utf8')).slice(0, MAX)
    // older files: drop empty password and proxy fields, and add missing lines switched off.
    // A password that was filled in is kept: the bot is registered with it on the server
    const old = list.some(b => b.proxy === '' || b.password === '')
    for (const b of list) { if (!b.proxy) delete b.proxy; if (!b.password) delete b.password }
    if (old || list.length < MAX) {
      const taken = new Set(list.map(b => String(b.name).toLowerCase()))
      for (let i = 1; list.length < MAX; i++) if (!taken.has(line(i).name.toLowerCase())) list.push(line(i))
      write(list)
    }
    return list
  } catch (e) {
    log('console', 'bots.json has a mistake, only bot 1 will run: ' + e.message)
    return [{ name: mainName, enabled: true }]
  }
}
function remember () {
  fs.mkdirSync(path.dirname(MEMORY), { recursive: true })
  fs.writeFileSync(MEMORY, JSON.stringify(Object.fromEntries(slots.map(s => [s.name, { stopped: s.stopped, rested: s.rested, until: s.until }]))))
}

// a bot that only stands there
function idle (options) {
  const bot = mineflayer.createBot({ ...options, viewDistance: 'tiny' }) // tiny = much less memory
  require('./inputPacket')(bot)
  require('./vanillaMovement')(bot)
  require('./auth')(bot)
  const ctx = { afk: true, current: 'afk', combat: { end () {} }, interrupt () {} }
  return { bot, ctx }
}

function join (s) {
  s.status = 'joining'
  let spawned = 0
  const options = { ...server, username: s.name }
  // "proxy": true uses the one saved with .proxy, or a line can have its own socks5:// address
  const address = s.proxy === true ? read(PROXY, {}).url : s.proxy
  if (s.proxy && !address) { s.status = 'needs .proxy'; return } // never join directly instead
  if (address) options.connect = require('./proxy')(address, server)
  const made = s.id === 1 ? makeMain(options) : idle(options)
  s.bot = made.bot; s.ctx = made.ctx
  s.bot.loginPassword = s.password
  const bot = s.bot
  bot.once('spawn', () => { spawned = s.since = Date.now(); s.status = 'online'; log('fleet', `${s.name} is in`) })
  bot.on('messagestr', (text, position) => {
    if (position === 'game_info' || !text.trim()) return
    s.chat.push(text.slice(0, 200))
    if (s.chat.length > 8) s.chat.shift()
    if (s.id === chosen) log('chat', text)
  })
  if (s.id !== 1) { // bot 1 logs these itself
    bot.on('kicked', reason => log('fleet', `${s.name} kicked: ${JSON.stringify(reason)}`))
    bot.on('error', e => log('fleet', `${s.name} error: ${e.message}`))
  }
  bot.once('end', () => {
    if (s.bot !== bot) return
    s.bot = s.ctx = null
    s.since = 0
    if (s.stopped) { s.status = 'stopped'; return }
    if (spawned && Date.now() - spawned >= T.stable) { s.fails = 0; s.rested = false } else s.fails++
    s.status = 'waiting'
    s.readyAt = Date.now() + T.retry
    if (s.fails >= T.tries) {
      s.fails = 0
      if (!s.rested) { // first time: rest a day and try again
        s.rested = true
        s.until = s.readyAt = Date.now() + T.rest
        log('fleet', `${s.name} failed ${T.tries} times, waiting 24 hours`)
      } else { // failed again after the rest: give up until told
        s.stopped = true; s.status = 'stopped'
        log('fleet', `${s.name} failed again, stopped. Use .bot start ${s.id}`)
      }
      remember()
    } else log('fleet', `${s.name} left (try ${s.fails} of ${T.tries})`)
  })
}

function tick () {
  const now = Date.now()
  if (now < nextJoin || slots.some(s => s.status === 'joining')) return
  const ready = slots.filter(s => s.status === 'waiting' && !s.fast && s.readyAt <= now)
  if (!ready.length) return
  const s = ready[Math.floor(Math.random() * ready.length)]
  nextJoin = now + rand(T.gapMin, T.gapMax)
  tryJoin(s)
}
function tryJoin (s) {
  try { join(s) } catch (e) { s.status = 'waiting'; s.readyAt = Date.now() + T.retry; log('console', `${s.name}: ${e.message}`) }
}
// .startall: every enabled bot, a few seconds apart, in random order
function fastStep () {
  fastTimer = null
  const queue = slots.filter(s => s.fast && s.status === 'waiting')
  if (!queue.length) return
  const s = queue[Math.floor(Math.random() * queue.length)]
  s.fast = false
  tryJoin(s)
  if (queue.length > 1) fastTimer = setTimeout(fastStep, rand(T.fastMin, T.fastMax))
}
function startAll () {
  const list = slots.filter(s => s.enabled && !s.bot)
  for (const s of list) { Object.assign(s, { stopped: false, rested: false, fails: 0, until: 0, readyAt: 0, status: 'waiting', fast: true }) }
  if (list.length) remember()
  if (!fastTimer) fastStep()
  return list
}

function start (serverOptions, main) {
  server = { ...serverOptions, logErrors: false }; makeMain = main
  const memory = read(MEMORY, {})
  slots = loadList(server.username).map((b, i) => {
    const old = memory[b.name] || {}
    const s = { id: i + 1, name: String(b.name).slice(0, 16), enabled: !!b.enabled, password: b.password || '', proxy: b.proxy || '', stopped: !!old.stopped, rested: !!old.rested, until: old.until || 0, fails: 0, chat: [], bot: null, ctx: null }
    s.readyAt = s.until
    s.status = s.stopped ? 'stopped' : s.enabled ? 'waiting' : 'off'
    return s
  })
  timer = setInterval(tick, T.tick)
  tick()
}

// .bot start/stop <number or all>
function pick (which) {
  if (which === 'all') return slots.filter(s => s.enabled || s.status !== 'off')
  return slots.filter(s => s.id === Number(which))
}
function startBot (which) {
  const list = pick(which)
  for (const s of list) {
    s.stopped = false; s.rested = false; s.fails = 0; s.until = 0; s.readyAt = 0; s.fast = false
    if (!s.bot) s.status = 'waiting'
    if (!s.bot && which !== 'all') { // asked for by number: no queue, join now
      tryJoin(s)
    }
  }
  if (list.length) remember()
  return list
}
function stopBot (which) {
  const list = pick(which)
  for (const s of list) {
    s.stopped = true; s.status = 'stopped'; s.fast = false
    s.bot?.quit()
  }
  if (list.length) remember()
  return list
}
// .proxy socks5://user:password@host:port
function setProxy (url) {
  require('./proxy')(url, server) // throws on a typo
  fs.mkdirSync(path.dirname(PROXY), { recursive: true })
  fs.writeFileSync(PROXY, JSON.stringify({ url }))
  const waiting = slots.filter(s => s.proxy === true && !s.bot && !s.stopped && s.enabled)
  for (const s of waiting) Object.assign(s, { status: 'waiting', readyAt: s.until, fails: 0 })
  return slots.filter(s => s.proxy === true && s.enabled).length
}
function use (id) {
  if (!slots.some(s => s.id === Number(id))) return false
  chosen = Number(id)
  return true
}
function describe (s) {
  const wait = s.status === 'waiting' && s.readyAt - Date.now() > 60000 ? ` (again in ${Math.ceil((s.readyAt - Date.now()) / 3600000)}h)` : ''
  const up = s.since ? Math.floor((Date.now() - s.since) / 60000) : null
  const uptime = up === null ? '' : ` up ${Math.floor(up / 1440)}d ${Math.floor(up / 60) % 24}h ${up % 60}m`
  const at = s.bot?.entity ? ` hp ${Math.round(s.bot.health)} at ${s.bot.entity.position.floored()}` : ''
  return `${s.id === chosen ? '>' : ' '} ${s.id}. ${s.name}: ${s.status}${s.proxy ? ' (proxy)' : ''}${wait}${uptime}${at}`
}
module.exports = {
  start, startBot, startAll, stopBot, setProxy, use, describe, T,
  list: () => slots,
  selected: () => slots.find(s => s.id === chosen),
  main: () => slots[0],
  stop: () => { clearInterval(timer); clearTimeout(fastTimer) }
}

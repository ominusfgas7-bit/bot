// runs many bots. Bot 1 is the full bot (modes), the others only stand there (AFK).
// Joins are one at a time, in random order, with a random gap (.startall uses a short one).
const fs = require('fs')
const path = require('path')
const mineflayer = require('mineflayer')
const { log, rand } = require('./util')

const ROOT = path.join(__dirname, '..')
const LIST = path.join(ROOT, 'bots.json') // yours to edit, updates never overwrite it
const MEMORY = path.join(ROOT, 'data/fleet.json') // stops and 24h waits survive restarts
const PROXIES = path.join(ROOT, 'data/proxies.json') // added from bot control or .proxy, never in git
const PAD = 250 // a new bots.json has this many lines
const MAX = 500
const T = { gapMin: 10000, gapMax: 120000, fastMin: 1000, fastMax: 10000, retry: 30000, stable: 60000, rest: 24 * 3600000, tries: 3, tick: 5000, timeout: 60000, stopMin: 10000, stopMax: 120000 }

const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback } }
// timings you can change in bot control, in seconds (tries is a count)
const SETTINGS = path.join(ROOT, 'data/settings.json')
const KEYS = { joinMin: 'gapMin', joinMax: 'gapMax', startMin: 'fastMin', startMax: 'fastMax', stopMin: 'stopMin', stopMax: 'stopMax', tries: 'tries' }
const scale = key => key === 'tries' ? 1 : 1000
const settings = () => Object.fromEntries(Object.entries(KEYS).map(([key, t]) => [key, T[t] / scale(key)]))
function setSettings (next) {
  for (const [key, t] of Object.entries(KEYS)) {
    const value = Number(next?.[key])
    if (next?.[key] !== '' && Number.isFinite(value)) T[t] = Math.min(Math.max(value, 1), key === 'tries' ? 20 : 3600) * scale(key)
  }
  for (const [low, high] of [['gapMin', 'gapMax'], ['fastMin', 'fastMax'], ['stopMin', 'stopMax']]) T[high] = Math.max(T[high], T[low])
  nextJoin = 0
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true })
  fs.writeFileSync(SETTINGS, JSON.stringify(settings()))
}

// natural mode: keep a changing number of bots in, each staying a while, like real players
const NATURAL = path.join(ROOT, 'data/natural.json')
const N = { on: false, min: 3, max: 8, stayMin: 20, stayMax: 90 } // stay is in minutes
let target = 0, retarget = 0, nextLeave = 0

let slots = [], server = null, makeMain = null, chosen = 1, nextJoin = 0, timer = null, fastTimer = null, stopTimer = null, closing = false

// ---------- what happened, for bot control
const activity = []
function note (s, text) {
  const event = { time: Date.now(), id: s.id, name: s.name, text: String(text).slice(0, 250) }
  for (const [list, max] of [[s.events, 60], [activity, 300]]) { list.push(event); if (list.length > max) list.shift() }
  log.file('join', `${s.name}: ${event.text}`)
}
// kick reasons arrive as nested chat objects: keep only the words
function words (reason) {
  if (typeof reason === 'string') { try { return words(JSON.parse(reason)) } catch { return reason } }
  if (Array.isArray(reason)) return reason.map(words).join('')
  if (!reason || typeof reason !== 'object') return String(reason ?? '')
  if ('value' in reason && 'type' in reason) return words(reason.value)
  const own = [reason.text, reason.translate, reason['']].map(v => v === undefined ? '' : words(v)).join('')
  return own + ['with', 'extra'].map(k => reason[k] === undefined ? '' : ' ' + words(reason[k])).join('')
}

// ---------- bots.json
const line = (i, mainName) => ({ name: i ? `SoldanBot${i + 1}` : mainName, enabled: i === 0 })
const writeList = list => fs.writeFileSync(LIST, '[\n' + list.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n')
function loadList (mainName) {
  if (!fs.existsSync(LIST)) writeList(Array.from({ length: PAD }, (_, i) => line(i, mainName)))
  try {
    const list = JSON.parse(fs.readFileSync(LIST, 'utf8')).slice(0, MAX)
    // older files: drop empty password and proxy fields, and add missing lines switched off.
    // A password that was filled in is kept: the bot is registered with it on the server
    const old = list.some(b => b.proxy === '' || b.password === '')
    for (const b of list) { if (!b.proxy) delete b.proxy; if (!b.password) delete b.password }
    if (old || list.length < PAD) {
      const taken = new Set(list.map(b => String(b.name).toLowerCase()))
      for (let i = 1; list.length < PAD; i++) if (!taken.has(line(i).name.toLowerCase())) list.push(line(i))
      writeList(list)
    }
    return list
  } catch (e) {
    log('console', 'bots.json has a mistake, only bot 1 will run: ' + e.message)
    return [{ name: mainName, enabled: true }]
  }
}
// change one bot's line without touching the rest. A broken file is left alone
function saveLine (s) {
  const list = read(LIST, null)
  if (!Array.isArray(list)) return
  const entry = { ...list[s.id - 1], name: s.name, enabled: s.enabled }
  if (s.proxy) entry.proxy = s.proxy; else delete entry.proxy
  list[s.id - 1] = entry
  writeList(list)
}
function remember () {
  if (closing) return // a server stop is not you stopping the bots: they come back on the next start
  fs.mkdirSync(path.dirname(MEMORY), { recursive: true })
  fs.writeFileSync(MEMORY, JSON.stringify(Object.fromEntries(slots.map(s => [s.name, { stopped: s.stopped, rested: s.rested, until: s.until }]))))
}

// ---------- proxies: a named list. "proxy": true means the first one
function proxies () {
  const list = read(PROXIES, null)
  if (list) return list
  const old = read(path.join(ROOT, 'data/proxy.json'), null) // saved by the earlier .proxy
  return old?.url ? [{ name: 'Proxy 1', url: old.url }] : []
}
function saveProxies (list) {
  fs.mkdirSync(path.dirname(PROXIES), { recursive: true })
  fs.writeFileSync(PROXIES, JSON.stringify(list))
  for (const s of slots) if (s.status === 'needs proxy' && addressOf(s)) Object.assign(s, { status: 'waiting', readyAt: 0 })
}
function addressOf (s) {
  if (s.proxy === true) return proxies()[0]?.url
  if (/^socks5:/.test(s.proxy)) return s.proxy
  return proxies().find(p => p.name === s.proxy)?.url
}
const proxyName = s => !s.proxy ? '' : s.proxy === true ? proxies()[0]?.name || 'proxy' : /^socks5:/.test(s.proxy) ? 'own address' : s.proxy
function addProxy (url, name) {
  require('./proxy')(url, server) // throws on a typo
  const list = proxies()
  let n = list.length + 1
  while (list.some(p => p.name === `Proxy ${n}`)) n++
  name = String(name || '').trim().slice(0, 20) || `Proxy ${n}`
  if (/^socks5:/.test(name)) throw new Error('give it a short name')
  saveProxies([...list.filter(p => p.name !== name), { name, url }])
  return name
}
function removeProxy (name) { saveProxies(proxies().filter(p => p.name !== name)) }
// .proxy <url> in the console: becomes the first proxy
function setProxy (url) {
  require('./proxy')(url, server)
  const [first, ...rest] = proxies()
  saveProxies([{ name: first?.name || 'Proxy 1', url }, ...rest])
  return slots.filter(s => s.proxy === true && s.enabled).length
}
// one click in bot control: '' is a direct join
function assignProxy (id, name) {
  const s = slots.find(s => s.id === Number(id))
  if (!s || (name && !proxies().some(p => p.name === name))) return false
  s.proxy = name || ''
  saveLine(s)
  note(s, name ? `will join through ${name}` : 'will join directly')
  if (s.status === 'needs proxy') Object.assign(s, { status: 'waiting', readyAt: 0 })
  if (s.bot) { note(s, 'reconnecting to use it'); s.again = true; drop(s) }
  return true
}

// ---------- joining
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
  const address = s.proxy ? addressOf(s) : null
  if (s.proxy && !address) { // never join directly instead
    s.status = 'needs proxy'
    return note(s, 'not joining: its proxy is not saved. Add it under Proxies')
  }
  s.status = 'joining'
  let spawned = 0
  const options = { ...server, username: s.name }
  if (address) options.connect = require('./proxy')(address, server)
  note(s, `connecting to ${server.host}:${server.port} ${address ? 'through ' + proxyName(s) : 'directly'}`)
  const made = s.id === 1 ? makeMain(options) : idle(options)
  s.bot = made.bot; s.ctx = made.ctx
  s.bot.loginPassword = s.password
  const bot = s.bot
  const current = () => s.bot === bot
  bot._client?.once('connect', () => note(s, 'connected, logging in'))
  bot.once('login', () => note(s, 'server accepted the name, loading the world'))
  bot.on('authnote', text => note(s, text))
  bot.once('spawn', () => { if (!current()) return; spawned = s.since = Date.now(); s.status = 'online'; clearTimeout(s.watch); note(s, 'IN THE SERVER'); log('fleet', `${s.name} is in`) })
  bot.on('death', () => note(s, 'died'))
  bot.on('messagestr', (text, position) => {
    if (position === 'game_info' || !text.trim()) return
    s.chat.push(text.slice(0, 200))
    if (s.chat.length > 8) s.chat.shift()
    // what the server says around joining: login plugins, anti-bot checks
    if (position !== 'chat' && (!spawned || Date.now() - spawned < 20000)) note(s, 'server: ' + text.trim())
    if (s.id === chosen) log('chat', text)
  })
  bot.on('kicked', reason => { note(s, 'KICKED: ' + words(reason)); if (s.id !== 1) log('fleet', `${s.name} kicked: ${words(reason)}`) })
  bot.on('error', e => { note(s, 'error: ' + e.message); if (s.id !== 1) log('fleet', `${s.name} error: ${e.message}`) })
  bot.once('end', reason => ended(s, bot, spawned, reason))
  // a join that never finishes would hold up every bot behind it
  clearTimeout(s.watch)
  s.watch = setTimeout(() => {
    if (!current() || spawned) return
    note(s, `no answer after ${T.timeout / 1000}s, giving up this try`)
    drop(s)
  }, T.timeout)
  s.spawnedAt = () => spawned
}
function drop (s) {
  const bot = s.bot
  if (!bot) return
  try { bot.quit() } catch {}
  setTimeout(() => { // a half open connection may never say it ended
    if (s.bot !== bot) return
    try { bot._client.socket?.destroy() } catch {}
    ended(s, bot, s.spawnedAt?.() || 0, 'no connection')
  }, 3000)
}
function ended (s, bot, spawned, reason) {
  if (s.bot !== bot) return
  clearTimeout(s.watch)
  s.bot = s.ctx = null
  s.since = 0
  note(s, 'disconnected' + (reason ? `: ${reason}` : ''))
  s.leaveAt = 0
  if (s.stopped) { s.status = 'stopped'; return }
  if (s.away) { s.away = false; s.status = 'away'; s.readyAt = Date.now() + 5 * 60000; return }
  if (s.again) { s.again = false; s.status = 'waiting'; s.readyAt = Date.now() + 5000; return }
  if (spawned && Date.now() - spawned >= T.stable) { s.fails = 0; s.rested = false } else s.fails++
  s.status = 'waiting'
  s.readyAt = Date.now() + T.retry
  if (s.fails >= T.tries) {
    s.fails = 0
    if (!s.rested) { // first time: rest a day and try again
      s.rested = true
      s.until = s.readyAt = Date.now() + T.rest
      note(s, `failed ${T.tries} times, waiting 24 hours. Press Start to try now`)
      log('fleet', `${s.name} failed ${T.tries} times, waiting 24 hours`)
    } else { // failed again after the rest: give up until told
      s.stopped = true; s.status = 'stopped'
      note(s, 'failed again, stopped. Press Start to try')
      log('fleet', `${s.name} failed again, stopped. Use .bot start ${s.id}`)
    }
    remember()
  } else {
    note(s, `trying again in ${T.retry / 1000}s (try ${s.fails} of ${T.tries})`)
    log('fleet', `${s.name} left (try ${s.fails} of ${T.tries})`)
  }
}

const pool = () => slots.filter(s => s.id !== 1 && s.enabled && !s.stopped) // bot 1 stays in
function natural (now) {
  if (!N.on || closing) return
  if (now >= retarget) { target = Math.round(rand(N.min, N.max)); retarget = now + rand(10, 30) * 60000 }
  const all = pool()
  const online = all.filter(s => s.status === 'online')
  const coming = all.filter(s => s.status === 'waiting' || s.status === 'joining')
  for (const s of online) if (!s.leaveAt) s.leaveAt = now + rand(N.stayMin, N.stayMax) * 60000
  const extra = online.length + coming.length - target
  if (extra > 0) {
    const queued = coming.find(s => s.status === 'waiting')
    if (queued) { queued.status = 'away'; return }
  }
  if (now >= nextLeave) {
    const due = online.find(s => s.leaveAt <= now) || (extra > 0 && online[Math.floor(Math.random() * online.length)])
    if (due) {
      nextLeave = now + rand(T.stopMin, T.stopMax)
      due.away = true
      note(due, 'leaving for a while (natural mode)')
      drop(due)
    }
  }
  if (extra < 0) {
    const rested = all.filter(s => s.status === 'away' && s.readyAt <= now)
    const s = rested[Math.floor(Math.random() * rested.length)]
    if (s) { s.status = 'waiting'; note(s, 'coming back soon (natural mode)') }
  }
}
function setNatural (next) {
  const was = N.on
  N.on = !!next?.on
  for (const key of ['min', 'max', 'stayMin', 'stayMax']) {
    const value = Math.round(Number(next?.[key]))
    if (value >= (key === 'min' ? 0 : 1)) N[key] = Math.min(value, key.startsWith('stay') ? 1440 : MAX)
  }
  N.max = Math.max(N.max, N.min); N.stayMax = Math.max(N.stayMax, N.stayMin)
  target = Math.round(rand(N.min, N.max)); retarget = Date.now() + rand(10, 30) * 60000
  if (N.on && !was) for (const s of pool()) if (s.status === 'waiting') Object.assign(s, { status: 'away', readyAt: 0, fast: false })
  if (!N.on) for (const s of slots) if (s.status === 'away') Object.assign(s, { status: 'waiting', readyAt: 0 })
  fs.mkdirSync(path.dirname(NATURAL), { recursive: true })
  fs.writeFileSync(NATURAL, JSON.stringify(N))
}

function tick () {
  const now = Date.now()
  natural(now)
  if (now < nextJoin || slots.some(s => s.status === 'joining')) return
  const ready = slots.filter(s => s.status === 'waiting' && !s.fast && s.readyAt <= now)
  if (!ready.length) return
  const s = ready[Math.floor(Math.random() * ready.length)]
  nextJoin = now + rand(T.gapMin, T.gapMax)
  tryJoin(s)
}
function tryJoin (s) {
  try { join(s) } catch (e) {
    s.status = 'waiting'; s.readyAt = Date.now() + T.retry
    note(s, 'could not start: ' + e.message)
    log('console', `${s.name}: ${e.message}`)
  }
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
  if (closing) return []
  for (const s of slots) if (s.leaving) Object.assign(s, { leaving: false, stopped: false }) // changed your mind
  const list = slots.filter(s => s.enabled && !s.bot)
  for (const s of list) {
    Object.assign(s, { stopped: false, rested: false, fails: 0, until: 0, readyAt: 0, status: 'waiting', fast: true })
    note(s, 'queued to join')
  }
  if (list.length) remember()
  if (!fastTimer) fastStep()
  return list
}

function makeSlot (b, i, old = {}) {
  const s = { id: i + 1, name: String(b.name).slice(0, 16), enabled: !!b.enabled, password: b.password || '', proxy: b.proxy || '', stopped: !!old.stopped, rested: !!old.rested, until: old.until || 0, fails: 0, chat: [], events: [], bot: null, ctx: null }
  s.readyAt = s.until
  s.status = s.stopped ? 'stopped' : s.enabled ? 'waiting' : 'off'
  return s
}
function start (serverOptions, main) {
  server = { ...serverOptions, logErrors: false }; makeMain = main
  const memory = read(MEMORY, {})
  if (fs.existsSync(SETTINGS)) setSettings(read(SETTINGS, {}))
  slots = loadList(server.username).map((b, i) => makeSlot(b, i, memory[b.name]))
  Object.assign(N, read(NATURAL, {}))
  retarget = 0 // the first tick picks a target
  if (N.on) for (const s of pool()) if (s.status === 'waiting') s.status = 'away'
  timer = setInterval(tick, T.tick)
  tick()
}
// a new bot from bot control. Returns a reason when it can't
function addBot (name, proxy) {
  name = String(name || '').trim()
  if (!/^\w{3,16}$/.test(name)) return { error: 'name must be 3-16 letters, numbers or _' }
  if (slots.some(s => s.name.toLowerCase() === name.toLowerCase())) return { error: 'there is already a bot with that name' }
  if (slots.length >= MAX) return { error: `${MAX} bots is the limit` }
  if (proxy && !proxies().some(p => p.name === proxy)) return { error: 'no such proxy' }
  if (!Array.isArray(read(LIST, null))) return { error: 'bots.json has a mistake, fix it first' }
  const s = makeSlot({ name, enabled: true, proxy }, slots.length)
  s.status = 'stopped'; s.stopped = true // joins when Start is pressed
  slots.push(s)
  saveLine(s)
  remember()
  note(s, 'added' + (proxy ? `, using ${proxy}` : ''))
  return { id: s.id }
}

const FIRST = 'Kasun Sahan Dinuka Tharindu Chamod Pasindu Isuru Kavindu Lahiru Ravindu Sandaru Yasiru Dilshan Supun Malith Nimesh Hasitha Ashen Vihanga Sasindu Janith Gihan Dulaj Shehan Akila Sanduni Nethmi Hiruni Sachini Dewmi Imasha Tharushi Sewmini Kavya Nipuni Senali Minoli Dinithi'.split(' ')
const ENDS = ['_LK', 'SL', '_sl', 'MC', '_yt', 'Gaming', 'PlayZ', 'lk', '']
function randomName () {
  const any = list => list[Math.floor(Math.random() * list.length)]
  for (;;) {
    const name = (any(FIRST) + any(ENDS) + (Math.random() < 0.6 ? Math.floor(Math.random() * 100) : '')).slice(0, 16)
    if (!slots.some(s => s.name.toLowerCase() === name.toLowerCase())) return name
  }
}
function addMany (count, proxy) {
  const ids = []
  for (let n = 0; n < Math.min(Math.max(Number(count) || 0, 1), 50); n++) {
    const res = addBot(randomName(), proxy)
    if (res.error) return ids.length ? { ids, ok: `added ${ids.length}, then: ${res.error}` } : res
    ids.push(res.id)
  }
  return { ids, ok: `added ${ids.length} bots. Press Start on them` }
}
function renameBot (id, name) {
  const s = slots.find(s => s.id === Number(id))
  name = String(name || '').trim()
  if (!s) return { error: 'no such bot' }
  if (s.bot) return { error: 'stop the bot before renaming it' }
  if (!/^\w{3,16}$/.test(name)) return { error: 'name must be 3-16 letters, numbers or _' }
  if (slots.some(o => o !== s && o.name.toLowerCase() === name.toLowerCase())) return { error: 'there is already a bot with that name' }
  note(s, `renamed to ${name}`)
  s.name = name; s.password = '' // a password filled in for the old name doesn't belong to the new one
  const list = read(LIST, null)
  if (Array.isArray(list) && list[s.id - 1]) delete list[s.id - 1].password, writeList(list)
  saveLine(s)
  remember()
  return { ok: 'renamed. It registers as a new player' }
}

// .bot start/stop <number or all>
function pick (which) {
  if (which === 'all') return slots.filter(s => s.enabled || s.status !== 'off')
  return slots.filter(s => s.id === Number(which))
}
function startBot (which) {
  const list = closing ? [] : pick(which)
  for (const s of list) {
    s.stopped = false; s.leaving = false; s.away = false; s.leaveAt = 0; s.rested = false; s.fails = 0; s.until = 0; s.readyAt = 0; s.fast = false
    if (!s.enabled) { s.enabled = true; saveLine(s) } // so it comes back after a restart
    if (s.bot) continue
    s.status = 'waiting'
    if (which !== 'all') tryJoin(s) // asked for by number: no queue, join now
    else note(s, 'queued to join')
  }
  if (list.length) remember()
  return list
}
function stopBot (which) {
  const list = pick(which)
  for (const s of list) {
    const was = s.status
    s.stopped = true; s.status = 'stopped'; s.fast = false; s.again = false; s.leaving = false; s.away = false
    if (was !== 'stopped') note(s, 'stopped by you')
    drop(s)
  }
  if (list.length) remember()
  return list
}
// Stop all from bot control: they leave one at a time, like players do. Nothing new joins meanwhile
function stopSlow () {
  for (const s of pick('all')) {
    if (s.status !== 'online' || !s.bot) { stopBot(s.id); continue } // not in yet: just cancel
    s.stopped = true; s.leaving = true; s.fast = false; s.again = false
    note(s, 'will leave soon')
  }
  remember()
  if (!stopTimer) stopStep()
}
function stopStep () {
  stopTimer = null
  const queue = slots.filter(s => s.leaving && s.bot)
  if (!queue.length) return
  stopBot(queue[Math.floor(Math.random() * queue.length)].id)
  if (queue.length > 1) stopTimer = setTimeout(stopStep, rand(T.stopMin, T.stopMax))
}
function restartBot (id) {
  const s = slots.find(s => s.id === Number(id))
  if (!s) return
  if (!s.bot) return startBot(id)
  note(s, 'restarting')
  Object.assign(s, { again: true, stopped: false, leaving: false })
  drop(s)
}
// join with Start all and after a server restart, or not
function setAuto (id, on) {
  const s = slots.find(s => s.id === Number(id))
  if (!s) return
  s.enabled = !!on
  if (!s.bot && s.status !== 'stopped') s.status = on ? 'waiting' : 'off'
  saveLine(s)
}
// chat or a command from one or many bots, spread out so it isn't counted as spam
function say (ids, text) {
  text = String(text || '').trim().slice(0, 200)
  if (!text) return { error: 'type something first' }
  const list = slots.filter(s => ids.includes(s.id) && s.bot?.entity)
  list.forEach((s, n) => setTimeout(() => {
    if (!s.bot?.entity) return
    s.bot.chat(text)
    note(s, 'you said: ' + text.replace(/^\/(l|login|reg|register)\b.*/i, '/$1 ***'))
  }, n * rand(700, 1500)))
  return list.length ? { sent: list.length } : { error: 'none of those bots is in the server' }
}
function testProxy (name) {
  const p = proxies().find(p => p.name === name)
  if (!p) return { error: 'no such proxy' }
  return require('./proxy').test(p.url, server).then(ms => ({ ok: `${name} reaches the server in ${ms} ms` }), e => ({ error: `${name} failed: ${e.message}` }))
}
// the server is being stopped: leave one at a time, then call done. A second call forces it
function shutdown (done) {
  if (closing) {
    stopBot('all')
    setTimeout(done, 1500)
    return null
  }
  closing = true
  clearInterval(timer); clearTimeout(fastTimer)
  stopSlow()
  setInterval(() => { if (!slots.some(s => s.bot)) done() }, 500)
  return slots.filter(s => s.bot).length
}
function use (id) {
  if (!slots.some(s => s.id === Number(id))) return false
  chosen = Number(id)
  return true
}
function uptimeText (s) {
  if (!s.since) return ''
  const up = Math.floor((Date.now() - s.since) / 60000)
  return `${Math.floor(up / 1440)}d ${Math.floor(up / 60) % 24}h ${up % 60}m`
}
// why a bot is not in yet
function waitText (s) {
  if (s.status !== 'waiting') return ''
  const left = Math.ceil((s.readyAt - Date.now()) / 1000)
  if (left > 3600) return `again in ${Math.ceil(left / 3600)}h`
  if (left > 0) return `again in ${left}s`
  const busy = slots.find(o => o.status === 'joining')
  if (busy) return `in line, ${busy.name} is joining`
  const gap = Math.ceil((nextJoin - Date.now()) / 1000)
  return !s.fast && gap > 0 ? `in line, next join in ${gap}s` : 'in line'
}
function describe (s) {
  const wait = s.status === 'waiting' ? ` (${waitText(s)})` : ''
  const uptime = s.since ? ` up ${uptimeText(s)}` : ''
  const at = s.bot?.entity ? ` hp ${Math.round(s.bot.health)} at ${s.bot.entity.position.floored()}` : ''
  return `${s.id === chosen ? '>' : ' '} ${s.id}. ${s.name}: ${s.status}${s.proxy ? ' (proxy)' : ''}${wait}${uptime}${at}`
}
// everything bot control shows. Proxy passwords never leave the server
function panel () {
  return {
    bots: slots.map(s => ({ id: s.id, name: s.name, status: s.status, proxy: proxyName(s), wait: s.leaving ? 'leaving soon' : waitText(s), up: uptimeText(s), auto: s.enabled, hp: s.bot?.entity ? Math.round(s.bot.health) : null, at: s.bot?.entity ? String(s.bot.entity.position.floored()) : '', last: s.events[s.events.length - 1]?.text || '' })),
    settings: settings(),
    natural: { ...N, target: N.on ? target : 0 },
    ram: Math.round(process.memoryUsage().rss / 1048576),
    ramMax: Number(process.env.SERVER_MEMORY) || 0,
    mode: require('./modes').get(),
    server: server ? `${server.host}:${server.port}` : '',
    closing,
    stopping: slots.filter(s => s.leaving && s.bot).length,
    proxies: proxies().map(p => ({ name: p.name, address: p.url.replace(/\/\/.*@/, '//***@') }))
  }
}
const events = id => id ? slots.find(s => s.id === Number(id))?.events || [] : activity

module.exports = {
  start, startBot, startAll, stopBot, stopSlow, shutdown, restartBot, setAuto, say, testProxy, setSettings, setNatural, addMany, renameBot, addBot, setProxy, addProxy, removeProxy, assignProxy, panel, events, use, describe, T,
  list: () => slots,
  selected: () => slots.find(s => s.id === chosen),
  main: () => slots[0],
  stop: () => { clearInterval(timer); clearTimeout(fastTimer); clearTimeout(stopTimer) }
}

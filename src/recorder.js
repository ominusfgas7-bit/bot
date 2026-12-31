// Client training: writes down what a real Minecraft client sends, next to what the bot sends, to compare.
// The player joins through the bot control port; bytes are forwarded untouched and only read on the side.
const net = require('net')
const zlib = require('zlib')
const fs = require('fs')
const path = require('path')
const mc = require('minecraft-protocol')
const { log } = require('./util')

const DIR = path.join(__dirname, '../data')
const MINUTES = 60
// every packet is saved with everything in it. Only typed chat and commands are blanked,
// because that is where /login and /register passwords are
const PRIVATE = /^chat/
let timer = null, files = null, session = null

const plain = (key, v) => typeof v === 'bigint' ? String(v) : v?.type === 'Buffer' ? Buffer.from(v.data).toString('base64') : v
function blank (name, params) {
  if (!PRIVATE.test(name)) return params
  const text = String(params?.command ?? params?.message ?? '')
  return { hidden: name.includes('command') ? text.split(' ')[0] : true }
}
function writer (file) {
  const out = fs.createWriteStream(path.join(DIR, file))
  const start = Date.now()
  return {
    add (name, params, state = 'play') {
      let body = ''
      try { body = JSON.stringify(blank(name, params), plain) } catch {}
      out.write(`${Date.now() - start} ${state === 'play' ? '' : state + ':'}${name} ${body}\n`)
    },
    end: () => out.end()
  }
}

function readVarInt (buf, at) {
  let value = 0
  for (let i = 0; i < 5; i++) {
    if (at + i >= buf.length) return null
    value |= (buf[at + i] & 0x7f) << (7 * i)
    if (!(buf[at + i] & 0x80)) return { value, size: i + 1 }
  }
  return null
}

// cuts a byte stream into packets, undoing compression once the server has switched it on
function splitter (link, onPacket) {
  let pending = Buffer.alloc(0)
  return chunk => {
    pending = Buffer.concat([pending, chunk])
    for (;;) {
      const length = readVarInt(pending, 0)
      if (!length || pending.length < length.size + length.value) return
      let packet = pending.subarray(length.size, length.size + length.value)
      pending = pending.subarray(length.size + length.value)
      try {
        if (link.compressed) {
          const full = readVarInt(packet, 0)
          packet = packet.subarray(full.size)
          if (full.value) packet = zlib.inflateSync(packet)
        }
        onPacket(packet)
      } catch {}
    }
  }
}

function pipe (client, first, { target, version, name }, out, watch) {
  const link = { compressed: false, state: 'handshaking' }
  const parsers = {}
  const parse = (packet, fromClient) => {
    const key = link.state + fromClient
    parsers[key] ||= mc.createDeserializer({ state: link.state, isServer: fromClient, version, noErrorLogging: true })
    return parsers[key].parsePacketBuffer(packet).data
  }
  const upstream = net.connect(target.port, target.host)
  let refused = false, joined = false
  const fromClient = splitter(link, packet => {
    const { name: type, params } = parse(packet, true)
    if (link.state === 'handshaking') { link.state = params.nextState === 1 ? 'status' : 'login'; return }
    // only the player named in bot control gets through: this port is public
    if (type === 'login_start') {
      if (String(params.username).toLowerCase() !== name.toLowerCase()) refused = true
      else { joined = true; watch.joined() }
    }
    out.add(type, params, link.state)
    if (link.state === 'play') watch.packet(type, params)
    if (type === 'login_acknowledged' || type === 'configuration_acknowledged') link.state = 'configuration'
    else if (type === 'finish_configuration') link.state = 'play'
  })
  const fromServer = splitter(link, packet => {
    if (link.state !== 'login') return
    const { name: type, params } = parse(packet, false)
    if (type === 'compress' && params.threshold >= 0) link.compressed = true
    // before 1.20.2 there is no configuration step: play starts right after login
    if (type === 'success' && !require('minecraft-data')(version).supportFeature('hasConfigurationState')) link.state = 'play'
  })
  const close = () => { client.destroy(); upstream.destroy() }
  client.once('close', () => { if (joined) watch.connected = false })
  const forward = data => {
    fromClient(data)
    if (refused) return close()
    upstream.write(data)
  }
  upstream.on('data', data => { fromServer(data); client.write(data) })
  for (const s of [client, upstream]) { s.on('error', close); s.on('close', close) }
  forward(first)
  client.on('data', forward)
  client.resume()
  return close
}

// ---------- what the player has done so far, and the numbers for the report
function watcher (inWater) {
  const seen = { walk: false, sprint: false, jump: false, sneak: false, up: false, down: false, water: false, ride: false }
  const counts = {}, jumps = [], speeds = { walk: [], sprint: [] }
  let last = null, keys = {}, floor = null, peak = null, started = 0
  return {
    seen, counts, jumps, speeds,
    connected: false,
    seconds: () => started ? Math.round((Date.now() - started) / 1000) : 0,
    joined () { this.connected = true },
    packet (name, p) {
      started ||= Date.now()
      counts[name] = (counts[name] || 0) + 1
      if (name === 'player_input') {
        keys = p.inputs || {}
        if (keys.sneak || keys.shift) seen.sneak = true
      }
      if (name === 'vehicle_move' || name === 'steer_boat' || name === 'paddle_boat' || name === 'steer_vehicle') seen.ride = true
      if (name !== 'position' && name !== 'position_look') return
      const now = { x: p.x, y: p.y, z: p.z, ground: p.flags?.onGround ?? p.onGround, at: Date.now() }
      if (inWater(now)) seen.water = true
      if (last) {
        const flat = Math.hypot(now.x - last.x, now.z - last.z), dy = now.y - last.y
        if (flat > 3 || Math.abs(dy) > 3) { last = now; floor = peak = null; return } // teleport
        if (flat > 0.05) {
          seen.walk = true
          if (keys.sprint) seen.sprint = true
          if (last.ground && now.ground && Math.abs(dy) < 0.001) speeds[keys.sprint ? 'sprint' : 'walk'].push(flat)
        }
        // stairs and slabs: up or down while staying on the ground
        if (!keys.jump && flat > 0.02 && Math.abs(dy) >= 0.4 && Math.abs(dy) <= 0.65) seen[dy > 0 ? 'up' : 'down'] = true
        if (last.ground && !now.ground && dy > 0.3) { floor = last.y; peak = now.y; seen.jump = true }
        if (floor !== null) {
          peak = Math.max(peak, now.y)
          if (now.ground) { jumps.push(peak - floor); floor = peak = null }
        }
      }
      last = now
    }
  }
}

const middle = list => list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : null
const show = v => v === null ? 'not measured' : v.toFixed(3)
function report (watch, botCounts, botSeconds) {
  const s = watch.seconds() || 1
  const rate = (counts, name, seconds) => ((counts[name] || 0) / seconds).toFixed(2)
  const names = [...new Set([...Object.keys(watch.counts), ...Object.keys(botCounts)])].sort()
  const missing = names.filter(n => watch.counts[n] && !botCounts[n])
  return [
    'CLIENT TRAINING REPORT',
    `your client: ${s}s recorded. bot: ${botSeconds ? botSeconds + 's recorded' : 'was not online, nothing to compare'}`,
    `did: ${Object.entries(watch.seen).filter(e => e[1]).map(e => e[0]).join(', ') || 'nothing'}`,
    `walk speed per tick: ${show(middle(watch.speeds.walk))}   sprint: ${show(middle(watch.speeds.sprint))}`,
    `jump height: ${show(middle(watch.jumps))} from ${watch.jumps.length} jumps`,
    '',
    `packets your client sent that the bot never did: ${missing.join(', ') || 'none'}`,
    '',
    'packets per second (you | bot)',
    ...names.map(n => `  ${n}: ${rate(watch.counts, n, s)} | ${botSeconds ? rate(botCounts, n, botSeconds) : '-'}`)
  ].join('\n') + '\n'
}

function stop () {
  if (!session) return false
  clearTimeout(timer)
  for (const close of session.closes) close()
  files.client.end(); files.bot.end()
  const { watch, botCounts, botFrom } = session
  const text = report(watch, botCounts, botFrom ? Math.max(1, Math.round((Date.now() - botFrom) / 1000)) : 0)
  if (watch.seconds()) fs.writeFileSync(path.join(DIR, 'training-report.txt'), text)
  files = session = null
  log('record', watch.seconds() ? 'stopped. the report is in bot control, Train tab' : 'stopped, nothing was recorded')
  return true
}

function start ({ name, target, version, inWater = () => false }) {
  if (session) return { error: 'already recording' }
  name = String(name || '').trim()
  if (!/^\w{3,16}$/.test(name)) return { error: 'type your Minecraft name first' }
  fs.mkdirSync(DIR, { recursive: true })
  files = { client: writer('client-packets.log'), bot: writer('bot-packets.log') }
  session = { name, target, version, watch: watcher(inWater), botCounts: {}, botFrom: 0, closes: new Set(), until: Date.now() + MINUTES * 60000 }
  timer = setTimeout(stop, MINUTES * 60000)
  log('record', `waiting for ${name}: join this server's bot control address with Minecraft ${version}`)
  return { ok: 'recording. Join with Minecraft now' }
}
// a Minecraft connection arrived on the bot control port
function accept (socket, first) {
  if (!session || session.closes.size >= 3) return socket.destroy() // only while recording
  const { closes, watch } = session
  const close = pipe(socket, first, session, files.client, watch)
  closes.add(close)
  socket.once('close', () => closes.delete(close))
}
function status () {
  let text = ''
  try { text = fs.readFileSync(path.join(DIR, 'training-report.txt'), 'utf8') } catch {}
  return {
    on: !!session,
    name: session?.name || '',
    left: session ? Math.max(0, Math.round((session.until - Date.now()) / 1000)) : 0,
    connected: !!session?.watch.connected,
    seen: session?.watch.seen || null,
    report: session ? '' : text
  }
}

// copy what the bot itself sends while a recording runs
function tap (bot) {
  const write = bot._client.write
  bot._client.write = function (name, params) {
    if (session && bot._client.state === 'play') {
      session.botFrom ||= Date.now()
      session.botCounts[name] = (session.botCounts[name] || 0) + 1
      files.bot.add(name, params)
    }
    return write.call(this, name, params)
  }
}
const FILES = { client: 'client-packets.log', bot: 'bot-packets.log', report: 'training-report.txt' }
const file = which => FILES[which] && path.join(DIR, FILES[which])
module.exports = { start, stop, accept, status, tap, file }

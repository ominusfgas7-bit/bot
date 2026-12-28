// `.record` writes down what a real Minecraft client sends, next to what the bot sends, to compare.
// The player joins through this pass-through; bytes are forwarded untouched and only read on the side.
const net = require('net')
const zlib = require('zlib')
const fs = require('fs')
const path = require('path')
const mc = require('minecraft-protocol')
const { log } = require('./util')

const DIR = path.join(__dirname, '../data')
const MINUTES = 5
// only these are saved with their contents. Everything else (chat, /login password) is saved by name only
const DETAIL = new Set(['position', 'position_look', 'look', 'flying', 'player_input', 'entity_action', 'arm_animation',
  'use_entity', 'attack', 'block_dig', 'block_place', 'use_item', 'held_item_slot', 'teleport_confirm', 'player_loaded', 'tick_end'])
let server = null, timer = null, files = null, onStop = null

function writer (file) {
  const out = fs.createWriteStream(path.join(DIR, file))
  const start = Date.now()
  let lines = 0
  return {
    add (name, params) {
      if (lines++ > 40000) return
      const detail = DETAIL.has(name) ? ' ' + JSON.stringify(params, (k, v) => typeof v === 'bigint' ? String(v) : v) : ''
      out.write(`${Date.now() - start} ${name}${detail}\n`)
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

function pipe (client, target, version, out) {
  const link = { compressed: false, state: 'handshaking' }
  const parsers = {}
  const parse = (packet, fromClient) => {
    const key = link.state + fromClient
    parsers[key] ||= mc.createDeserializer({ state: link.state, isServer: fromClient, version, noErrorLogging: true })
    return parsers[key].parsePacketBuffer(packet).data
  }
  const upstream = net.connect(target.port, target.host)
  const fromClient = splitter(link, packet => {
    const { name, params } = parse(packet, true)
    if (link.state === 'handshaking') { link.state = params.nextState === 1 ? 'status' : 'login'; return }
    if (link.state === 'play') out.add(name, params)
    if (name === 'login_acknowledged' || name === 'configuration_acknowledged') link.state = 'configuration'
    else if (name === 'finish_configuration') link.state = 'play'
  })
  const fromServer = splitter(link, packet => {
    if (link.state !== 'login') return
    const { name, params } = parse(packet, false)
    if (name === 'compress' && params.threshold >= 0) link.compressed = true
  })
  client.on('data', data => { fromClient(data); upstream.write(data) })
  upstream.on('data', data => { fromServer(data); client.write(data) })
  const close = () => { client.destroy(); upstream.destroy() }
  for (const s of [client, upstream]) { s.on('error', close); s.on('close', close) }
  return close
}

function stop () {
  if (!files) return false
  clearTimeout(timer)
  server.closeAll()
  server.close()
  files.client.end(); files.bot.end()
  files = server = null
  log('record', 'stopped. send me data/client-packets.log and data/bot-packets.log')
  onStop?.()
  return true
}

function start ({ port, target, version, done }) {
  if (files) return log('record', 'already recording')
  fs.mkdirSync(DIR, { recursive: true })
  files = { client: writer('client-packets.log'), bot: writer('bot-packets.log') }
  onStop = done
  let close = null
  server = net.createServer(socket => {
    if (close) return socket.destroy() // one player at a time
    log('record', 'your client connected, now walk, jump, sprint, hit and mine for a minute')
    close = pipe(socket, target, version, files.client)
    socket.on('close', () => { close = null; log('record', 'your client left') })
  })
  server.closeAll = () => close?.()
  server.on('error', e => { log('record', 'could not start: ' + e.message); stop() })
  server.listen(port, '0.0.0.0', () => log('record', `join <this server's ip>:${port} with Minecraft ${version}. Stops in ${MINUTES} minutes or with .record off`))
  timer = setTimeout(stop, MINUTES * 60000)
}

// copy what the bot itself sends while a recording runs
function tap (bot) {
  const write = bot._client.write
  bot._client.write = function (name, params) {
    if (files && bot._client.state === 'play') files.bot.add(name, params)
    return write.call(this, name, params)
  }
}
module.exports = { start, stop, tap }

// the console: commands, and game chat once .chat is on
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const { log } = require('./util')
const { state, save } = require('./memory/stateManager')
const modes = require('./modes')
const fleet = require('./fleet')

const HELP = `commands:
  .status            all bots and what they do
  stop               bots leave one by one, then exit (twice: at once)
  .startall          start every enabled bot, 1-10s apart
  .proxy <socks5://user:pass@host:port>  for the bots marked "proxy": true
  .bot start 2       start a bot (or: all)
  .bot stop 2        stop a bot (or: all)
  .bot use 2         which bot you type as and see on the web page
  .chat              show game chat and allow typing. Again to lock it
  .clear             clear and show the endpoint
  .mode 1 | 2 | 3    bot 1: pvp practice, afk, survival
  .practice pvp 30   practice with a radius  (.practice off)
  .mine oak_log 8    .house  .cancel   (bot 1)
  .web <password>    turn on the web page
  .record            compare packets with your own client  (.record off)
  .logs              show everything, for finding problems
  .resetlogin        forget the saved /login password
  .drive <url> <pw>  .login  .googleclient <id> <secret>  .ai <key> <model>`

// the screen people see: just the endpoint panel, redrawn every 2 minutes
const started = Date.now()
let publicIp = process.env.SERVER_IP && process.env.SERVER_IP !== '0.0.0.0' ? process.env.SERVER_IP : null
let redraw = null
function panel () {
  const port = process.env.WEB_PORT || process.env.SERVER_PORT || 8080
  const min = Math.floor((Date.now() - started) / 60000)
  process.stdout.write('\x1b[2J\x1b[3J\x1b[H')
  const line = '=================================================='
  console.log([
    line,
    '  Soldan AI  |  API server',
    `  endpoint : http://${publicIp || '<server-ip>'}:${port}`,
    `  status   : online   uptime ${Math.floor(min / 1440)}d ${Math.floor(min / 60) % 24}h ${min % 60}m`,
    line
  ].join('\n'))
}
function later (ms) {
  clearTimeout(redraw)
  redraw = setTimeout(() => { panel(); later(120000) }, ms)
}
function screen () { panel(); later(120000) }
async function boot () {
  if (!publicIp) {
    try {
      const res = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(4000) })
      const text = (await res.text()).trim()
      if (res.ok && /^[\d.]{7,15}$/.test(text)) publicIp = text
    } catch {}
  }
  screen()
}

readline.createInterface({ input: process.stdin }).on('line', line => {
  const text = line.trim()
  if (!text || modes.command(text)) return
  if (text === '.stop' || ((text === 'stop' || text === 'end') && !log.chat)) return process.emit('stopbots')
  if (text === '.help') return log('help', HELP)
  if (text === '.clear') return screen()
  if (text.startsWith('.proxy')) {
    const url = text.split(/\s+/)[1]
    if (!url) return log('console', 'use: .proxy socks5://user:password@host:port')
    try { return log('console', `proxy saved for ${fleet.setProxy(url)} bots. Restart to move bots already in`) } catch (e) { return log('console', 'that proxy address is wrong: socks5://user:password@host:port') }
  }
  if (text === '.startall') {
    const list = fleet.startAll()
    return log('console', list.length ? `starting ${list.length} bots, 1-10 seconds apart` : 'every enabled bot is already in')
  }
  if (text === '.chat') {
    log.chat = !log.chat
    return log('console', log.chat ? `chat on: you are typing as ${fleet.selected()?.name}. .chat to turn off` : 'chat off')
  }
  if (text === '.logs') { log.all = !log.all; return log('console', log.all ? 'showing everything' : 'quiet again') }
  if (text === '.status') { status(); return later(20000) } // back to the panel after 20s
  if (text.startsWith('.bot')) {
    const [, what, which] = text.split(/\s+/)
    if (what === 'use') return log('console', fleet.use(which) ? `now using ${fleet.selected().name}` : 'no such bot, use 1 to 250')
    if ((what !== 'start' && what !== 'stop') || !which) return log('console', 'use: .bot start|stop <1-250 or all>  or  .bot use <1-250>')
    const list = what === 'start' ? fleet.startBot(which) : fleet.stopBot(which)
    if (!list.length) return log('console', 'no such bot, use 1 to 250 or all')
    return log('console', `${what === 'start' ? (which === 'all' ? 'queued to join' : 'joining now') : 'stopped'}: ${list.map(s => s.name).join(', ')}`)
  }
  if (text.startsWith('.googleclient ')) {
    const [, id, secret] = text.split(/\s+/)
    if (!secret) return log('console', 'use: .googleclient <client-id> <client-secret>')
    require('./ai/googleLogin').setClient(id, secret)
    return log('console', 'saved, now type .login')
  }
  if (text === '.login') {
    const drive = require('./ai/driveBackup')
    return require('./ai/googleLogin').login().then(account => {
      if (!account) return
      log('drive', `signed in, ${drive.addAccount(account)} drive(s)`)
      return drive.upload()
    }).catch(e => log('drive', 'login failed: ' + e.message))
  }
  // .drive <web app url> <secret> turns on Google Drive backup
  if (text.startsWith('.drive')) {
    const [, url, secret] = text.split(/\s+/)
    const drive = require('./ai/driveBackup')
    if (url && secret) log('console', `drive saved, ${drive.setup(url, secret)} total`)
    else if (url) return log('console', 'use: .drive <url> <secret>')
    return drive.upload().then(() => log('console', 'drive checked'))
  }
  if (text.startsWith('.web ')) {
    const pw = text.slice(5).trim()
    if (pw.length < 8) return log('console', 'use a password with at least 8 characters')
    require('./web/server').setPassword(pw)
    return log('console', 'web control ready')
  }
  // .record captures a real client's packets to compare with the bot's
  if (text.startsWith('.record')) {
    const recorder = require('./recorder')
    const web = require('./web/server')
    if (text === '.record off') return recorder.stop() || log('console', 'not recording')
    const cfg = require('./config.json').server
    web.stop()
    return recorder.start({
      port: Number(process.env.SERVER_PORT || 8080),
      target: { host: process.env.MC_HOST || cfg.host, port: Number(process.env.MC_PORT || cfg.port) },
      version: process.env.MC_VERSION || cfg.version,
      done: web.start
    })
  }
  // .ai <key> <model> saves the AI settings without editing files
  if (text.startsWith('.ai ')) {
    const [, key, model] = text.split(/\s+/)
    if (!key || !model) return log('console', 'use: .ai <api-key> <model>')
    fs.mkdirSync(path.join(__dirname, '../data'), { recursive: true })
    fs.writeFileSync(path.join(__dirname, '../data/ai.json'), JSON.stringify({ key, model }))
    return log('console', 'AI settings saved, restart the bot')
  }
  if (text.startsWith('.practice')) {
    const [, mode, radius] = text.split(/\s+/)
    if (mode !== 'pvp' && mode !== 'off') return log('console', 'use: .practice pvp [radius]  or  .practice off')
    return modes.set(mode === 'pvp' ? 'practice' : 'survival', Math.min(Math.max(Number(radius) || 100, 3), 128))
  }
  if (text === '.resetlogin') { delete state.password; save(); return log('console', 'saved password deleted') }
  if (/^\.(mine|house|cancel)\b/.test(text)) return log('console', fleet.main()?.ctx?.jobs?.request(text.slice(1)) || 'bot 1 is not ready')
  if (text.startsWith('.')) return log('console', 'unknown command, type .help')
  if (!log.chat) return log('console', 'chat is off. Type .chat first, or .help')
  const { bot, ctx } = fleet.selected() || {}
  if (!bot?.entity) return log('console', 'that bot is not in the server right now')
  if (/^\/(rtp|home|spawn|tpa|tpaccept|warp|back)\b/.test(text)) ctx.hold?.(10000)
  bot.chat(text) // plain text = chat, /something = command run as the bot
})

function status () {
  log('console', 'bots:\n' + fleet.list().filter(s => s.status !== 'off').map(fleet.describe).join('\n'))
  const { bot, ctx } = fleet.main() || {}
  if (!bot?.entity || !ctx?.inv) return
  const target = ctx.combat?.target
  const doing = target ? `fighting ${target.username || target.name}` : ctx.current || 'starting'
  const bag = ctx.inv.items().map(i => `${i.name}x${i.count}`).join(', ') || 'empty'
  log('console', `bot 1: ${doing} | food ${bot.food} | ${bag}`)
}

function attach (bot, ctx) {
  modes.attach(bot, ctx)
  // prints only when the task changes
  ctx.task = name => { if (ctx.current !== name) { ctx.current = name; log('task', name) } }
  const where = () => bot.entity ? String(bot.entity.position.floored()) : '?'
  let health = 20
  bot.on('death', () => log('bot', `died at ${where()}, respawning`))
  bot.on('health', () => {
    if (bot.health < health) log.file('damage', `-${(health - bot.health).toFixed(1)} hp now ${bot.health.toFixed(1)} at ${where()} task ${ctx.current}`)
    health = bot.health
  })
  bot.on('playerCollect', (who, item) => { if (who === bot.entity) log.file('pickup', item.getDroppedItem?.()?.name || 'item') })
  bot.on('kicked', reason => log.file('kick', JSON.stringify(reason)))
}
module.exports = attach
module.exports.boot = boot

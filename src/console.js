// console <-> game: typed lines go to chat, server chat and bot status show in the console
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const { log } = require('./util')
const { state, save } = require('./memory/stateManager')

let bot = null, ctx = null
let practice = 0 // pvp practice radius, 0 = off. Survives reconnects, not restarts

readline.createInterface({ input: process.stdin }).on('line', line => {
  const text = line.trim()
  if (!text) return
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
  if (!bot?.entity) return log('console', 'bot is not in the server right now')
  if (text.startsWith('.practice')) {
    const [, mode, radius] = text.split(/\s+/)
    if (mode !== 'pvp' && mode !== 'off') return log('console', 'use: .practice pvp [radius]  or  .practice off')
    practice = ctx.practice = mode === 'pvp' ? Math.min(Math.max(Number(radius) || 100, 3), 128) : 0
    ctx.combat.end(); ctx.interrupt(); bot.clearControlStates()
    return log('console', practice ? `pvp practice on: attacking any player within ${practice} blocks` : 'practice off, back to normal')
  }
  if (text === '.status') return status()
  if (text === '.resetlogin') { delete state.password; save(); return log('console', 'saved password deleted') }
  if (/^\.(mine|house|cancel)\b/.test(text)) return log('console', ctx.jobs?.request(text.slice(1)) || 'try .mine oak_log 10 or .house')
  if (/^\/(rtp|home|spawn|tpa|tpaccept|warp|back)\b/.test(text)) ctx.hold?.(10000)
  bot.chat(text) // plain text = chat, /something = command run as the bot
})

function status () {
  if (!bot?.entity || !ctx?.inv) return
  const p = bot.entity.position.floored()
  const target = ctx.combat?.target
  const doing = target ? `fighting ${target.username || target.name}` : ctx.current || 'starting'
  const bag = ctx.inv.items().map(i => `${i.name}x${i.count}`).join(', ') || 'empty'
  log('status', `${doing} | hp ${Math.round(bot.health)} food ${bot.food} | at ${p.x} ${p.y} ${p.z} | ${bag}`)
}
setInterval(status, 15000)

module.exports = (newBot, newCtx) => {
  bot = newBot; ctx = newCtx
  ctx.practice = practice
  // prints only when the task changes
  ctx.task = name => { if (ctx.current !== name) { ctx.current = name; log('task', name) } }
  bot.on('messagestr', (message, position) => { if (position !== 'game_info' && message.trim()) log('chat', message) })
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

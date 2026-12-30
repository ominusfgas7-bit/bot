require('./collisionFix') // has to load before mineflayer
const mineflayer = require('mineflayer')
const cfg = require('./config.json')
const { log } = require('./util')
const stats = require('./memory/combatStatistics')

// env vars override config.json so you never need to commit your server address
const server = {
  ...cfg.server,
  host: process.env.MC_HOST || cfg.server.host,
  port: Number(process.env.MC_PORT || cfg.server.port),
  username: process.env.MC_USERNAME || cfg.server.username,
  version: process.env.MC_VERSION || cfg.server.version
}
log.setLevel(cfg.logLevel)
const fleet = require('./fleet')

// bot 1: the full bot. fleet.js decides when it joins
function createMain (options) {
  const bot = mineflayer.createBot(options)
  const ctx = { cfg }
  let brain = null

  ctx.nav = require('./navigation/pathfinding')(bot)
  bot.loadPlugin(require('mineflayer-tool').plugin)
  bot.loadPlugin(require('mineflayer-collectblock').plugin)

  require('./fixes')(bot)
  require('./inputPacket')(bot)
  require('./vanillaMovement')(bot)
  require('./recorder').tap(bot) // after the fixes, so it sees what is really sent
  require('./auth')(bot)
  require('./console')(bot, ctx)

  bot.once('spawn', async () => {
    log('bot', `spawned on ${bot.version}`)
    await bot.waitForTicks(40).catch(() => {})
    ctx.nav.setup()
    ctx.inv = require('./inventory/inventoryManager')(bot)
    ctx.equip = require('./inventory/equipmentManager')(bot, ctx.inv)
    ctx.threats = require('./ai/threatDetection')(bot, ctx)
    ctx.strategy = require('./ai/strategyManager')(bot, ctx)
    ctx.mining = require('./survival/mining')(bot, ctx)
    ctx.craft = require('./survival/crafting')(bot, ctx)
    ctx.food = require('./survival/foodManagement')(bot, ctx)
    ctx.shelter = require('./survival/shelter')(bot, ctx)
    ctx.explore = require('./navigation/exploration')(bot, ctx.nav, cfg.features)
    ctx.gather = require('./survival/resourceGathering')(bot, ctx)
    ctx.enchant = require('./progression/enchantments')(bot, ctx)
    ctx.nether = require('./progression/netherProgression')(bot, ctx)
    ctx.base = require('./progression/homeBase')(bot, ctx)
    ctx.trial = require('./progression/trialChamber')(bot, ctx)
    ctx.farm = require('./survival/farming')(bot, ctx)
    require('./survival/clutch')(bot, ctx)
    ctx.gear = require('./progression/gearProgression')(bot, ctx)
    ctx.ranged = require('./combat/rangedCombat')(bot, ctx)
    ctx.combat = require('./combat/combatEngine')(bot, ctx)
    if (cfg.features.ai) require('./ai/fightNet')(bot, ctx) // self training, off unless features.ai
    brain = require('./ai/decisionEngine')(bot, ctx)
    ctx.jobs = require('./extras/jobs')(bot, ctx)
    ctx.human = require('./extras/human')(bot, ctx)
    ctx.plus = require('./extras/survivalPlus')(bot, ctx)
    if (cfg.features.ai) { // job picking "AI": an LLM with an API key, otherwise the built-in rules
      const ai = require('./aiChat').settings()
      if (ai.key && ai.model) require('./extras/aiBrain')(bot, ctx)
      else require('./extras/localBrain')(bot, ctx)
    }
  })

  // self defence: only target a player who swung right next to us as we got hurt
  const swings = {}
  let health = 20
  bot.on('entitySwingArm', e => { if (e.type === 'player') swings[e.username] = Date.now() })
  bot.on('health', () => { if (bot.health < health) stats.hurt(health - bot.health); health = bot.health })
  bot.on('entityHurt', e => {
    if (e !== bot.entity || !ctx.combat || ctx.afk) return
    const hit = Object.values(bot.players).find(p => p.entity && p.username !== bot.username &&
      !ctx.threats.isFriend(p.username) && Date.now() - (swings[p.username] || 0) < 400 &&
      ctx.threats.dist(p.entity) < 4)
    if (!hit) {
      // a mob: close ones first, otherwise whoever could have shot it
      const near = ctx.threats.mobs(6)[0] || ctx.threats.mobs(24).find(m => /skeleton|stray|bogged|pillager|blaze|ghast|witch|drowned|breeze/.test(m.name))
      if (near && ctx.combat.target?.type !== 'player') { near.ignoreUntil = 0; ctx.combat.engage(near, 'attacked me') }
      return
    }
    ctx.combat.engage(hit.entity, 'attacked me')
    // jump reset: jumping as the hit lands cuts knockback
    if (bot.entity.onGround) { bot.setControlState('jump', true); setTimeout(() => bot.setControlState('jump', false), 100) }
  })

  bot.on('chat', (user, msg) => {
    if (user === bot.username || !brain || ctx.afk) return
    const cmd = msg.trim().toLowerCase()
    const owner = cfg.owners.includes(user)
    const entity = bot.players[user]?.entity
    if (cmd === '!status') {
      bot.chat(`hp ${Math.round(bot.health)} food ${bot.food} W${stats.stats.wins}/L${stats.stats.losses} pick ${ctx.inv.best('pickaxe')?.name || 'none'}`)
    } else if (cmd === '!duel' && entity) {
      ctx.combat.engage(entity, 'duel')
    } else if (cmd === '!gg') {
      if (ctx.combat.target?.username === user) ctx.combat.end()
    } else if (owner && cmd === '!stop') {
      bot.chat(brain.pause() ? 'ok chilling' : 'back to grinding')
    } else if (owner && /^!(mine|house|cancel)\b/.test(cmd)) {
      bot.chat(ctx.jobs.request(cmd.slice(1)) || 'try !mine oak_log 10 or !house')
    } else if (owner && cmd === '!follow' && entity) {
      brain.follow(entity)
    } else if (owner && cmd === '!sethome' && entity) {
      brain.setHome(entity.position); bot.chat('home set')
    }
  })

  bot.on('kicked', reason => log('bot', 'kicked: ' + JSON.stringify(reason)))
  bot.on('error', e => log('bot', 'error: ' + e.message))
  bot.once('end', () => {
    brain?.stop()
    log('bot', 'disconnected')
  })
  return { bot, ctx }
}

process.on('unhandledRejection', e => { log('bot', 'unhandled: ' + e.message); log.file('stack', e.stack) })
process.on('uncaughtException', e => { log('bot', 'crash: ' + e.message); log.file('stack', e.stack); process.exit(1) })
// Pterodactyl's Stop button: bots leave one by one first. Press it again to force it
let pressed = 0
function shutdown () {
  if (Date.now() - pressed < 1500) return // the same press can arrive twice
  pressed = Date.now()
  const left = fleet.shutdown(() => process.exit(0))
  if (left === null) log('console', 'forcing: disconnecting every bot')
  else log('console', `stopping: ${left} bot(s) leave one at a time. Press Stop again to force it`)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('stopbots', shutdown) // "stop" typed in the console

function start () {
  log.all = false
  fleet.start(server, createMain)
  require('./web/server').start()
  require('./console').boot()
}
// the bots only join once a Google Drive works (turn off with features.requireDrive: false)
async function gate () {
  require('./console')
  if (!cfg.features.ai || cfg.features.requireDrive === false) return start() // the drive only stores AI training
  const drive = require('./ai/driveBackup')
  const google = require('./ai/googleLogin')
  while (!await drive.check()) {
    log.all = true // the sign-in link has to be visible
    log('drive', 'no working Google Drive, bots stay offline')
    const account = await google.login().catch(e => { log('drive', 'login failed: ' + e.message); return null })
    if (account) drive.addAccount(account)
    else await new Promise(resolve => setTimeout(resolve, 30000))
  }
  start()
}
gate()

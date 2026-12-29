const mineflayer = require('mineflayer')
const cfg = require('./config.json')
const { log, rand } = require('./util')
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
let wait = 10000

function start () {
  const bot = mineflayer.createBot(server)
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
    wait = 10000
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
    ctx.explore = require('./navigation/exploration')(bot, ctx.nav, cfg.features.loot)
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
    require('./ai/fightNet')(bot, ctx)
    require('./web/server').attach(bot, ctx)
    brain = require('./ai/decisionEngine')(bot, ctx)
    ctx.jobs = require('./extras/jobs')(bot, ctx)
    ctx.human = require('./extras/human')(bot, ctx)
    ctx.plus = require('./extras/survivalPlus')(bot, ctx)
    require('./aiChat')(bot, ctx)
    // with an API key: LLM. Without: the built-in offline brain
    const ai = require('./aiChat').settings()
    if (ai.key && ai.model) require('./extras/aiBrain')(bot, ctx)
    else require('./extras/localBrain')(bot, ctx)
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
      bot.chat(`1v1 ${user}, gl`); ctx.combat.engage(entity, 'duel')
    } else if (cmd === '!gg') {
      if (ctx.combat.target?.username === user) { ctx.combat.end(); bot.chat('gg') }
    } else if (/^(hi|hello|yo|hey)\b/.test(cmd)) {
      setTimeout(() => bot.chat(`yo ${user}`), rand(1200, 3000))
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
    log('bot', `disconnected, retry in ${wait / 1000}s`)
    setTimeout(start, wait)
    wait = Math.min(wait * 2, 120000)
  })
}

process.on('unhandledRejection', e => { log('bot', 'unhandled: ' + e.message); log.file('stack', e.stack) })
process.on('uncaughtException', e => { log('bot', 'crash: ' + e.message); log.file('stack', e.stack); process.exit(1) })
// the bot only joins once a Google Drive works (turn off with features.requireDrive: false)
async function gate () {
  if (cfg.features.requireDrive === false) return start()
  require('./console') // so .login and .googleclient work before joining
  const drive = require('./ai/driveBackup')
  const google = require('./ai/googleLogin')
  while (!await drive.check()) {
    log('drive', 'no working Google Drive, bot stays offline')
    const account = await google.login().catch(e => { log('drive', 'login failed: ' + e.message); return null })
    if (account) drive.addAccount(account)
    else await new Promise(resolve => setTimeout(resolve, 30000))
  }
  log('drive', 'Google Drive ok, joining')
  start()
}
gate()

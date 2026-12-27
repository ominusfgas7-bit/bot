const { sleep, rand, log } = require('../util')
const { state, save, flat } = require('../memory/stateManager')

module.exports = (bot, ctx) => {
  let alive = true, paused = false, following = null, generation = 0, stepGen = 0, fleeing = false, lastFlee = 0, holdUntil = 0, lastHungry = 0

  ctx.interrupted = () => stepGen !== generation
  ctx.interrupt = () => {
    generation++
    bot.collectBlock.cancelTask().catch(() => {})
    bot.stopDigging()
    ctx.nav.stop()
  }

  // priority 1: threats (checked 4x a second, interrupts anything below)
  ctx.hold = ms => { holdUntil = Date.now() + ms; ctx.combat.end(); ctx.interrupt(); ctx.task('standing still for teleport') }
  function watch () {
    if (!bot.entity || bot.isSleeping || Date.now() < holdUntil) return
    const { threats, combat } = ctx
    const creeper = threats.mobs(4).find(e => e.name === 'creeper')
    if (creeper && bot.health < 14) { ctx.interrupt(); combat.end(); return ctx.nav.flee(creeper.position) }
    if (combat.target?.type === 'player') return
    const enemy = threats.enemies(16)[0]
    if (enemy && !paused) return combat.engage(enemy, 'enemy list')
    // any stranger in range: drop everything and sprint away (unless they already attacked)
    const stranger = ctx.cfg.avoidPlayers && !paused && !following && threats.strangers(ctx.cfg.avoidRadius)[0]
    if (stranger) {
      if (!fleeing) { fleeing = true; ctx.interrupt(); combat.end(); ctx.task('running from a player') }
      if (Date.now() - lastFlee > 1500) { lastFlee = Date.now(); ctx.nav.flee(stranger.position) }
      return
    }
    if (fleeing) { fleeing = false; ctx.nav.stop() }
    const mob = threats.mobs(8)[0]
    if (mob && (!combat.target || combat.reason === 'hunt')) combat.engage(mob, 'hostile')
  }

  async function step () {
    const { food, equip, inv, shelter } = ctx
    await equip.armor()
    await equip.offhand()
    if (bot.food < 18) await food.eat()
    if (bot.food <= 6 && food.supply() === 0 && Date.now() - lastHungry > 120000) {
      lastHungry = Date.now()
      log('food', 'starving and no food: throw me some bread')
      bot.chat('im starving, anyone got food?')
    }
    if (bot.health < 8) ctx.task('healing up')
    if (food.supply() < 4 && await food.hunt()) return ctx.task('hunting for food')
    if (bot.health < 8) { await sleep(3000); return }
    if (await shelter.sleepInBed().catch(() => false)) return
    await inv.tidy()
    await inv.hotbar()
    const valuables = inv.items().filter(i => inv.VALUABLE.test(i.name)).reduce((n, i) => n + i.count, 0)
    if (state.home && valuables > 24) return goHome()
    if (await ctx.human?.()) return
    if (await ctx.plus?.step()) return
    if (await ctx.jobs?.step()) return
    if (await ctx.farm.step()) return
    await ctx.gear()
  }
  async function goHome () {
    ctx.task('going home to store loot')
    const { home, serverHome } = state
    if (serverHome && ctx.nav.distance(home) > 8) {
      ctx.nav.stop()
      bot.chat(ctx.cfg.home.tpCommand)
      await sleep(6000) // stand still for teleport warmup
    }
    if (ctx.nav.distance(home) > 8) await ctx.nav.go(home, 3)
    const chest = bot.findBlock({ matching: bot.registry.blocksByName.chest.id, maxDistance: 8 })
    if (chest) await ctx.inv.deposit(chest)
    else if (ctx.inv.find('chest')) await ctx.craft.place('chest')
    else await ctx.craft.craft('chest')
  }

  async function loop () {
    while (alive) {
      await sleep(rand(200, 600))
      if (!bot.entity || paused || following || fleeing || Date.now() < holdUntil || ctx.combat.target || bot.isSleeping) continue
      stepGen = generation
      try { await step() } catch (e) {
        log.debug('ai', e.stack)
        if (e.name === 'GoalChanged') continue
        if (!ctx.interrupted()) { log('ai', 'retry: ' + e.message); await sleep(1500) }
      }
    }
  }
  const timer = setInterval(watch, 250)
  const saver = setInterval(save, 60000)
  loop()

  return {
    stop () { alive = false; clearInterval(timer); clearInterval(saver); save() },
    pause () { paused = !paused; following = null; ctx.combat.end(); ctx.interrupt(); return paused },
    follow (entity) { following = entity; ctx.interrupt(); ctx.nav.follow(entity) },
    setHome (pos) { state.home = flat(pos); state.serverHome = false; save() }
  }
}

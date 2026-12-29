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
  ctx.hold = ms => { holdUntil = bot.holdUntil = Date.now() + ms; bot.clearControlStates(); ctx.combat.end(); ctx.interrupt(); ctx.task('standing still for teleport') }
  bot.escape = () => { ctx.hold(12000); bot.chat(ctx.cfg.escapeCommand || '/rtp') }
  function watch () {
    if (!bot.entity || bot.isSleeping || ctx.manual || ctx.afk || Date.now() < holdUntil) return
    const { threats, combat } = ctx
    if (ctx.practice) { // practice mode: attack any player who comes close
      if (combat.target?.type === 'player') {
        if (threats.dist(combat.target) > ctx.practice + 6) combat.end()
        return
      }
      const prey = threats.strangers(ctx.practice)
        .find(e => ![1, 3].includes(bot.players[e.username]?.gamemode)) // creative and spectator cannot be hit
      if (prey) return combat.engage(prey, 'practice')
    }
    if (combat.target?.type === 'player') return
    const enemy = threats.enemies(16)[0]
    if (enemy && !paused) return combat.engage(enemy, 'enemy list')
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
    if (await ctx.repick?.()) return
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
      if (!bot.entity || ctx.manual || paused || following || fleeing || Date.now() < holdUntil || ctx.combat.target || bot.isSleeping) continue
      if (ctx.afk) { ctx.task('afk'); continue } // nothing at all
      if (ctx.practice) { // no chores: just stay geared and fed, and wait
        try {
          await ctx.equip.armor(); await ctx.equip.offhand(); await ctx.equip.weapon()
          if (bot.food < 18) await ctx.food.eat()
          ctx.task('pvp practice, waiting for a player')
        } catch (e) { log.debug('ai', e.stack) }
        continue
      }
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

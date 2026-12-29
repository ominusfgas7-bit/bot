const { log, sleep } = require('../util')
const stats = require('../memory/combatStatistics')
const { remember } = require('../memory/stateManager')

// the only module allowed to move the bot while a target exists
module.exports = (bot, ctx) => {
  let target = null, reason = null, style = 'tactical', lastSwing = 0, busy = false, lost = 0, blocking = false
  const sword = require('./swordPvP')(bot, ctx)
  const axe = require('./axePvP')(bot, ctx)
  const mob = require('./mobCombat')(bot, ctx)
  const mace = require('./macePvP')(bot, ctx)
  const crystal = require('./crystalPvP')(bot, ctx)
  const web = require('./cobweb')(bot, ctx)
  const uhc = require('./uhc')(bot, ctx)
  const spear = require('./spear')(bot, ctx)
  ctx.markSwing = () => { lastSwing = Date.now() }

  ctx.cooldownReady = () => {
    const name = bot.heldItem?.name || ''
    const ms = name.endsWith('_axe') ? 1050 : name === 'mace' ? 1700 : name.endsWith('_spear') ? 1100 : name.endsWith('_sword') ? 625 : 300
    return Date.now() - lastSwing >= ms + (ctx.cfg.difficulty === 'easy' ? 250 : ctx.cfg.difficulty === 'hard' ? 0 : 80)
  }
  const breachSlot = () => {
    for (let i = 0; i < 9; i++) {
      const item = bot.inventory.slots[36 + i]
      if (item?.name === 'mace' && item.enchants?.some(e => e.name === 'breach')) return i
    }
    return -1
  }
  ctx.swing = entity => {
    lastSwing = Date.now()
    const back = bot.quickBarSlot
    const mace = ctx.cfg.features.attributeSwap !== false && entity.type === 'player' &&
      /_(sword|axe)$/.test(bot.heldItem?.name || '') ? breachSlot() : -1
    if (mace >= 0) bot.setQuickBarSlot(mace) // same tick: swap, hit, swap back
    bot.attack(entity)
    if (mace >= 0) bot.setQuickBarSlot(back)
    stats.hit()
  }

  function engage (entity, why) {
    if (target === entity || ctx.manual || ctx.afk) return
    target = entity; reason = why; lost = 0; lastSwing = Date.now()
    ctx.interrupt()
    log('combat', `engaging ${entity.username || entity.name} (${why})`)
  }
  function end () {
    if (!target) return
    target = null; blocking = false
    bot.deactivateItem()
    ctx.nav.stop()
    bot.clearControlStates() // or it keeps walking or jumping after the fight
  }
  async function tick () {
    if (busy || !target || !bot.entity) return
    if (!target.isValid) return end()
    const d = ctx.threats.dist(target)
    lost = d > Math.max(32, (ctx.practice || 0) + 6) ? lost + 1 : 0 // practice chases further
    if (lost > 20) return end()
    // mob behind a wall etc: give up and ignore it for a minute
    if (target.type !== 'player' && Date.now() - lastSwing > 15000) { target.ignoreUntil = Date.now() + 60000; return end() }
    busy = true
    try {
      if (await uhc.extinguish()) return
      // heal mid fight instead of only running
      if (target.type === 'player' && bot.health < 13 && (ctx.inv.find('golden_apple') || ctx.inv.find('enchanted_golden_apple'))) {
        await ctx.equip.offhand()
        bot.setControlState('forward', false); bot.setControlState('back', true)
        await ctx.food.eat(true)
        return bot.setControlState('back', false)
      }
      if (ctx.threats.lowHealth()) await ctx.food.eat(true) // eat, then keep fighting
      if (target.type !== 'player') return await mob(target, d)

      style = ctx.strategy.choose(target)
      if (d > 6 && mace.canElytra()) return await mace.elytra(target)
      if (ctx.cfg.features.spear && spear.canCharge(target, d)) return await spear.charge(target)
      if (d > 8) {
        if (ctx.ranged.canShoot() && d > 12) return await ctx.ranged.shoot(target)
        return bot.pathfinder.setGoal(new ctx.nav.goals.GoalFollow(target, 2), true)
      }
      ctx.nav.stop()
      await bot.lookAt(target.position.plus(target.velocity.scaled(2)).offset(0, 1.5, 0), true)
      const shield = bot.inventory.slots[45]?.name === 'shield'
      if (blocking) { bot.deactivateItem(); blocking = false }
      if (d <= 3 && bot.entity.velocity.y < -0.5 && ctx.inv.has('mace')) return await mace.strike(target)
      if (crystal.can()) return await crystal.crystal(target)
      if (crystal.canAnchor()) return await crystal.anchor(target)
      if (mace.can() && d > 2) return await mace.smash(target)
      // entity metadata flag 8 holds "using item / shield up" for living entities
      if (await web(target, d)) return
      if (await uhc.lava(target, d)) return
      const theyBlock = target.equipment?.[1]?.name === 'shield' && (target.metadata?.[8] & 1)
      if (theyBlock && ctx.inv.best('axe')) return await axe(target, d)
      // spear outranges swords: poke with it until they get inside, then swap to sword
      if (ctx.cfg.features.spear && spear.has() && d > 3.1 && d < 4.5) return await spear.jab(target, d)
      await sword(target, d, style)
      const theirAxe = target.equipment?.[0]?.name?.endsWith('_axe')
      if (style !== 'aggressive' && !theirAxe && shield && !ctx.cooldownReady() && d < 4) { bot.activateItem(true); blocking = true }
    } catch (e) {
      log('combat', e.message)
    } finally { busy = false }
  }

  bot.on('physicsTick', tick)
  bot.on('entityDead', e => {
    if (e !== target) return
    if (e.type === 'player') stats.result(true, style)
    end()
  })
  bot.on('entityGone', e => { if (e === target) end() })
  bot.on('death', () => {
    if (target?.type === 'player') stats.result(false, style)
    remember('dangers', bot.entity.position)
    end()
  })
  return { engage, end, get target () { return target }, get reason () { return reason } }
}

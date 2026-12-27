const { sleep } = require('../util')

// wind-charge smash, stun slam, and elytra mace (experimental)
module.exports = (bot, ctx) => {
  let last = 0
  const { inv, equip, cfg } = ctx
  const holdingShield = t => t.equipment?.[1]?.name === 'shield' && (t.metadata?.[8] & 1)
  const base = () => cfg.features.mace && !!inv.find('mace') && bot.health > 12 && Date.now() - last > 4000
  const can = () => base() && !!inv.find('wind_charge')
  const canElytra = () => base() && cfg.features.elytra && inv.has('elytra') && inv.count('firework_rocket') >= 3

  // stun slam: axe breaks the shield, mace lands right after in the same fall
  async function strike (target) {
    if (holdingShield(target) && inv.best('axe')) {
      await equip.hold(inv.best('axe').name)
      ctx.swing(target)
      await bot.waitForTicks(1)
    }
    await holdMace()
    ctx.swing(target)
  }
  // long fall: Density. Short fall: Breach
  async function holdMace () {
    const maces = inv.items().filter(i => i.name === 'mace')
    const want = (bot.entity.fallDistance ?? fallen()) >= 9 ? 'density' : 'breach'
    const pick = maces.find(m => m.enchants?.some(e => e.name === want)) || maces[0]
    if (pick) await bot.equip(pick, 'hand')
  }
  let peak = 0
  const fallen = () => Math.max(0, peak - bot.entity.position.y)
  bot.on('physicsTick', () => {
    peak = bot.entity.onGround ? bot.entity.position.y : Math.max(peak, bot.entity.position.y)
  })
  async function fallAndHit (target, ticks) {
    for (let t = 0; t < ticks && target.isValid; t++) {
      await bot.lookAt(target.position.offset(0, 1.2, 0), true)
      bot.setControlState('forward', ctx.threats.dist(target) > 1.5)
      if (bot.entity.velocity.y < -0.3 && ctx.threats.dist(target) <= 3) return strike(target)
      if (t > 8 && bot.entity.onGround) return
      await bot.waitForTicks(1)
    }
  }
  async function smash (target) {
    last = Date.now()
    ctx.nav.stop()
    await equip.hold('wind_charge')
    await bot.look(bot.entity.yaw, -Math.PI / 2, true)
    bot.setControlState('jump', true)
    bot.activateItem()
    await sleep(100)
    bot.setControlState('jump', false)
    await equip.hold(holdingShield(target) && inv.best('axe') ? inv.best('axe').name : 'mace')
    await fallAndHit(target, 50)
    bot.clearControlStates()
  }
  async function elytra (target) {
    last = Date.now()
    ctx.nav.stop()
    const chest = inv.best('chestplate')?.name || bot.inventory.slots[6]?.name
    try {
      if (bot.inventory.slots[6]?.name !== 'elytra') await bot.equip(inv.find('elytra'), 'torso')
      await equip.hold('firework_rocket')
      bot.setControlState('jump', true); await bot.waitForTicks(2)
      bot.setControlState('jump', false); await bot.waitForTicks(5)
      await bot.elytraFly()
      await bot.look(bot.entity.yaw, Math.PI / 2.3, true)   // climb
      for (let i = 0; i < 3 && bot.entity.position.y - target.position.y < 20; i++) {
        bot.activateItem()
        await bot.waitForTicks(12)
      }
      await equip.hold('mace')
      for (let t = 0; t < 100 && target.isValid && !bot.entity.onGround; t++) {
        await bot.lookAt(target.position.offset(0, 1, 0), true)
        const d = ctx.threats.dist(target)
        // chestplate back on just before impact so the fall counts for the mace
        if (d < 7 && chest && bot.inventory.slots[6]?.name === 'elytra') {
          const plate = inv.find(chest)
          if (plate) await bot.equip(plate, 'torso')
          await equip.hold('mace')
        }
        if (d <= 3.2) { await strike(target); break }
        await bot.waitForTicks(1)
      }
    } finally {
      const plate = chest && inv.find(chest)
      if (plate && bot.inventory.slots[6]?.name === 'elytra') await bot.equip(plate, 'torso').catch(() => {})
      bot.clearControlStates()
    }
  }
  return { can, smash, canElytra, elytra, strike }
}

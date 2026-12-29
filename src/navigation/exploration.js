const { rand, log } = require('../util')
const { state, remember, isDangerous } = require('../memory/stateManager')

module.exports = (bot, nav, features) => {
  const allowLoot = features.loot
  async function wander () {
    if (!features.explore) return new Promise(resolve => setTimeout(resolve, 3000)) // exploring is off: stay around here
    const p = bot.entity.position
    let target
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2)
      target = p.offset(Math.cos(a) * 40, 0, Math.sin(a) * 40)
      const seen = state.explored.some(e => Math.hypot(e.x - target.x, e.z - target.z) < 24)
      if (!seen && !isDangerous(target)) break
    }
    log('explore', `walking to ${Math.round(target.x)} ${Math.round(target.z)}`)
    const timer = setTimeout(() => nav.stop(), 30000)
    await bot.pathfinder.goto(new nav.goals.GoalNearXZ(target.x, target.z, 4))
      .catch(e => log('explore', 'could not get there: ' + e.message))
    clearTimeout(timer)
    remember('explored', bot.entity.position)
  }
  // village / structure loot: chests the bot has not opened yet
  async function loot () {
    if (!allowLoot || bot.inventory.emptySlotCount() < 6) return false
    const ids = ['chest', 'barrel'].map(n => bot.registry.blocksByName[n]?.id).filter(Boolean)
    const home = state.home
    const pos = bot.findBlocks({ matching: ids, maxDistance: 32, count: 8 }).find(p =>
      !state.chests.some(c => c.x === p.x && c.y === p.y && c.z === p.z) &&
      (!home || Math.hypot(home.x - p.x, home.z - p.z) > 64))
    if (!pos) return false
    remember('chests', pos, 500)
    const wanted = /bread|apple|carrot|potato|cooked|iron|diamond|emerald|gold|obsidian|arrow|bow|totem|pearl|smithing_template/
    await nav.go(pos, 2)
    const chest = await bot.openContainer(bot.blockAt(pos))
    try {
      for (const i of chest.containerItems()) {
        if (wanted.test(i.name)) await chest.withdraw(i.type, null, i.count).catch(() => {})
      }
    } finally { chest.close() }
    return true
  }
  return { wander, loot }
}
// features.loot is off by default: on an SMP those chests may belong to players

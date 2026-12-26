const stats = require('../memory/combatStatistics')
const { tier } = require('../util')

module.exports = (bot, ctx) => {
  const armorScore = list => list.reduce((n, i) => n + Math.max(0, tier(i?.name)), 0)
  function choose (target) {
    const mine = armorScore([5, 6, 7, 8].map(s => bot.inventory.slots[s]))
    const theirs = armorScore((target.equipment || []).slice(2, 6))
    const outnumbered = ctx.threats.mobs(6).length + ctx.threats.enemies(8).length > 2
    if (bot.health < 12 || outnumbered || theirs > mine + 6) return 'defensive'
    if (bot.health > 16 && mine >= theirs && !stats.losingBadly('aggressive')) return 'aggressive'
    return 'tactical'
  }
  return { choose }
}

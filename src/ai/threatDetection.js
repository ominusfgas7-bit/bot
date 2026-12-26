const HOSTILE = ['zombie', 'husk', 'drowned', 'zombie_villager', 'skeleton', 'stray', 'bogged', 'creeper', 'spider',
  'cave_spider', 'witch', 'pillager', 'vindicator', 'evoker', 'ravager', 'vex', 'phantom', 'blaze', 'ghast',
  'wither_skeleton', 'breeze', 'piglin_brute', 'hoglin', 'guardian', 'elder_guardian', 'slime', 'magma_cube', 'silverfish']

module.exports = (bot, ctx) => {
  const { cfg } = ctx
  const dist = e => e.position.distanceTo(bot.entity.position)
  const isFriend = name => cfg.friends.includes(name) || cfg.owners.includes(name)
  const mobs = (range = 12) => Object.values(bot.entities)
    .filter(e => HOSTILE.includes(e.name) && !(e.ignoreUntil > Date.now()) && dist(e) < range).sort((a, b) => dist(a) - dist(b))
  const enemies = (range = 24) => Object.values(bot.players)
    .filter(p => p.entity && cfg.enemies.includes(p.username) && !isFriend(p.username) && dist(p.entity) < range)
    .map(p => p.entity)
  const lowHealth = () => bot.health <= ({ easy: 10, normal: 8, hard: 6 }[cfg.difficulty] ?? 8)
  const strangers = range => Object.values(bot.players)
    .filter(p => p.entity && p.username !== bot.username && !isFriend(p.username) && dist(p.entity) < range)
    .map(p => p.entity).sort((a, b) => dist(a) - dist(b))
  return { strangers, mobs, enemies, isFriend, lowHealth, dist, HOSTILE }
}

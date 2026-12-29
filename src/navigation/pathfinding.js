const { pathfinder, Movements, goals } = require('mineflayer-pathfinder')
const { Vec3 } = require('vec3')

const features = require('../config.json').features

module.exports = bot => {
  bot.loadPlugin(pathfinder)
  const sprint = features.sprint !== false // players run; set features.sprint false if the server pulls the bot back
  const setup = () => {
    const m = new Movements(bot)
    m.canDig = true
    m.allowSprinting = sprint
    m.maxDropDown = 3
    m.allowParkour = false
    m.allow1by1towers = false
    m.liquidCost = 25
    bot.pathfinder.setMovements(m)
    bot.pathfinder.thinkTimeout = 10000
  }
  const calm = () => { if (bot.pathfinder.movements) bot.pathfinder.movements.allowSprinting = sprint }
  const go = (pos, range = 1) => (calm(), bot.pathfinder.goto(new goals.GoalNear(pos.x, pos.y, pos.z, range)))
  const stop = () => { bot.pathfinder.setGoal(null); bot.clearControlStates() }
  const flee = from => {
    bot.pathfinder.movements.allowSprinting = true // running away needs speed
    const p = bot.entity.position
    const away = p.minus(from)
    const dir = away.norm() ? away.normalize() : new Vec3(1, 0, 0)
    const to = p.plus(dir.scaled(16))
    bot.pathfinder.setGoal(new goals.GoalNearXZ(to.x, to.z, 2))
  }
  const follow = entity => bot.pathfinder.setGoal(new goals.GoalFollow(entity, 2), true)
  const distance = p => bot.entity.position.distanceTo(new Vec3(p.x, p.y, p.z))
  return { distance, setup, go, stop, flee, follow, goals }
}

const { pathfinder, Movements, goals } = require('mineflayer-pathfinder')
const { Vec3 } = require('vec3')

module.exports = bot => {
  bot.loadPlugin(pathfinder)
  const setup = () => {
    const m = new Movements(bot)
    m.canDig = true
    m.allowSprinting = true
    m.maxDropDown = 3
    m.allowParkour = false
    bot.pathfinder.setMovements(m)
  }
  const go = (pos, range = 1) => bot.pathfinder.goto(new goals.GoalNear(pos.x, pos.y, pos.z, range))
  const stop = () => { bot.pathfinder.setGoal(null); bot.clearControlStates() }
  const flee = from => {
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

// places where mineflayer 4.39 moves differently from the real 1.21.11 client
const { log } = require('./util')

module.exports = bot => {
  bot.calmUntil = 0
  // 1. the real client says when it is pressed against a wall; mineflayer always says no
  const MOVES = new Set(['position', 'position_look', 'look', 'flying'])
  const write = bot._client.write
  bot._client.write = function (name, params) {
    if (MOVES.has(name) && params?.flags && bot.entity) {
      params.flags = { onGround: params.flags.onGround, hasHorizontalCollision: !!bot.entity.isCollidedHorizontally }
    }
    return write.call(this, name, params)
  }

  bot.once('login', () => {
    // 2. 1.21.9+ sends velocity in blocks per tick, but mineflayer still divides it by 8000,
    // so the bot ignored knockback. Runs after mineflayer's own handler and sets the right value.
    const type = bot.registry.protocol.play.toClient.types.packet_entity_velocity
    if (JSON.stringify(type).includes('lpVec3')) {
      bot._client.on('entity_velocity', ({ entityId, velocity }) => {
        bot.entities[entityId]?.velocity.set(velocity.x, velocity.y, velocity.z)
      })
      log.file('move', 'knockback fix on')
    }
    // 3. sprinting in water is faster than walking in it
    const physics = bot.physics
    const simulate = physics.simulatePlayer
    physics.simulatePlayer = (state, world) => {
      // combat or tasks may press keys again while settling: ignore them (see fixes.js)
      if (Date.now() < bot.calmUntil) state.control = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false }
      physics.waterInertia = state.control.sprint ? 0.9 : 0.8
      return simulate(state, world)
    }
  })
}

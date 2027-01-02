// 1.21.2+: the real client reports every held movement key. mineflayer 4.39 only reports sneak,
// so anti-cheats (GrimAC) see movement with no keys held and pull the bot back.
// https://github.com/PrismarineJS/mineflayer/issues/4234
module.exports = bot => {
  bot.once('inject_allowed', () => {
    if (!bot.supportFeature('newPlayerInputPacket')) return
    let sent = '', sprinting = false
    // same order as the client's own tick: keys, then start/stop sprinting, then movement
    const send = () => {
      if (bot._client.state !== 'play') return
      const k = name => !!bot.getControlState(name)
      const inputs = {
        forward: k('forward'), backward: k('back'), left: k('left'), right: k('right'),
        jump: k('jump'), shift: k('sneak'), sprint: k('sprint')
      }
      const now = JSON.stringify(inputs)
      if (now !== sent) {
        sent = now
        bot._client.write('player_input', { inputs })
      }
      // the client only sprints while walking forward with enough food
      const run = inputs.sprint && inputs.forward && !inputs.backward && !(bot.food <= 6)
      if (run === sprinting) return
      sprinting = run
      bot._client.write('entity_action', { entityId: bot.entity.id, actionId: run ? 'start_sprinting' : 'stop_sprinting', jumpBoost: 0 })
    }
    // runs after the physics step and before that tick's position packet
    bot.on('physicsTick', () => {
      // servers don't allow sprinting on an empty stomach
      if (bot.food <= 6 && bot.getControlState('sprint')) bot.setControlState('sprint', false)
      send()
    })
    // mineflayer sends sneak and sprint the moment a key changes, between ticks and without the
    // other keys. Keep those back: send() reports everything on the next tick, like the client
    const original = bot.setControlState
    bot.setControlState = (control, state) => {
      const write = bot._client.write
      bot._client.write = () => {}
      try { original(control, state) } finally { bot._client.write = write }
    }
    bot.on('respawn', () => { sent = ''; sprinting = false })
  })
}

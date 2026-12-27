// 1.21.2+: the real client reports every held movement key. mineflayer 4.39 only reports sneak,
// so anti-cheats (GrimAC) see movement with no keys held and pull the bot back.
// https://github.com/PrismarineJS/mineflayer/issues/4234
module.exports = bot => {
  bot.once('inject_allowed', () => {
    if (!bot.supportFeature('newPlayerInputPacket')) return
    let sent = ''
    const send = () => {
      if (bot._client.state !== 'play') return
      const k = name => !!bot.getControlState(name)
      const inputs = {
        forward: k('forward'), backward: k('back'), left: k('left'), right: k('right'),
        jump: k('jump'), shift: k('sneak'), sprint: k('sprint')
      }
      const now = JSON.stringify(inputs)
      if (now === sent) return
      sent = now
      bot._client.write('player_input', { inputs })
    }
    // runs after the physics step and before that tick's position packet
    bot.on('physicsTick', () => {
      // servers don't allow sprinting on an empty stomach
      if (bot.food <= 6 && bot.getControlState('sprint')) bot.setControlState('sprint', false)
      send()
    })
    // mineflayer's own sneak packet clears the other keys, so send the full set again
    const original = bot.setControlState
    bot.setControlState = (control, state) => {
      original(control, state)
      if (control === 'sneak') { sent = ''; send() }
    }
    bot.on('respawn', () => { sent = '' })
  })
}

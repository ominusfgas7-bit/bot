const { sleep, log } = require('../util')
const { state, save, flat } = require('../memory/stateManager')

// after gearing up: dig deep, carve a small room, /sethome, furnish it
module.exports = (bot, ctx) => {
  ctx.hasHome = () => !!state.home
  return async function build () {
    const { depth, setCommand } = ctx.cfg.home
    if (bot.game.dimension !== 'overworld') return ctx.explore.wander()
    if (bot.entity.position.y > depth) return ctx.mining.stripMine(depth)

    const c = bot.entity.position.floored()
    const around = []
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = -1; y <= 3; y++) around.push(c.offset(x, y, z))
    // lava or water next to the room: move on and pick another spot
    if (around.some(p => /lava|water/.test(bot.blockAt(p)?.name))) {
      for (let i = 0; i < 6 && !ctx.interrupted(); i++) await ctx.mining.stripMine(depth)
      return
    }
    for (let y = 2; y >= 0; y--) {
      for (let x = -1; x <= 1; x++) {
        for (let z = -1; z <= 1; z++) {
          if (ctx.interrupted()) return
          const b = bot.blockAt(c.offset(x, y, z))
          if (b?.boundingBox === 'block' && !/chest|furnace|crafting_table/.test(b.name) && bot.canDigBlock(b)) {
            await bot.tool.equipForBlock(b)
            await bot.dig(b)
          }
        }
      }
    }
    await ctx.nav.go(c, 0)
    bot.chat(setCommand)
    await sleep(1500)
    state.home = flat(bot.entity.position); state.serverHome = true; save()
    log('base', `home set at ${state.home.x} ${state.home.y} ${state.home.z}`)
    for (const name of ['crafting_table', 'furnace', 'chest']) {
      if (!ctx.inv.find(name)) await ctx.craft.craft(name, name !== 'crafting_table')
      await ctx.craft.place(name).catch(() => {})
    }
  }
}

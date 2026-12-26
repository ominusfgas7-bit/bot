const { sleep, log } = require('../util')

module.exports = (bot, ctx) => async function enchant () {
  const { inv, nav } = ctx
  const target = inv.items().find(i => /^(diamond|netherite)_(sword|pickaxe|chestplate|leggings|helmet|boots|axe)$/.test(i.name) && !i.enchants?.length)
  const lapis = inv.find('lapis_lazuli')
  const block = bot.findBlock({ matching: bot.registry.blocksByName.enchanting_table.id, maxDistance: 24 })
  if (bot.experience.level < 30 || !target || !lapis || lapis.count < 3 || !block) return false
  await nav.go(block.position, 2)
  const table = await bot.openEnchantmentTable(block)
  try {
    await table.putTargetItem(target)
    await table.putLapis(inv.find('lapis_lazuli') || lapis)
    await sleep(1000)
    await table.enchant(2)
    await table.takeTargetItem()
    log('gear', 'enchanted ' + target.name)
  } finally { table.close() }
  return true
}

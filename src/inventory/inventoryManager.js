const { tier } = require('../util')
const JUNK = ['rotten_flesh', 'poisonous_potato', 'spider_eye', 'diorite', 'andesite', 'granite', 'tuff', 'gravel', 'flint']
const VALUABLE = /^(diamond|emerald|ancient_debris|netherite_scrap|netherite_ingot|gold_ingot|raw_gold|enchanted_golden_apple)$/
const BLOCKS = ['cobblestone', 'cobbled_deepslate', 'dirt', 'netherrack', 'stone']

module.exports = bot => {
  const items = () => bot.inventory.items()
  const count = test => items().filter(i => typeof test === 'string' ? i.name === test : test(i.name))
    .reduce((n, i) => n + i.count, 0)
  const find = name => items().find(i => i.name === name)
  const worn = () => [5, 6, 7, 8, 45].map(s => bot.inventory.slots[s]).filter(Boolean)
  const has = name => !!find(name) || worn().some(i => i.name === name)
  const best = type => items().filter(i => i.name.endsWith('_' + type) || i.name === type)
    .sort((a, b) => tier(b.name) - tier(a.name))[0]
  const block = () => items().find(i => BLOCKS.includes(i.name))

  async function tidy () {
    for (const item of items()) {
      const worse = /_(sword|pickaxe|axe|shovel)$/.test(item.name) &&
        tier(best(item.name.split('_').pop())?.name) > tier(item.name)
      const excess = item.name === 'cobblestone' && count('cobblestone') > 192
      if (JUNK.includes(item.name) || worse || excess) await bot.toss(item.type, null, item.count)
    }
  }
  // weapon slot 0, pickaxe 1, axe 2, food 7, blocks 8
  async function hotbar () {
    const food = items().find(i => bot.registry.foodsByName[i.name] && !JUNK.includes(i.name))
    // everything a fight needs sits on the hotbar so swaps are instant
    const layout = [[0, best('sword')], [1, best('pickaxe')], [2, best('axe')], [3, find('mace') || find('lava_bucket')],
      [4, find('wind_charge') || find('water_bucket')], [5, find('cobweb')], [6, find('firework_rocket')], [7, food], [8, block()]]
    for (const [slot, item] of layout) {
      if (item && item.slot !== 36 + slot) await bot.moveSlotItem(item.slot, 36 + slot)
    }
  }
  async function deposit (chestBlock) {
    const chest = await bot.openContainer(chestBlock)
    try {
      for (const item of items().filter(i => VALUABLE.test(i.name))) {
        // keep enough diamonds for a chestplate
        const n = item.name === 'diamond' ? Math.max(0, count('diamond') - 8) : item.count
        if (n) await chest.deposit(item.type, null, Math.min(n, item.count))
      }
    } finally { chest.close() }
  }
  return { items, count, find, has, best, block, tidy, hotbar, deposit, VALUABLE }
}

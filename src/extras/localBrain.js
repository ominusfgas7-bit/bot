// free offline "AI": simple rules that pick jobs. No API key, not a real LLM.
const { log } = require('../util')

// what would be useful right now?
function choose (count) {
  if (count(/_(log)$/) < 4) return 'mine oak_log 8'
  if (count(/^(cobblestone|cobbled_deepslate)$/) < 32) return 'mine stone 24'
  if (count(/^(coal|charcoal)$/) < 16) return 'mine coal_ore 8'
  if (count(/^raw_iron$|^iron_ingot$/) < 16) return 'mine iron_ore 6'
  return null // the normal gear progression takes it from here
}

module.exports = (bot, ctx) => {
  const timer = setInterval(() => {
    if (!bot.entity || ctx.combat.target) return
    const count = re => ctx.inv.count(n => re.test(n))
    const job = choose(count)
    if (job) { log('ai', 'decided: ' + job); ctx.jobs.request(job) }
  }, 180000)
  bot.once('end', () => clearInterval(timer))
  log('ai', 'offline brain on')
}

// free offline "AI": simple rules that pick jobs and answer chat. No API key, not a real LLM.
const { log, rand } = require('../util')

const pick = list => list[Math.floor(Math.random() * list.length)]

function reply (message, state) {
  const m = message.toLowerCase()
  if (/\b(hi|hello|hey|yo|sup)\b/.test(m)) return pick(['yo', 'hey', 'sup', 'heyy'])
  if (/(what|wyd|wt).*(do|doing)|wyd/.test(m)) return `im ${state.task || 'just chilling'} rn`
  if (/where/.test(m)) return `im at ${state.pos}`
  if (/\b(gg|wp)\b/.test(m)) return 'gg'
  if (/how.*(are|r)\b/.test(m)) return state.health > 12 ? 'all good, u?' : 'low hp ngl'
  if (/\b(pvp|fight|1v1|duel)\b/.test(m)) return 'say !duel if u want smoke'
  if (/\b(bot|ai)\b.*\?/.test(m)) return 'yep im a bot'
  return pick(['lol', 'fr', 'maybe', 'idk bro', 'say that again?'])
}

// what would be useful right now?
function choose (count) {
  if (count(/_(log)$/) < 4) return 'mine oak_log 8'
  if (count(/^(cobblestone|cobbled_deepslate)$/) < 32) return 'mine stone 24'
  if (count(/^(coal|charcoal)$/) < 16) return 'mine coal_ore 8'
  if (count(/^raw_iron$|^iron_ingot$/) < 16) return 'mine iron_ore 6'
  return null // the normal gear progression takes it from here
}

module.exports = (bot, ctx) => {
  let lastReply = 0
  bot.on('chat', (user, message) => {
    const me = bot.username.toLowerCase()
    if (user === bot.username || !message.toLowerCase().includes(me) || Date.now() - lastReply < 5000) return
    lastReply = Date.now()
    const state = { task: ctx.current, health: bot.health, pos: String(bot.entity?.position.floored()) }
    setTimeout(() => bot.chat(reply(message.toLowerCase().replace(me, ''), state)), rand(1200, 2800))
  })
  const timer = setInterval(() => {
    if (!bot.entity || ctx.combat.target) return
    const count = re => ctx.inv.count(n => re.test(n))
    const job = choose(count)
    if (job) { log('ai', 'decided: ' + job); ctx.jobs.request(job) }
  }, 180000)
  bot.once('end', () => clearInterval(timer))
  log('ai', 'offline brain on')
}
module.exports.reply = reply

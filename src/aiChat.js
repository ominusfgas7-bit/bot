// optional: reply in chat with an LLM when someone says the bot's name. It only talks, never controls the bot.
const fs = require('fs')
const path = require('path')
const { log } = require('./util')

function settings () {
  let file = {}
  try { file = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/ai.json'), 'utf8')) } catch {}
  return {
    url: process.env.AI_URL || file.url || 'https://openrouter.ai/api/v1/chat/completions',
    key: process.env.AI_KEY || file.key,
    model: process.env.AI_MODEL || file.model
  }
}
// one line, and never a command
const clean = text => text.replace(/\s+/g, ' ').replace(/^[\s/]+/, '').slice(0, 200)

module.exports = (bot, ctx) => {
  const { url, key, model } = settings()
  if (!key || !model) return
  const history = []
  let last = 0
  bot.on('chat', async (user, message) => {
    if (user === bot.username || bot.afk || Date.now() - last < 6000) return
    if (!message.toLowerCase().includes(bot.username.toLowerCase())) return
    last = Date.now()
    history.push({ role: 'user', content: `${user}: ${message}` })
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: 80,
          messages: [{ role: 'system', content: `${ctx.cfg.owners.includes(user) ? 'If this player asks you to do a job, answer with only one of: JOB mine <block_id> <count> | JOB house | JOB cancel. Otherwise: ' : ''}You are ${bot.username}, a bot player on a Minecraft SMP. Reply casually in one short line. Right now you are ${ctx.current || 'just joining'}. Never claim to be human.` }, ...history.slice(-8)]
        }),
        signal: AbortSignal.timeout(15000)
      })
      if (!res.ok) return log('ai', `chat API error ${res.status}`)
      let reply = clean((await res.json()).choices?.[0]?.message?.content || '')
      // the model can only pick from the fixed job list, and only for owners
      const job = reply.match(/^JOB (.+)$/)
      if (job) reply = (ctx.cfg.owners.includes(user) && ctx.jobs?.request(job[1])) || 'cant do that one'
      if (reply) { bot.chat(reply); history.push({ role: 'assistant', content: reply }) }
    } catch (e) { log('ai', 'chat failed: ' + e.message) }
  })
  log('ai', 'chat replies on')
}
module.exports.clean = clean
module.exports.settings = settings

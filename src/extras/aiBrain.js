// an LLM picks the next job from a fixed list. Combat and survival stay coded (instant).
const { log } = require('../util')
const { settings, clean } = require('../aiChat')

module.exports = (bot, ctx) => {
  const { url, key, model } = settings()
  if (!key || !model) return
  const done = []
  let busy = false
  async function think () {
    if (busy || !bot.entity || ctx.afk || ctx.combat.target) return
    busy = true
    const state = `health ${Math.round(bot.health)}, food ${bot.food}, height ${Math.round(bot.entity.position.y)}, ` +
      `time ${bot.time.isDay ? 'day' : 'night'}, doing: ${ctx.current}, inventory: ${ctx.inv.items().map(i => `${i.name} ${i.count}`).join(', ') || 'empty'}, ` +
      `players nearby: ${Object.values(bot.players).filter(p => p.entity && p.username !== bot.username).map(p => p.username).join(', ') || 'none'}, last choices: ${done.join(' | ')}`
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: 40,
          messages: [
            { role: 'system', content: 'You control a Minecraft survival bot. Pick the most useful next step. Answer with exactly one line: "mine <block_id> <count>", "house", "say <short friendly message>", or "none" (keeps gearing up automatically).' },
            { role: 'user', content: state }
          ]
        }),
        signal: AbortSignal.timeout(20000)
      })
      if (!res.ok) return log('ai', `brain API error ${res.status}`)
      const answer = clean((await res.json()).choices?.[0]?.message?.content || '').replace(/^["'`]+|["'`.]+$/g, '')
      log('ai', 'decided: ' + answer)
      done.push(answer); if (done.length > 5) done.shift()
      if (/^say /i.test(answer)) { const text = clean(answer.slice(4)); if (text) bot.chat(text) }
      else if (/^(mine|house)\b/i.test(answer)) ctx.jobs.request(answer)
    } catch (e) {
      log('ai', 'brain failed: ' + e.message)
    } finally { busy = false }
  }
  const timer = setInterval(think, 90000)
  bot.once('end', () => clearInterval(timer))
  log('ai', 'brain on')
}

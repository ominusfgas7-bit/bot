// learns which fighting style works against each player (epsilon-greedy bandit, saved in data/state.json)
const { state, save } = require('../memory/stateManager')
const { log } = require('../util')
const STYLES = ['aggressive', 'tactical', 'defensive']

module.exports = (bot, ctx) => {
  state.learn = state.learn || {}
  let fight = null

  function pickStyle (name) {
    const scores = state.learn[name] || {}
    const untried = STYLES.filter(s => !scores[s])
    if (untried.length) return untried[0]
    if (Math.random() < 0.15) return STYLES[Math.floor(Math.random() * STYLES.length)] // keep experimenting
    return STYLES.reduce((a, b) => scores[b].score > scores[a].score ? b : a)
  }
  function finish (won) {
    if (!fight) return
    // winning with more health left scores higher, losing scores zero
    const reward = won ? 0.5 + bot.health / 40 : 0
    const scores = state.learn[fight.name] = state.learn[fight.name] || {}
    const s = scores[fight.style] = scores[fight.style] || { score: 0, fights: 0 }
    s.fights++
    s.score += (reward - s.score) / Math.min(s.fights, 10) // recent fights count more
    log('learn', `${won ? 'won' : 'lost'} vs ${fight.name} using ${fight.style}, score ${s.score.toFixed(2)} after ${s.fights}`)
    fight = null
    save()
  }
  bot.on('entityDead', e => { if (fight && e.username === fight.name) finish(true) })
  bot.on('death', () => finish(false))

  function choose (target) {
    const name = target.username
    if (!fight || fight.name !== name || Date.now() - fight.seen > 30000) fight = { name, style: pickStyle(name) }
    fight.seen = Date.now()
    return fight.style
  }
  return { choose }
}

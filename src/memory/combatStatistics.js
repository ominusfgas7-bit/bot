const { state, save } = require('./stateManager')
const s = state.stats
for (const k of ['wins', 'losses', 'dealt', 'taken']) s[k] = s[k] || 0
s.styles = s.styles || {}

const style = name => (s.styles[name] = s.styles[name] || { wins: 0, losses: 0 })
module.exports = {
  stats: s,
  hit () { s.dealt++ },
  hurt (amount) { s.taken += amount },
  result (won, name) {
    s[won ? 'wins' : 'losses']++
    style(name)[won ? 'wins' : 'losses']++
    save()
  },
  // not machine learning: just drops a behaviour that keeps losing
  losingBadly (name) { const x = style(name); return x.losses >= 3 && x.losses > x.wins * 2 }
}

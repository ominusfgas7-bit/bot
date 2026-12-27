// learns which mining depth actually gives the most ore on this server
const { state, save } = require('../memory/stateManager')
const { log } = require('../util')

const DEPTHS = { iron: [16, 40, -8], diamond: [-54, -58, -48] }
const ITEM = { iron: 'raw_iron', diamond: 'diamond' }
const SESSION = 300000 // judge a depth after 5 minutes of mining

module.exports = ctx => {
  state.depths = state.depths || {}
  let run = null

  function pick (ore) {
    const s = state.depths[ore] || {}
    const untried = DEPTHS[ore].find(d => !s[d])
    if (untried !== undefined) return untried
    if (Math.random() < 0.15) return DEPTHS[ore][Math.floor(Math.random() * 3)]
    return DEPTHS[ore].reduce((a, b) => (s[b].rate > s[a].rate ? b : a))
  }
  return function depth (ore) {
    const now = Date.now()
    const have = ctx.inv.count(ITEM[ore])
    if (run && run.ore === ore && now - run.seen < 60000) {
      run.seen = now
      run.got += Math.max(0, have - run.have)
      run.have = have
      if (now - run.start < SESSION) return run.depth
      const s = state.depths[ore] = state.depths[ore] || {}
      const r = s[run.depth] = s[run.depth] || { rate: 0, runs: 0 }
      r.runs++
      r.rate += (run.got / ((now - run.start) / 60000) - r.rate) / Math.min(r.runs, 10)
      log('learn', `${ore} at y=${run.depth}: ${r.rate.toFixed(2)} per minute`)
      save()
    }
    run = { ore, depth: pick(ore), start: now, seen: now, have, got: 0 }
    return run.depth
  }
}

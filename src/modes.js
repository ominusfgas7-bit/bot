// bot 1's three modes, changed with .mode. It starts AFK unless survival was the last choice
const { log } = require('./util')
const { state, save } = require('./memory/stateManager')

const NAMES = { 1: 'practice', 2: 'afk', 3: 'survival' }
let current = state.mode === 'survival' ? 'survival' : 'afk', bot = null, ctx = null, radius = 100 // practice never starts by itself

function apply () {
  if (!ctx) return
  ctx.practice = current === 'practice' ? radius : 0
  ctx.afk = current === 'afk'
  if (bot) bot.afk = ctx.afk
}
function set (mode, range) {
  current = mode
  radius = range || 100
  state.mode = mode
  save()
  apply()
  ctx?.combat?.end()
  ctx?.interrupt?.()
  if (bot?.entity) bot.clearControlStates()
  log('mode', { practice: `PvP practice: attacking any player within ${radius} blocks`, afk: 'AFK: doing nothing', survival: 'normal survival' }[mode])
}
// true if the console line was about modes
function command (text) {
  const match = text.match(/^\.mode(?: (\S+))?$/)
  if (!match) return false
  const mode = NAMES[match[1]] || (Object.values(NAMES).includes(match[1]) && match[1])
  if (mode) set(mode)
  else log('mode', `now: ${current}. Use .mode 1 (practice), .mode 2 (AFK) or .mode 3 (survival)`)
  return true
}
function attach (newBot, newCtx) {
  bot = newBot; ctx = newCtx
  apply()
}
module.exports = { attach, command, set, get: () => current }

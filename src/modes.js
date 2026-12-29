// three modes: asked in the console when the bot starts, changed any time with .mode
const { log } = require('./util')
const { state, save } = require('./memory/stateManager')

const NAMES = { 1: 'practice', 2: 'afk', 3: 'survival' }
const WAIT = 60000
let current = null, asking = false, timer = null, bot = null, ctx = null, radius = 100

function apply () {
  if (!ctx) return
  ctx.practice = current === 'practice' ? radius : 0
  ctx.afk = current === 'afk' || current === null // stand still until a mode is picked
  if (bot) bot.afk = ctx.afk
}
function set (mode, range) {
  clearTimeout(timer)
  asking = false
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
function ask () {
  asking = true
  // nobody at the console (server restart): carry on alone. Practice is never restarted by itself
  const fallback = state.mode === 'afk' ? 'afk' : 'survival'
  log('mode', `type a number:  1 = PvP practice   2 = AFK   3 = normal survival  (no answer in 60s = ${fallback})`)
  timer = setTimeout(() => set(fallback), WAIT)
}
// true if the console line was about modes
function command (text) {
  const match = text.match(asking ? /^(?:\.mode )?([123])$/ : /^\.mode(?: (\S+))?$/)
  if (!match) return false
  const mode = NAMES[match[1]] || (Object.values(NAMES).includes(match[1]) && match[1])
  if (mode) set(mode)
  else log('mode', `now: ${current || 'not picked'}. Use .mode 1 (practice), .mode 2 (AFK) or .mode 3 (survival)`)
  return true
}
function attach (newBot, newCtx) {
  bot = newBot; ctx = newCtx
  apply()
  if (current === null && !asking) bot.once('spawn', ask) // only the first time, not on reconnects
}
module.exports = { attach, command, set }

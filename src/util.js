const sleep = ms => new Promise(r => setTimeout(r, ms))
const rand = (a, b) => a + Math.random() * (b - a)
const TIERS = ['wooden', 'golden', 'stone', 'leather', 'chainmail', 'iron', 'diamond', 'netherite']
const tier = name => name ? TIERS.indexOf(name.split('_')[0]) : -1
let level = 'info'
const fs = require('fs')
const path = require('path')
const LOG_DIR = path.join(__dirname, '../logs')
// one file per day, kept for 7 days
function write (line) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true })
    fs.appendFileSync(path.join(LOG_DIR, `bot-${new Date().toISOString().slice(0, 10)}.log`), line + '\n')
  } catch {}
}
try {
  for (const f of fs.readdirSync(LOG_DIR)) {
    if (Date.now() - fs.statSync(path.join(LOG_DIR, f)).mtimeMs > 7 * 86400000) fs.unlinkSync(path.join(LOG_DIR, f))
  }
} catch {}
const stamp = (tag, msg) => `${new Date().toISOString().slice(11, 19)} [${tag}] ${msg}`
// the console stays quiet: only replies to your commands, and chat after .chat
const ALWAYS = new Set(['console', 'mode', 'record', 'help'])
const log = (tag, msg) => {
  const line = stamp(tag, msg)
  if (log.all || ALWAYS.has(tag) || (tag === 'chat' && log.chat)) console.log(line)
  write(line)
}
log.all = false // .logs shows everything
log.chat = false // .chat shows game chat and lets you type in it
log.file = (tag, msg) => write(stamp(tag, msg)) // detail that stays out of the console
log.debug = (tag, msg) => { if (level === 'debug') log(tag, msg); else log.file(tag, msg) }
log.setLevel = l => { level = l }
module.exports = { sleep, rand, TIERS, tier, log }

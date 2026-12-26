const sleep = ms => new Promise(r => setTimeout(r, ms))
const rand = (a, b) => a + Math.random() * (b - a)
const TIERS = ['wooden', 'golden', 'stone', 'leather', 'chainmail', 'iron', 'diamond', 'netherite']
const tier = name => name ? TIERS.indexOf(name.split('_')[0]) : -1
let level = 'info'
const log = (tag, msg) => console.log(`${new Date().toISOString().slice(11, 19)} [${tag}] ${msg}`)
log.debug = (tag, msg) => { if (level === 'debug') log(tag, msg) }
log.setLevel = l => { level = l }
module.exports = { sleep, rand, TIERS, tier, log }

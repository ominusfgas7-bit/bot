// A tiny neural net that learns which movement pays off in sword fights.
// Records every fight to data/fights.jsonl, trains itself here on the CPU, no GPU or API key.
const fs = require('fs')
const path = require('path')
const { log } = require('../util')
const drive = require('./driveBackup')
const prior = require('./priorKnowledge')

const DIR = path.join(__dirname, '../../data')
const DATA = path.join(DIR, 'fights.jsonl')
const MODEL = path.join(DIR, 'model.json')
const ACTIONS = ['push', 'hold', 'back', 'left', 'right', 'jump']
const HIDDEN = 16
const INPUTS = 6 + ACTIONS.length
const MIN_SAMPLES = 300

const input = (state, action) => [...state, ...ACTIONS.map((_, i) => (i === action ? 1 : 0))]

function create () {
  const w = () => Math.random() * 0.4 - 0.2
  return { a: Array.from({ length: HIDDEN }, () => Array.from({ length: INPUTS + 1 }, w)), b: Array.from({ length: HIDDEN + 1 }, w) }
}
function forward (net, x) {
  const h = net.a.map(row => Math.tanh(row.reduce((s, v, i) => s + v * (i < x.length ? x[i] : 1), 0)))
  return { h, out: h.reduce((s, v, i) => s + v * net.b[i], net.b[HIDDEN]) }
}
function step (net, x, target, rate) {
  const { h, out } = forward(net, x)
  const error = out - target
  for (let j = 0; j < HIDDEN; j++) {
    const back = error * net.b[j] * (1 - h[j] * h[j])
    for (let i = 0; i <= INPUTS; i++) net.a[j][i] -= rate * back * (i < INPUTS ? x[i] : 1)
    net.b[j] -= rate * error * h[j]
  }
  net.b[HIDDEN] -= rate * error
  return error * error
}
// yields between batches so the bot keeps running while it learns
async function train (samples, net = create(), epochs = 8) {
  let loss = 0
  for (let e = 0; e < epochs; e++) {
    loss = 0
    const order = samples.map((_, i) => i).sort(() => Math.random() - 0.5)
    for (let n = 0; n < order.length; n++) {
      const s = samples[order[n]]
      loss += step(net, input(s.s, s.a), s.r, 0.01)
      if (n % 500 === 499) await new Promise(resolve => setImmediate(resolve))
    }
    loss /= samples.length
  }
  return { net, loss }
}
const best = (net, state) => ACTIONS.map((_, i) => forward(net, input(state, i)).out)
  .reduce((top, v, i, all) => (v > all[top] ? i : top), 0)

function load () {
  let samples = []
  try {
    samples = fs.readFileSync(DATA, 'utf8').trim().split('\n').slice(-20000)
      .map(line => { try { return JSON.parse(line) } catch { return null } }).filter(Boolean)
  } catch {}
  return samples
}

function attach (bot, ctx) {
  let net = null, last = null, training = false, fresh = 0, lastSwing = 0, landed = 0
  let total = load().length
  log('learn', `${total} fight moves saved (first training at ${MIN_SAMPLES})`)
  try { net = JSON.parse(fs.readFileSync(MODEL, 'utf8')) } catch {}
  if (net?.prior) log('learn', 'model loaded')
  else { // nothing yet (or one from before the built-in knowledge): start from the pretrained net
    try { net = require('./pretrained.json'); log('learn', 'starting with the built-in PvP training') } catch {}
  }

  bot.on('entityHurt', e => { if (last && e === last.target && Date.now() - lastSwing < 500) { landed++; lastSwing = 0 } })
  ctx.noteSwing = () => { lastSwing = Date.now() }

  const observe = (target, d) => [
    Math.min(d, 8) / 8, bot.health / 20, ctx.cooldownReady() ? 1 : 0, bot.entity.onGround ? 1 : 0,
    Math.max(-1, Math.min(1, target.position.y - bot.entity.position.y)),
    Math.max(-1, Math.min(1, target.velocity.norm()))
  ]
  // score the previous move: hits landed minus health lost
  function record () {
    if (!last || Date.now() - last.time > 1500) return
    const r = Math.max(-1, Math.min(1, landed - (last.health - bot.health) / 4))
    const line = JSON.stringify({ s: last.s, a: last.a, r }) + '\n'
    fs.appendFile(DATA, line, () => {})
    drive.queue(line)
    fresh++
    if (++total % 50 === 0) log('learn', `${total} fight moves recorded`)
  }
  function apply (action) {
    const on = { push: ['forward', 'sprint'], hold: [], back: ['back'], left: ['left'], right: ['right'], jump: ['forward', 'jump'] }[ACTIONS[action]]
    for (const c of ['forward', 'back', 'left', 'right', 'sprint', 'jump']) bot.setControlState(c, on.includes(c))
  }
  // called every combat tick. Picks a move twice a second and holds it
  ctx.moveModel = (target, d) => {
    if (ctx.cfg.features.neural === false || d > 6) return
    if (last && last.target === target && Date.now() - last.time < 500) return apply(last.a)
    fs.mkdirSync(DIR, { recursive: true })
    record()
    const s = observe(target, d)
    const explore = Math.random() < (net ? 0.15 : 1)
    const a = explore ? Math.floor(Math.random() * ACTIONS.length) : best(net, s)
    last = { s, a, target, time: Date.now(), health: bot.health }
    landed = 0
    // until there is a model, only experiment a quarter of the time and fight normally otherwise
    if (!net && Math.random() > 0.25) { last = null; return }
    apply(a)
  }

  async function retrain () {
    if (training || ctx.combat?.target) return
    const samples = load()
    if (samples.length < MIN_SAMPLES || (net && fresh < 100)) return
    training = true
    try {
      log('learn', `training on ${samples.length} moves`)
      const result = await train(samples.concat(prior.samples(3000)), net ? JSON.parse(JSON.stringify(net)) : undefined)
      net = result.net; net.prior = true; fresh = 0
      fs.writeFileSync(MODEL, JSON.stringify(net))
      // keep the file from growing forever
      fs.writeFileSync(DATA, samples.map(x => JSON.stringify(x)).join('\n') + '\n')
      log('learn', `model trained, error ${result.loss.toFixed(3)}`)
      drive.upload()
    } catch (e) {
      log('learn', 'training failed: ' + e.message)
    } finally { training = false }
  }
  const timer = setInterval(retrain, 120000)
  setTimeout(retrain, 30000)
  bot.once('end', () => clearInterval(timer))
}
module.exports = attach
Object.assign(module.exports, { train, best, create, ACTIONS })

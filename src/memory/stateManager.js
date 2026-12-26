const fs = require('fs')
const path = require('path')
const { log } = require('../util')
const FILE = path.join(__dirname, '../../data/state.json')

function load () {
  const base = { home: null, dangers: [], explored: [], chests: [], stats: {} }
  try { return Object.assign(base, JSON.parse(fs.readFileSync(FILE, 'utf8'))) } catch { return base }
}
const state = load()
function save () {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true })
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(state, null, 2))
    fs.renameSync(FILE + '.tmp', FILE)
  } catch (e) { log('state', 'save failed: ' + e.message) }
}
const flat = p => ({ x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) })
function remember (list, pos, max = 100) {
  state[list].push(flat(pos))
  if (state[list].length > max) state[list].shift()
}
const isDangerous = p => state.dangers.some(d => Math.hypot(d.x - p.x, d.y - p.y, d.z - p.z) < 12)
module.exports = { state, save, remember, isDangerous, flat }

// sends recorded fights and the model to your Google Drive through your own Apps Script web app
const fs = require('fs')
const path = require('path')
const { log } = require('../util')
const google = require('./googleLogin')

const DIR = path.join(__dirname, '../../data')
const CONFIG = path.join(DIR, 'drive.json')
const OUTBOX = path.join(DIR, 'upload.jsonl')
const SENDING = path.join(DIR, 'upload.sending')
const MODEL = path.join(DIR, 'model.json')
let busy = false, modelSent = 0, brainSent = '{}'

const read = file => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }
// a list of drives, used in order
function drives () { try { return [].concat(JSON.parse(read(CONFIG))) } catch { return [] } }

async function send (account, name, content) {
  if (account.refresh_token) return google.send(account, name, content)
  const { url, secret } = account
  const res = await fetch(url, { method: 'POST', body: JSON.stringify({ secret, name, content }), signal: AbortSignal.timeout(30000) })
  const text = await res.text()
  if (!res.ok || text.trim() !== 'ok') throw new Error(`Drive said: ${res.status} ${text.slice(0, 80)}`)
}
// full or broken drive: try the next one
async function post (list, name, content) {
  let error
  for (const [i, drive] of list.entries()) {
    try { return await send(drive, name, content) } catch (e) { error = e; log('drive', `drive ${i + 1}: ${e.message}`) }
  }
  throw error
}
async function upload () {
  const cfg = drives()
  if (!cfg.length || busy) return
  busy = true
  try {
    // a file left over from a failed try goes first; new moves keep collecting in the outbox
    if (!fs.existsSync(SENDING) && fs.existsSync(OUTBOX)) fs.renameSync(OUTBOX, SENDING)
    if (fs.existsSync(SENDING)) {
      await post(cfg, `fights-${Date.now()}.jsonl`, read(SENDING))
      fs.unlinkSync(SENDING)
      log('drive', 'fights saved to Google Drive')
    }
    // what it learned about survival and opponents (never the login password)
    let learned = '{}'
    try { const s = JSON.parse(read(path.join(DIR, 'state.json'))); learned = JSON.stringify({ fights: s.learn, depths: s.depths, stats: s.stats }) } catch {}
    if (learned !== brainSent) { await post(cfg, 'learned.json', learned); brainSent = learned }
    const changed = fs.existsSync(MODEL) ? fs.statSync(MODEL).mtimeMs : 0
    if (changed > modelSent) { await post(cfg, 'model.json', read(MODEL)); modelSent = changed; log('drive', 'model saved to Google Drive') }
  } catch (e) {
    log('drive', 'upload failed: ' + e.message)
  } finally { busy = false }
}
function setup (url, secret) {
  fs.mkdirSync(DIR, { recursive: true })
  const list = drives().filter(d => d.url !== url).concat({ url, secret })
  fs.writeFileSync(CONFIG, JSON.stringify(list))
  return list.length
}
function addAccount (account) {
  fs.mkdirSync(DIR, { recursive: true })
  const list = drives().concat(account)
  fs.writeFileSync(CONFIG, JSON.stringify(list))
  return list.length
}
// true if at least one Drive accepts a write
async function check () {
  const list = drives()
  if (!list.length) return false
  try { await post(list, 'ping.txt', new Date().toISOString()); return true } catch { return false }
}
const queue = line => fs.appendFile(OUTBOX, line, () => {})
setInterval(upload, 600000).unref()
module.exports = { upload, setup, queue, addAccount, check }

// sends recorded fights and the model to your Google Drive through your own Apps Script web app
const fs = require('fs')
const path = require('path')
const { log } = require('../util')

const DIR = path.join(__dirname, '../../data')
const CONFIG = path.join(DIR, 'drive.json')
const OUTBOX = path.join(DIR, 'upload.jsonl')
const SENDING = path.join(DIR, 'upload.sending')
const MODEL = path.join(DIR, 'model.json')
let busy = false, modelSent = 0

const read = file => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }
function settings () { try { return JSON.parse(read(CONFIG)) } catch { return null } }

async function post ({ url, secret }, name, content) {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify({ secret, name, content }), signal: AbortSignal.timeout(30000) })
  const text = await res.text()
  if (!res.ok || text.trim() !== 'ok') throw new Error(`Drive said: ${res.status} ${text.slice(0, 80)}`)
}
async function upload () {
  const cfg = settings()
  if (!cfg || busy) return
  busy = true
  try {
    // a file left over from a failed try goes first; new moves keep collecting in the outbox
    if (!fs.existsSync(SENDING) && fs.existsSync(OUTBOX)) fs.renameSync(OUTBOX, SENDING)
    if (fs.existsSync(SENDING)) {
      await post(cfg, `fights-${Date.now()}.jsonl`, read(SENDING))
      fs.unlinkSync(SENDING)
      log('drive', 'fights saved to Google Drive')
    }
    const changed = fs.existsSync(MODEL) ? fs.statSync(MODEL).mtimeMs : 0
    if (changed > modelSent) { await post(cfg, 'model.json', read(MODEL)); modelSent = changed; log('drive', 'model saved to Google Drive') }
  } catch (e) {
    log('drive', 'upload failed: ' + e.message)
  } finally { busy = false }
}
function setup (url, secret) {
  fs.mkdirSync(DIR, { recursive: true })
  fs.writeFileSync(CONFIG, JSON.stringify({ url, secret }))
}
const queue = line => fs.appendFile(OUTBOX, line, () => {})
setInterval(upload, 600000).unref()
module.exports = { upload, setup, queue }

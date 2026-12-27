// "TV style" Google sign in from the console, then upload straight to Drive.
// Scope drive.file: the bot can only see files it created itself.
const fs = require('fs')
const path = require('path')
const { log, sleep } = require('../util')

const CLIENT = path.join(__dirname, '../../data/google-client.json')
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const API = 'https://www.googleapis.com'
const form = async (url, data) => (await fetch(url, { method: 'POST', body: new URLSearchParams(data), signal: AbortSignal.timeout(20000) })).json()

function setClient (id, secret) {
  fs.mkdirSync(path.dirname(CLIENT), { recursive: true })
  fs.writeFileSync(CLIENT, JSON.stringify({ client_id: id, client_secret: secret }))
}
// returns an account to store, or null
async function login () {
  let client
  try { client = JSON.parse(fs.readFileSync(CLIENT, 'utf8')) } catch {
    log('drive', 'first run: .googleclient <client-id> <client-secret>'); return null
  }
  const code = await form('https://oauth2.googleapis.com/device/code', { client_id: client.client_id, scope: SCOPE })
  if (!code.device_code) { log('drive', 'login failed: ' + (code.error || 'check the client id')); return null }
  log('drive', `open ${code.verification_url} and enter: ${code.user_code}`)
  let wait = (code.interval || 5) * 1000
  for (const end = Date.now() + code.expires_in * 1000; Date.now() < end;) {
    await sleep(wait)
    const t = await form('https://oauth2.googleapis.com/token', { ...client, device_code: code.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' })
    if (t.refresh_token) return { ...client, refresh_token: t.refresh_token }
    if (t.error === 'slow_down') wait += 5000
    else if (t.error !== 'authorization_pending') { log('drive', 'login failed: ' + t.error); return null }
  }
  log('drive', 'code expired, type .login again')
  return null
}
async function send (account, name, content) {
  const { access_token: token, error } = await form('https://oauth2.googleapis.com/token', {
    client_id: account.client_id, client_secret: account.client_secret, refresh_token: account.refresh_token, grant_type: 'refresh_token'
  })
  if (!token) throw new Error(`sign in again with .login (${error})`)
  const call = async (url, options = {}) => {
    const res = await fetch(API + url, { ...options, headers: { authorization: `Bearer ${token}`, ...options.headers }, signal: AbortSignal.timeout(60000) })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error?.message || `Drive error ${res.status}`)
    return json
  }
  const { storageQuota: q } = await call('/drive/v3/about?fields=storageQuota')
  if (q.limit && q.limit - q.usage < 100 * 1024 * 1024) throw new Error('Drive is full')
  const find = async query => (await call(`/drive/v3/files?fields=files(id)&q=${encodeURIComponent(query + ' and trashed=false')}`)).files[0]?.id
  const folder = await find("name='SoldanBot' and mimeType='application/vnd.google-apps.folder'") ||
    (await call('/drive/v3/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'SoldanBot', mimeType: 'application/vnd.google-apps.folder' }) })).id
  const existing = await find(`name='${name}' and '${folder}' in parents`)
  if (existing) return call(`/upload/drive/v3/files/${existing}?uploadType=media`, { method: 'PATCH', body: content })
  const body = `--x\r\ncontent-type: application/json\r\n\r\n${JSON.stringify({ name, parents: [folder] })}\r\n--x\r\ncontent-type: text/plain\r\n\r\n${content}\r\n--x--`
  return call('/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'content-type': 'multipart/related; boundary=x' }, body })
}
module.exports = { setClient, login, send }

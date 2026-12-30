// the BOTS page: a small control room for every bot, its log, proxies and timings
/* global $, api, pw, attack, keys, press */
// in its own scope, so names here never clash with the game view's
;(() => {
const css = document.createElement('style')
css.textContent = `
:root{--bg:#0b0f14;--card:#131a23;--raise:#1b2430;--edge:#253142;--ink:#e8eef6;--dim:#8494a8;--go:#3ddc97;--warn:#ffc857;--bad:#ff6b6b;--info:#5cc8ff}
#panel,#lock{position:fixed;inset:0;z-index:4;background:radial-gradient(1000px 500px at 80% -10%,#143328 0,transparent 60%),radial-gradient(800px 500px at -10% 110%,#14263f 0,transparent 60%),var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#panel{display:none;overflow:auto;touch-action:pan-y;padding:0 0 92px}
body.managing #panel{display:block}
body.managing #stick,body.managing .round,body.managing #bots,body.managing #log,body.managing #info,body.managing #top{display:none}
#lock{z-index:9;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px}
body.locked #lock{display:flex}
#lock h1{margin:4px 0;font-size:22px;letter-spacing:.02em}
#lockWhy{color:var(--bad);margin:0;min-height:20px}
.cube{width:46px;height:46px;border-radius:10px;background:linear-gradient(#5be38a 0 34%,#8a5a36 34%);box-shadow:0 0 0 1px #0006,0 10px 30px #3ddc9744}
#panel button,#panel input,#panel select,#lock input,#lock button{position:static;width:auto;height:38px;box-sizing:border-box;font:500 13px system-ui,-apple-system,sans-serif;color:var(--ink);background:var(--raise);border:1px solid var(--edge);border-radius:11px;padding:0 13px;text-shadow:none;touch-action:manipulation;cursor:pointer}
#panel input,#lock input{cursor:text;min-width:0;user-select:text;-webkit-user-select:text}
#panel input:focus,#panel select:focus,#lock input:focus{outline:2px solid var(--go);outline-offset:1px}
#panel button:active{transform:scale(.96)}
#panel .go,#lock button{background:var(--go);border-color:var(--go);color:#062316;font-weight:700}
#panel .no{background:#ff6b6b1c;border-color:#ff6b6b66;color:#ff9d9d}
.wrap{max-width:860px;margin:0 auto;padding:0 12px}
.head{position:sticky;top:0;z-index:2;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:#0b0f14cc;border-bottom:1px solid var(--edge);padding:12px 0 10px}
.brand{display:flex;align-items:center;gap:10px}
.brand .cube{width:30px;height:30px;border-radius:8px;box-shadow:none}
.brand b{font-size:16px}.brand small{display:block;color:var(--dim);font-size:11px}
.brand button{margin-left:auto}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}
.stat{background:var(--card);border:1px solid var(--edge);border-radius:13px;padding:7px 10px}
.stat b{display:block;font:700 21px/1.15 ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums}
.stat span{color:var(--dim);font-size:11px;text-transform:uppercase;letter-spacing:.08em}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.row>.grow,#panel .row>input.grow{flex:1;min-width:170px}
#panel .row>button.grow,.row>div.grow{min-width:130px}
.card{background:var(--card);border:1px solid var(--edge);border-radius:16px;padding:12px;margin:10px 0}
.card h3{margin:0 0 9px;font-size:12px;color:var(--dim);text-transform:uppercase;letter-spacing:.09em}
.chips{display:flex;gap:6px;overflow:auto;padding:2px 0}
#panel .chips button{height:30px;border-radius:99px;white-space:nowrap}
#panel .chips button.on{background:var(--ink);color:#0b0f14;border-color:var(--ink)}
.bot{background:var(--card);border:1px solid var(--edge);border-left:4px solid var(--state);border-radius:14px;padding:10px;margin:8px 0;--state:#3a4759}
.bot.online{--state:var(--go)}.bot.joining{--state:var(--warn)}.bot.waiting{--state:var(--info)}.bot.needs{--state:var(--bad)}.bot.away{--state:#b18cff}
.meter{height:4px;background:var(--edge);border-radius:9px;overflow:hidden;margin-top:9px}.meter i{display:block;height:100%;background:var(--go);transition:width .4s}
.bot .top{display:flex;gap:10px;align-items:center}
.bot canvas{position:static;width:36px;height:36px;border-radius:8px;image-rendering:pixelated;flex:none;cursor:pointer}
.bot.ticked canvas{outline:3px solid var(--go);outline-offset:2px}
.bot .who{flex:1;min-width:0;cursor:pointer}
.bot .who b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bot .who small{display:block;color:var(--dim);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pill{font-size:11px;font-weight:700;color:var(--state);text-transform:uppercase;letter-spacing:.06em}
.bot .more{margin-top:10px;border-top:1px solid var(--edge);padding-top:10px;display:grid;gap:8px}
#events{font:12px/1.6 ui-monospace,Menlo,monospace;background:#070a0e;border:1px solid var(--edge);border-radius:12px;padding:10px;height:56vh;overflow:auto;white-space:pre-wrap;word-break:break-word;user-select:text;-webkit-user-select:text;touch-action:pan-y}
#events div.bad{color:#ff9d9d}#events div.good{color:var(--go)}#events i{color:var(--dim);font-style:normal}
.field{display:grid;gap:4px;flex:1;min-width:110px;color:var(--dim);font-size:12px}
.nav{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:5;display:none;gap:4px;background:#131a23ee;border:1px solid var(--edge);border-radius:18px;padding:5px;box-shadow:0 12px 40px #000a}
body.managing .nav{display:flex}
#panel .nav button{border:0;background:none;color:var(--dim);border-radius:13px;min-width:70px}
#panel .nav button.on{background:var(--go);color:#062316;font-weight:700}
#bulk{position:fixed;left:8px;right:8px;bottom:70px;z-index:4;margin:0 auto;max-width:840px;background:#1b2430f5;border:1px solid var(--go);border-radius:16px;padding:10px;display:none}
#toast{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:10;background:var(--ink);color:#0b0f14;border-radius:12px;padding:9px 14px;font-weight:600;max-width:88%;display:none}
#toast.bad{background:var(--bad);color:#2a0505}
@media (max-width:420px){.stat b{font-size:17px}.stat span{font-size:10px}}
`
document.head.appendChild(css)

const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return el }
const button = (textContent, onclick, className = '') => make('button', { type: 'button', textContent, onclick, className })
const input = (id, placeholder, more = {}) => make('input', { id, placeholder, autocomplete: 'off', ...more })
const picked = new Set(), opened = new Set()
let data = { bots: [], proxies: [], settings: {} }, watching = 0, filter = 'active', tab = 'bots', drawn = new Map(), log = []

let toastTimer = null
function toast (text, bad) {
  const t = $('toast')
  t.textContent = text; t.className = bad ? 'bad' : ''; t.style.display = 'block'
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.style.display = 'none' }, 3500)
}
async function manage (body) {
  const res = await api('/manage', body).then(r => r.json()).catch(() => ({ error: 'cannot reach the bot' }))
  if (res.error) toast(res.error, true); else if (res.ok) toast(res.ok); else if (res.sent) toast(`sent from ${res.sent} bot(s)`)
  refresh(false)
  return res
}
const proxyChoice = (value, onpick) => {
  const el = make('select', {}, new Option('Direct', ''), ...data.proxies.map(p => new Option(p.name, p.name)))
  el.value = data.proxies.some(p => p.name === value) ? value : ''
  el.onchange = () => onpick(el.value)
  return el
}
// a small block face made from the name, so every bot is recognisable
function face (name) {
  let h = 2166136261
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  const c = make('canvas', { width: 8, height: 8 }), g = c.getContext('2d'), hue = h % 360
  g.fillStyle = `hsl(${25 + h % 15} 45% ${52 + (h >> 4) % 18}%)`; g.fillRect(0, 0, 8, 8) // skin
  g.fillStyle = `hsl(${hue} 55% 32%)`; g.fillRect(0, 0, 8, 2 + (h >> 8) % 2); g.fillRect(0, 0, 1, 4); g.fillRect(7, 0, 1, 4) // hair
  g.fillStyle = '#fff'; g.fillRect(1, 4, 1, 1); g.fillRect(6, 4, 1, 1)
  g.fillStyle = `hsl(${(hue + 160) % 360} 60% 38%)`; g.fillRect(2, 4, 1, 1); g.fillRect(5, 4, 1, 1)
  g.fillStyle = '#0005'; g.fillRect(3, 6, 2, 1)
  return c
}

// ---------- layout
const stat = (id, label) => make('div', { className: 'stat' }, make('b', { id, textContent: '0' }), make('span', { textContent: label }))
const card = (title, ...kids) => make('div', { className: 'card' }, make('h3', { textContent: title }), ...kids)
const page = (id, ...kids) => make('section', { id: 'tab-' + id, hidden: id !== 'bots' }, ...kids)
const FILTERS = { active: ['Active', b => b.status !== 'off'], online: ['In server', b => b.status === 'online'], waiting: ['Waiting', b => ['waiting', 'joining'].includes(b.status)], away: ['Away', b => b.status === 'away'], problem: ['Problems', b => b.status === 'needs proxy' || /KICKED|error|failed|WRONG/.test(b.last)], stopped: ['Stopped', b => b.status === 'stopped'], all: ['All', () => true] }

$('panel').append(
  make('div', { className: 'head' }, make('div', { className: 'wrap' },
    make('div', { className: 'brand' }, make('div', { className: 'cube' }), make('div', {}, make('b', { textContent: 'Soldan Control' }), make('small', { id: 'where' })), button('🎮 Play view', () => open_(false))),
    make('div', { className: 'stats' }, stat('sIn', 'in server'), stat('sJoin', 'joining'), stat('sWait', 'waiting'), stat('sAll', 'bots')),
    make('div', { className: 'meter' }, make('i', { id: 'ram' })), make('small', { id: 'ramText', style: 'color:var(--dim);font-size:11px' }))),
  make('div', { className: 'wrap' },
    page('bots',
      make('div', { className: 'card row' }, button('▶ Start all', () => manage({ do: 'startall' }), 'go grow'),
        make('button', {
          id: 'stopAll',
          type: 'button',
          className: 'no grow',
          textContent: '■ Stop all',
          // first press: leave one by one. While that runs the same button forces it
          onclick: () => {
            if (data.stopping) return confirm('Disconnect every bot right now?') && manage({ do: 'forcestop' })
            if (confirm('Stop every bot? They leave one at a time')) manage({ do: 'stop', id: 'all' })
          }
        })),
      make('div', { className: 'row' }, input('find', 'Search a bot…', { className: 'grow', oninput: () => drawList() }),
        button('Tick all shown', () => { const ids = [...drawn.keys()], all = ids.every(i => picked.has(i)); for (const i of ids) all ? picked.delete(i) : picked.add(i); drawList() })),
      make('div', { className: 'chips', id: 'chips', style: 'margin-top:8px' }),
      make('div', { id: 'list' })),
    page('log',
      card('Live log',
        make('div', { className: 'row', style: 'margin-bottom:8px' }, make('select', { id: 'logWho', className: 'grow', onchange: () => { watching = Number($('logWho').value); refresh(false) } }),
          make('select', { id: 'logKind', onchange: () => drawLog() }, new Option('Everything', ''), new Option('Problems only', 'bad')),
          button('Copy', () => navigator.clipboard?.writeText($('events').innerText).then(() => toast('copied'), () => toast('select the text to copy it', true)) ?? toast('select the text to copy it', true))),
        make('div', { id: 'events' }),
        make('div', { className: 'row', style: 'margin-top:8px' }, input('sayText', 'Say as this bot, or /command', { className: 'grow', maxLength: 200 }),
          button('Send', async () => {
            const ids = watching ? [watching] : [...picked]
            if (!ids.length) return toast('pick a bot above, or tick bots', true)
            const res = await manage({ do: 'say', id: ids, text: $('sayText').value })
            if (res.sent) $('sayText').value = ''
          }, 'go')))),
    page('add',
      card('New bot',
        make('div', { className: 'row' }, input('newName', 'Player name', { className: 'grow', maxLength: 16 }), button('🎲', () => {
          const a = ['Kasun', 'Sahan', 'Dinuka', 'Chamod', 'Isuru', 'Lahiru', 'Nethmi', 'Hiruni', 'Sachini', 'Tharindu', 'Ravindu', 'Yasiru'], b = ['_LK', 'SL', '_sl', 'MC', '_yt', 'Gaming', 'PlayZ']
          const any = l => l[Math.floor(Math.random() * l.length)]
          $('newName').value = any(a) + any(b) + Math.floor(Math.random() * 99)
        }), make('span', { id: 'newProxy' }),
        button('Add and start', async () => {
          const res = await manage({ do: 'add', name: $('newName').value, proxy: $('newProxy').firstChild?.value })
          if (!res.id) return
          $('newName').value = ''
          await manage({ do: 'start', id: res.id })
          showLog(res.id)
        }, 'go'))),
      card('Many at once, with Sri Lankan names',
        make('div', { className: 'row' }, input('manyCount', 'How many (1-50)', { type: 'number', min: 1, max: 50, className: 'grow' }), make('span', { id: 'manyProxy' }),
          button('Add', async () => {
            const res = await manage({ do: 'addmany', count: $('manyCount').value, proxy: $('manyProxy').firstChild?.value })
            if (!res.ids) return
            for (const id of res.ids) picked.add(id)
            filter = 'all'; go('bots')
          }, 'go')))),
    page('proxy',
      card('Saved SOCKS5 proxies', make('div', { id: 'proxyList' })),
      card('Save a proxy',
        make('div', { className: 'row' }, input('proxyName', 'Name, e.g. SG 1', { className: 'grow' }), input('proxyUrl', 'socks5://user:password@host:port', { className: 'grow' }),
          button('Save', async () => { const res = await manage({ do: 'addproxy', name: $('proxyName').value, url: $('proxyUrl').value }); if (res.name) { toast(res.name + ' saved'); $('proxyName').value = $('proxyUrl').value = '' } }, 'go')))),
    page('set',
      card('Natural mode: bots come and go like real players',
        make('div', { className: 'chips', id: 'natural' }),
        make('div', { id: 'naturalFields', className: 'row', style: 'margin-top:9px' }),
        make('div', { id: 'naturalNow', style: 'color:var(--dim);font-size:12px;margin-top:8px' })),
      card('Bot 1 mode', make('div', { className: 'chips', id: 'modes' })),
      card('Timing, in seconds', make('div', { id: 'timing', className: 'row' }),
        make('div', { className: 'row', style: 'margin-top:10px' }, button('Save timing', async () => {
          await manage({ do: 'settings', settings: Object.fromEntries([...document.querySelectorAll('#timing input')].map(i => [i.name, i.value])) })
          timingDrawn = false; toast('timing saved')
        }, 'go'))),
      card('This page', make('div', { className: 'row' }, button('Lock', () => { sessionStorage.removeItem('pw'); location.reload() }, 'no'))))),
  make('div', { id: 'bulk' }),
  make('nav', { className: 'nav' }, ...[['bots', 'Bots'], ['log', 'Log'], ['add', 'Add'], ['proxy', 'Proxy'], ['set', 'Settings']].map(([id, text]) =>
    make('button', { type: 'button', textContent: text, id: 'nav-' + id, className: id === 'bots' ? 'on' : '', onclick: () => go(id) })))
)
$('panel').append(make('div', { id: 'toast' }))

function go (id) {
  tab = id
  for (const s of $('panel').querySelectorAll('section')) s.hidden = s.id !== 'tab-' + id
  for (const b of $('panel').querySelectorAll('.nav button')) b.className = b.id === 'nav-' + id ? 'on' : ''
  $('panel').scrollTop = 0
  drawBulk(); refresh(false)
}
function showLog (id) { watching = id; go('log') }

// ---------- bots
function row (b) {
  const running = b.status !== 'stopped' && b.status !== 'off'
  const state = b.status === 'online' ? [b.up, b.hp !== null && `❤ ${b.hp}`, b.wait].filter(Boolean).join(' · ') : [b.wait, b.last].filter(Boolean).join(' · ')
  const toggle = () => { opened.has(b.id) ? opened.delete(b.id) : opened.add(b.id); drawList() }
  const avatar = face(b.name)
  avatar.title = 'tick'
  avatar.onclick = () => { picked.has(b.id) ? picked.delete(b.id) : picked.add(b.id); drawList() }
  const more = opened.has(b.id) && make('div', { className: 'more' },
    make('small', { textContent: [b.last, b.at && 'at ' + b.at].filter(Boolean).join(' · ') || 'no history yet' }),
    make('div', { className: 'row' }, proxyChoice(b.proxy, proxy => manage({ do: 'proxy', id: b.id, proxy })),
      button('↻ Restart', () => manage({ do: 'restart', id: b.id })),
      button('Log', () => showLog(b.id)),
      button('🎮 Play', async () => { await api('/select?id=' + b.id, {}); open_(false) }),
      button('✎ Rename', () => {
        const name = prompt(`New name for ${b.name}. The server sees it as a new player`, b.name)
        if (name && name !== b.name) manage({ do: 'rename', id: b.id, name })
      }),
      button(b.auto ? 'Auto-join: on' : 'Auto-join: off', () => manage({ do: 'auto', id: b.id, on: !b.auto }))))
  return make('div', { className: `bot ${b.status.split(' ')[0]}${picked.has(b.id) ? ' ticked' : ''}` },
    make('div', { className: 'top' }, avatar,
      make('div', { className: 'who', onclick: toggle },
        make('b', { textContent: b.name }),
        make('small', {}, make('span', { className: 'pill', textContent: b.status }), ` #${b.id}${b.proxy ? ' · ' + b.proxy : ''} ${state ? '· ' + state : ''}`)),
      button(running ? '■' : '▶', () => manage({ do: running ? 'stop' : 'start', id: b.id }), running ? 'no' : 'go'),
      b.status === 'waiting' && button('Now', () => manage({ do: 'start', id: b.id }))),
    more)
}
function drawList () {
  const find = $('find').value.toLowerCase()
  const shown = data.bots.filter(b => find ? b.name.toLowerCase().includes(find) : FILTERS[filter][1](b))
  const names = data.proxies.map(p => p.name).join()
  const rows = new Map()
  for (const b of shown) {
    // only rebuild a row that changed, so a tap or an open menu is not lost
    const key = JSON.stringify([b, picked.has(b.id), opened.has(b.id), names])
    const old = drawn.get(b.id)
    const busy = old && document.activeElement?.tagName === 'SELECT' && old.el.contains(document.activeElement)
    rows.set(b.id, old && (old.key === key || busy) ? old : { key, el: row(b) })
  }
  const list = $('list'), wanted = [...rows.values()].map(r => r.el)
  for (const el of [...list.children]) if (!wanted.includes(el)) el.remove()
  wanted.forEach((el, n) => { if (list.children[n] !== el) list.insertBefore(el, list.children[n] || null) })
  if (!wanted.length && !list.textContent) list.append(make('div', { className: 'card', textContent: 'No bots here. Pick "All" to see every bot.' }))
  drawn = rows
  redraw('chips', Object.entries(FILTERS).map(([id, [text, is]]) => [id, `${text} ${data.bots.filter(is).length}`, id === filter]),
    ([id, text, on]) => button(text, () => { filter = id; drawList() }, on ? 'on' : ''))
  drawBulk()
}
// replace the children of an element only when what they show changes
const shownAs = {}
function redraw (id, items, build) {
  const key = JSON.stringify(items)
  if (shownAs[id] === key) return
  shownAs[id] = key
  $(id).replaceChildren(...items.map(build))
}
function drawBulk () {
  const bar = $('bulk')
  bar.style.display = picked.size && tab === 'bots' && document.body.classList.contains('managing') ? 'block' : 'none'
  const names = data.proxies.map(p => p.name)
  redraw('bulk', picked.size ? [[picked.size, names]] : [], () => {
    const each = what => () => { for (const id of picked) manage({ do: what, id }) }
    const use = proxy => manage({ do: 'proxy', id: [...picked], proxy })
    return make('div', { className: 'row' }, make('b', { textContent: `${picked.size} ticked` }),
      button('▶ Start', each('start'), 'go'), button('■ Stop', each('stop'), 'no'), button('↻ Restart', each('restart')),
      ...names.map(n => button('Use ' + n, () => use(n))), button('Direct', () => use('')),
      button('Say…', () => { watching = 0; go('log') }), button('✕', () => { picked.clear(); drawList() }))
  })
}

// ---------- log, proxies, settings
function drawLog () {
  const bad = /KICKED|error|failed|WRONG|disconnected|died|no answer|not joining/
  const box = $('events'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40
  const lines = log.filter(e => !$('logKind').value || bad.test(e.text))
  redraw('events', lines.map(e => [e.time, e.id, e.name, e.text]), ([time, , name, text]) =>
    make('div', { className: bad.test(text) ? 'bad' : /IN THE SERVER/.test(text) ? 'good' : '' }, make('i', { textContent: new Date(time).toLocaleTimeString() + '  ' + (watching ? '' : name + '  ') }), text))
  if (!lines.length) { box.textContent = 'Nothing yet. Start a bot.'; shownAs.events = null }
  if (atEnd) box.scrollTop = box.scrollHeight
}
function drawWho () {
  if (document.activeElement === $('logWho')) return
  redraw('logWho', [[0, 'All bots'], ...data.bots.filter(b => b.status !== 'off' || b.id === watching).map(b => [b.id, b.name])], ([id, name]) => new Option(name, id))
  $('logWho').value = watching
}
function drawProxies () {
  redraw('proxyList', data.proxies.length ? data.proxies.map(p => [p.name, p.address, data.bots.filter(b => b.proxy === p.name).length]) : [null], p => p
    ? make('div', { className: 'row', style: 'margin:6px 0' }, make('div', { className: 'grow' }, make('b', { textContent: p[0] }), make('div', { textContent: `${p[1]} · ${p[2]} bot(s)`, style: 'color:var(--dim);font-size:12px' })),
      button('Test', () => { toast('testing…'); manage({ do: 'testproxy', name: p[0] }) }),
      button('Remove', () => confirm(`Remove ${p[0]}?`) && manage({ do: 'removeproxy', name: p[0] }), 'no'))
    : make('div', { textContent: 'None saved yet.', style: 'color:var(--dim)' }))
  for (const id of ['newProxy', 'manyProxy']) redraw(id, [data.proxies.map(p => p.name)], () => proxyChoice($(id).firstChild?.value, () => {}))
}
let timingDrawn = false, naturalDrawn = false
const NATURAL = { min: 'Online, at least', max: 'at most', stayMin: 'Stays (minutes), from', stayMax: 'to' }
const saveNatural = on => manage({ do: 'natural', natural: { on, ...Object.fromEntries([...document.querySelectorAll('#naturalFields input')].map(i => [i.name, i.value])) } }).then(() => { naturalDrawn = false })
const TIMING = { joinMin: 'Join gap, from', joinMax: 'to', startMin: 'Start all gap, from', startMax: 'to', stopMin: 'Stop all gap, from', stopMax: 'to', tries: 'Tries before a day off' }
function drawSettings () {
  redraw('natural', [[true, 'On'], [false, 'Off'], ['save', 'Save numbers']].map(c => [...c, c[0] === data.natural.on]),
    ([value, text, on]) => button(text, () => { saveNatural(value === 'save' ? data.natural.on : value); toast(value === 'save' ? 'saved' : `natural mode ${value ? 'on' : 'off'}`) }, on ? 'on' : ''))
  $('naturalNow').textContent = data.natural.on ? `Aiming for ${data.natural.target} bots right now, not counting bot 1. Uses bots with auto-join on.` : 'Off: bots with auto-join on stay in all the time.'
  if (!naturalDrawn) {
    naturalDrawn = true
    $('naturalFields').replaceChildren(...Object.entries(NATURAL).map(([name, label]) => make('label', { className: 'field' }, label, make('input', { name, type: 'number', min: 0, value: data.natural[name] }))))
  }
  redraw('modes', [['survival', 'Survival'], ['afk', 'AFK'], ['practice', 'PvP practice']].map(m => [...m, m[0] === data.mode]),
    ([id, text, on]) => button(text, () => manage({ do: 'mode', mode: id }), on ? 'on' : ''))
  if (timingDrawn) return
  timingDrawn = true
  $('timing').replaceChildren(...Object.entries(TIMING).map(([name, label]) => make('label', { className: 'field' }, label, make('input', { name, type: 'number', min: 1, value: data.settings[name] }))))
}

let timer = null
async function refresh (again = true) {
  if (again) clearTimeout(timer)
  if (document.body.classList.contains('managing') && !document.body.classList.contains('locked')) {
    try {
      const [panel, events] = await Promise.all([api('/panel'), api('/log' + (watching ? '?id=' + watching : ''))])
      if (panel.status === 401) lock('wrong password')
      else if (panel.status === 423) lock()
      else if (panel.ok && events.ok) {
        data = await panel.json()
        log = await events.json()
        const count = s => data.bots.filter(b => b.status === s).length
        $('sIn').textContent = count('online'); $('sJoin').textContent = count('joining'); $('sWait').textContent = count('waiting'); $('sAll').textContent = data.bots.length
        $('where').textContent = data.server + (data.stopping ? ` · ${data.stopping} leaving` : '') + (data.closing ? ' · server is stopping' : '')
        $('stopAll').textContent = data.stopping ? '⚠ Force stop all' : '■ Stop all'
        $('ram').style.width = data.ramMax ? Math.min(100, data.ram / data.ramMax * 100) + '%' : '0'
        $('ram').style.background = data.ramMax && data.ram > data.ramMax * 0.85 ? 'var(--bad)' : 'var(--go)'
        $('ramText').textContent = `memory ${data.ram} MB${data.ramMax ? ' of ' + data.ramMax + ' MB' : ''}`
        drawProxies(); drawList(); drawWho(); drawLog(); drawSettings()
      } else toast(await (panel.ok ? events : panel).text(), true)
    } catch { toast('cannot reach the bot', true) }
  }
  if (again) timer = setTimeout(refresh, 1500)
}
function open_ (yes) {
  document.body.classList.toggle('managing', yes)
  drawBulk()
  if (yes) { // let go of everything in the game
    document.exitPointerLock?.()
    attack(false)
    for (const k of Object.keys(keys)) press(k, false)
    refresh()
  }
}
$('lock').onsubmit = e => {
  e.preventDefault()
  pw = $('lockPw').value // eslint-disable-line no-global-assign
  sessionStorage.setItem('pw', pw)
  $('lockPw').value = ''; $('lockWhy').textContent = ''
  document.body.classList.remove('locked')
  refresh()
}
$('manage').onclick = () => open_(true)
if (!pw) lock()
open_(true)
})()

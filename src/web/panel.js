// bot control: every bot, its log, client training, proxies and timings
/* global $, api, pw, lock, attack, keys, press */
// in its own scope, so names here never clash with the game view's
;(() => {
const css = document.createElement('style')
css.textContent = `
:root{--bg:#000;--s1:#0e0f13;--s2:#181a20;--s3:#23262f;--line:#ffffff12;--ink:#f5f6f8;--dim:#8b8f9a;--acc:#b8ff5c;--acc2:#5cffd6;--warn:#ffcb47;--bad:#ff5d73;--info:#6ab8ff;--vio:#b79bff;--f:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#panel,#lock{position:fixed;inset:0;z-index:4;background:var(--bg);color:var(--ink);font:15px/1.45 var(--f);-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
#panel{display:none;overflow:auto;touch-action:pan-y;padding-bottom:120px}
body.managing #panel{display:block}
body.managing #stick,body.managing .round,body.managing #bots,body.managing #log,body.managing #info,body.managing #top{display:none}
#panel::before{content:"";position:fixed;inset:-30% -20% auto;height:60%;background:radial-gradient(closest-side at 30% 60%,#5cffd61f,transparent),radial-gradient(closest-side at 70% 40%,#b8ff5c1a,transparent);pointer-events:none}
#panel *,#lock *{box-sizing:border-box}
#panel [hidden]{display:none!important}
#panel button,#panel input,#panel select,#lock input,#lock button{position:static;width:auto;height:44px;font:550 14px var(--f);color:var(--ink);background:var(--s2);border:0;border-radius:14px;padding:0 16px;text-shadow:none;touch-action:manipulation;cursor:pointer}
#panel input,#lock input{cursor:text;min-width:0;user-select:text;-webkit-user-select:text}
#panel :focus-visible,#lock :focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#panel button{transition:transform .12s,background .2s,color .2s}#panel button:active{transform:scale(.95)}
#panel button.pri,#lock button{background:var(--ink);color:#000;font-weight:650}
#panel button.acc{background:var(--acc);color:#0b1400;font-weight:700}
#panel button.neg{background:#ff5d731f;color:var(--bad)}
.wrap{position:relative;max-width:720px;margin:0 auto;padding:0 18px}
.head{display:flex;align-items:center;gap:12px;padding:22px 0 6px}
.head div{flex:1;min-width:0}
.head h1{margin:0;font-size:30px;font-weight:750;letter-spacing:-.03em}
.head p{margin:0;color:var(--dim);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#panel .icon{width:44px;padding:0;display:grid;place-items:center;border-radius:50%}
svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.hero{display:flex;gap:20px;align-items:center;padding:18px 0}
.ring{width:128px;height:128px;border-radius:50%;display:grid;place-items:center;flex:none;background:conic-gradient(var(--acc2),var(--acc) var(--p,0%),var(--s2) 0);-webkit-mask:radial-gradient(circle,#0000 0 0,#000 0)}
.ring>div{width:108px;height:108px;border-radius:50%;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center}
.ring b{font-size:38px;font-weight:750;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.ring span,.stats span{color:var(--dim);font-size:12px}
.stats{flex:1;display:grid;gap:9px}
.stats>div{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:7px}
.stats b{font-weight:650;font-variant-numeric:tabular-nums}
.actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.row>.grow,#panel .row>input.grow{flex:1;min-width:160px}
.seg{display:flex;gap:2px;background:var(--s1);border-radius:16px;padding:4px;overflow:auto;scrollbar-width:none;margin:14px 0 8px}
#panel .seg button{flex:1;height:34px;border-radius:12px;background:none;color:var(--dim);white-space:nowrap;padding:0 13px}
#panel .seg button.on{background:var(--s3);color:var(--ink)}
.group{background:var(--s1);border-radius:22px;overflow:hidden;margin-top:10px}
.item{display:flex;align-items:center;gap:13px;padding:13px 14px;border-bottom:1px solid var(--line);cursor:pointer}
.item:last-child{border:0}.item:active{background:var(--s2)}
.item .who{flex:1;min-width:0}
.item b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.item small{display:block;color:var(--dim);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.av{position:relative;width:42px;height:42px;flex:none}
.av canvas{position:static;width:42px;height:42px;border-radius:13px;image-rendering:pixelated}
.av i{position:absolute;right:-3px;bottom:-3px;width:13px;height:13px;border-radius:50%;background:#555;border:3px solid var(--s1)}
.online .av i{background:var(--acc)}.joining .av i{background:var(--warn);animation:blink 1s infinite}.waiting .av i{background:var(--info)}.needs .av i{background:var(--bad)}.away .av i{background:var(--vio)}
@keyframes blink{50%{opacity:.3}}
.ticked{background:#b8ff5c14}.ticked .av canvas{outline:2px solid var(--acc);outline-offset:2px}
#panel .item button{height:40px;width:40px;padding:0;border-radius:50%;display:grid;place-items:center}
.title{margin:26px 4px 8px;font-size:13px;font-weight:600;color:var(--dim)}
.box{background:var(--s1);border-radius:22px;padding:16px;margin-top:10px;display:grid;gap:12px}
.box p{margin:0;color:var(--dim);font-size:13px}
.field{display:grid;gap:6px;flex:1;min-width:120px;color:var(--dim);font-size:12.5px}
.sw{display:flex;align-items:center;justify-content:space-between;gap:12px}
#panel .sw button{width:52px;height:32px;padding:3px;border-radius:99px;background:var(--s3);flex:none}
#panel .sw button i{display:block;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .2s}
#panel .sw button.on{background:var(--acc)}#panel .sw button.on i{transform:translateX(20px);background:#000}
#events{font:12px/1.7 ui-monospace,"SF Mono",Menlo,monospace;height:54vh;overflow:auto;white-space:pre-wrap;word-break:break-word;user-select:text;-webkit-user-select:text;touch-action:pan-y}
#events div.bad{color:var(--bad)}#events div.good{color:var(--acc)}#events i{color:#5b606b;font-style:normal}
.checks{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.checks span{background:var(--s2);border-radius:13px;padding:10px 12px;font-size:13px;color:var(--dim)}
.checks span.done{background:#b8ff5c1f;color:var(--acc);font-weight:650}
.addr{font:600 16px ui-monospace,Menlo,monospace;background:var(--s2);border-radius:13px;padding:12px;word-break:break-all;user-select:all;-webkit-user-select:all}
pre.report{margin:0;font:12px/1.6 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word;max-height:46vh;overflow:auto;user-select:text;-webkit-user-select:text;touch-action:pan-y}
.nav{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:5;display:none;gap:2px;width:min(440px,calc(100% - 28px));background:#15171dd9;backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);border:1px solid var(--line);border-radius:28px;padding:7px;box-shadow:0 20px 50px #000c}
body.managing .nav{display:flex}
#panel .nav button{flex:1;height:54px;padding:0;background:none;color:var(--dim);border-radius:21px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:10.5px}
#panel .nav button.on{background:var(--ink);color:#000}
#bulk{position:fixed;left:14px;right:14px;bottom:94px;z-index:4;margin:0 auto;max-width:520px;background:#1b1e26f2;backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid var(--line);border-radius:22px;padding:12px;display:none}
#sheet{position:fixed;inset:0;z-index:8;display:none;align-items:flex-end;justify-content:center;background:#000a;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#sheet.open{display:flex}
#sheet>div{width:min(560px,100%);max-height:88%;overflow:auto;background:var(--s1);border-radius:30px 30px 0 0;padding:10px 18px calc(24px + env(safe-area-inset-bottom));display:grid;gap:10px;animation:up .22s cubic-bezier(.2,.8,.2,1)}
#sheet .grab{width:42px;height:5px;border-radius:9px;background:var(--s3);margin:0 auto 6px}
#sheet h2{margin:0;font-size:21px;letter-spacing:-.02em}#sheet p{margin:0;color:var(--dim);font-size:13px;word-break:break-word}
@keyframes up{from{transform:translateY(40px);opacity:0}}
#toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:10;background:#f5f6f8;color:#000;border-radius:99px;padding:11px 20px;font-weight:600;font-size:13.5px;max-width:92%;display:none;box-shadow:0 10px 40px #000a}
#toast.bad{background:var(--bad);color:#24030a}
#lock{z-index:9;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px}
body.locked #lock{display:flex}
#lock h1{margin:10px 0 14px;font-size:28px;font-weight:750;letter-spacing:-.03em}
#lock input,#lock button{width:min(300px,80vw)!important;height:50px!important;text-align:center}
#lockWhy{color:var(--bad);margin:0;min-height:20px}
.cube{width:64px;height:64px;border-radius:20px;background:linear-gradient(135deg,var(--acc2),var(--acc));box-shadow:0 14px 60px #5cffd655}
@media (prefers-reduced-motion:reduce){#panel *{animation:none!important;transition:none!important}}
`
document.head.appendChild(css)

const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return el }
const ICONS = {
  bots: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  log: 'M5 6h14M5 12h14M5 18h9',
  add: 'M12 5v14M5 12h14',
  train: 'M3 8l9-4 9 4-9 4zM7 10v5c3 3 7 3 10 0v-5M21 8v6',
  set: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6',
  play: 'M8 5l11 7-11 7z',
  stop: 'M7 7h10v10H7z',
  game: 'M7 8h10a5 5 0 0 1 0 10l-3-3h-4l-3 3A5 5 0 0 1 7 8zM8 11v3M6.500 12.500h3M16 12h.01'
}
const icon = name => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path')
  s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', ICONS[name]); s.append(p)
  return s
}
const button = (textContent, onclick, className = '') => make('button', { type: 'button', textContent, onclick, className })
const iconButton = (name, title, onclick, className = '') => make('button', { type: 'button', title, ariaLabel: title, onclick, className }, icon(name))
const input = (id, placeholder, more = {}) => make('input', { id, placeholder, autocomplete: 'off', ...more })
const picked = new Set()
let data = { bots: [], proxies: [], settings: {}, natural: {} }, train = {}, watching = 0, filter = 'active', tab = 'bots', log = [], sheetBot = 0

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
  g.fillStyle = `hsl(${hue} 55% 34%)`; g.fillRect(0, 0, 8, 2 + (h >> 8) % 2); g.fillRect(0, 0, 1, 4); g.fillRect(7, 0, 1, 4) // hair
  g.fillStyle = '#fff'; g.fillRect(1, 4, 1, 1); g.fillRect(6, 4, 1, 1)
  g.fillStyle = `hsl(${(hue + 160) % 360} 60% 38%)`; g.fillRect(2, 4, 1, 1); g.fillRect(5, 4, 1, 1)
  g.fillStyle = '#0005'; g.fillRect(3, 6, 2, 1)
  return c
}

// ---------- sheets (our own confirm, rename and bot actions)
function sheet (title, ...kids) {
  $('sheet').firstChild.replaceChildren(make('div', { className: 'grab' }), make('h2', { textContent: title }), ...kids.filter(Boolean))
  $('sheet').classList.add('open')
}
function close () { sheetBot = 0; $('sheet').classList.remove('open') }
function ask (title, text, yes, then, className = 'neg') {
  sheet(title, make('p', { textContent: text }), button(yes, () => { close(); then() }, className), button('Cancel', close))
}

// ---------- layout
const page = (id, ...kids) => make('section', { id: 'tab-' + id, hidden: id !== 'bots' }, ...kids)
const title = textContent => make('div', { className: 'title', textContent })
const box = (...kids) => make('div', { className: 'box' }, ...kids)
const FILTERS = { active: ['Active', b => b.status !== 'off'], online: ['Online', b => b.status === 'online'], waiting: ['Waiting', b => ['waiting', 'joining', 'away'].includes(b.status)], problem: ['Problems', b => b.status === 'needs proxy' || /KICKED|error|failed|WRONG/.test(b.last)], all: ['All', () => true] }
const TABS = [['bots', 'Bots'], ['log', 'Log'], ['add', 'Add'], ['train', 'Train'], ['set', 'Settings']]
const HEADINGS = { bots: 'Bots', log: 'Activity', add: 'New bots', train: 'Client training', set: 'Settings' }
const stat = (id, label) => make('div', {}, make('span', { textContent: label }), make('b', { id, textContent: '0' }))

$('panel').append(
  make('div', { className: 'wrap' },
    make('div', { className: 'head' }, make('div', {}, make('h1', { id: 'heading', textContent: 'Bots' }), make('p', { id: 'where' })), iconButton('game', 'Play view', () => open_(false), 'icon')),
    page('bots',
      make('div', { className: 'hero' }, make('div', { className: 'ring', id: 'ring' }, make('div', {}, make('b', { id: 'sIn', textContent: '0' }), make('span', { textContent: 'online' }))),
        make('div', { className: 'stats' }, stat('sJoin', 'Joining'), stat('sWait', 'Waiting'), stat('sAll', 'Total bots'), stat('sRam', 'Memory'))),
      make('div', { className: 'actions' }, button('Start all', () => manage({ do: 'startall' }), 'acc'),
        // first press: leave one by one. While that runs the same button forces it
        make('button', {
          id: 'stopAll',
          type: 'button',
          className: 'neg',
          textContent: 'Stop all',
          onclick: () => data.stopping
            ? ask('Force stop', 'Disconnect every bot right now?', 'Force stop all', () => manage({ do: 'forcestop' }))
            : ask('Stop all bots', 'They leave one at a time, like players do.', 'Stop all', () => manage({ do: 'stop', id: 'all' }))
        })),
      make('div', { className: 'seg', id: 'chips' }),
      make('div', { className: 'row' }, input('find', 'Search', { className: 'grow', type: 'search', oninput: () => drawList() }),
        button('Select all', () => { const ids = shown().map(b => b.id), all = ids.every(i => picked.has(i)); for (const i of ids) all ? picked.delete(i) : picked.add(i); drawList() })),
      make('div', { className: 'group', id: 'list' })),
    page('log',
      make('div', { className: 'row' }, make('select', { id: 'logWho', className: 'grow', onchange: () => { watching = Number($('logWho').value); refresh(false) } }),
        make('select', { id: 'logKind', onchange: () => drawLog() }, new Option('Everything', ''), new Option('Problems', 'bad')),
        button('Copy', () => copy($('events').innerText))),
      box(make('div', { id: 'events' })),
      make('div', { className: 'row', style: 'margin-top:10px' }, input('sayText', 'Message or /command', { className: 'grow', maxLength: 200 }),
        button('Send', async () => {
          const ids = watching ? [watching] : [...picked]
          if (!ids.length) return toast('choose a bot above, or select bots', true)
          const res = await manage({ do: 'say', id: ids, text: $('sayText').value })
          if (res.sent) $('sayText').value = ''
        }, 'pri'))),
    page('add',
      title('One bot'),
      box(make('div', { className: 'row' }, input('newName', 'Player name', { className: 'grow', maxLength: 16 }), make('span', { id: 'newProxy' })),
        button('Add and start', async () => {
          const res = await manage({ do: 'add', name: $('newName').value, proxy: $('newProxy').firstChild?.value })
          if (!res.id) return
          $('newName').value = ''
          await manage({ do: 'start', id: res.id })
          showLog(res.id)
        }, 'pri')),
      title('Many at once, with Sri Lankan names'),
      box(make('div', { className: 'row' }, input('manyCount', 'How many, 1 to 50', { type: 'number', min: 1, max: 50, className: 'grow' }), make('span', { id: 'manyProxy' })),
        button('Add bots', async () => {
          const res = await manage({ do: 'addmany', count: $('manyCount').value, proxy: $('manyProxy').firstChild?.value })
          if (!res.ids) return
          for (const id of res.ids) picked.add(id)
          filter = 'all'; go('bots')
        }, 'pri'))),
    page('train',
      box(make('p', { textContent: 'Play through the bot and it records every packet your Minecraft sends, so the bot can be matched to a real client. Chat and command text is blanked, so your password is not saved.' }),
        make('div', { id: 'trainStart', className: 'row' }, input('myName', 'Your Minecraft name', { className: 'grow', maxLength: 16 }),
          button('Start recording', async () => { try { localStorage.setItem('mcName', $('myName').value) } catch {}; await manage({ do: 'record', name: $('myName').value }) }, 'acc'))),
      make('div', { id: 'trainLive', hidden: true },
        title('1. Add this server in Minecraft and join'),
        box(make('div', { className: 'addr', textContent: location.host.includes(':') ? location.host : location.host + ':80' }), make('p', { id: 'trainState' })),
        title('2. Do all of these'),
        box(make('div', { className: 'checks', id: 'checks' }), make('p', { textContent: 'Also worth doing: ride a boat, horse and minecart, climb a ladder, swim, fly with elytra. Water is ticked only when bot 1 is near you.' }),
          button('Stop and make report', () => manage({ do: 'recordstop' }), 'neg'))),
      make('div', { id: 'trainDone', hidden: true },
        title('Last report'),
        box(make('pre', { className: 'report', id: 'report' }),
          make('div', { className: 'row' }, button('Copy report', () => copy($('report').textContent), 'pri'), button('Your packets', () => download('client')), button('Bot packets', () => download('bot'))),
          make('p', { textContent: 'Send me the report and both packet files.' })))),
    page('set',
      title('Natural mode'),
      box(make('div', { className: 'sw' }, make('div', {}, make('b', { textContent: 'Bots come and go' }), make('p', { id: 'naturalNow' })),
        make('button', { type: 'button', id: 'natural', ariaLabel: 'natural mode', onclick: () => saveNatural(!data.natural.on) }, make('i'))),
        make('div', { id: 'naturalFields', className: 'row' }), button('Save numbers', () => saveNatural(data.natural.on).then(() => toast('saved')))),
      title('Bot 1 mode'), make('div', { className: 'seg', id: 'modes' }),
      title('SOCKS5 proxies'),
      box(make('div', { id: 'proxyList' }), input('proxyName', 'Name, for example SG 1'), input('proxyUrl', 'socks5://user:password@host:port'),
        button('Save proxy', async () => { const res = await manage({ do: 'addproxy', name: $('proxyName').value, url: $('proxyUrl').value }); if (res.name) { toast(res.name + ' saved'); $('proxyName').value = $('proxyUrl').value = '' } }, 'pri')),
      title('Timing, in seconds'),
      box(make('div', { id: 'timing', className: 'row' }), button('Save timing', async () => {
        await manage({ do: 'settings', settings: Object.fromEntries([...document.querySelectorAll('#timing input')].map(i => [i.name, i.value])) })
        timingDrawn = false; toast('timing saved')
      }, 'pri')),
      title('Resource pack'),
      box(make('p', { id: 'packNow', textContent: 'Normal textures. Choose a Java Edition pack (.zip) to use it on this device.' }),
        make('input', { type: 'file', accept: '.zip', onchange: e => e.target.files[0] && usePack(e.target.files[0]).catch(err => { document.getElementById('packNow').textContent = err.message }) }),
        button('Back to normal textures', () => removePack())),
      title('This page'), box(button('Lock', () => { sessionStorage.removeItem('pw'); location.reload() }, 'neg')))),
  make('div', { id: 'bulk' }),
  make('nav', { className: 'nav' }, ...TABS.map(([id, text]) =>
    make('button', { type: 'button', id: 'nav-' + id, className: id === 'bots' ? 'on' : '', onclick: () => go(id) }, icon(id), text))),
  make('div', { id: 'sheet', onclick: e => { if (e.target.id === 'sheet') close() } }, make('div')),
  make('div', { id: 'toast' })
)
try { $('myName').value = localStorage.getItem('mcName') || '' } catch {}

const copy = text => navigator.clipboard
  ? navigator.clipboard.writeText(text).then(() => toast('copied'), () => toast('select the text to copy it', true))
  : toast('select the text to copy it', true)
async function download (which) {
  const res = await api('/trainfile?which=' + which)
  if (!res.ok) return toast(await res.text(), true)
  const a = make('a', { href: URL.createObjectURL(await res.blob()), download: `${which}-packets.txt` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
function go (id) {
  tab = id
  for (const s of $('panel').querySelectorAll('section')) s.hidden = s.id !== 'tab-' + id
  for (const b of $('panel').querySelectorAll('.nav button')) b.className = b.id === 'nav-' + id ? 'on' : ''
  $('heading').textContent = HEADINGS[id]
  $('panel').scrollTop = 0
  drawBulk(); refresh(false)
}
function showLog (id) { close(); watching = id; go('log') }

// replace the children of an element only when what they show changes
const shownAs = {}
function redraw (id, items, build) {
  const key = JSON.stringify(items)
  if (shownAs[id] === key) return
  shownAs[id] = key
  $(id).replaceChildren(...items.map(build))
}

// ---------- bots
const stateText = b => b.status === 'online'
  ? ['Online', b.up, b.hp !== null && `${Math.ceil(b.hp / 2)} hearts`, b.wait].filter(Boolean).join(' · ')
  : [b.status[0].toUpperCase() + b.status.slice(1), b.wait || b.last].filter(Boolean).join(' · ')
const running = b => b.status !== 'stopped' && b.status !== 'off'
const toggle = id => { picked.has(id) ? picked.delete(id) : picked.add(id); drawList() }
function row (b) {
  const av = make('div', { className: 'av' }, face(b.name), make('i'))
  av.onclick = e => { e.stopPropagation(); toggle(b.id) }
  return make('div', { className: `item ${b.status.split(' ')[0]}${picked.has(b.id) ? ' ticked' : ''}`, onclick: () => botSheet(b.id) }, av,
    make('div', { className: 'who' }, make('b', { textContent: b.name }), make('small', { textContent: (b.proxy ? b.proxy + ' · ' : '') + stateText(b) })),
    iconButton(running(b) ? 'stop' : 'play', running(b) ? 'Stop' : 'Start', e => { e.stopPropagation(); manage({ do: running(b) ? 'stop' : 'start', id: b.id }) }, running(b) ? '' : 'pri'))
}
function botSheet (id) {
  const b = data.bots.find(b => b.id === id)
  if (!b) return
  sheetBot = id
  const act = what => () => { close(); manage({ do: what, id }) }
  sheet(b.name,
    make('p', { textContent: [`#${b.id}`, stateText(b), b.at && 'at ' + b.at].filter(Boolean).join(' · ') }),
    b.last && make('p', { textContent: 'Last: ' + b.last }),
    make('div', { className: 'actions' }, running(b) ? button('Stop', act('stop'), 'neg') : button('Start', act('start'), 'acc'),
      b.status === 'waiting' ? button('Join now', act('start'), 'pri') : button('Restart', act('restart'))),
    make('div', { className: 'actions' }, button('See log', () => showLog(id)), button('Play as bot', async () => { close(); await api('/select?id=' + id, {}); open_(false) })),
    make('div', { className: 'actions' }, button('Rename', () => renameSheet(b)), button(b.auto ? 'Auto-join: on' : 'Auto-join: off', () => { manage({ do: 'auto', id, on: !b.auto }); close() })),
    make('label', { className: 'field' }, 'Connect through', proxyChoice(b.proxy, proxy => { close(); manage({ do: 'proxy', id, proxy }) })),
    button(picked.has(id) ? 'Unselect' : 'Select', () => { close(); toggle(id) }))
}
function renameSheet (b) {
  sheetBot = 0
  const name = input('renameTo', 'New name', { value: b.name, maxLength: 16 })
  sheet('Rename', make('p', { textContent: 'The server sees it as a new player.' }), name,
    button('Save', () => { close(); if (name.value !== b.name) manage({ do: 'rename', id: b.id, name: name.value }) }, 'pri'), button('Cancel', close))
}
const shown = () => {
  const find = $('find').value.toLowerCase()
  return data.bots.filter(b => find ? b.name.toLowerCase().includes(find) : FILTERS[filter][1](b))
}
let drawn = new Map()
function drawList () {
  const rows = new Map()
  for (const b of shown()) {
    // only rebuild a row that changed, so a tap is not lost
    const key = JSON.stringify([b, picked.has(b.id)])
    const old = drawn.get(b.id)
    rows.set(b.id, old?.key === key ? old : { key, el: row(b) })
  }
  const list = $('list'), wanted = [...rows.values()].map(r => r.el)
  for (const el of [...list.children]) if (!wanted.includes(el)) el.remove()
  wanted.forEach((el, n) => { if (list.children[n] !== el) list.insertBefore(el, list.children[n] || null) })
  if (!wanted.length) list.append(make('div', { className: 'item', textContent: 'No bots here' }))
  drawn = rows
  redraw('chips', Object.entries(FILTERS).map(([id, [text, is]]) => [id, `${text} ${data.bots.filter(is).length}`, id === filter]),
    ([id, text, on]) => button(text, () => { filter = id; drawList() }, on ? 'on' : ''))
  drawBulk()
}
function drawBulk () {
  $('bulk').style.display = picked.size && tab === 'bots' && document.body.classList.contains('managing') ? 'block' : 'none'
  const names = data.proxies.map(p => p.name)
  redraw('bulk', picked.size ? [[picked.size, names]] : [], () => {
    const each = what => () => { for (const id of picked) manage({ do: what, id }) }
    const use = proxy => manage({ do: 'proxy', id: [...picked], proxy })
    return make('div', { className: 'row' }, make('b', { textContent: `${picked.size} selected`, className: 'grow' }),
      button('Start', each('start'), 'acc'), button('Stop', each('stop'), 'neg'), button('Restart', each('restart')),
      ...names.map(n => button('Use ' + n, () => use(n))), button('Direct', () => use('')),
      button('Message', () => { watching = 0; go('log') }), button('Done', () => { picked.clear(); drawList() }))
  })
}

// ---------- log, training, proxies, settings
function drawLog () {
  const bad = /KICKED|error|failed|WRONG|disconnected|died|no answer|not joining/
  const el = $('events'), atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  const lines = log.filter(e => !$('logKind').value || bad.test(e.text))
  redraw('events', lines.map(e => [e.time, e.id, e.name, e.text]), ([time, , name, text]) =>
    make('div', { className: bad.test(text) ? 'bad' : /IN THE SERVER/.test(text) ? 'good' : '' }, make('i', { textContent: new Date(time).toLocaleTimeString() + '  ' + (watching ? '' : name + '  ') }), text))
  if (!lines.length) { el.textContent = 'Nothing yet. Start a bot.'; shownAs.events = null }
  if (atEnd) el.scrollTop = el.scrollHeight
}
function drawWho () {
  if (document.activeElement === $('logWho')) return
  redraw('logWho', [[0, 'All bots'], ...data.bots.filter(b => b.status !== 'off' || b.id === watching).map(b => [b.id, b.name])], ([id, name]) => new Option(name, id))
  $('logWho').value = watching
}
const CHECKS = { walk: 'Walk', sprint: 'Sprint', jump: 'Jump', sneak: 'Sneak', up: 'Up stairs', down: 'Down stairs', water: 'Water', ride: 'Ride something' }
function drawTrain () {
  $('trainStart').hidden = train.on
  $('trainLive').hidden = !train.on
  $('trainDone').hidden = train.on || !train.report
  if (train.on) {
    $('trainState').textContent = `${train.connected ? train.name + ' is connected, recording' : 'Waiting for ' + train.name + ' to join'} · ${Math.ceil(train.left / 60)} min left`
    redraw('checks', Object.entries(CHECKS).map(([k, text]) => [text, !!train.seen?.[k]]), ([text, done]) => make('span', { textContent: (done ? '✓ ' : '') + text, className: done ? 'done' : '' }))
  } else $('report').textContent = train.report || ''
}
function drawProxies () {
  redraw('proxyList', data.proxies.length ? data.proxies.map(p => [p.name, p.address, data.bots.filter(b => b.proxy === p.name).length]) : [null], p => p
    ? make('div', { className: 'row', style: 'margin-bottom:8px' }, make('div', { className: 'grow' }, make('b', { textContent: p[0] }), make('p', { textContent: `${p[1]} · ${p[2]} bot(s)` })),
      button('Test', () => { toast('testing…'); manage({ do: 'testproxy', name: p[0] }) }),
      button('Remove', () => ask('Remove proxy', p[0], 'Remove', () => manage({ do: 'removeproxy', name: p[0] })), 'neg'))
    : make('p', { textContent: 'None saved yet.' }))
  for (const id of ['newProxy', 'manyProxy']) redraw(id, [data.proxies.map(p => p.name)], () => proxyChoice($(id).firstChild?.value, () => {}))
}
let timingDrawn = false, naturalDrawn = false
const NATURAL = { min: 'Online, at least', max: 'At most', stayMin: 'Stays (minutes) from', stayMax: 'To' }
const saveNatural = on => manage({ do: 'natural', natural: { on, ...Object.fromEntries([...document.querySelectorAll('#naturalFields input')].map(i => [i.name, i.value])) } }).then(() => { naturalDrawn = false })
const TIMING = { joinMin: 'Join gap from', joinMax: 'To', startMin: 'Start all gap from', startMax: 'To', stopMin: 'Stop all gap from', stopMax: 'To', tries: 'Tries before a day off' }
const fields = (list, values, min) => Object.entries(list).map(([name, label]) => make('label', { className: 'field' }, label, make('input', { name, type: 'number', min, value: values[name] })))
function drawSettings () {
  redraw('modes', [['survival', 'Survival'], ['afk', 'AFK'], ['practice', 'PvP practice']].map(m => [...m, m[0] === data.mode]),
    ([id, text, on]) => button(text, () => manage({ do: 'mode', mode: id }), on ? 'on' : ''))
  $('natural').className = data.natural.on ? 'on' : ''
  $('naturalNow').textContent = data.natural.on ? `Aiming for ${data.natural.target} bots now, plus bot 1` : 'Off. Auto-join bots stay in all the time'
  if (!naturalDrawn) { naturalDrawn = true; $('naturalFields').replaceChildren(...fields(NATURAL, data.natural, 0)) }
  if (!timingDrawn) { timingDrawn = true; $('timing').replaceChildren(...fields(TIMING, data.settings, 1)) }
}

let timer = null
async function refresh (again = true) {
  if (again) clearTimeout(timer)
  if (document.body.classList.contains('managing') && !document.body.classList.contains('locked')) {
    try {
      const [panel, events, training] = await Promise.all([api('/panel'), api('/log' + (watching ? '?id=' + watching : '')), api('/train')])
      if (panel.status === 401) lock('wrong password')
      else if (panel.status === 423) lock()
      else if (panel.ok && events.ok) {
        data = await panel.json()
        log = await events.json()
        if (training.ok) train = await training.json()
        const count = s => data.bots.filter(b => b.status === s).length
        $('sIn').textContent = count('online'); $('sJoin').textContent = count('joining'); $('sWait').textContent = count('waiting') + count('away'); $('sAll').textContent = data.bots.length
        const active = data.bots.filter(b => b.status !== 'off').length
        $('ring').style.setProperty('--p', (active ? count('online') / active * 100 : 0) + '%')
        $('sRam').textContent = data.ramMax ? `${data.ram} / ${data.ramMax} MB` : `${data.ram} MB`
        $('sRam').style.color = data.ramMax && data.ram > data.ramMax * 0.85 ? 'var(--bad)' : ''
        $('where').textContent = data.server + (data.closing ? ' · server is stopping' : data.stopping ? ` · ${data.stopping} leaving` : '')
        $('stopAll').textContent = data.stopping ? 'Force stop all' : 'Stop all'
        drawProxies(); drawList(); drawWho(); drawLog(); drawTrain(); drawSettings()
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
  packReady.then(() => { const p = document.getElementById('packNow'); if (p && pack.name) p.textContent = 'Using ' + pack.name })
})()

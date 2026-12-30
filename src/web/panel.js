// the BOTS page: start, stop and add bots, watch them join, manage proxies
/* global $, api, pw, attack, keys, press, closeWindow */
const css = document.createElement('style')
css.textContent = `
#panel{position:fixed;inset:0;z-index:4;background:#14161a;overflow:auto;display:none;touch-action:pan-y;padding:52px 10px 40px;font-size:13px}
body.managing #panel{display:block}
body.managing #stick,body.managing .round,body.managing #bots,body.managing #log,body.managing #info{display:none}
body.managing #top{z-index:5}
body.managing #top button:not(#manage){display:none}
#panel button,#panel input,#panel select{position:static;width:auto;height:32px;font:13px monospace;color:#fff;background:#2b3038;border:1px solid #59606c;border-radius:4px;padding:0 9px;touch-action:auto;text-shadow:none}
#panel input[type=checkbox]{width:20px;height:20px;padding:0}
#panel button.go{background:#2f7d3a}#panel button.no{background:#8c3232}
#panel h3{margin:16px 0 6px;font-size:13px;color:#9fb4d8}
.line{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:6px}
.bot{border-top:1px solid #2b3038;padding:6px 0}
.bot .who{flex:1;min-width:150px}
.bot small{display:block;color:#9aa3b0;word-break:break-word}
.online{color:#6ddc7a}.joining{color:#ffd45a}.waiting{color:#7db8ff}.stopped,.off{color:#888}.needs{color:#ff7b6b}
#events{background:#000;border:1px solid #333;height:190px;overflow:auto;padding:6px;white-space:pre-wrap;word-break:break-word;font-size:12px;user-select:text;-webkit-user-select:text;touch-action:pan-y}
`
document.head.appendChild(css)
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el }
const picked = new Set()
let data = { bots: [], proxies: [] }, watching = 0, showAll = false, drawnRows = new Map()

async function manage (body) {
  const res = await api('/manage', body).then(r => r.json()).catch(() => ({ error: 'cannot reach the bot' }))
  $('say').textContent = res.error || ''
  refresh(false)
  return res
}
const proxyChoice = (value, onpick) => {
  const el = make('select', {}, new Option('direct', ''), ...data.proxies.map(p => new Option(p.name, p.name)))
  el.value = data.proxies.some(p => p.name === value) ? value : ''
  el.onchange = () => onpick(el.value)
  return el
}

$('panel').append(
  make('div', { className: 'line' },
    make('button', { className: 'go', textContent: 'Start all', onclick: () => manage({ do: 'startall' }) }),
    make('button', {
      id: 'stopAll',
      className: 'no',
      textContent: 'Stop all',
      // first press: leave one by one. While that runs the same button forces it
      onclick: () => {
        if (data.stopping) return confirm('Disconnect every bot right now?') && manage({ do: 'forcestop' })
        if (confirm('Stop every bot? They leave one at a time')) manage({ do: 'stop', id: 'all' })
      }
    }),
    make('span', { id: 'count' })),
  make('div', { id: 'say', className: 'needs' }),
  make('h3', { id: 'eventsTitle', textContent: 'Log: all bots' }),
  make('div', { id: 'events' }),
  make('h3', { textContent: 'Add a bot' }),
  make('div', { className: 'line' }, make('input', { id: 'newName', placeholder: 'name', maxLength: 16, autocomplete: 'off' }), make('span', { id: 'newProxy' }),
    make('button', {
      className: 'go',
      textContent: 'Add and start',
      onclick: async () => {
        const res = await manage({ do: 'add', name: $('newName').value, proxy: $('newProxy').firstChild?.value })
        if (!res.id) return
        $('newName').value = ''
        watching = res.id
        manage({ do: 'start', id: res.id })
      }
    })),
  make('h3', { textContent: 'Proxies (SOCKS5)' }),
  make('div', { id: 'proxyList' }),
  make('div', { className: 'line' },
    make('input', { id: 'proxyName', placeholder: 'name (Proxy 1)', size: 12 }),
    make('input', { id: 'proxyUrl', placeholder: 'socks5://user:password@host:port', size: 30, autocomplete: 'off' }),
    make('button', { textContent: 'Save proxy', onclick: async () => { const res = await manage({ do: 'addproxy', name: $('proxyName').value, url: $('proxyUrl').value }); if (res.name) $('proxyName').value = $('proxyUrl').value = '' } })),
  make('h3', { textContent: 'Bots' }),
  make('div', { className: 'line' }, make('input', { id: 'find', placeholder: 'search name', oninput: () => drawList() }),
    make('button', { id: 'which', textContent: 'Show all', onclick: () => { showAll = !showAll; $('which').textContent = showAll ? 'Show used only' : 'Show all'; drawList() } }),
    make('button', { textContent: 'Tick shown', onclick: () => { for (const id of drawnRows.keys()) picked.add(id); drawList() } }),
    make('button', { textContent: 'Untick', onclick: () => { picked.clear(); drawList() } })),
  make('div', { className: 'line', id: 'bulk' }),
  make('div', { id: 'list' })
)

function row (b) {
  const running = b.status !== 'stopped' && b.status !== 'off'
  const tick = make('input', { type: 'checkbox', checked: picked.has(b.id), onchange: () => { tick.checked ? picked.add(b.id) : picked.delete(b.id); drawBulk() } })
  const state = [b.status, b.wait, b.up].filter(Boolean).join(' · ')
  return make('div', { className: 'bot line' }, tick,
    make('div', { className: 'who' }, make('b', { textContent: `${b.id}. ${b.name} ` }), make('span', { className: b.status.split(' ')[0], textContent: state }), make('small', { textContent: b.last })),
    make('button', { className: running ? 'no' : 'go', textContent: running ? 'Stop' : 'Start', onclick: () => { watching = b.id; manage({ do: running ? 'stop' : 'start', id: b.id }) } }),
    ...(b.status === 'waiting' ? [make('button', { className: 'go', textContent: 'Now', onclick: () => { watching = b.id; manage({ do: 'start', id: b.id }) } })] : []),
    proxyChoice(b.proxy, proxy => manage({ do: 'proxy', id: b.id, proxy })),
    make('button', { textContent: 'Log', onclick: () => { watching = b.id; refresh(false); $('panel').scrollTop = 0 } }),
    make('button', { textContent: 'Play', onclick: async () => { await api('/select?id=' + b.id, {}); open_(false) } }))
}
function drawList () {
  const find = $('find').value.toLowerCase()
  const shown = data.bots.filter(b => find ? b.name.toLowerCase().includes(find) : showAll || b.status !== 'off')
  const names = data.proxies.map(p => p.name).join()
  const rows = new Map()
  for (const b of shown) {
    // only rebuild a row that changed, so a tap or an open menu is not lost
    const key = JSON.stringify([b, picked.has(b.id), names])
    const old = drawnRows.get(b.id)
    rows.set(b.id, old && (old.key === key || old.el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') ? old : { key, el: row(b) })
  }
  const list = $('list'), wanted = [...rows.values()].map(r => r.el)
  for (const el of [...list.children]) if (!wanted.includes(el)) el.remove()
  wanted.forEach((el, n) => { if (list.children[n] !== el) list.insertBefore(el, list.children[n] || null) })
  drawnRows = rows
  drawBulk()
}
let bulkDrawn = ''
function drawBulk () {
  const names = data.proxies.map(p => p.name)
  const key = JSON.stringify([picked.size, names])
  if (key === bulkDrawn) return
  bulkDrawn = key
  const use = proxy => manage({ do: 'proxy', id: [...picked], proxy })
  $('bulk').replaceChildren(...(picked.size
    ? [`${picked.size} ticked:`, make('button', { className: 'go', textContent: 'Start', onclick: () => { for (const id of picked) manage({ do: 'start', id }) } }),
        make('button', { className: 'no', textContent: 'Stop', onclick: () => { for (const id of picked) manage({ do: 'stop', id }) } }),
        ...names.map(n => make('button', { textContent: 'Use ' + n, onclick: () => use(n) })), make('button', { textContent: 'Direct', onclick: () => use('') })]
    : ['tick bots to start them or give them a proxy together']))
}
let proxyDrawn = null
function drawProxies () {
  const key = JSON.stringify(data.proxies)
  if (key === proxyDrawn) return
  proxyDrawn = key
  $('proxyList').replaceChildren(...data.proxies.map(p => make('div', { className: 'line' }, make('b', { textContent: p.name }), ' ' + p.address,
    make('button', { className: 'no', textContent: 'Remove', onclick: () => confirm(`Remove ${p.name}?`) && manage({ do: 'removeproxy', name: p.name }) }))))
  $('newProxy').replaceChildren(proxyChoice($('newProxy').firstChild?.value, () => {}))
}
let timer = null
async function refresh (again = true) {
  if (again) clearTimeout(timer)
  if (document.body.classList.contains('managing')) {
    try {
      const [panel, events] = await Promise.all([api('/panel'), api('/log' + (watching ? '?id=' + watching : ''))])
      if (panel.ok && events.ok) {
        data = await panel.json()
        const list = await events.json()
        const box = $('events'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 30
        const text = list.map(e => `${new Date(e.time).toLocaleTimeString()}  ${watching ? '' : e.name + ': '}${e.text}`).join('\n') || 'nothing yet. Press Start on a bot'
        if (box.textContent !== text) { box.textContent = text; if (atEnd) box.scrollTop = box.scrollHeight }
        const name = data.bots.find(b => b.id === watching)?.name
        $('eventsTitle').replaceChildren(`Log: ${name || 'all bots'} `, ...(watching ? [make('button', { textContent: 'show all', onclick: () => { watching = 0; refresh(false) } })] : []))
        const count = s => data.bots.filter(b => b.status === s).length
        $('count').textContent = `${count('online')} in · ${count('joining')} joining · ${count('waiting')} waiting` + (data.stopping ? ` · ${data.stopping} leaving` : '')
        $('stopAll').textContent = data.stopping ? 'Force stop all' : 'Stop all'
        drawProxies()
        drawList()
      } else $('say').textContent = await (panel.ok ? events : panel).text()
    } catch { $('say').textContent = 'cannot reach the bot' }
  }
  if (again) timer = setTimeout(refresh, 1500)
}
function open_ (yes) {
  document.body.classList.toggle('managing', yes)
  $('manage').textContent = yes ? 'GAME' : 'BOTS'
  if (yes) { // let go of everything in the game
    document.exitPointerLock?.()
    attack(false)
    for (const k of Object.keys(keys)) press(k, false)
    refresh()
  }
}
$('manage').onclick = () => open_(!document.body.classList.contains('managing'))
open_(true)

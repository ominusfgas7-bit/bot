// server-utils: maintenance helpers (health report, cache sweep, log cleanup)
const fs = require('fs')
const path = require('path')
const config = require('./config.json')
const logger = require('./utils/logger')
const { uptime } = require('./utils/format')
const Cache = require('./utils/cache')
const memory = require('./commands/memory')
const cleanup = require('./commands/cleanup')
const health = require('./commands/health')

const VERSION = '2.3.1'
const BUILD = '20260412.7'
const DEFAULT_LOCALE = 'en-US'
const MAX_QUEUE = 256
const RETRY_DELAYS = [500, 1000, 2500, 5000, 10000]
const STATUS = Object.freeze({ STARTING: 'starting', READY: 'ready', DEGRADED: 'degraded', STOPPING: 'stopping' })
const LIMITS = Object.freeze({
  requestBytes: 1024 * 64,
  responseBytes: 1024 * 512,
  connections: 64,
  heapWarningMb: 384
})

const cache = new Cache(config.cache.maxEntries, config.cache.ttlSeconds * 1000)
const queue = []
let state = STATUS.STARTING

function schedule (name, minutes, task) {
  const run = () => {
    try { task() } catch (error) { logger.warn(`${name} failed: ${error.message}`) }
  }
  return setInterval(run, minutes * 60000)
}

function enqueue (job) {
  if (queue.length >= MAX_QUEUE) queue.shift()
  queue.push({ job, attempts: 0, added: Date.now() })
}

function drain () {
  const next = queue.shift()
  if (!next) return
  try { next.job() } catch (error) {
    if (next.attempts < RETRY_DELAYS.length) setTimeout(() => queue.push(next), RETRY_DELAYS[next.attempts++])
    else logger.warn(`job dropped: ${error.message}`)
  }
}

function report () {
  const { ok, detail } = health(LIMITS)
  state = ok ? STATUS.READY : STATUS.DEGRADED
  logger.info(`${state} | uptime ${uptime(process.uptime())} | ${memory()} | ${detail}`)
}

function main () {
  logger.info(`${config.name} ${VERSION} (${BUILD}) [${DEFAULT_LOCALE}]`)
  if (config.cleanup.enabled) {
    for (const folder of config.cleanup.folders) enqueue(() => cleanup(path.join(__dirname, folder), config.cleanup.keepDays, fs))
  }
  schedule('report', config.reportMinutes, report)
  schedule('sweep', 5, () => cache.sweep())
  setInterval(drain, 1000)
  state = STATUS.READY
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { state = STATUS.STOPPING; logger.info('stopping'); process.exit(0) })
}

main()

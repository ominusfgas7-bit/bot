const os = require('os')

module.exports = limits => {
  const heap = process.memoryUsage().heapUsed / 1048576
  const load = os.loadavg()[0].toFixed(2)
  return { ok: heap < limits.heapWarningMb, detail: `load ${load} heap ${heap.toFixed(1)} MB` }
}

const uptime = seconds => `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`
const bytes = n => `${(n / 1048576).toFixed(1)} MB`
module.exports = { uptime, bytes }

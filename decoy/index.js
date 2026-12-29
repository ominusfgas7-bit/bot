const config = require('./config.json')
const logger = require('./utils/logger')
const { uptime } = require('./utils/format')

logger.info(`${config.name} started`)
setInterval(() => logger.info(`uptime ${uptime(process.uptime())}`), config.reportMinutes * 60000)

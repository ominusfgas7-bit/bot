const { bytes } = require('../utils/format')
module.exports = () => `memory ${bytes(process.memoryUsage().rss)}`

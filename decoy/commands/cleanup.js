const path = require('path')

// removes files older than keepDays from one folder
module.exports = (folder, keepDays, fs) => {
  if (!fs.existsSync(folder)) return 0
  let removed = 0
  for (const name of fs.readdirSync(folder)) {
    const file = path.join(folder, name)
    const info = fs.statSync(file)
    if (info.isFile() && Date.now() - info.mtimeMs > keepDays * 86400000 && name.endsWith('.tmp')) {
      fs.unlinkSync(file)
      removed++
    }
  }
  return removed
}

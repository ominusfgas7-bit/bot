// The real client moves along the longer horizontal axis first when it hits blocks. prismarine-physics
// always does X first, so at block corners the bot and the server disagree and the bot gets stuck.
// The function is private, so the library's source is patched as it loads.
const fs = require('fs')
const path = require('path')
const Module = require('module')

const file = require.resolve('prismarine-physics', { paths: [path.dirname(require.resolve('mineflayer'))] })
let source = fs.readFileSync(file, 'utf8')

function swap (from, to) {
  if (!source.includes(from)) return false
  source = source.replace(from, to)
  return true
}
const ok = [
  // normal movement
  swap(`    for (const blockBB of surroundingBBs) {
      dx = blockBB.computeOffsetX(playerBB, dx)
    }
    playerBB.offset(dx, 0, 0)

    for (const blockBB of surroundingBBs) {
      dz = blockBB.computeOffsetZ(playerBB, dz)
    }
    playerBB.offset(0, 0, dz)`, `    const zFirst = Math.abs(oldVelX) < Math.abs(oldVelZ)
    const moveX = () => {
      for (const blockBB of surroundingBBs) dx = blockBB.computeOffsetX(playerBB, dx)
      playerBB.offset(dx, 0, 0)
    }
    const moveZ = () => {
      for (const blockBB of surroundingBBs) dz = blockBB.computeOffsetZ(playerBB, dz)
      playerBB.offset(0, 0, dz)
    }
    if (zFirst) { moveZ(); moveX() } else { moveX(); moveZ() }`),
  // stepping up onto slabs and stairs
  swap(`      let dx1 = oldVelX
      let dx2 = oldVelX
      for (const blockBB of surroundingBBs) {
        dx1 = blockBB.computeOffsetX(BB1, dx1)
        dx2 = blockBB.computeOffsetX(BB2, dx2)
      }
      BB1.offset(dx1, 0, 0)
      BB2.offset(dx2, 0, 0)

      let dz1 = oldVelZ
      let dz2 = oldVelZ
      for (const blockBB of surroundingBBs) {
        dz1 = blockBB.computeOffsetZ(BB1, dz1)
        dz2 = blockBB.computeOffsetZ(BB2, dz2)
      }
      BB1.offset(0, 0, dz1)
      BB2.offset(0, 0, dz2)`, `      let dx1 = oldVelX
      let dx2 = oldVelX
      let dz1 = oldVelZ
      let dz2 = oldVelZ
      const stepX = () => {
        for (const blockBB of surroundingBBs) {
          dx1 = blockBB.computeOffsetX(BB1, dx1)
          dx2 = blockBB.computeOffsetX(BB2, dx2)
        }
        BB1.offset(dx1, 0, 0)
        BB2.offset(dx2, 0, 0)
      }
      const stepZ = () => {
        for (const blockBB of surroundingBBs) {
          dz1 = blockBB.computeOffsetZ(BB1, dz1)
          dz2 = blockBB.computeOffsetZ(BB2, dz2)
        }
        BB1.offset(0, 0, dz1)
        BB2.offset(0, 0, dz2)
      }
      if (zFirst) { stepZ(); stepX() } else { stepX(); stepZ() }`)
]

if (ok.every(Boolean)) {
  const patched = new Module(file, module)
  patched.filename = file
  patched.paths = Module._nodeModulePaths(path.dirname(file))
  patched._compile(source, file)
  patched.loaded = true
  require.cache[file] = patched
} else require('./util').log('warn', 'collision fix skipped: prismarine-physics changed')
module.exports = ok.every(Boolean)

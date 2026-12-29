const stamp = () => new Date().toISOString().slice(0, 19)
module.exports = {
  info: msg => console.log(`${stamp()} info  ${msg}`),
  warn: msg => console.warn(`${stamp()} warn  ${msg}`)
}

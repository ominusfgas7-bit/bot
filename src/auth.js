// answers /register and /login prompts from login plugins (AuthMe etc.)
const crypto = require('crypto')
const { log } = require('./util')
const { state, save } = require('./memory/stateManager')

module.exports = bot => {
  let last = 0
  const password = () => {
    if (bot.loginPassword) return bot.loginPassword // "password" in bots.json
    if (process.env.MC_PASSWORD) return process.env.MC_PASSWORD
    if (!state.password) { state.password = crypto.randomBytes(9).toString('hex'); save() }
    return state.password
  }
  bot.on('messagestr', (message, position) => {
    if (position === 'chat') return // ignore things players type
    const wantsRegister = /\/reg(ister)?\b/i.test(message)
    const wantsLogin = /\/l(ogin)?\b/i.test(message)
    if (/wrong password|incorrect password/i.test(message)) {
      bot.emit('authnote', 'WRONG PASSWORD: unregister this bot on the server')
      return log('auth', 'wrong password: set MC_PASSWORD, or unregister the bot on the server')
    }
    if ((!wantsRegister && !wantsLogin) || Date.now() - last < 5000) return
    last = Date.now()
    const pw = password()
    bot.chat(wantsRegister ? `/register ${pw} ${pw}` : `/login ${pw}`)
    bot.emit('authnote', wantsRegister ? 'sent /register' : 'sent /login')
    log('auth', wantsRegister ? 'sent /register (password kept in data/state.json)' : 'sent /login')
  })
}

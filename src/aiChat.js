// settings for the optional LLM job picker (extras/aiBrain.js). The bot does not chat by itself.
const fs = require('fs')
const path = require('path')

function settings () {
  let file = {}
  try { file = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/ai.json'), 'utf8')) } catch {}
  return {
    url: process.env.AI_URL || file.url || 'https://openrouter.ai/api/v1/chat/completions',
    key: process.env.AI_KEY || file.key,
    model: process.env.AI_MODEL || file.model
  }
}
// one line, and never a command
const clean = text => text.replace(/\s+/g, ' ').replace(/^[\s/]+/, '').slice(0, 200)

module.exports = { clean, settings }

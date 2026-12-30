// small in-memory cache with expiry
module.exports = class Cache {
  constructor (limit, ttl) { this.limit = limit; this.ttl = ttl; this.items = new Map() }

  get (key) {
    const item = this.items.get(key)
    if (!item || item.expires < Date.now()) return undefined
    return item.value
  }

  set (key, value) {
    if (this.items.size >= this.limit) this.items.delete(this.items.keys().next().value)
    this.items.set(key, { value, expires: Date.now() + this.ttl })
  }

  sweep () {
    for (const [key, item] of this.items) if (item.expires < Date.now()) this.items.delete(key)
  }
}

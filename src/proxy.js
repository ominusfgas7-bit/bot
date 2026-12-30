// gives a bot its own route through a SOCKS5 proxy: "socks5://user:password@host:port"
const { SocksClient } = require('socks')

module.exports = (address, server) => {
  const url = new URL(address) // throws on a typo, so the bot never falls back to a direct join
  if (url.protocol !== 'socks5:' || !url.port) throw new Error('proxy must look like socks5://user:password@host:port')
  const proxy = { host: url.hostname, port: Number(url.port), type: 5 }
  if (url.username) { proxy.userId = decodeURIComponent(url.username); proxy.password = decodeURIComponent(url.password) }
  return client => {
    SocksClient.createConnection({ proxy, command: 'connect', timeout: 20000, destination: { host: server.host, port: Number(server.port) } })
      .then(({ socket }) => { client.setSocket(socket); client.emit('connect') })
      .catch(e => { client.emit('error', new Error('proxy failed: ' + e.message)); client.emit('end', 'proxy failed') })
  }
}

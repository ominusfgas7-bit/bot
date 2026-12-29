// builds src/ai/pretrained.json from the rules in priorKnowledge.js:  node tools/pretrain.js
const fs = require('fs')
const path = require('path')
const { train, best } = require('../src/ai/fightNet')
const { score, samples } = require('../src/ai/priorKnowledge')

;(async () => {
  const { net, loss } = await train(samples(30000), undefined, 60)
  net.prior = true
  const tests = samples(5000)
  const good = tests.filter(({ s }) => score(s, best(net, s)) >= Math.max(...[0, 1, 2, 3, 4, 5].map(a => score(s, a))) - 0.25).length
  console.log(`error ${loss.toFixed(4)}, picks a good move in ${(good / 50).toFixed(1)}% of test situations`)
  fs.writeFileSync(path.join(__dirname, '../src/ai/pretrained.json'), JSON.stringify(net))
  process.exit()
})()

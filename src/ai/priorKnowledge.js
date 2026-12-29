// sword PvP know-how written as scores, so the net starts out sensible before it has fought anyone.
// State is the same as in fightNet: [distance/8, health/20, attack ready, on ground, height difference, target speed]
// Actions in order: push, hold, back, left, right, jump
function score (s, a) {
  const [d, health, ready, ground, dy] = s
  const dist = d * 8
  let scores
  if (dist > 4.5) scores = [1, -0.3, -0.9, 0, 0, 0.6] // close the gap
  else if (dist > 3.2) scores = ready ? [1, -0.2, -0.7, 0.2, 0.2, 0.4] : [-0.2, 0.3, -0.2, 0.7, 0.7, -0.4] // wait just out of reach, strafing
  else if (!ready) scores = [-0.6, -0.2, 0.8, 0.6, 0.6, -0.6] // recharging: step out, strafe
  else if (ground) scores = [0.6, 0.1, -0.5, 0.3, 0.3, 0.9] // ready: jump for a critical hit
  else scores = [0.3, 0.7, -0.4, 0.3, 0.3, 0] // already in the air: come down on them
  let r = scores[a]
  if (health < 0.4 && !ready && a === 2) r += 0.2 // hurt: keep more space between hits
  if (dist < 1.8 && a === 0) r -= 0.4 // too close
  if (dy > 0.5 && a === 5) r += 0.3 // they are higher up
  return Math.max(-1, Math.min(1, r))
}

function samples (count) {
  const pick = n => Math.floor(Math.random() * n)
  return Array.from({ length: count }, () => {
    const s = [Math.random() * 0.75, 0.1 + Math.random() * 0.9, pick(2), Math.random() < 0.75 ? 1 : 0,
      Math.random() < 0.7 ? 0 : Math.random() * 2 - 1, Math.random() * 0.6]
    const a = pick(6)
    return { s, a, r: score(s, a) }
  })
}
module.exports = { score, samples }

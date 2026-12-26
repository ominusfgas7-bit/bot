# Soldan SMP Bot

Autonomous Mineflayer bot for the Soldan Runners SMP. Needs Node 22+.

## Run
1. Set `server` in `src/config.json` (or env `MC_HOST`, `MC_PORT`, `MC_USERNAME`). Add your name to `owners`.
2. `npm install && npm start`

On Pterodactyl: use a Node.js egg (Node 22+), main file `src/index.js`.
This repo is public: keep private server details in env vars.

## Console
Type text to chat, `/cmd` to run a command as the bot, `.status`, `.resetlogin`.
Tasks, status (every 15s) and server chat are printed live.

## Chat commands
Anyone: `!status`, `!duel`, `!gg`. Owners: `!follow`, `!stop` (toggle), `!sethome`.

## What works (code complete, not yet live tested)
Gathering, crafting, smelting, wood to diamond gear, shield, food and hunting, sleeping,
mob fighting, sword PvP (spacing, w-tap, s-tap, crits, strafing, jump reset, gapples),
axe shield break, cobwebs, bow, mace, saved stats.
- Mace: wind charge smash, stun slam, elytra dive (experimental). UHC: lava and pick back up, water when burning, webs.
- Spear (1.21.11): long range jab and sprint charge (experimental).
- Runs from any non-friend player within `avoidRadius` (fights only if attacked, `!duel`, or listed enemy).
- After diamond gear: digs to y=-40, makes a room, runs `/sethome base` (needs a homes plugin).
- Trial chambers within 48 blocks: fights spawners, opens vaults, crafts mace. Heavy cores are rare.

## Off by default (most experimental)
`features.crystal`, `features.anchor`, `features.nether`, `features.loot`

## Not done
Potions, building a Nether portal, finding structures from far away, XP farming,
ender pearls, fireworks, elytra, dedicated Ender Dragon / Wither tactics,
machine learning (it only records win/loss stats).
Netherite needs you to hand it the upgrade template.

The bot digs blocks while pathing, so protect builds with a claim plugin.

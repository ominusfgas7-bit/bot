# Soldan SMP Bot

Autonomous Mineflayer bot for the Soldan Runners SMP. Needs Node 22+.

## Run
1. Set `server` in `src/config.json` (or env `MC_HOST`, `MC_PORT`, `MC_USERNAME`). Add your name to `owners`.
2. `npm install && npm start`

On Pterodactyl: use a Node.js egg (Node 22+), main file `src/index.js`.
This repo is public: keep private server details in env vars.

## Chat commands
Anyone: `!status`, `!duel`, `!gg`. Owners: `!follow`, `!stop` (toggle), `!sethome`.

## What works (code complete, not yet live tested)
Gathering, crafting, smelting, wood to diamond gear, shield, food and hunting, sleeping,
mob fighting, sword/axe PvP, bow, mace, saved stats and home.

## Off by default (most experimental)
`features.crystal`, `features.anchor`, `features.nether`, `features.loot`

## Not done
Potions, building a Nether portal, finding bastions/fortresses/villages, XP farming,
ender pearls, fireworks, elytra, dedicated Ender Dragon / Wither tactics,
machine learning (it only records win/loss stats).
Netherite needs you to hand it the upgrade template.

The bot digs blocks while pathing, so protect builds with a claim plugin.

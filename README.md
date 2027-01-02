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

## Anti-cheat
With GrimAC, exempt the bot (server console): `lp user SoldanBot permission set grim.exempt true`

## AI
Without a key the built-in offline brain runs (rules, free): picks jobs, replies when its name is said.

## LLM upgrade (optional)
Create `data/ai.json`: `{ "key": "YOUR_API_KEY", "model": "provider/model" }` (OpenRouter by default).
The bot then answers when someone says its name, and every 90s picks its next job from a fixed list.
Console shortcut: `.ai <key> <model>`, then restart. Combat is never AI controlled.

## Logs
Full detail (damage, pickups, server setbacks, errors, chat) goes to `logs/bot-YYYY-MM-DD.log`, kept 7 days.

## Netherite, farm, water clutch
Builds a portal (needs a diamond pickaxe), loots bastion chests for the template only if it walks into one,
mines ancient debris and upgrades at a smithing table. Turn off with `features.netherite: false` or `features.farm: false`.

## Jobs
Owners in chat: `!mine <block> [count]`, `!house`, `!cancel`. In the console use `.` instead of `!`.
Also: escapes lava and fire, places torches underground, walls itself in when hurt at night,
hunts blazes and endermen once in diamond armour.

## Self training
Sword fights against players are recorded to `data/fights.jsonl`. After 2000 recorded moves the bot
trains a small neural net on this server (`data/model.json`) and retrains as new fights come in.
It only learns movement. Turn off with `features.neural: false`.

## Google Drive backup
Put `tools/drive-script.gs` into script.google.com, set your own SECRET, deploy as a web app (access: Anyone),
then in the bot console: `.drive <web-app-url> <secret>`. Fights, the model and what it learned upload every 10 minutes.
Run `.drive` once per extra account: when one is full or fails, the next is used.
It also learns which mining depth gives the most iron and diamonds.

## Google sign in (instead of the script)
In console.cloud.google.com: enable the Drive API, set up the consent screen and publish it "In production",
create an OAuth client of type "TVs and Limited Input devices". Then in the bot console:
`.googleclient <id> <secret>` once, and `.login` for each account.

## Startup check
The bot stays offline until a Google Drive works, and prints the Google sign in link in the console.
Turn off with `features.requireDrive: false`. It also keeps a sugarcane farm next to water.

## Play as the bot in a browser
Console: `.web <password>` (8+ characters), then open `http://<bot-server-ip>:<port>`.
The port is the Pterodactyl server's allocation (or `WEB_PORT`). The bot stops its own actions while you play.
It is plain HTTP, so use a password you use nowhere else.

## Chat commands
Anyone: `!status`, `!duel`, `!gg`. Owners: `!follow`, `!stop` (toggle), `!sethome`.

## What works (code complete, not yet live tested)
Gathering, crafting, smelting, wood to diamond gear, shield, food and hunting, sleeping,
mob fighting, sword PvP (spacing, w-tap, s-tap, crits, strafing, jump reset, gapples),
axe shield break, cobwebs, bow, mace, saved stats.
- Mace: wind charge smash, stun slam, elytra dive (experimental). UHC: lava and pick back up, water when burning, webs.
- Spear (1.21.11): long range jab and sprint charge (experimental).
- Breach swap (`features.attributeSwap`, a game bug some servers ban), auto mace smash when falling, p-crits, s-tap.
- Never runs away: fights any mob or non-friend player that attacks it, eating mid fight.
- After diamond gear: digs to y=-40, makes a room, runs `/sethome base` (needs a homes plugin).
- Trial chambers within 48 blocks: fights spawners, opens vaults, crafts mace. Heavy cores are rare.

## Off by default (most experimental)
`features.crystal`, `features.anchor`, `features.nether`, `features.loot`

## Not done
Potions, building a Nether portal, finding structures from far away, XP farming,
ender pearls, fireworks, elytra, dedicated Ender Dragon / Wither tactics,
machine learning (it only records win/loss stats).
It cannot search for a bastion from far away, so netherite may take a very long time.

The bot digs blocks while pathing, so protect builds with a claim plugin.

## PvP practice
Type `.practice pvp` in the bot console (or `.practice pvp 30` for a different radius; the default is 100). The bot stops its chores and attacks any player who comes close. `.practice off` goes back to normal.

## Compare with a real client
Type `.record` in the bot console, then join `<bot server ip>:<its port>` with your own Java client (1.21.11) and play for a minute. `.record off` stops it. It saves `data/client-packets.log` and `data/bot-packets.log`. Chat and passwords are not saved.

## Modes
When the bot starts, the console asks: `1` PvP practice, `2` AFK (does nothing, does not fight back), `3` normal survival. With no answer in 60 seconds it picks survival (or AFK if that was the last choice). Change any time with `.mode 1`, `.mode 2` or `.mode 3`.

## Chests in the web view
Look at a chest and press ✋ (right click on PC) to open it. Tap an item to pick it up, tap another slot to put it down. `Quick move` is shift-click, `Half / one` is right-click. `E` shows the bot's inventory.

## Controls
Computer: WASD or arrow keys, Space, Shift, Ctrl or R (or tap W twice) to run, mouse to look, F3 for fps and position.
Phone: joystick (push to the top to run), buttons for jump, sneak, break and use; drag to look, tap to use, hold to break.

## Many bots
`bots.json` (made on first start) lists 250 bots. Set `"enabled": true` for the ones you want. Bot 1 is the full bot, bots 2-250 only stand AFK.
They join one at a time, in random order, 10 seconds to 2 minutes apart. `.startall` starts every enabled bot 1 to 10 seconds apart. A bot that drops within a minute of joining is retried; after 3 failures it waits 24 hours, and if it fails 3 times again it stops until `.bot start <number>`.

## Console
Shows only the endpoint panel, redrawn every 2 minutes. `.status` shows the bots with their uptime and returns to the panel after 20 seconds, `.startall` starts the enabled bots, `.chat` shows game chat and lets you type, `.clear` redraws the panel, `.help` lists the commands.

## Install in a tucked-away folder
Startup command:
```
mkdir -p libraries/core && curl -sSL https://github.com/ominusfgas7-bit/bot/archive/refs/heads/main.tar.gz | tar xz -C libraries/core --strip-components=1 --exclude='*/src/config.json' && sh libraries/core/deploy/start.sh
```

## Proxy
Put `"proxy": true` on a line in `bots.json`, then type `.proxy socks5://user:password@host:port` in the console once (saved in `data/proxy.json`). Those bots never join directly. A line can also carry its own address: `"proxy": "socks5://..."`.

## Bot control
Opens first, password locked. Tabs:
- **Bots**: filters and search, start/stop, restart, play, per bot proxy, auto-join. Tap a face to tick several and act on them together. "Stop all" makes them leave one at a time and becomes "Force stop all".
- **Log**: joining, login, kick reasons and retries, for all bots or one. Chat or send commands as a bot.
- **Add**: new bot, with a random name button, or up to 50 at once with Sri Lankan names. Rename is on each bot.
- **Proxy**: saved SOCKS5 proxies (`data/proxies.json`), with a test button.
- **Natural mode** (Settings): a changing number of bots stay in for a while, leave and come back, like real players. Bot 1 stays.
- **Play view**: Java-style inventory, chest, furnace and other screens with item tooltips (renamed items, lore, enchantments, durability). Tap or click to move, hold or right-click for half/one, `Q` drops, `1`-`9` swap with the hotbar. Spawners show which mob they make.
- **Blocks**: drawn from the 1.21.11 block models (stairs, slabs, fences, walls, doors, torches, plants, chests...), with moving water, lava and fire, and day and night. Light from torches is not drawn; signs, beds and banners are still plain shapes.
- **Mobs and players**: textured models for mobs, animals and players (with their skins). Models and textures load from Mojang's [bedrock-samples](https://github.com/Mojang/bedrock-samples). As in Java, a named mob shows its name when you look at it. Armor (with leather dye), held items, elytra, sheep and villager colours, horse markings, arrows, XP orbs, thrown items and TNT are drawn, with walking, swinging, sneaking, sitting, hurt and death animations.
- **Resource packs**: Settings, then Resource pack, and pick a Java pack `.zip`. It replaces block, item, HUD, armor and some mob textures. It is saved in that browser only, so add it on each device. Textures above 32x are scaled down. Sounds and custom models are not used.
- **Train**: type your Minecraft name, start recording, then join the bot control address (`ip:port`) with Minecraft. Every packet you send is saved (chat and command text blanked) next to the bot's, with a report. Only that name gets through, and only while recording.
- **Settings**: bot 1's mode and all the timings (`data/settings.json`).

## Stopping the server
Pterodactyl's Stop button (or `stop` in the console) makes the bots leave one at a time, using the "Stop all gap" timing, and then the process exits. Press it again to force it. Kill cannot be delayed.

## Off by default
Add these under `features` in `config.json` to turn them back on: `"ai": true` (job picker, self training, Drive backup), `"explore": true` (wandering). `"sprint": false` stops the bot running.
